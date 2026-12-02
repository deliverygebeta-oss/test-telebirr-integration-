const fs = require("fs");
const path = require("path");
require("dotenv").config();

const MODE = process.env.MODE || "mock";

const BACKEND_PORT = Number(process.env.BACKEND_PORT || 4000);
const MOCK_TELEBIRR_PORT = Number(process.env.MOCK_TELEBIRR_PORT || 4100);

// In mock mode we always point at the local mock gateway, regardless of
// whatever BaseURL might be configured for sandbox/production, so nobody
// accidentally fires test traffic at a real endpoint.
const baseUrl =
  MODE === "mock"
    ? `http://localhost:${MOCK_TELEBIRR_PORT}`
    : process.env.TELEBIRR_BASE_URL;

function readKey(envVar, fallbackRelPath) {
  const p = process.env[envVar] || fallbackRelPath;
  const abs = path.isAbsolute(p) ? p : path.join(__dirname, "..", p);
  if (!fs.existsSync(abs)) return null;
  return fs.readFileSync(abs, "utf8");
}

module.exports = {
  MODE,
  BACKEND_PORT,
  MOCK_TELEBIRR_PORT,
  baseUrl,
  fabricAppId: process.env.FABRIC_APP_ID || "test-fabric-app-id",
  appSecret: process.env.APP_SECRET || "test-app-secret",
  merchantAppId: process.env.MERCHANT_APP_ID || "test-merchant-app-id",
  merchantCode: process.env.MERCHANT_CODE || "200001",
  notifyUrl: process.env.NOTIFY_URL || `http://localhost:${BACKEND_PORT}/api/notify`,
  redirectUrl: process.env.REDIRECT_URL || `http://localhost:${BACKEND_PORT}/api/redirect`,
  merchantPrivateKey: readKey("MERCHANT_PRIVATE_KEY_PATH", "./keys/merchant-private-key.pem"),
  merchantPublicKey: readKey("MERCHANT_PUBLIC_KEY_PATH", "./keys/merchant-public-key.pem"),
  platformPublicKey: readKey("PLATFORM_PUBLIC_KEY_PATH", "./keys/platform-public-key.pem"),
};
