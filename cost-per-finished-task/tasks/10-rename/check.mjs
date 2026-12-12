import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { loadUser } from "./src/api.mjs";
import * as api from "./src/api.mjs";
import { greet, names } from "./src/service.mjs";
import { resetFlaky, calls } from "./src/db.mjs";

function walk(d) {
  return readdirSync(d).flatMap((n) => {
    if (n === "node_modules") return [];
    const p = join(d, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

test("behaviour", () => {
  assert.equal(loadUser(1).name, "Ada");
  assert.equal(loadUser(99), null);
  assert.equal(greet(2), "Hello, Linus!");
  assert.equal(greet(77), "Hello, stranger!");
  assert.deepEqual(names([1, 9, 2]), ["Ada", null, "Linus"]);
});
test("retries", () => {
  resetFlaky();
  assert.equal(loadUser(3), null);
  resetFlaky();
  assert.equal(loadUser(3, { retries: 1 }), null);
  assert.equal(calls.n, 2);
  resetFlaky();
  assert.equal(loadUser(3, { retries: 2 }).name, "Grace");
  assert.equal(calls.n, 3);
  resetFlaky();
  assert.equal(loadUser(1, { retries: 5 }).name, "Ada");
  assert.equal(calls.n, 1);
});
test("old name is gone everywhere", () => {
  assert.equal(api.fetchUser, undefined);
  for (const f of walk(".")) {
    if (/check\.mjs$|__check\.mjs$/.test(f)) continue;
    assert.ok(!readFileSync(f, "utf8").includes("fetchUser"), f + " still mentions fetchUser");
  }
});
