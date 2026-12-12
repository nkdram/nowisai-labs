import test from "node:test";
import assert from "node:assert/strict";
import { parseDuration } from "./duration.mjs";

test("valid", () => {
  assert.equal(parseDuration("1h 30m"), 5400000);
  assert.equal(parseDuration("1h30m"), 5400000);
  assert.equal(parseDuration("2d 3h"), 183600000);
  assert.equal(parseDuration("250ms"), 250);
  assert.equal(parseDuration("1w"), 604800000);
  assert.equal(parseDuration("1m 30s 1m"), 150000);
  assert.equal(parseDuration("1.5h"), 5400000);
  assert.equal(parseDuration("30s 2h"), 7230000);
  assert.equal(parseDuration("  45s  "), 45000);
  assert.equal(parseDuration("1s 500ms"), 1500);
  assert.equal(parseDuration("0s"), 0);
});
test("invalid", () => {
  for (const bad of ["", "   ", "90", "5 minutes", "1x", "h", "-5s", "1h -5m", "abc", "1 h 2"]) {
    assert.throws(() => parseDuration(bad), TypeError, JSON.stringify(bad));
  }
  assert.throws(() => parseDuration(90), TypeError);
  assert.throws(() => parseDuration(null), TypeError);
});
