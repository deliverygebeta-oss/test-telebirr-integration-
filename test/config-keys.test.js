const test = require("node:test");
const assert = require("node:assert");
const crypto = require("node:crypto");

// Throwaway key pair generated for this test only.
const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const privatePem = privateKey.export({ type: "pkcs8", format: "pem" });
const publicPem = publicKey.export({ type: "spki", format: "pem" });
const body = (pem) => pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");

function loadConfigWith(env) {
  const keys = ["MERCHANT_PRIVATE_KEY", "PLATFORM_PUBLIC_KEY", "MERCHANT_PRIVATE_KEY_PATH"];
  const saved = Object.fromEntries(keys.map((k) => [k, process.env[k]]));
  for (const k of keys) delete process.env[k];
  Object.assign(process.env, env);
  delete require.cache[require.resolve("../src/config")];
  try {
    return require("../src/config");
  } finally {
    for (const k of keys) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  }
}

function assertCanSign(pem) {
  const sig = crypto.sign("sha256", Buffer.from("x"), { key: pem, padding: crypto.constants.RSA_PKCS1_PSS_PADDING });
  assert.ok(sig.length > 0);
}

test("private key from env var: raw base64 body (as Ethio Telecom issues it)", () => {
  const cfg = loadConfigWith({ MERCHANT_PRIVATE_KEY: body(privatePem) });
  assert.match(cfg.merchantPrivateKey, /^-----BEGIN PRIVATE KEY-----\n/);
  assertCanSign(cfg.merchantPrivateKey);
});

test("private key from env var: PEM with literal \\n sequences", () => {
  const cfg = loadConfigWith({ MERCHANT_PRIVATE_KEY: privatePem.replace(/\n/g, "\\n") });
  assertCanSign(cfg.merchantPrivateKey);
});

test("public key from env var is wrapped as a PUBLIC KEY and can verify", () => {
  const cfg = loadConfigWith({ PLATFORM_PUBLIC_KEY: body(publicPem) });
  assert.match(cfg.platformPublicKey, /^-----BEGIN PUBLIC KEY-----\n/);
  const sig = crypto.sign("sha256", Buffer.from("x"), { key: privatePem });
  assert.ok(crypto.verify("sha256", Buffer.from("x"), cfg.platformPublicKey, sig));
});

test("env var takes priority over the *_PATH file", () => {
  const cfg = loadConfigWith({
    MERCHANT_PRIVATE_KEY: body(privatePem),
    MERCHANT_PRIVATE_KEY_PATH: "./does-not-exist.pem",
  });
  assert.ok(cfg.merchantPrivateKey.includes("BEGIN PRIVATE KEY"));
});
