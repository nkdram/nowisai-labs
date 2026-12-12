// Part 1: send the whole mix at the site with no defences, then ask the log who was knocking and what each cost.
import { writeFileSync } from "node:fs";
import { runScenario } from "../sim/scenario.mjs";
import { costByTruth, classify, confusion } from "../lib/analyse.mjs";

const price = JSON.parse(process.env.PRICE || '{"in":0.4,"out":1.6}');
const { rows, summary } = await runScenario({ label: "part1-baseline", layers: [], env: { PRICE: JSON.stringify(price), DAILY_USD: "1000" } });
const cost = costByTruth(rows);
const verdicts = classify(rows);
const conf = confusion(verdicts);
const byVerdict = {};
for (const v of verdicts) (byVerdict[v.truth] ??= {})[v.verdict] = (byVerdict[v.truth][v.verdict] ?? 0) + 1;
const res = { date: new Date().toISOString(), price, seconds: summary.seconds, harms: { takeovers: summary.stats.takeovers, fakeAccounts: summary.stats.fakeAccounts, spamPublished: summary.stats.spamPublished, modelUsd: +summary.stats.usd.toFixed(4), modelCalls: summary.stats.askCalls }, cost, confusion: conf, verdictsByTruth: byVerdict, humans: summary.humans.map(({ ms, ...h }) => h), agents: summary.agents };
writeFileSync(new URL("../results/part1.json", import.meta.url), JSON.stringify(res, null, 1));
console.log(JSON.stringify({ harms: res.harms, cost, conf: { peers: conf.peers, requests: conf.requests, missed: conf.missedByTruth, flaggedHumans: conf.flaggedHumans.length }, byVerdict }, null, 1));
