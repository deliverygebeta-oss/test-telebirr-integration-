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

/**
 * Turns a key supplied through an environment variable into a PEM string.
 * Accepts any of:
 *   - a full PEM (real newlines, or literal "\n" sequences as most hosting
 *     dashboards store them)
 *   - just the base64 body, as Ethio Telecom hands keys out (wrapped here
 *     with the given PEM label)
 */
function pemFromEnv(value, label) {
  const v = value.trim().replace(/\\n/g, "\n");
  if (v.includes("-----BEGIN")) return v.endsWith("\n") ? v : v + "\n";
  const body = v.replace(/\s+/g, "");
  return `-----BEGIN ${label}-----\n${body.match(/.{1,64}/g).join("\n")}\n-----END ${label}-----\n`;
}

// inlineEnvVar (e.g. MERCHANT_PRIVATE_KEY) wins over the *_PATH file, so a
// deployment without the gitignored key files can pass keys as env vars.
function readKey(envVar, fallbackRelPath, inlineEnvVar, pemLabel) {
  if (inlineEnvVar && process.env[inlineEnvVar]) {
    return pemFromEnv(process.env[inlineEnvVar], pemLabel);
  }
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
  // "Cross-App" = a third-party app calling the Telebirr SDK (what this project does).
  // "InApp" is for mini-apps inside the Telebirr SuperApp, and the production Telebirr app
  // rejects InApp orders from the SDK ("trade type is not filled in, or it is incorrect").
  tradeType: process.env.TRADE_TYPE || "Cross-App",
  notifyUrl: process.env.NOTIFY_URL || `http://localhost:${BACKEND_PORT}/api/notify`,
  redirectUrl: process.env.REDIRECT_URL || `http://localhost:${BACKEND_PORT}/api/redirect`,
  merchantPrivateKey: readKey("MERCHANT_PRIVATE_KEY_PATH", "./keys/merchant-private-key.pem", "MERCHANT_PRIVATE_KEY", "PRIVATE KEY"),
  merchantPublicKey: readKey("MERCHANT_PUBLIC_KEY_PATH", "./keys/merchant-public-key.pem", "MERCHANT_PUBLIC_KEY", "PUBLIC KEY"),
  platformPublicKey: readKey("PLATFORM_PUBLIC_KEY_PATH", "./keys/platform-public-key.pem", "PLATFORM_PUBLIC_KEY", "PUBLIC KEY"),
};
