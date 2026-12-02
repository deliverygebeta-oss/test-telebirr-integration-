/**
 * Step 5 — Query Order.
 * POST {baseUrl}/payment/v1/merchant/queryOrder
 * Used to check status when a notify callback was missed (A8).
 */
const axios = require("axios");
const config = require("../config");
const { signParams } = require("../utils/signing");
const { createTimeStamp, createNonceStr } = require("../utils/tools");
const { applyFabricToken } = require("./fabricTokenService");
const orderStore = require("../store/orderStore");

async function queryOrder({ merchOrderId }) {
  if (!merchOrderId) throw new Error("merchOrderId is required");

  const tokenInfo = await applyFabricToken();

  const bizContent = {
    appid: config.merchantAppId,
    merch_code: config.merchantCode,
    merch_order_id: merchOrderId,
  };

  const requestObject = {
    timestamp: createTimeStamp(),
    nonce_str: createNonceStr(),
    method: "payment.queryorder",
    version: "1.0",
    biz_content: bizContent,
  };
  requestObject.sign = signParams(requestObject, config.merchantPrivateKey);
  requestObject.sign_type = "SHA256WithRSA";

  const { data } = await axios.post(
    `${config.baseUrl}/payment/v1/merchant/queryOrder`,
    requestObject,
    {
      headers: {
        "Content-Type": "application/json",
        "X-APP-Key": config.fabricAppId,
        Authorization: tokenInfo.token,
      },
    }
  );

  if (data.result === "SUCCESS" && data.biz_content) {
    orderStore.save({
      merch_order_id: data.biz_content.merch_order_id,
      trade_status: data.biz_content.order_status || data.biz_content.trade_status,
      last_query_response: data.biz_content,
    });
  }

  return data;
}

module.exports = { queryOrder };
