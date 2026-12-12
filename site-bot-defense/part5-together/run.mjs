// Part 5: the whole mix against the layered setup, next to no defences, with the log summary you would watch.
import { writeFileSync } from "node:fs";
import { runScenario } from "../sim/scenario.mjs";
import { costByTruth } from "../lib/analyse.mjs";

const price = JSON.parse(process.env.PRICE || '{"in":0.4,"out":1.6}');
const actors = ["human", "polite", "scraper", "agent", "stuffer", "stuffer-patient", "signup", "comment", "ai", "ai-pool", "flood"];
const SETUPS = [
  ["none", [], { DAILY_USD: "1000" }],
  ["layered", ["rules", "rate", "trap", "form", "login", "signup", "comment", "ask-gate", "ask-caps", "ask-history"], { AI_POLICY: "ExampleTrainingBot", DAILY_USD: "0.25" }],
  ["layered-pow-signin", ["rules", "rate", "trap", "form", "login", "signup", "comment", "ask-gate", "ask-caps", "ask-history", "pow"], { AI_POLICY: "ExampleTrainingBot", DAILY_USD: "0.25", POW_PATHS: "/login", POW_BITS: "16" }],
];
const out = { date: new Date().toISOString(), price, setups: [] };
let port = 5370;
for (const [label, layers, env] of SETUPS) {
  const { rows, summary } = await runScenario({ label: `part5-${label}`, layers, env: { PRICE: JSON.stringify(price), ...env }, actors, port: port++ });
  const cost = costByTruth(rows);
  const reasons = {};
  for (const r of rows) { const k = r.block ?? (r.note && !r.note.startsWith("trap") ? r.note.split(":").slice(0, 2).join(":") : null); if (k) reasons[k] = (reasons[k] ?? 0) + 1; }
  const h = summary.humans;
  const res = {
    label, layers, env,
    harms: { takeovers: summary.stats.takeovers, fakeAccounts: summary.stats.fakeAccounts, spamPublished: summary.stats.spamPublished, modelUsd: +summary.stats.usd.toFixed(4), modelCalls: summary.stats.askCalls, alarms: summary.stats.alarms },
    humans: { n: h.length, allTasksOk: h.filter((x) => x.ok === x.tasks).length, failed: h.filter((x) => x.ok < x.tasks).map(({ ms, ...x }) => x) },
    servedByTruth: Object.fromEntries(Object.entries(cost).map(([k, x]) => [k, { requests: x.requests, blocked: x.blocked, usd: x.usd }])),
    topReasons: Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 15),
  };
  out.setups.push(res); console.log(JSON.stringify(res));
}
writeFileSync(new URL("../results/part5.json", import.meta.url), JSON.stringify(out, null, 1));
