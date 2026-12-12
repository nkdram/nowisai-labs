const test = require("node:test");
const assert = require("node:assert");
const { formatMoney } = require("../src/format");

test("formats cents as money", () => {
  assert.strictEqual(formatMoney(1250), "12.50 EUR");
});
