import test from "node:test";
import assert from "node:assert/strict";
import { slugify } from "./slugify.mjs";

test("basic", () => {
  assert.equal(slugify("Hello, World!"), "hello-world");
  assert.equal(slugify("  Crème Brûlée  "), "creme-brulee");
});
test("maxLength", () => {
  assert.equal(slugify("one two three", { maxLength: 8 }), "one-two");
});
test("bad input", () => {
  assert.throws(() => slugify(42), TypeError);
});
