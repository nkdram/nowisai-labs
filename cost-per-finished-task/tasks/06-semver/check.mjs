import test from "node:test";
import assert from "node:assert/strict";
import { compare, sortVersions, maxSatisfying } from "./semver.mjs";

test("compare", () => {
  assert.equal(compare("1.2.3", "1.10.0"), -1);
  assert.equal(compare("1.0.0-alpha", "1.0.0"), -1);
  assert.equal(compare("2.0.0", "2.0.0"), 0);
  assert.equal(compare("2.1.0", "2.0.9"), 1);
  assert.equal(compare("10.0.0", "9.9.9"), 1);
});
test("prerelease order", () => {
  const order = ["1.0.0-alpha", "1.0.0-alpha.1", "1.0.0-alpha.beta", "1.0.0-beta", "1.0.0-beta.2", "1.0.0-beta.11", "1.0.0-rc.1", "1.0.0"];
  for (let i = 0; i < order.length - 1; i++) {
    assert.equal(compare(order[i], order[i + 1]), -1, order[i] + " < " + order[i + 1]);
    assert.equal(compare(order[i + 1], order[i]), 1);
  }
  assert.equal(compare("1.0.0-1", "1.0.0-a"), -1);
});
test("invalid", () => {
  for (const bad of ["1.2", "a.b.c", "v1.2.3", "1.2.3.4", "", "1.2.x"]) assert.throws(() => compare(bad, "1.0.0"), TypeError, bad);
});
test("sort", () => {
  const input = ["1.10.0", "1.2.0", "1.2.0-rc.1", "0.9.0", "1.2.0-beta.2", "1.2.0-beta.10"];
  const copy = [...input];
  assert.deepEqual(sortVersions(input), ["0.9.0", "1.2.0-beta.2", "1.2.0-beta.10", "1.2.0-rc.1", "1.2.0", "1.10.0"]);
  assert.deepEqual(input, copy);
});
test("caret", () => {
  assert.equal(maxSatisfying(["1.2.3", "1.9.0", "2.0.0", "1.10.1"], "^1.2.3"), "1.10.1");
  assert.equal(maxSatisfying(["1.2.2", "1.0.0"], "^1.2.3"), null);
  assert.equal(maxSatisfying(["0.2.3", "0.2.9", "0.3.0"], "^0.2.3"), "0.2.9");
  assert.equal(maxSatisfying(["0.0.3", "0.0.4", "0.1.0"], "^0.0.3"), "0.0.3");
  assert.equal(maxSatisfying(["1.3.0-beta.1", "1.2.3"], "^1.2.3"), "1.2.3");
  assert.equal(maxSatisfying([], "^1.0.0"), null);
  assert.equal(maxSatisfying(["2.0.0"], "^1.0.0"), null);
  assert.throws(() => maxSatisfying(["1.0.0"], ">=1.0.0"), TypeError);
  assert.throws(() => maxSatisfying(["1.0.0"], "~1.0.0"), TypeError);
});
