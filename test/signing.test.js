const test = require("node:test");
const assert = require("node:assert");
const { buildRawRequest } = require("../src/utils/signing");

// These two examples are taken verbatim from the developer docs (Part A,
// section A2 "Interface Signing") to sanity-check that our rawRequest
// construction (flatten biz_content, drop sign/sign_type, sort ascending
// ASCII by key, join key=value&...) matches what the platform expects.

test("buildRawRequest matches the docs' create-order example", () => {
  const params = {
    biz_content: {
      appid: "1072905731584000",
      business_type: "BuyGoods",
      merch_code: "200001",
      merch_order_id: "201907161732001",
      notify_url: "http://test.payment.com/notify",
      redirect_url: "http://test.payment.com/redirect",
      timeout_express: "120m",
      title: "iphone1",
      total_amount: "12",
      trade_type: "Checkout",
      trans_currency: "ETB",
    },
    method: "payment.preorder",
    nonce_str: "fcab0d2949e64a69a212aa83eab6ee1d",
    sign: "SHOULD_BE_EXCLUDED",
    sign_type: "SHA256WithRSA",
    timestamp: "1535166225",
    version: "1.0",
  };

  const expected =
    "appid=1072905731584000&business_type=BuyGoods&merch_code=200001&merch_order_id=201907161732001" +
    "&method=payment.preorder&nonce_str=fcab0d2949e64a69a212aa83eab6ee1d&notify_url=http://test.payment.com/notify" +
    "&redirect_url=http://test.payment.com/redirect&timeout_express=120m&timestamp=1535166225&title=iphone1" +
    "&total_amount=12&trade_type=Checkout&trans_currency=ETB&version=1.0";

  assert.strictEqual(buildRawRequest(params), expected);
});

test("buildRawRequest matches the docs' query-order example", () => {
  const params = {
    biz_content: {
      appid: "1072905731584000",
      merch_code: "200001",
      merch_order_id: "201907161732001",
    },
    method: "payment.queryorder",
    nonce_str: "5K8264ILTKCH16CQ2502SI8ZNMTM67VS",
    sign: "SHOULD_BE_EXCLUDED",
    timestamp: "1535166225",
    version: "1.0",
  };

  const expected =
    "appid=1072905731584000&merch_code=200001&merch_order_id=201907161732001" +
    "&method=payment.queryorder&nonce_str=5K8264ILTKCH16CQ2502SI8ZNMTM67VS&timestamp=1535166225&version=1.0";

  assert.strictEqual(buildRawRequest(params), expected);
});

test("buildRawRequest drops null/empty values", () => {
  const params = { a: "1", b: "", c: null, d: "4" };
  assert.strictEqual(buildRawRequest(params), "a=1&d=4");
});
