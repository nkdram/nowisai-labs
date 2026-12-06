// LLM-as-judge with a fixed 0/1/2 rubric, run with a different model family than the answerer.
// Writes results/judged.json and results/summary.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { chat, parseJson, ledger } from './lib/openrouter.mjs';
export const JUDGE_MODEL = process.env.JUDGE_MODEL || 'openai/gpt-4.1-mini';
const RUBRIC = `You grade an answer about a chat history against a gold answer.
Score 2 = correct: same meaning as the gold (dates may be phrased differently but must point to the same day/week/month/year; lists must contain the main items).
Score 1 = partly correct: some of the gold, or right but vague, or extra wrong items alongside right ones.
Score 0 = wrong, or "I don't know" when the gold has an answer.
If the gold says NOT ANSWERABLE: score 2 if the answer says it does not know or that the premise is wrong; score 0 if it gives the trap answer or any confident claim.
Return JSON {"score":0|1|2,"why":"<10 words"}.`;
const names = ['full-context', 'vector', 'hybrid-rerank', 'graph', 'file-index', 'mem0', 'mem0-semantic-only'];
const judged = existsSync(new URL('../results/judged.json', import.meta.url)) ? JSON.parse(readFileSync(new URL('../results/judged.json', import.meta.url), 'utf8')) : {};
const summary = [];
for (const n of names) {
  const f = new URL(`../results/run-${n}.json`, import.meta.url);
  if (!existsSync(f)) continue;
  const run = JSON.parse(readFileSync(f, 'utf8'));
  const key = (r) => `${n}|${r.id}|${r.answer}`;
  const todo = run.rows.filter((r) => !judged[key(r)]);
  for (let i = 0; i < todo.length; i += 8) {
    await Promise.all(todo.slice(i, i + 8).map(async (r) => {
      const res = await chat(JUDGE_MODEL, [{ role: 'system', content: RUBRIC }, { role: 'user', content: `QUESTION: ${r.question}\nGOLD: ${r.gold}\nANSWER: ${r.answer}` }], { json: true, maxTokens: 60 });
      try { judged[key(r)] = parseJson(res.text); } catch { judged[key(r)] = { score: 0, why: 'unparsable judge output' }; }
    }));
  }
  const rows = run.rows.map((r) => ({ ...r, score: judged[key(r)].score, why: judged[key(r)].why }));
  const byCat = {};
  for (const r of rows) { (byCat[r.category] ??= []).push(r.score); }
  const pct = (xs) => Math.round((100 * xs.reduce((a, b) => a + b, 0)) / (2 * xs.length));
  const answerable = rows.filter((r) => r.category !== 'adversarial');
  summary.push({ approach: n, label: run.label, quality: pct(rows.map((r) => r.score)), answerableQuality: pct(answerable.map((r) => r.score)),
    byCategory: Object.fromEntries(Object.entries(byCat).map(([c, xs]) => [c, pct(xs)])), ...run.summary,
    ingestSec: run.ingest.ms / 1000, ingestCostUsd: run.ingest.costUsd, ingestCalls: run.ingest.usage?.calls ?? 0, ingestTokens: (run.ingest.usage?.prompt ?? 0) + (run.ingest.usage?.completion ?? 0),
    notes: { facts: run.ingest.facts, entities: run.ingest.entities, memories: run.ingest.memories, mem0Version: run.ingest.version } });
  writeFileSync(new URL(`../results/scored-${n}.json`, import.meta.url), JSON.stringify(rows, null, 1));
}
writeFileSync(new URL('../results/judged.json', import.meta.url), JSON.stringify(judged, null, 1));
writeFileSync(new URL('../results/summary.json', import.meta.url), JSON.stringify(summary, null, 1));
console.table(summary.map((s) => ({ approach: s.approach, quality: s.quality, answerable: s.answerableQuality, ...s.byCategory, p50ms: Math.round(s.totalMsP50), p95ms: Math.round(s.totalMsP95), retrP50: Math.round(s.retrievalMsP50), tokQ: Math.round(s.promptTokensAvg), usdPer1kQ: +(s.costPerQueryUsd * 1000).toFixed(3), ingestS: +s.ingestSec.toFixed(1), ingestUsd: +s.ingestCostUsd.toFixed(4) })));
console.log(`judge spend this run: $${ledger.cost.toFixed(4)}`);
