import test from "node:test";
import assert from "node:assert/strict";
import { mean, median, percentile } from "./stats.mjs";

test("median", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([10, 2, 4, 8]), 6);
  assert.equal(median([100, 9, 80]), 80);
  assert.equal(median([5]), 5);
  assert.equal(median([-1, -5, 3, 7]), 1);
});
test("percentile", () => {
  assert.equal(percentile([15, 20, 35, 40, 50], 40), 20);
  assert.equal(percentile([15, 20, 35, 40, 50], 30), 20);
  assert.equal(percentile([15, 20, 35, 40, 50], 50), 35);
  assert.equal(percentile([1, 2, 3, 4], 100), 4);
  assert.equal(percentile([4, 3, 2, 1], 0), 1);
  assert.equal(percentile([100, 20, 3], 100), 100);
  assert.equal(percentile([1, 2, 3, 4], 25), 1);
  assert.equal(percentile([1, 2, 3, 4], 26), 2);
  assert.throws(() => percentile([1, 2], 101), RangeError);
  assert.throws(() => percentile([1, 2], -1), RangeError);
});
test("mean", () => {
  assert.equal(mean([1, 2, 3, 4]), 2.5);
  assert.equal(mean([7]), 7);
});
test("no mutation", () => {
  const xs = [10, 9, 100, 1];
  const copy = [...xs];
  median(xs); percentile(xs, 50); mean(xs);
  assert.deepEqual(xs, copy);
  Object.freeze(xs);
  assert.doesNotThrow(() => { median(xs); percentile(xs, 90); });
});
test("empty", () => {
  for (const f of [mean, median, (x) => percentile(x, 50)]) assert.throws(() => f([]), RangeError);
});
