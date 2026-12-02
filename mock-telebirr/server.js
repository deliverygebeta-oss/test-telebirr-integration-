/**
 * MOCK Telebirr gateway.
 *
 * Stands in for Ethio Telecom's real test-bed/production BaseURL so the
 * whole InApp SDK flow (token -> createOrder -> startPay -> notify ->
 * queryOrder) can be exercised end-to-end on localhost, with no real
 * merchant credentials and no network access to Ethio Telecom.
 *
 * It implements the same request/response shapes documented in Part A of
 * the developer docs (including the signature scheme), plus one endpoint
 * that is NOT part of the real API: POST /simulate-pay/:merchOrderId,
 * which stands in for a user completing payment inside the real SuperApp
 * and triggers the backend-notify callback.
 *
 * This file intentionally has no dependency on ../src/config.js so it can
 * be run as a fully standalone process representing "the other side" of
 * the integration.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");
const axios = require("axios");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const { signParams, verifyParams } = require("../src/utils/signing");

const PORT = Number(process.env.MOCK_TELEBIRR_PORT || 4100);

const KEYS_DIR = path.join(__dirname, "..", "keys");
function readKeyOrNull(file) {
  const p = path.join(KEYS_DIR, file);
  return fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null;
}
const platformPrivateKey = readKeyOrNull("platform-private-key.pem");
const merchantPublicKey = readKeyOrNull("merchant-public-key.pem");

const orders = new Map(); // merch_order_id -> order record
const prepayIndex = new Map(); // prepay_id -> merch_order_id (mock-only convenience)
const issuedTokens = new Map(); // token -> expiry

function requireKeys(res) {
  if (!platformPrivateKey || !merchantPublicKey) {
    res.status(500).json({
      result: "FAIL",
      code: "KEYS_MISSING",
      message: "Run `npm run generate-keys` in backend/ before starting the mock gateway.",
    });
    return false;
  }
  return true;
}

function fmtDocTimestamp(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return (
    date.getFullYear().toString() +
    pad(date.getMonth() + 1) +
    pad(date.getDate()) +
    pad(date.getHours()) +
    pad(date.getMinutes()) +
    pad(date.getSeconds())
  );
}

const app = express();
app.use(express.json());
// Permissive CORS so the web-test-client (served from the backend's own
// origin/port) can call this mock gateway directly in the browser, the
// same way the real SDK talks to the SuperApp without going through the
// merchant backend. Fine for a local test tool; do not do this in prod.
app.use((req, res, next) => {
  res.header("Access-Control-Allow-Origin", "*");
  res.header("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.header("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

// ---------------------------------------------------------------------
// Step 1: Apply Fabric Token
// ---------------------------------------------------------------------
app.post("/payment/v1/token", (req, res) => {
  const xAppKey = req.headers["x-app-key"];
  const { appSecret } = req.body || {};
  if (!xAppKey || !appSecret) {
    return res.status(400).json({ status: 400, code: "INVALID_REQUEST", message: "Invalid request parameters" });
  }

  const token = "Bearer " + crypto.randomBytes(16).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + 60 * 60 * 1000); // 1h
  issuedTokens.set(token, expires.getTime());

  res.json({
    token,
    effectiveDate: fmtDocTimestamp(now),
    expirationDate: fmtDocTimestamp(expires),
  });
});

function checkAuth(req, res) {
  const auth = req.headers["authorization"];
  if (!auth || !issuedTokens.has(auth) || issuedTokens.get(auth) < Date.now()) {
    res.status(401).json({ status: 401, code: "INVALID_REQUEST", message: "Invalid or expired fabric token" });
    return false;
  }
  return true;
}

function checkSignature(req, res) {
  const { sign } = req.body || {};
  if (!sign) {
    res.status(400).json({ status: 400, code: "INVALID_REQUEST", message: "Missing sign" });
    return false;
  }
  if (!verifyParams(req.body, sign, merchantPublicKey)) {
    res.status(403).json({ status: 403, code: "INVALID_SIGN", message: "Signature verification failed" });
    return false;
  }
  return true;
}

// ---------------------------------------------------------------------
// Step 2: Request Create Order
// (docs are inconsistent about the exact path between the API table and
//  the Node.js example -- both are supported here)
// ---------------------------------------------------------------------
function handleCreateOrder(req, res) {
  if (!requireKeys(res)) return;
  if (!checkAuth(req, res)) return;
  if (!checkSignature(req, res)) return;

  const biz = req.body.biz_content || {};
  const required = ["appid", "merch_code", "merch_order_id", "total_amount", "timeout_express"];
  for (const f of required) {
    if (!biz[f]) {
      return res.status(400).json({ result: "FAIL", code: "INVALID_REQUEST", message: `missing biz_content.${f}` });
    }
  }

  const prepay_id = crypto.randomBytes(20).toString("hex");
  const receiveCode = `TELEBIRR$BUYGOODS$${biz.merch_code}$${Number(biz.total_amount).toFixed(2)}$${prepay_id}$${biz.timeout_express}`;

  orders.set(biz.merch_order_id, {
    ...biz,
    prepay_id,
    receiveCode,
    status: "WAIT_PAY",
  });
  prepayIndex.set(prepay_id, biz.merch_order_id);

  const responseObj = {
    result: "SUCCESS",
    code: "0",
    msg: "success",
    nonce_str: crypto.randomBytes(16).toString("hex"),
    sign_type: "SHA256WithRSA",
    biz_content: {
      merch_order_id: biz.merch_order_id,
      prepay_id,
      receiveCode,
    },
  };
  responseObj.sign = signParams(responseObj, platformPrivateKey);

  res.json(responseObj);
}
app.post("/payment/v1/inapp/createOrder", handleCreateOrder);
app.post("/payment/v1/merchant/inapp/createOrder", handleCreateOrder);

// ---------------------------------------------------------------------
// Step 5: Query Order
// ---------------------------------------------------------------------
app.post("/payment/v1/merchant/queryOrder", (req, res) => {
  if (!requireKeys(res)) return;
  if (!checkAuth(req, res)) return;
  if (!checkSignature(req, res)) return;

  const biz = req.body.biz_content || {};
  const order = orders.get(biz.merch_order_id);
  if (!order) {
    return res.status(404).json({ status: 404, code: "INVALID_REQUEST", message: "order not found" });
  }

  const responseObj = {
    result: "SUCCESS",
    code: "0",
    msg: "success",
    nonce_str: crypto.randomBytes(16).toString("hex"),
    sign_type: "SHA256WithRSA",
    biz_content: {
      merch_order_id: order.merch_order_id,
      order_status: order.status,
      trade_status: order.status,
      payment_order_id: order.payment_order_id || "",
      trans_time: order.trans_time || "",
      trans_currency: "ETB",
      total_amount: order.total_amount,
    },
  };
  responseObj.sign = signParams(responseObj, platformPrivateKey);
  res.json(responseObj);
});

// ---------------------------------------------------------------------
// TEST-ONLY: simulate a user completing payment in the SuperApp.
// Marks the order Completed/PAY_SUCCESS and fires the notify callback at
// the merchant's notify_url, matching the A7 payload schema.
// ---------------------------------------------------------------------
async function simulatePay(order, outcome) {
  order.status = outcome === "Completed" ? "PAY_SUCCESS" : "PAY_FAILED";
  order.payment_order_id = "00801104" + crypto.randomBytes(8).toString("hex").toUpperCase();
  order.trans_time = new Date().toISOString();

  const notifyPayload = {
    notify_url: order.notify_url,
    appid: order.appid,
    notify_time: String(Date.now()),
    merch_code: order.merch_code,
    merch_order_id: order.merch_order_id,
    payment_order_id: order.payment_order_id,
    total_amount: order.total_amount,
    trans_id: crypto.randomBytes(8).toString("hex").toUpperCase(),
    trans_currency: "ETB",
    trade_status: outcome === "Completed" ? "Completed" : "Failure",
    trans_end_time: String(Date.now()),
    sign_type: "SHA256WithRSA",
  };
  notifyPayload.sign = signParams(notifyPayload, platformPrivateKey);

  let notifyResult = null;
  let notifyError = null;
  try {
    const resp = await axios.post(order.notify_url, notifyPayload, {
      headers: { "Content-Type": "application/json" },
      timeout: 5000,
    });
    notifyResult = resp.data;
  } catch (err) {
    notifyError = err.message;
  }

  return {
    simulated: true,
    order_status: order.status,
    notify_sent_to: order.notify_url,
    notify_payload: notifyPayload,
    notify_result: notifyResult,
    notify_error: notifyError,
  };
}

// Simulate-by-merchant-order-id (used by the web test client, which already
// knows the merch_order_id from create-order's response).
app.post("/simulate-pay/:merchOrderId", async (req, res) => {
  if (!requireKeys(res)) return;
  const order = orders.get(req.params.merchOrderId);
  if (!order) {
    return res.status(404).json({ error: "unknown merch_order_id; call create-order first" });
  }
  const outcome = (req.body && req.body.outcome) || "Completed"; // Completed | Failure
  res.json(await simulatePay(order, outcome));
});

// Simulate-by-prepay-id (used by the Android mock SDK, which only has the
// receiveCode -- and therefore only the prepay_id -- the same way the real
// PaymentManager.pay() only ever sees the receiveCode on the device).
app.post("/simulate-pay-by-prepay/:prepayId", async (req, res) => {
  if (!requireKeys(res)) return;
  const merchOrderId = prepayIndex.get(req.params.prepayId);
  const order = merchOrderId && orders.get(merchOrderId);
  if (!order) {
    return res.status(404).json({ error: "unknown prepay_id; call create-order first" });
  }
  const outcome = (req.body && req.body.outcome) || "Completed";
  res.json(await simulatePay(order, outcome));
});

app.get("/health", (req, res) => res.json({ ok: true, orders: orders.size }));

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Mock Telebirr gateway listening on http://localhost:${PORT}`);
    if (!platformPrivateKey || !merchantPublicKey) {
      console.warn("WARNING: keys not found. Run `npm run generate-keys` first.");
    }
  });
}

module.exports = { app };
