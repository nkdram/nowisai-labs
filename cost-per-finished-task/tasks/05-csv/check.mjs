import test from "node:test";
import assert from "node:assert/strict";
import { parseCsv, parseCsvObjects } from "./csv.mjs";

test("basic", () => {
  assert.deepEqual(parseCsv("a,b\n1,2\n"), [["a", "b"], ["1", "2"]]);
  assert.deepEqual(parseCsv("a,b\r\n1,2\r\n"), [["a", "b"], ["1", "2"]]);
  assert.deepEqual(parseCsv("a,,b"), [["a", "", "b"]]);
  assert.deepEqual(parseCsv("a,b,"), [["a", "b", ""]]);
  assert.deepEqual(parseCsv(""), []);
  assert.deepEqual(parseCsv("x"), [["x"]]);
});
test("quotes", () => {
  assert.deepEqual(parseCsv('"x,y","he said ""hi"""'), [["x,y", 'he said "hi"']]);
  assert.deepEqual(parseCsv('"line1\nline2",z\n'), [["line1\nline2", "z"]]);
  assert.deepEqual(parseCsv('"a\r\nb",c\r\n'), [["a\r\nb", "c"]]);
  assert.deepEqual(parseCsv('""'), [[""]]);
  assert.deepEqual(parseCsv('a,"",b'), [["a", "", "b"]]);
});
test("final line break and blanks", () => {
  assert.deepEqual(parseCsv("a\n\n"), [["a"], [""]]);
  assert.deepEqual(parseCsv("a\nb"), [["a"], ["b"]]);
});
test("unclosed quote", () => {
  assert.throws(() => parseCsv('a,"oops'), SyntaxError);
});
test("objects", () => {
  assert.deepEqual(parseCsvObjects("n,v\nA,1\nB,2"), [{ n: "A", v: "1" }, { n: "B", v: "2" }]);
  assert.deepEqual(parseCsvObjects("n,v\nA\n"), [{ n: "A", v: "" }]);
  assert.deepEqual(parseCsvObjects("n,v\n\nA,1\n\nB,2\n"), [{ n: "A", v: "1" }, { n: "B", v: "2" }]);
  assert.throws(() => parseCsvObjects("n,v\nA,1,extra"), RangeError);
  assert.deepEqual(parseCsvObjects("n,v\n"), []);
  assert.deepEqual(parseCsvObjects(""), []);
});
