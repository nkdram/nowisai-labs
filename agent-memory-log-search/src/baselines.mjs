// Controlled comparison: the earlier series answered with Gemini 2.5 Flash-Lite. A log agent needs a model that can
// run a search loop, so it ran with a stronger one. To keep the comparison fair, re-run three of the earlier
// approaches (full context, vector, hybrid + rerank) with the SAME stronger answer model, using the earlier
// series' own approach code and prompt. Output goes to this folder's results/, never to ../agent-memory/results.
// node --no-warnings src/baselines.mjs [--model=anthropic/claude-haiku-5.5]
import { writeFileSync } from 'node:fs';
import { loadConversation } from '../../agent-memory/src/dataset.mjs';
import { chat, ledger } from '../../agent-memory/src/lib/openrouter.mjs';
import { embed } from '../../agent-memory/src/lib/embed.mjs';

const MODEL = (process.argv.find((a) => a.startsWith('--model=')) ?? '--model=anthropic/claude-haiku-5.5').slice(8);
const TAG = MODEL.includes('haiku') ? 'haiku' : MODEL.split('/')[1];
// Same prompt as ../agent-memory/src/bench.mjs
const ANSWER_SYS = `You answer questions about a long chat history between two friends, using ONLY the MEMORY provided.
If the memory does not contain the answer, reply exactly: I don't know.
For "when" questions give an absolute date or period (resolve "last week", "yesterday" from the message date).
For "would"/"likely" questions you may reason from the memory. Answer in one short sentence.`;
const data = loadConversation();
await embed(['warm up']);
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;

for (const n of ['full-context', 'vector', 'hybrid']) {
  const a = (await import(`../../agent-memory/src/approaches/${n}.mjs`)).default;
  const ing = await a.ingest(data, { model: MODEL });
  const rows = [];
  for (const q of data.questions) {
    const t1 = performance.now();
    const r = await a.retrieve(q.question, { model: MODEL, qid: q.id });
    const retrievalMs = performance.now() - t1;
    const ans = await chat(MODEL, [{ role: 'system', content: ANSWER_SYS }, { role: 'user', content: `MEMORY:\n${r.context}\n\nQUESTION: ${q.question}` }], { maxTokens: 1500 });
    rows.push({ id: q.id, category: q.category, question: q.question, gold: q.gold, answer: ans.text.trim(), steps: 1, retrievalMs, llmMs: ans.ms, toolMs: retrievalMs, totalMs: retrievalMs + ans.ms,
      promptTokens: ans.usage.prompt, completionTokens: ans.usage.completion, costUsd: ans.cost });
    process.stdout.write('.');
  }
  const name = `baseline-${a.name}-${TAG}`;
  const out = { approach: name, label: name, answerModel: MODEL, date: new Date().toISOString().slice(0, 10), scale: 1, notes: false, ingest: { events: data.turns.length, ms: ing.ingestMs ?? 0, costUsd: 0 },
    summary: { n: rows.length, totalMsP50: pct(rows.map((r) => r.totalMs), 0.5), totalMsP95: pct(rows.map((r) => r.totalMs), 0.95), toolMsP50: pct(rows.map((r) => r.retrievalMs), 0.5), toolMsP95: pct(rows.map((r) => r.retrievalMs), 0.95),
      stepsAvg: 1, promptTokensAvg: avg(rows.map((r) => r.promptTokens)), completionTokensAvg: avg(rows.map((r) => r.completionTokens)), costPerQueryUsd: avg(rows.map((r) => r.costUsd)), hitLimit: 0 }, rows };
  writeFileSync(new URL(`../results/run-${name}.json`, import.meta.url), JSON.stringify(out, null, 1));
  console.log(`\n${name}: n=${rows.length} p50 ${out.summary.totalMsP50.toFixed(0)}ms tok/q ${out.summary.promptTokensAvg.toFixed(0)} $/1k ${(out.summary.costPerQueryUsd * 1000).toFixed(3)} | spend $${ledger.cost.toFixed(4)}`);
}
