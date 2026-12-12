// Part 2: add the cheap layers one at a time, same traffic each run, and count what each layer stops and what it costs readers.
import { writeFileSync } from "node:fs";
import { runScenario } from "../sim/scenario.mjs";
import { costByTruth } from "../lib/analyse.mjs";

const STEPS = [
  ["0-none", []],
  ["1-rules", ["rules"]],
  ["2-rate", ["rules", "rate"]],
  ["3-trap", ["rules", "rate", "trap"]],
  ["4-forms", ["rules", "rate", "trap", "form"]],
  ["5-content", ["rules", "rate", "trap", "form", "login", "signup", "comment"]],
  ["6-pow", ["rules", "rate", "trap", "form", "login", "signup", "comment", "pow"]],
];
const only = process.argv[2];
const env = { AI_POLICY: "ExampleTrainingBot", POW_BITS: "16", DAILY_USD: "1000" };
const actors = ["human", "polite", "scraper", "agent", "stuffer", "stuffer-patient", "signup", "comment", "ai", "flood"];
const results = [];
for (const [label, layers] of STEPS) {
  if (only && label !== only) continue;
  const { rows, summary } = await runScenario({ label: `part2-${label}`, layers, env, actors });
  const cost = costByTruth(rows);
  const h = summary.humans;
  const r = {
    label, layers,
    blockedShare: Object.fromEntries(Object.entries(cost).map(([k, x]) => [k, +(x.blocked / x.requests).toFixed(3)])),
    served: Object.fromEntries(Object.entries(cost).map(([k, x]) => [k, x.requests - x.blocked])),
    harms: { takeovers: summary.stats.takeovers, fakeAccounts: summary.stats.fakeAccounts, spamPublished: summary.stats.spamPublished, held: summary.stats.held, modelUsd: +summary.stats.usd.toFixed(4), modelCalls: summary.stats.askCalls },
    humans: { n: h.length, allTasksOk: h.filter((x) => x.ok === x.tasks).length, failed: h.filter((x) => x.ok < x.tasks).map((x) => ({ i: x.i, js: x.js, shared: x.shared, ok: x.ok, tasks: x.tasks })), powMsMedian: h.map((x) => x.powMs).sort((a, b) => a - b)[Math.floor(h.length / 2)] },
    agents: summary.agents,
  };
  results.push(r);
  console.log(JSON.stringify({ label, harms: r.harms, humansOk: `${r.humans.allTasksOk}/${r.humans.n}`, failed: r.humans.failed, blocked: r.blockedShare }));
}
if (!only) writeFileSync(new URL("../results/part2-layers.json", import.meta.url), JSON.stringify({ date: new Date().toISOString(), env, results }, null, 1));
