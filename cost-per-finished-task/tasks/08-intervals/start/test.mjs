import test from "node:test";
import assert from "node:assert/strict";
import { mergeIntervals, totalCovered, gaps } from "./intervals.mjs";

test("merge", () => {
  assert.deepEqual(mergeIntervals([[5, 8], [1, 3], [2, 4]]), [[1, 4], [5, 8]]);
  assert.deepEqual(mergeIntervals([[1, 2], [2, 3]]), [[1, 3]]);
  assert.deepEqual(mergeIntervals([[1, 10], [2, 3]]), [[1, 10]]);
});
test("total", () => {
  assert.equal(totalCovered([[1, 3], [2, 6], [8, 9]]), 6);
});
test("gaps", () => {
  assert.deepEqual(gaps([[2, 4], [6, 8]], 0, 10), [[0, 2], [4, 6], [8, 10]]);
});
