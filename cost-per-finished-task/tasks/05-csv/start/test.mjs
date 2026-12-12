import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv, parseCsvObjects } from "./csv.mjs";

test("basic", () => {
  assert.deepEqual(parseCsv("a,b\n1,2\n"), [["a", "b"], ["1", "2"]]);
});
test("quotes", () => {
  assert.deepEqual(parseCsv('"x,y","he said ""hi"""'), [["x,y", 'he said "hi"']]);
});
test("objects", () => {
  assert.deepEqual(parseCsvObjects("n,v\nA,1\nB,2"), [{ n: "A", v: "1" }, { n: "B", v: "2" }]);
});
