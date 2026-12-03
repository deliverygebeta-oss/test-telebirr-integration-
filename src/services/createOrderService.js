/**
 * Step 2 — Request Create Order.
 * POST {baseUrl}/payment/v1/inapp/createOrder
 * Header: X-APP-Key, Authorization: <fabric token>
 * Body: signed envelope with biz_content per the docs (A5).
 *
 * Returns { merch_order_id, prepay_id, receiveCode } on success, where
 * receiveCode is the string the mobile app hands to the SDK's startPay().
 */
const axios = require("axios");
const config = require("../config");
const { signParams } = require("../utils/signing");
const { createTimeStamp, createNonceStr, createMerchantOrderId, sanitizeTitle } = require("../utils/tools");
const { applyFabricToken } = require("./fabricTokenService");
const orderStore = require("../store/orderStore");

async function createOrder({ title: rawTitle, amount, tradeType = config.tradeType, merchOrderId }) {
  if (!rawTitle || !amount) {
    throw new Error("title and amount are required");
  }
  // Telebirr rejects titles with characters like - + = / & ( ) : ; ! ? etc.
  const title = sanitizeTitle(rawTitle);
  if (!title) {
    throw new Error("title must contain letters or numbers (special characters are removed)");
  }

  const tokenInfo = await applyFabricToken();
  const fabricToken = tokenInfo.token;

  const merch_order_id = merchOrderId || createMerchantOrderId();

  const bizContent = {
    notify_url: config.notifyUrl,
    redirect_url: config.redirectUrl,
    appid: config.merchantAppId,
    merch_code: config.merchantCode,
    merch_order_id,
    trade_type: tradeType,
    title,
    total_amount: String(amount),
    trans_currency: "ETB",
    timeout_express: "120m",
    business_type: "BuyGoods",
  };

  const requestObject = {
    timestamp: createTimeStamp(),
    nonce_str: createNonceStr(),
    method: "payment.preorder",
    version: "1.0",
    biz_content: bizContent,
  };
  requestObject.sign = signParams(requestObject, config.merchantPrivateKey);
  requestObject.sign_type = "SHA256WithRSA";

  const { data } = await axios.post(
    `${config.baseUrl}/payment/v1/inapp/createOrder`,
    requestObject,
    {
      headers: {
        "Content-Type": "application/json",
        "X-APP-Key": config.fabricAppId,
        Authorization: fabricToken,
      },
    }
  );

  if (data.result !== "SUCCESS") {
    const err = new Error(data.msg || "createOrder failed");
    err.response = data;
    throw err;
  }

  orderStore.save({
    merch_order_id: data.biz_content.merch_order_id,
    prepay_id: data.biz_content.prepay_id,
    receiveCode: data.biz_content.receiveCode,
    title,
    total_amount: String(amount),
    trade_status: "WAIT_PAY",
    created_at: new Date().toISOString(),
  });

  return data.biz_content;
}

module.exports = { createOrder };
