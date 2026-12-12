import test from "node:test";
import assert from "node:assert/strict";
import { render } from "./template.mjs";

test("escape and raw", () => {
  assert.equal(render("Hi {{ name }}!", { name: "Ann" }), "Hi Ann!");
  assert.equal(render("{{x}} {{{x}}}", { x: "<b>" }), "&lt;b&gt; <b>");
});
test("paths", () => {
  assert.equal(render("{{items.1.t}}", { items: [{ t: "a" }, { t: "b" }] }), "b");
  assert.equal(render("[{{nope.deep}}]", {}), "[]");
});
test("falsy", () => {
  assert.equal(render("{{a}}|{{b}}|{{c}}", { a: 0, b: false, c: null }), "0|false|");
});
