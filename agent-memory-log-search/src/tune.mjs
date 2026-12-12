// Prompt tuning on 25 HELD-OUT questions (5 per LoCoMo category, from conv-26, none of them in the 80-question set).
// Compares the first-draft prompt (v1) with the revised one (v2). Writes results/tune-<model>.json.
// node --no-warnings src/tune.mjs [--model=...]
import { readFileSync, writeFileSync } from 'node:fs';
import { loadConversation, CATEGORY } from '../../agent-memory/src/dataset.mjs';
import { EventLog, isoDay } from './log.mjs';
import { askLog, SYSTEM, SYSTEM_V1 } from './agent.mjs';
import { judgeOne } from './rubric.mjs';
import { ledger } from './llm.mjs';

const MODEL = (process.argv.find((a) => a.startsWith('--model=')) ?? '--model=google/gemini-2.5-flash-lite').slice(8);
const conv = JSON.parse(readFileSync(new URL('../../agent-memory/data/locomo10.json', import.meta.url), 'utf8'))[0];
const target = loadConversation(0);
const used = new Set(target.questions.map((q) => q.question));
const held = [];
for (const cat of [1, 2, 3, 4, 5]) {
  const pool = conv.qa.filter((q) => q.category === cat && q.question && !used.has(q.question));
  const step = pool.length / Math.min(5, pool.length || 1);
  for (let i = 0; i < Math.min(5, pool.length); i++) {
    const q = pool[Math.floor(i * step)];
    held.push({ id: `held-${CATEGORY[cat]}-${i + 1}`, category: CATEGORY[cat], question: q.question,
      gold: cat === 5 ? 'NOT ANSWERABLE (the conversation does not say this; the trap answer is: ' + q.adversarial_answer + ')' : String(q.answer) });
  }
}
const out = { model: MODEL, date: new Date().toISOString().slice(0, 10), questions: held.length, variants: {} };
for (const [name, system] of [['v1', SYSTEM_V1], ['v2', SYSTEM]]) {
  const log = new EventLog();
  for (const t of target.turns) log.append({ kind: 'turn', conv: 'conv-26', session: t.session, day: isoDay(t.date), ts: t.date, speaker: t.speaker, ref: t.id, text: t.text });
  const rows = [];
  for (const q of held) {
    const r = await askLog(log, MODEL, q.question, { system });
    const j = await judgeOne({ ...q, answer: r.answer });
    rows.push({ ...q, answer: r.answer, score: j.score, steps: r.steps });
    process.stdout.write('.');
  }
  log.close();
  const pct = (xs) => Math.round((100 * xs.reduce((a, b) => a + b, 0)) / (2 * xs.length));
  out.variants[name] = { quality: pct(rows.map((r) => r.score)), stepsAvg: rows.reduce((a, r) => a + r.steps, 0) / rows.length, rows };
  console.log(`\n${name}: quality ${out.variants[name].quality} steps ${out.variants[name].stepsAvg.toFixed(1)}`);
}
writeFileSync(new URL(`../results/tune-${MODEL.split('/')[1]}.json`, import.meta.url), JSON.stringify(out, null, 1));
console.log(`spend $${ledger.cost.toFixed(4)}`);
