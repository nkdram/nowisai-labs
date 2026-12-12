import test from "node:test";
import assert from "node:assert/strict";
import { LRUCache } from "./lru.mjs";

test("evicts the least recently used", () => {
  const c = new LRUCache(2);
  c.set("a", 1).set("b", 2);
  c.get("a");
  c.set("c", 3);
  assert.deepEqual(c.keys(), ["a", "c"]);
  assert.equal(c.get("b"), undefined);
  assert.equal(c.size, 2);
});
test("capacity", () => {
  for (const bad of [0, -1, 1.5, NaN, "2"]) assert.throws(() => new LRUCache(bad), RangeError);
  assert.doesNotThrow(() => new LRUCache(1));
});
test("update refreshes and never evicts", () => {
  const ev = [];
  const c = new LRUCache(2, { onEvict: (k, v) => ev.push([k, v]) });
  c.set("a", 1); c.set("b", 2); c.set("a", 10);
  assert.deepEqual(ev, []);
  assert.deepEqual(c.keys(), ["b", "a"]);
  c.set("c", 3);
  assert.deepEqual(ev, [["b", 2]]);
  assert.equal(c.get("a"), 10);
});
test("peek and has do not refresh", () => {
  const c = new LRUCache(2);
  c.set("a", 1); c.set("b", 2);
  assert.equal(c.peek("a"), 1);
  assert.equal(c.has("a"), true);
  assert.deepEqual(c.keys(), ["a", "b"]);
  c.set("c", 3);
  assert.deepEqual(c.keys(), ["b", "c"]);
});
test("delete does not call onEvict", () => {
  const ev = [];
  const c = new LRUCache(3, { onEvict: (k) => ev.push(k) });
  c.set("a", 1); c.set("b", 2);
  assert.equal(c.delete("a"), true);
  assert.equal(c.delete("zzz"), false);
  assert.deepEqual(ev, []);
  assert.equal(c.size, 1);
});
test("undefined values", () => {
  const c = new LRUCache(2);
  c.set("u", undefined);
  assert.equal(c.has("u"), true);
  assert.equal(c.size, 1);
  assert.equal(c.get("nope"), undefined);
  assert.equal(c.has("nope"), false);
});
test("capacity one", () => {
  const ev = [];
  const c = new LRUCache(1, { onEvict: (k, v) => ev.push([k, v]) });
  c.set("a", 1); c.set("b", 2);
  assert.deepEqual(ev, [["a", 1]]);
  assert.deepEqual(c.keys(), ["b"]);
});
