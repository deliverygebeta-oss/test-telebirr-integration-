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

// Telebirr rejects titles containing any of these (400 "title type mismatch"):
//   ~ ` ! # $ % ^ * ( ) - + = | / < > ? ; : " [ ] { } \ &
const TITLE_FORBIDDEN = /[~`!#$%^*()\-+=|/<>?;:"\[\]{}\\&]/g;

/** Replaces characters Telebirr forbids in `title` with spaces and tidies whitespace. */
function sanitizeTitle(title) {
  return String(title == null ? "" : title)
    .replace(TITLE_FORBIDDEN, " ")
    .replace(/\s+/g, " ")
    .trim();
}

module.exports = { createTimeStamp, createNonceStr, createMerchantOrderId, sanitizeTitle };
