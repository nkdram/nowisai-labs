// Runs the log+search agent over the same 80 questions as the earlier memory series.
// node --no-warnings src/run.mjs --name=log-flashlite [--model=...] [--notes] [--scale=10] [--limit=N] [--ids=a,b]
import { writeFileSync, mkdirSync } from 'node:fs';
import { loadConversation } from '../../agent-memory/src/dataset.mjs';
import { loadTurnsOnly } from './distractors.mjs';
import { EventLog, isoDay } from './log.mjs';
import { askLog, SYSTEM, SYSTEM_V1 } from './agent.mjs';
import { consolidateSession } from './consolidate.mjs';
import { ledger } from './llm.mjs';

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=').slice(1).join('=');
const flag = (k) => process.argv.includes(`--${k}`);
const MODEL = arg('model', 'google/gemini-2.5-flash-lite');
const NAME = arg('name', 'log-flashlite');
const SCALE = Number(arg('scale', 1));
const LIMIT = Number(arg('limit', 0));
const IDS = arg('ids', '').split(',').filter(Boolean);
const NOTES = flag('notes');
const SYS = arg('prompt', 'v1') === 'v1' ? SYSTEM_V1 : SYSTEM;
const NOTE_MODEL = arg('note-model', 'google/gemini-2.5-flash-lite');

const target = loadConversation(0);
const log = new EventLog();
const t0 = performance.now();
const appendConv = (conv, label) => {
  for (const t of conv.turns) log.append({ kind: 'turn', conv: label, session: t.session, day: isoDay(t.date), ts: t.date, speaker: t.speaker, ref: t.id, text: t.text });
};
appendConv(target, 'conv-26');
for (let i = 1; i < SCALE; i++) { const c = loadTurnsOnly(i); appendConv(c, c.sampleId); }
const ingest = { ms: performance.now() - t0, events: log.count(), conversations: SCALE, notes: 0, llmCalls: 0, costUsd: 0, promptTokens: 0, completionTokens: 0 };

if (NOTES) {
  const tn = performance.now();
  const results = await Promise.all(target.sessions.map((s) => consolidateSession(NOTE_MODEL, s)));
  results.forEach((r, i) => {
    const s = target.sessions[i];
    for (const n of r.notes) { log.append({ kind: 'note', conv: 'conv-26', session: s.n, day: isoDay(s.date), ts: s.date, ref: (n.turns ?? []).join(','), text: String(n.text) }); ingest.notes++; }
    ingest.llmCalls++; ingest.costUsd += r.cost; ingest.promptTokens += r.usage.prompt; ingest.completionTokens += r.usage.completion;
  });
  ingest.consolidateMs = performance.now() - tn; ingest.ms += ingest.consolidateMs;
}
console.log(`${NAME}: log ready, ${ingest.events} events, ${ingest.notes} notes, ${(ingest.ms / 1000).toFixed(2)}s`);

let qs = target.questions;
if (IDS.length) qs = qs.filter((q) => IDS.includes(q.id));
if (LIMIT) { const step = qs.length / LIMIT; qs = Array.from({ length: LIMIT }, (_, i) => qs[Math.floor(i * step)]); }
const rows = [];
for (const q of qs) {
  const to0 = log.timeouts;
  const r = await askLog(log, MODEL, q.question, { system: SYS });
  rows.push({ id: q.id, category: q.category, question: q.question, gold: q.gold, answer: r.answer,
    sqlTimeouts: log.timeouts - to0, emptyResponses: r.emptyResponses ?? 0, steps: r.steps, toolCalls: r.toolCalls.map((c) => c.name), searchQueries: r.toolCalls.filter((c) => c.name === 'search').map((c) => c.args.query),
    hitLimit: r.hitLimit, llmMs: r.llmMs, toolMs: r.toolMs, totalMs: r.llmMs + r.toolMs, promptTokens: r.prompt, completionTokens: r.completion, cachedTokens: r.cached, costUsd: r.cost });
  process.stdout.write('.');
}
const totalTimeouts = log.timeouts;
log.close();
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const out = { approach: NAME, label: NAME, answerModel: MODEL, date: new Date().toISOString().slice(0, 10), scale: SCALE, notes: NOTES, ingest,
  summary: { n: rows.length, totalMsP50: pct(rows.map((r) => r.totalMs), 0.5), totalMsP95: pct(rows.map((r) => r.totalMs), 0.95), toolMsP50: pct(rows.map((r) => r.toolMs), 0.5), toolMsP95: pct(rows.map((r) => r.toolMs), 0.95),
    stepsAvg: avg(rows.map((r) => r.steps)), promptTokensAvg: avg(rows.map((r) => r.promptTokens)), completionTokensAvg: avg(rows.map((r) => r.completionTokens)), costPerQueryUsd: avg(rows.map((r) => r.costUsd)), hitLimit: rows.filter((r) => r.hitLimit).length, sqlTimeouts: totalTimeouts }, rows };
mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
writeFileSync(new URL(`../results/run-${NAME}.json`, import.meta.url), JSON.stringify(out, null, 1));
console.log(`\n${NAME}: n=${rows.length} p50 ${out.summary.totalMsP50.toFixed(0)}ms steps ${out.summary.stepsAvg.toFixed(1)} tok/q ${out.summary.promptTokensAvg.toFixed(0)} $/1k ${(out.summary.costPerQueryUsd * 1000).toFixed(3)} | run spend $${ledger.cost.toFixed(4)}`);
