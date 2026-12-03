const test = require("node:test");
const assert = require("node:assert");
const { sanitizeTitle } = require("../src/utils/tools");

// The pattern Telebirr enforces on biz_content.title (from its 400 response).
const TELEBIRR_TITLE_RULE = /^[^~`!#$%^*()\-+=|/<>?;:"\[\]{}\\&]*$/;

test("sanitizeTitle replaces every character Telebirr forbids", () => {
  const forbidden = "~`!#$%^*()-+=|/<>?;:\"[]{}\\&".split("");
  for (const ch of forbidden) {
    const out = sanitizeTitle(`a${ch}b`);
    assert.strictEqual(out, "a b", `character ${JSON.stringify(ch)}`);
    assert.match(out, TELEBIRR_TITLE_RULE);
  }
});

test("sanitizeTitle fixes the title that Telebirr rejected", () => {
  assert.strictEqual(sanitizeTitle("Cross-App test"), "Cross App test");
});

test("sanitizeTitle leaves ordinary titles alone and tidies whitespace", () => {
  assert.strictEqual(sanitizeTitle("Android test order"), "Android test order");
  assert.strictEqual(sanitizeTitle("  Lunch,  order_1 @ cafe.  "), "Lunch, order_1 @ cafe.");
});

test("sanitizeTitle returns an empty string for titles made only of forbidden characters", () => {
  assert.strictEqual(sanitizeTitle("---"), "");
  assert.strictEqual(sanitizeTitle(null), "");
  assert.strictEqual(sanitizeTitle(undefined), "");
});
