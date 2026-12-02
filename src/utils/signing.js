/**
 * Implements the signing scheme described in the docs (Part A, "Interface
 * Signing"):
 *   - Signature algorithm: SHA256withRSA
 *   - Fill mode: PSS
 *   - Excluded from the signature: null/empty parameters, `sign`,
 *     `sign_type`, and the `biz_content` wrapper key itself (its inner
 *     fields ARE included, flattened into the same namespace).
 *   - rawRequest = parameters sorted in ascending ASCII order of their
 *     names, joined as key1=value1&key2=value2...
 *
 * Verified against the two worked examples in the docs (create order /
 * query order rawRequest strings) in test/signing.test.js.
 */
const crypto = require("crypto");

const EXCLUDED_KEYS = new Set(["sign", "sign_type", "biz_content"]);

/**
 * Flattens a request object the way the docs describe: top-level fields
 * plus biz_content's inner fields, merged into one namespace, excluding
 * sign/sign_type/biz_content itself and any null/empty values.
 */
function flattenForSigning(params) {
  const flat = {};
  for (const [key, value] of Object.entries(params)) {
    if (EXCLUDED_KEYS.has(key)) continue;
    if (value === null || value === undefined || value === "") continue;
    flat[key] = value;
  }
  if (params.biz_content && typeof params.biz_content === "object") {
    for (const [key, value] of Object.entries(params.biz_content)) {
      if (value === null || value === undefined || value === "") continue;
      flat[key] = value;
    }
  }
  return flat;
}

function buildRawRequest(params) {
  const flat = flattenForSigning(params);
  const sortedKeys = Object.keys(flat).sort(); // default sort = ascending UTF-16/ASCII code unit order
  return sortedKeys.map((k) => `${k}=${flat[k]}`).join("&");
}

/**
 * Signs params with SHA256withRSA / PSS padding, using the given PEM
 * private key. Returns a base64-encoded signature, matching the docs'
 * response examples (base64-looking `sign` fields).
 */
function signParams(params, privateKeyPem) {
  const rawRequest = buildRawRequest(params);
  const signature = crypto.sign("sha256", Buffer.from(rawRequest, "utf8"), {
    key: privateKeyPem,
    padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
    saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST,
  });
  return signature.toString("base64");
}

/**
 * Verifies a signature produced by signParams against the given PEM
 * public key. `params` should be the full payload INCLUDING the `sign`
 * field you are verifying (it is excluded automatically, same as signing).
 */
function verifyParams(params, signatureBase64, publicKeyPem) {
  const rawRequest = buildRawRequest(params);
  try {
    return crypto.verify(
      "sha256",
      Buffer.from(rawRequest, "utf8"),
      {
        key: publicKeyPem,
        padding: crypto.constants.RSA_PKCS1_PSS_PADDING,
        saltLength: crypto.constants.RSA_PSS_SALTLEN_DIGEST,
      },
      Buffer.from(signatureBase64, "base64")
    );
  } catch (err) {
    return false;
  }
}

module.exports = { buildRawRequest, signParams, verifyParams };
