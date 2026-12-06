// Summarizes an `opencode run --format json` event log: steps, tools, tokens, cost, timing.
import { readFileSync } from "node:fs";
const lines = readFileSync(process.argv[2], "utf8").split(/\r?\n/).filter((l) => l.startsWith("{"));
const ev = lines.map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
let steps = 0, cost = 0, tin = 0, tout = 0, treason = 0, cread = 0; const tools = [];
for (const e of ev) {
  if (e.type === "step_finish") { steps++; cost += e.part.cost || 0; const t = e.part.tokens || {}; tin += t.input || 0; tout += t.output || 0; treason += t.reasoning || 0; cread += t.cache?.read || 0; }
  if (e.type === "tool_use") tools.push(`${e.part.tool}:${e.part.state?.status}`);
}
const t0 = ev[0]?.timestamp, t1 = ev.at(-1)?.timestamp;
console.log(JSON.stringify({ events: ev.length, steps, tools, tokens: { input: tin, output: tout, reasoning: treason, cacheRead: cread }, costUSD: +cost.toFixed(6), firstToLastEventSec: ((t1 - t0) / 1000).toFixed(1) }, null, 1));
