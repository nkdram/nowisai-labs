import test from "node:test";
import assert from "node:assert/strict";
import { render } from "./template.mjs";

test("escape and raw", () => {
  assert.equal(render("Hi {{ name }}!", { name: "Ann" }), "Hi Ann!");
  assert.equal(render("{{x}} {{{x}}}", { x: "<b>" }), "&lt;b&gt; <b>");
  assert.equal(render("{{x}}", { x: `& < > " '` }), "&amp; &lt; &gt; &quot; &#39;");
  assert.equal(render("{{{ x }}}", { x: "a&b" }), "a&b");
});
test("paths", () => {
  assert.equal(render("{{items.1.t}}", { items: [{ t: "a" }, { t: "b" }] }), "b");
  assert.equal(render("[{{nope.deep}}]", {}), "[]");
  assert.equal(render("{{user.name}}", { user: { name: "Zed" } }), "Zed");
  assert.equal(render("{{a.b.c}}", { a: null }), "");
});
test("falsy", () => {
  assert.equal(render("{{a}}|{{b}}|{{c}}|{{d}}", { a: 0, b: false, c: null }), "0|false||");
  assert.equal(render("{{n}}", { n: 4.5 }), "4.5");
});
test("plain text", () => {
  assert.equal(render("a { b } c", {}), "a { b } c");
  assert.equal(render("", {}), "");
  assert.equal(render("{{a}}{{b}}", { a: 1, b: 2 }), "12");
});
test("escaped opening braces", () => {
  assert.equal(render("\\{{name}} and {{name}}", { name: "X" }), "{{name}} and X");
  assert.equal(render("a \\{{ b }} c", { b: 1 }), "a {{ b }} c");
});
test("unclosed tag", () => {
  assert.equal(render("Hello {{name", { name: "X" }), "Hello {{name");
  assert.equal(render("{{a}} then {{", { a: 1 }), "1 then {{");
});
test("no prototype access", () => {
  assert.equal(render("[{{constructor.name}}]", {}), "[]");
  assert.equal(render("[{{__proto__}}]", {}), "[]");
  assert.equal(render("[{{toString}}]", {}), "[]");
});
