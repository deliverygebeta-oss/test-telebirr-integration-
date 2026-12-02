/**
 * End-to-end integration test covering the full Telebirr InApp SDK flow
 * against the local mock gateway:
 *
 *   backend /api/create-order
 *     -> fabric token (mock)
 *     -> createOrder (mock, signed + verified)
 *     -> receiveCode returned to the "mobile app"
 *   mock /simulate-pay/:merchOrderId   (stands in for the SuperApp)
 *     -> fires signed notify callback to backend /api/notify
 *     -> backend verifies signature and updates order status
 *   backend /api/query-order/:merchOrderId
 *     -> confirms final status (also exercises the Step 5 query path)
 *
 * Run with: npm test   (from backend/)
 */
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

// --- configure env BEFORE requiring any app code ---------------------
process.env.MODE = "mock";
process.env.BACKEND_PORT = process.env.TEST_BACKEND_PORT || "4057";
process.env.MOCK_TELEBIRR_PORT = process.env.TEST_MOCK_PORT || "4157";
process.env.NOTIFY_URL = `http://localhost:${process.env.BACKEND_PORT}/api/notify`;
process.env.REDIRECT_URL = `http://localhost:${process.env.BACKEND_PORT}/api/redirect`;
process.env.MERCHANT_PRIVATE_KEY_PATH = "./keys/merchant-private-key.pem";
process.env.MERCHANT_PUBLIC_KEY_PATH = "./keys/merchant-public-key.pem";
process.env.PLATFORM_PUBLIC_KEY_PATH = "./keys/platform-public-key.pem";

const keysDir = path.join(__dirname, "..", "keys");
if (!fs.existsSync(path.join(keysDir, "merchant-private-key.pem"))) {
  require("../keys/generate-keys.js"); // generates both key pairs as a side effect
}

const axios = require("axios");
const config = require("../src/config");
const { app: mockApp } = require("../mock-telebirr/server");
const { createApp } = require("../src/server");

let mockServer, backendServer;

test.before(async () => {
  await new Promise((resolve) => {
    mockServer = mockApp.listen(config.MOCK_TELEBIRR_PORT, resolve);
  });
  await new Promise((resolve) => {
    backendServer = createApp().listen(config.BACKEND_PORT, resolve);
  });
});

test.after(async () => {
  await new Promise((resolve) => mockServer.close(resolve));
  await new Promise((resolve) => backendServer.close(resolve));
});

const backendUrl = () => `http://localhost:${config.BACKEND_PORT}`;
const mockUrl = () => `http://localhost:${config.MOCK_TELEBIRR_PORT}`;

test("health checks respond", async () => {
  const b = await axios.get(`${backendUrl()}/health`);
  assert.strictEqual(b.data.ok, true);
  const m = await axios.get(`${mockUrl()}/health`);
  assert.strictEqual(m.data.ok, true);
});

test("full create-order -> simulate-pay -> notify -> query-order flow", async () => {
  // 1. Mobile app asks the backend to create an order.
  const createRes = await axios.post(`${backendUrl()}/api/create-order`, {
    title: "Integration test item",
    amount: "12.50",
  });
  assert.strictEqual(createRes.status, 200);
  const { merch_order_id, prepay_id, receiveCode } = createRes.data;
  assert.ok(merch_order_id, "expected merch_order_id");
  assert.ok(prepay_id, "expected prepay_id");
  assert.match(receiveCode, /^TELEBIRR\$BUYGOODS\$/, "receiveCode should follow the documented format");

  // 2. Backend's own query-order should currently show WAIT_PAY.
  const preQuery = await axios.get(`${backendUrl()}/api/query-order/${merch_order_id}`);
  assert.strictEqual(preQuery.data.biz_content.order_status, "WAIT_PAY");

  // 3. Simulate the user completing payment in the SuperApp. This fires a
  //    signed notify callback from the mock gateway to our backend.
  const simRes = await axios.post(`${mockUrl()}/simulate-pay/${merch_order_id}`, {
    outcome: "Completed",
  });
  assert.strictEqual(simRes.data.order_status, "PAY_SUCCESS");
  assert.strictEqual(simRes.data.notify_result.result, "SUCCESS", "backend should have accepted + verified the notify");

  // 4. Querying again should now reflect the completed payment.
  const postQuery = await axios.get(`${backendUrl()}/api/query-order/${merch_order_id}`);
  assert.strictEqual(postQuery.data.biz_content.order_status, "PAY_SUCCESS");

  // 5. The backend's own order list (debug helper) should show the
  //    notify payload recorded against this order.
  const orders = await axios.get(`${backendUrl()}/api/orders`);
  const stored = orders.data.find((o) => o.merch_order_id === merch_order_id);
  assert.ok(stored, "order should be present in backend store");
  assert.strictEqual(stored.notify_payload.trade_status, "Completed");
});

test("tampered notify signature is rejected", async () => {
  const createRes = await axios.post(`${backendUrl()}/api/create-order`, {
    title: "Tamper test item",
    amount: "5.00",
  });
  const { merch_order_id } = createRes.data;

  // Hit the backend's notify endpoint directly with a bogus signature.
  const res = await axios.post(
    `${backendUrl()}/api/notify`,
    {
      merch_order_id,
      trade_status: "Completed",
      total_amount: "5.00",
      sign: "bm90LWEtcmVhbC1zaWduYXR1cmU=",
      sign_type: "SHA256WithRSA",
    },
    { validateStatus: () => true }
  );
  assert.strictEqual(res.status, 400);
  assert.strictEqual(res.data.code, "INVALID_SIGN");
});
