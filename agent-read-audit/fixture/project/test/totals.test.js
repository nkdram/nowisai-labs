const test = require("node:test");
const assert = require("node:assert");
const { sumLineItems, applyDiscount } = require("../src/totals");

test("sums all line items", () => {
  const items = [
    { qty: 2, unitPrice: 500 },
    { qty: 1, unitPrice: 1250 },
    { qty: 3, unitPrice: 100 },
  ];
  assert.strictEqual(sumLineItems(items), 2550);
});

test("applies a percentage discount", () => {
  assert.strictEqual(applyDiscount(1000, 10), 900);
});
