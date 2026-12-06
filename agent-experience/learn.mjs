// Learn from outcomes and update traffic weights (Thompson sampling with Beta priors).
// Reads results/events.jsonl, prints conversion by segment x variant, writes results/weights.json.
// The server reads weights.json for every NEW visitor, so the landing page shifts towards what works.
import { readFileSync, writeFileSync } from "node:fs";

const events = readFileSync("results/events.jsonl", "utf8").trim().split("\n").map((l) => JSON.parse(l));
const cells = {};
for (const e of events) {
  if (e.segment === "agent" || !e.variant) continue;
  const k = `${e.segment}|${e.variant}`;
  cells[k] ??= { views: 0, cta: 0, ms: [] };
  if (e.event === "view") { cells[k].views++; if (e.ms) cells[k].ms.push(e.ms); }
  if (e.event === "cta") cells[k].cta++;
}

// Draw from Beta(a, b) via two Gamma draws (Marsaglia-Tsang), good enough for a demo.
function gamma(k) {
  if (k < 1) return gamma(k + 1) * Math.random() ** (1 / k);
  const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x, v;
    do { const u1 = Math.random(), u2 = Math.random(); x = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2); v = 1 + c * x; } while (v <= 0);
    v = v ** 3;
    const u = Math.random();
    if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}
const beta = (a, b) => { const x = gamma(a); return x / (x + gamma(b)); };

const weights = {};
const table = [];
for (const segment of new Set(Object.keys(cells).map((k) => k.split("|")[0]))) {
  const A = cells[`${segment}|A`] || { views: 0, cta: 0, ms: [] };
  const B = cells[`${segment}|B`] || { views: 0, cta: 0, ms: [] };
  let bWins = 0;
  const draws = 20000;
  for (let i = 0; i < draws; i++) if (beta(1 + B.cta, 1 + B.views - B.cta) > beta(1 + A.cta, 1 + A.views - A.cta)) bWins++;
  const pB = bWins / draws;
  // Keep at least 10% on each arm so the test never stops learning.
  weights[`hero-continuity:${segment}`] = Math.min(0.9, Math.max(0.1, pB));
  const med = (xs) => xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)] ?? null;
  table.push({ segment, A: `${A.cta}/${A.views}`, B: `${B.cta}/${B.views}`, pBbetter: pB.toFixed(2), nextWeightB: weights[`hero-continuity:${segment}`].toFixed(2), medianPersonaliseMsB: med(B.ms) });
}
console.table(table);
writeFileSync("results/weights.json", JSON.stringify(weights, null, 2));
writeFileSync("results/learn-latest.json", JSON.stringify(table, null, 2));
