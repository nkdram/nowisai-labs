import test from "node:test";
import assert from "node:assert/strict";
import { loadUser } from "./src/api.mjs";
import { greet, names } from "./src/service.mjs";
import { resetFlaky, calls } from "./src/db.mjs";

test("rename works", () => {
  assert.equal(loadUser(1).name, "Ada");
  assert.equal(greet(2), "Hello, Linus!");
  assert.deepEqual(names([1, 9]), ["Ada", null]);
});
test("retries", () => {
  resetFlaky();
  assert.equal(loadUser(3), null);
  resetFlaky();
  assert.equal(loadUser(3, { retries: 2 }).name, "Grace");
  assert.equal(calls.n, 3);
});
