#!/usr/bin/env node
/**
 * Generates two RSA-2048 key pairs for local integration testing:
 *   - merchant-private-key.pem / merchant-public-key.pem
 *       Used by the BACKEND (acting as the merchant/third-party system) to
 *       sign outgoing requests (applyFabricToken is unsigned per the docs,
 *       but createOrder / queryOrder requests are signed with this key).
 *       The merchant public key is what you would hand to Ethio Telecom
 *       during real registration; here the mock gateway uses it to verify
 *       requests "sent" to it.
 *   - platform-private-key.pem / platform-public-key.pem
 *       Used by the MOCK TELEBIRR GATEWAY (standing in for the real
 *       platform/SuperApp backend) to sign responses and notify callbacks.
 *       The backend uses the platform public key to verify those signatures.
 *
 * This mirrors the key-exchange described in the docs (Development
 * Preparation -> Exchange keys) but automates both sides locally so the
 * whole signing round-trip can be tested without any real credentials.
 *
 * Usage: node keys/generate-keys.js
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

function genPair(prefix) {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });
  fs.writeFileSync(path.join(__dirname, `${prefix}-private-key.pem`), privateKey);
  fs.writeFileSync(path.join(__dirname, `${prefix}-public-key.pem`), publicKey);
  console.log(`Wrote ${prefix}-private-key.pem and ${prefix}-public-key.pem`);
}

genPair("merchant");
genPair("platform");

console.log("\nDone. These are TEST-ONLY keys for the local mock gateway.");
console.log("Never use generated-for-testing keys against the real Telebirr sandbox or production.");
