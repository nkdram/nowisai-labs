// Extra descriptive numbers from the raw runs (no model calls): search calls per question, time in the database
// vs time waiting for the model, token split, and where the log agent went wrong. Writes results/extra.json.
import { readFileSync, writeFileSync } from 'node:fs';

const R = new URL('../results/', import.meta.url);
const load = (n) => JSON.parse(readFileSync(new URL(n, R), 'utf8'));
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const out = {};
for (const n of ['log-flashlite', 'log-haiku', 'log-notes-haiku', 'log-flashlite-x10', 'log-haiku-x10']) {
  const run = load(`run-${n}.json`);
  const scored = load(`scored-${n}.json`);
  const rows = run.rows;
  const steps = {}; rows.forEach((r) => { steps[r.steps] = (steps[r.steps] ?? 0) + 1; });
  const tools = {}; rows.forEach((r) => r.toolCalls.forEach((t) => { tools[t] = (tools[t] ?? 0) + 1; }));
  const byScore = (cat) => scored.filter((r) => r.category === cat);
  out[n] = {
    n: rows.length, stepsHistogram: steps, toolCalls: tools, searchesPerQuestion: avg(rows.map((r) => r.searchQueries.length)),
    toolMsP50: pct(rows.map((r) => r.toolMs), 0.5), toolMsP95: pct(rows.map((r) => r.toolMs), 0.95), toolMsMax: Math.max(...rows.map((r) => r.toolMs)),
    llmShareOfTime: avg(rows.map((r) => r.llmMs / r.totalMs)),
    promptTokensAvg: avg(rows.map((r) => r.promptTokens)), completionTokensAvg: avg(rows.map((r) => r.completionTokens)),
    costPerQuestion: avg(rows.map((r) => r.costUsd)), sqlTimeouts: rows.reduce((a, r) => a + (r.sqlTimeouts ?? 0), 0), emptyResponses: rows.reduce((a, r) => a + (r.emptyResponses ?? 0), 0), hitStepLimit: rows.filter((r) => r.hitLimit).length,
    idkWhenAnswerable: scored.filter((r) => r.category !== 'adversarial' && /don't know/i.test(r.answer)).length,
    confidentWhenNotAnswerable: byScore('adversarial').filter((r) => r.score === 0).length, adversarialN: byScore('adversarial').length,
    wrongOrPartial: scored.filter((r) => r.score < 2).length,
  };
}
const fc = load('run-fullcontext-x10-haiku-subset16.json');
out['fullcontext-x10-haiku-subset16'] = { n: fc.rows.length, promptTokensAvg: fc.summary.promptTokensAvg, costPerQuestion: fc.summary.costPerQueryUsd, totalMsP50: fc.summary.totalMsP50, totalMsP95: fc.summary.totalMsP95, judged: false, note: 'not judged: the API key hit its spend limit before judging' };
writeFileSync(new URL('extra.json', R), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
