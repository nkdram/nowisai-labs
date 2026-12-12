// LLM-as-judge with the SAME rubric and judge model as ../agent-memory/src/judge.mjs, so scores are comparable
// with the earlier series. Scores every results/run-*.json that has no results/scored-*.json yet (or --all).
// Writes results/scored-<name>.json, results/judged.json (cache) and results/summary.json.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { ledger } from './llm.mjs';
import { judgeOne } from './rubric.mjs';

const dir = new URL('../results/', import.meta.url);
const cacheFile = new URL('judged.json', dir);
const judged = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {};
const names = readdirSync(dir).filter((f) => /^run-.*\.json$/.test(f)).map((f) => f.slice(4, -5));
const pct = (xs) => Math.round((100 * xs.reduce((a, b) => a + b, 0)) / (2 * xs.length));
const summary = [];

for (const n of names) {
  const run = JSON.parse(readFileSync(new URL(`run-${n}.json`, dir), 'utf8'));
  const key = (r) => `${n}|${r.id}|${r.answer}`;
  const todo = run.rows.filter((r) => !judged[key(r)]);
  for (let i = 0; i < todo.length; i += 8) {
    await Promise.all(todo.slice(i, i + 8).map(async (r) => {
      judged[key(r)] = await judgeOne(r);
    }));
  }
  const rows = run.rows.map((r) => ({ ...r, score: judged[key(r)].score, why: judged[key(r)].why }));
  const byCat = {};
  for (const r of rows) (byCat[r.category] ??= []).push(r.score);
  summary.push({ approach: n, answerModel: run.answerModel, scale: run.scale, notes: run.notes, n: rows.length, quality: pct(rows.map((r) => r.score)),
    answerableQuality: pct(rows.filter((r) => r.category !== 'adversarial').map((r) => r.score)),
    byCategory: Object.fromEntries(Object.entries(byCat).map(([c, xs]) => [c, pct(xs)])), ...run.summary, ingest: run.ingest });
  writeFileSync(new URL(`scored-${n}.json`, dir), JSON.stringify(rows, null, 1));
}
writeFileSync(cacheFile, JSON.stringify(judged, null, 1));
writeFileSync(new URL('summary.json', dir), JSON.stringify(summary, null, 1));
console.table(summary.map((s) => ({ approach: s.approach, n: s.n, quality: s.quality, answerable: s.answerableQuality, ...s.byCategory, p50ms: Math.round(s.totalMsP50), p95ms: Math.round(s.totalMsP95), steps: +s.stepsAvg.toFixed(1), tokQ: Math.round(s.promptTokensAvg), usdPer1kQ: +(s.costPerQueryUsd * 1000).toFixed(3) })));
console.log(`judge spend this run: $${ledger.cost.toFixed(4)}`);
