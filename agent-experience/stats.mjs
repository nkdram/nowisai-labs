// Personalization latency from results/events.jsonl (view events), split by how the intent was found.
import { readFileSync } from "node:fs";

const ev = readFileSync("results/events.jsonl", "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((e) => e.event === "view" && e.variant === "B");
const groups = {
  "rule applied (keywords)": ev.filter((e) => e.rule && e.rule !== "any-intent" && e.ms < 3000),
  "hint, no confident intent (MiniLM ran)": ev.filter((e) => e.segment === "human-from-chat" && !e.intent && e.ms >= 1000),
  "no hint": ev.filter((e) => !e.intent && e.ms < 1000),
};
const pct = (xs, p) => xs[Math.min(xs.length - 1, Math.floor(xs.length * p))];
for (const [k, xs] of Object.entries(groups)) {
  const ms = xs.map((e) => e.ms).sort((a, b) => a - b);
  console.log(`${k}: n=${ms.length} p50=${pct(ms, 0.5)} ms p95=${pct(ms, 0.95)} ms min=${ms[0]} max=${ms.at(-1)}`);
}
