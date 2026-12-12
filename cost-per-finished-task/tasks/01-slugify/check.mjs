import test from "node:test";
import assert from "node:assert/strict";
import { slugify } from "./slugify.mjs";

test("basic", () => {
  assert.equal(slugify("Hello, World!"), "hello-world");
  assert.equal(slugify("  Crème Brûlée  "), "creme-brulee");
  assert.equal(slugify("a---b___c"), "a-b-c");
  assert.equal(slugify("Ünïcödé Ñandú"), "unicode-nandu");
  assert.equal(slugify("v2.0 Release #5"), "v2-0-release-5");
});
test("empty", () => {
  assert.equal(slugify(""), "");
  assert.equal(slugify("!!! ???"), "");
});
test("maxLength", () => {
  assert.equal(slugify("one two three", { maxLength: 8 }), "one-two");
  assert.equal(slugify("one two three", { maxLength: 7 }), "one-two");
  assert.equal(slugify("one two three", { maxLength: 4 }), "one");
  assert.equal(slugify("abcdef", { maxLength: 3 }), "abc");
  assert.equal(slugify("abc", { maxLength: 10 }), "abc");
});
test("bad input", () => {
  assert.throws(() => slugify(42), TypeError);
  assert.throws(() => slugify(null), TypeError);
  assert.throws(() => slugify(undefined), TypeError);
});
