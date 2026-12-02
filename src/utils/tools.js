const crypto = require("crypto");

function createTimeStamp() {
  return String(Math.floor(Date.now() / 1000));
}

function createNonceStr(len = 32) {
  return crypto.randomBytes(len).toString("hex").slice(0, len);
}

function createMerchantOrderId() {
  return String(Date.now());
}

module.exports = { createTimeStamp, createNonceStr, createMerchantOrderId };
