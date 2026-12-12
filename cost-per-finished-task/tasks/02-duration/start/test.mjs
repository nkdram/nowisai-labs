import test from "node:test";
import assert from "node:assert/strict";
import { parseDuration } from "./duration.mjs";

test("units", () => {
  assert.equal(parseDuration("1h 30m"), 5400000);
  assert.equal(parseDuration("250ms"), 250);
  assert.equal(parseDuration("1w"), 604800000);
});
test("invalid", () => {
  assert.throws(() => parseDuration("90"), TypeError);
  assert.throws(() => parseDuration(""), TypeError);
});
