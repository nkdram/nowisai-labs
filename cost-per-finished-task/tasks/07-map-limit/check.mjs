import test from "node:test";
import assert from "node:assert/strict";
import { mapLimit } from "./maplimit.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test("keeps order and respects the limit", async () => {
  let running = 0, peak = 0;
  const out = await mapLimit([30, 5, 10, 1], 2, async (ms, i) => {
    running++; peak = Math.max(peak, running);
    await sleep(ms);
    running--;
    return i;
  });
  assert.deepEqual(out, [0, 1, 2, 3]);
  assert.equal(peak, 2);
});
test("starts calls as soon as a slot frees", async () => {
  const starts = [];
  const t0 = Date.now();
  await mapLimit([400, 30, 30, 30], 2, async (ms, i) => { starts[i] = Date.now() - t0; await sleep(ms); });
  assert.ok(starts[2] < 250, "third call should start when the second finishes, got " + starts[2]);
  assert.ok(starts[3] < 300, "fourth call too, got " + starts[3]);
});
test("limit larger than the list", async () => {
  assert.deepEqual(await mapLimit([1, 2], 10, async (x) => x * 2), [2, 4]);
  assert.deepEqual(await mapLimit([], 3, async (x) => x), []);
});
test("rejects on the first error and stops starting calls", async () => {
  const started = [];
  await assert.rejects(
    mapLimit([1, 2, 3, 4, 5, 6], 2, async (x) => { started.push(x); await sleep(5); if (x === 2) throw new Error("boom"); return x; }),
    /boom/,
  );
  await sleep(60);
  assert.ok(started.length <= 4, "started " + started.join(","));
  assert.ok(!started.includes(6));
});
test("passes the index", async () => {
  assert.deepEqual(await mapLimit(["a", "b"], 1, async (x, i) => x + i), ["a0", "b1"]);
});
test("bad limit", async () => {
  for (const bad of [0, -1, 1.5, NaN]) {
    let threw = null;
    let p;
    try { p = mapLimit([1], bad, async (x) => x); } catch (e) { threw = "sync"; }
    assert.equal(threw, null, "must not throw synchronously");
    await assert.rejects(p, RangeError);
  }
});
