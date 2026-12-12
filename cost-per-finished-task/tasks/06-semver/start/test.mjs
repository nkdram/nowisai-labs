import test from "node:test";
import assert from "node:assert/strict";
import { compare, sortVersions, maxSatisfying } from "./semver.mjs";

test("compare", () => {
  assert.equal(compare("1.2.3", "1.10.0"), -1);
  assert.equal(compare("1.0.0-alpha", "1.0.0"), -1);
  assert.equal(compare("2.0.0", "2.0.0"), 0);
});
test("sort", () => {
  assert.deepEqual(sortVersions(["1.10.0", "1.2.0", "1.2.0-rc.1"]), ["1.2.0-rc.1", "1.2.0", "1.10.0"]);
});
test("caret", () => {
  assert.equal(maxSatisfying(["1.2.3", "1.9.0", "2.0.0"], "^1.2.3"), "1.9.0");
});
