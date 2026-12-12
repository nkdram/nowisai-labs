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
});
test("capacity", () => {
  assert.throws(() => new LRUCache(0), RangeError);
});
