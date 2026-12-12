// Baseline for the scale test: put all ten LoCoMo conversations in the prompt (about ten times the history)
// and ask the same 80 questions with the same answer model and prompt as ../agent-memory/src/bench.mjs.
// node --no-warnings src/fullcontext-x10.mjs [--scale=10] [--limit=N]
import { writeFileSync } from 'node:fs';
import { loadConversation } from '../../agent-memory/src/dataset.mjs';
import { loadTurnsOnly } from './distractors.mjs';
import { chatTools, ledger } from './llm.mjs';

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=').slice(1).join('=');
const SCALE = Number(arg('scale', 10));
const LIMIT = Number(arg('limit', 0));
const MODEL = arg('model', 'google/gemini-2.5-flash-lite');
const SYS = `You answer questions about a long chat history between two friends, using ONLY the MEMORY provided.
If the memory does not contain the answer, reply exactly: I don't know.
For "when" questions give an absolute date or period (resolve "last week", "yesterday" from the message date).
For "would"/"likely" questions you may reason from the memory. Answer in one short sentence.`;

const target = loadConversation(0);
const lines = [];
for (let i = 0; i < SCALE; i++) {
  const c = i === 0 ? target : loadTurnsOnly(i);
  const label = i === 0 ? 'conv-26' : c.sampleId;
  for (const t of c.turns) lines.push(`[${label} | ${t.date}] ${t.speaker}: ${t.text}`);
}
const memory = lines.join('\n');
let qs = target.questions;
if (LIMIT) { const step = qs.length / LIMIT; qs = Array.from({ length: LIMIT }, (_, i) => qs[Math.floor(i * step)]); }
const rows = [];
for (const q of qs) {
  const r = await chatTools(MODEL, [{ role: 'system', content: SYS }, { role: 'user', content: `MEMORY:\n${memory}\n\nQUESTION: ${q.question}` }], { maxTokens: MODEL.includes('haiku') ? 1500 : 120 });
  rows.push({ id: q.id, category: q.category, question: q.question, gold: q.gold, answer: (r.message.content ?? '').trim(), steps: 1, totalMs: r.ms, llmMs: r.ms, toolMs: 0,
    promptTokens: r.usage.prompt, completionTokens: r.usage.completion, cachedTokens: r.usage.cached, costUsd: r.cost });
  process.stdout.write('.');
}
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const name = `fullcontext-x${SCALE}${MODEL.includes('haiku') ? '-haiku' : ''}${LIMIT ? '-subset' + LIMIT : ''}`;
const out = { approach: name, label: name, answerModel: MODEL, date: new Date().toISOString().slice(0, 10), scale: SCALE, notes: false, ingest: { events: lines.length, ms: 0, costUsd: 0 },
  summary: { n: rows.length, totalMsP50: pct(rows.map((r) => r.totalMs), 0.5), totalMsP95: pct(rows.map((r) => r.totalMs), 0.95), toolMsP50: 0, toolMsP95: 0, stepsAvg: 1, promptTokensAvg: avg(rows.map((r) => r.promptTokens)), completionTokensAvg: avg(rows.map((r) => r.completionTokens)), costPerQueryUsd: avg(rows.map((r) => r.costUsd)), hitLimit: 0, cachedTokensAvg: avg(rows.map((r) => r.cachedTokens)) }, rows };
writeFileSync(new URL(`../results/run-${name}.json`, import.meta.url), JSON.stringify(out, null, 1));
console.log(`\n${name}: n=${rows.length} p50 ${out.summary.totalMsP50.toFixed(0)}ms tok/q ${out.summary.promptTokensAvg.toFixed(0)} cached/q ${out.summary.cachedTokensAvg.toFixed(0)} $/1k ${(out.summary.costPerQueryUsd * 1000).toFixed(3)} | spend $${ledger.cost.toFixed(4)}`);
