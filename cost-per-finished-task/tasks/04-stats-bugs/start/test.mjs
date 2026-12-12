import test from "node:test";
import assert from "node:assert/strict";
import { mean, median, percentile } from "./stats.mjs";

test("median", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([10, 2, 4, 8]), 6);
});
test("percentile", () => {
  assert.equal(percentile([15, 20, 35, 40, 50], 40), 20);
  assert.equal(percentile([1, 2, 3, 4], 100), 4);
});
test("mean", () => {
  assert.equal(mean([1, 2, 3, 4]), 2.5);
});
