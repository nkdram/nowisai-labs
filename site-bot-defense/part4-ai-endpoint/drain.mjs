// Part 4: the AI endpoint under a credit drain. Same traffic each run; the guards on /api/ask are added one by one.
import { writeFileSync } from "node:fs";
import { runScenario } from "../sim/scenario.mjs";

const price = JSON.parse(process.env.PRICE || '{"in":0.4,"out":1.6}'); // openai/gpt-4.1-mini on OpenRouter, results/prices.json
const STEPS = [
  ["A-none", [], {}],
  ["B-gate", ["ask-gate"], {}],
  ["C-caps-trust-xff", ["ask-gate", "ask-caps"], { TRUST_XFF: "1" }],
  ["D-caps-peer", ["ask-gate", "ask-caps"], {}],
  ["E-signed-history", ["ask-gate", "ask-caps", "ask-history"], {}],
  ["F-daily-cap", ["ask-gate", "ask-caps", "ask-history"], { DAILY_USD: "0.03" }], // set below one run's spend so the cap and both alarms fire
];
const results = [];
let port = 5350;
for (const [label, layers, extra] of STEPS) {
  const { rows, summary } = await runScenario({ label: `part4-${label}`, layers, env: { PRICE: JSON.stringify(price), DAILY_USD: "1000", ...extra }, actors: ["human", "agent", "ai", "ai-pool"], port: port++ });
  const ask = rows.filter((r) => r.p === "/api/ask");
  const by = {};
  for (const r of ask) { const x = (by[r.truth] ??= { asked: 0, model: 0, usd: 0, local: 0, notes: {} }); x.asked++; if (r.usd) { x.model++; x.usd += r.usd; } else { x.local++; const k = (r.note ?? r.block ?? "other").split(":").slice(0, 2).join(":"); x.notes[k] = (x.notes[k] ?? 0) + 1; } }
  for (const x of Object.values(by)) x.usd = +x.usd.toFixed(4);
  const res = { label, layers, env: extra, totalUsd: +summary.stats.usd.toFixed(4), modelCalls: summary.stats.askCalls, alarms: summary.stats.alarms, byTruth: by };
  results.push(res); console.log(JSON.stringify(res));
}
writeFileSync(new URL("../results/part4-drain.json", import.meta.url), JSON.stringify({ date: new Date().toISOString(), price, results }, null, 1));
