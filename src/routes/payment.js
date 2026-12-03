/**
 * These are the backend-for-frontend endpoints the MOBILE APP calls.
 * They mirror the shape used in the docs' own frontend example (A6,
 * section 3.1 `createOrder()`): the app never talks to Telebirr directly
 * or holds the fabric token/app secret — it only ever talks to this
 * backend, which then talks to Telebirr (or the mock gateway) on its
 * behalf.
 */
const express = require("express");
const { createOrder } = require("../services/createOrderService");
const { queryOrder } = require("../services/queryOrderService");
const orderStore = require("../store/orderStore");

const router = express.Router();

/**
 * Builds a JSON-safe error body. For an HTTP error from Telebirr, axios attaches the whole
 * response object to `err.response` — it is circular (response.request.res.req …), so passing
 * it to res.json() throws and crashes the process. Send only its status and body instead.
 * Errors raised by our own services put the plain Telebirr response body on `err.response`.
 */
function errorBody(err) {
  const r = err.response;
  const isAxiosResponse = r && typeof r === "object" && "status" in r && "config" in r;
  return {
    error: err.message,
    details: isAxiosResponse ? { httpStatus: r.status, body: r.data } : r || null,
  };
}

// POST /api/create-order  { title, amount }
// -> { merch_order_id, prepay_id, receiveCode }
router.post("/create-order", async (req, res) => {
  try {
    const { title, amount, tradeType } = req.body || {};
    const result = await createOrder({ title, amount, tradeType });
    res.json(result);
  } catch (err) {
    res.status(502).json(errorBody(err));
  }
});

// GET /api/query-order/:merchOrderId
router.get("/query-order/:merchOrderId", async (req, res) => {
  try {
    const result = await queryOrder({ merchOrderId: req.params.merchOrderId });
    res.json(result);
  } catch (err) {
    res.status(502).json(errorBody(err));
  }
});

// GET /api/orders  (debugging helper, not part of the real Telebirr API)
router.get("/orders", (req, res) => {
  res.json(orderStore.all());
});

module.exports = router;
