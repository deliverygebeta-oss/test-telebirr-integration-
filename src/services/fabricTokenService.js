/**
 * Step 1 — Apply Fabric Token.
 * POST {baseUrl}/payment/v1/token
 * Header: X-APP-Key
 * Body:   { appSecret }
 * Not signed, per the docs (A4).
 */
const axios = require("axios");
const config = require("../config");

let cached = null; // { token, expirationDate }

function parseDocTimestamp(s) {
  // format yyyyMMddHHmmss
  const y = s.slice(0, 4), mo = s.slice(4, 6), d = s.slice(6, 8);
  const h = s.slice(8, 10), mi = s.slice(10, 12), se = s.slice(12, 14);
  return new Date(`${y}-${mo}-${d}T${h}:${mi}:${se}`);
}

async function applyFabricToken({ forceRefresh = false } = {}) {
  if (!forceRefresh && cached && cached.expiresAt > Date.now()) {
    return cached.raw;
  }

  const { data } = await axios.post(
    `${config.baseUrl}/payment/v1/token`,
    { appSecret: config.appSecret },
    { headers: { "Content-Type": "application/json", "X-APP-Key": config.fabricAppId } }
  );

  const expiresAt = data.expirationDate ? parseDocTimestamp(data.expirationDate).getTime() : Date.now() + 60_000;
  cached = { raw: data, expiresAt };
  return data;
}

module.exports = { applyFabricToken };
