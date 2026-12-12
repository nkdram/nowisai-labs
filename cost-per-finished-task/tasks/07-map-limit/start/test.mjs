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
test("rejects on the first error", async () => {
  await assert.rejects(mapLimit([1, 2, 3], 2, async (x) => { if (x === 2) throw new Error("boom"); return x; }), /boom/);
});
