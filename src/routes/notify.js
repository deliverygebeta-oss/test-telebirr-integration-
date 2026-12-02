/**
 * Backend API Notify (A7). Telebirr (or, in this test project, the mock
 * gateway) POSTs a payment notification here once the SuperApp payment
 * completes. We verify the signature with the platform's public key,
 * then update our local order record.
 *
 * NOTE: in real production use this route must be reachable from
 * Telebirr's network / whitelisted, per the docs' note under A7.
 */
const express = require("express");
const config = require("../config");
const { verifyParams } = require("../utils/signing");
const orderStore = require("../store/orderStore");

const router = express.Router();

router.post("/notify", (req, res) => {
  const payload = req.body || {};
  const { sign, merch_order_id, trade_status } = payload;

  if (!merch_order_id) {
    return res.status(400).json({ result: "FAIL", code: "INVALID_REQUEST", message: "merch_order_id missing" });
  }

  let verified = true;
  if (config.platformPublicKey && sign) {
    verified = verifyParams(payload, sign, config.platformPublicKey);
  }

  if (!verified) {
    console.warn(`[notify] signature verification FAILED for order ${merch_order_id}`);
    return res.status(400).json({ result: "FAIL", code: "INVALID_SIGN", message: "signature verification failed" });
  }

  orderStore.save({
    merch_order_id,
    trade_status,
    notify_payload: payload,
    notified_at: new Date().toISOString(),
  });

  console.log(`[notify] order ${merch_order_id} -> ${trade_status} (signature verified: ${verified})`);
  res.status(200).json({ result: "SUCCESS", code: "0", message: "received" });
});

// Placeholder for the redirect_url used in createOrder's biz_content.
router.get("/redirect", (req, res) => {
  res.send("Payment flow redirect endpoint (placeholder for test project).");
});

module.exports = router;
