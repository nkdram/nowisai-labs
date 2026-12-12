import test from "node:test";
import assert from "node:assert/strict";
import { mergeIntervals, totalCovered, gaps } from "./intervals.mjs";

test("merge", () => {
  assert.deepEqual(mergeIntervals([[5, 8], [1, 3], [2, 4]]), [[1, 4], [5, 8]]);
  assert.deepEqual(mergeIntervals([[1, 2], [2, 3]]), [[1, 3]]);
  assert.deepEqual(mergeIntervals([[1, 10], [2, 3]]), [[1, 10]]);
  assert.deepEqual(mergeIntervals([[1, 10], [2, 3], [4, 5], [9, 12]]), [[1, 12]]);
  assert.deepEqual(mergeIntervals([]), []);
  assert.deepEqual(mergeIntervals([[3, 3]]), [[3, 3]]);
  assert.deepEqual(mergeIntervals([[10, 12], [1, 2]]), [[1, 2], [10, 12]]);
});
test("merge does not mutate", () => {
  const input = [[5, 8], [1, 3], [2, 4]];
  const copy = JSON.parse(JSON.stringify(input));
  mergeIntervals(input);
  assert.deepEqual(input, copy);
  const frozen = Object.freeze([Object.freeze([1, 3]), Object.freeze([2, 5])]);
  assert.doesNotThrow(() => mergeIntervals(frozen));
});
test("bad interval", () => {
  assert.throws(() => mergeIntervals([[5, 1]]), RangeError);
});
test("total", () => {
  assert.equal(totalCovered([[1, 3], [2, 6], [8, 9]]), 6);
  assert.equal(totalCovered([[1, 2], [2, 3]]), 2);
  assert.equal(totalCovered([]), 0);
  assert.equal(totalCovered([[0, 100], [10, 20], [30, 40]]), 100);
});
test("gaps", () => {
  assert.deepEqual(gaps([[2, 4], [6, 8]], 0, 10), [[0, 2], [4, 6], [8, 10]]);
  assert.deepEqual(gaps([[0, 4], [4, 10]], 0, 10), []);
  assert.deepEqual(gaps([], 0, 5), [[0, 5]]);
  assert.deepEqual(gaps([[-5, 3], [8, 20]], 0, 10), [[3, 8]]);
  assert.deepEqual(gaps([[1, 2]], 3, 6), [[3, 6]]);
});
