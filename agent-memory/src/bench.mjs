// Runs each memory approach over the same conversation and 40 questions.
// Usage: node src/bench.mjs [--only=vector,graph]
import { writeFileSync } from 'node:fs';
import { loadConversation } from './dataset.mjs';
import { chat, ledger } from './lib/openrouter.mjs';
import { embed } from './lib/embed.mjs';

export const ANSWER_MODEL = process.env.ANSWER_MODEL || 'google/gemini-2.5-flash-lite';
const ANSWER_SYS = `You answer questions about a long chat history between two friends, using ONLY the MEMORY provided.
If the memory does not contain the answer, reply exactly: I don't know.
For "when" questions give an absolute date or period (resolve "last week", "yesterday" from the message date).
For "would"/"likely" questions you may reason from the memory. Answer in one short sentence.`;

const only = (process.argv.find((a) => a.startsWith('--only=')) ?? '').slice(7).split(',').filter(Boolean);
const names = only.length ? only : ['full-context', 'vector', 'hybrid', 'graph', 'file-index', 'mem0'];
const data = loadConversation();
await embed(['warm up']); // load the ONNX model once so it is not billed to the first question
const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

for (const n of names) {
  const a = (await import(`./approaches/${n}.mjs`)).default;
  const t0 = performance.now(); const before = ledger.cost;
  const ing = await a.ingest(data, { model: ANSWER_MODEL });
  const ingestMs = ing.ingestMs ?? performance.now() - t0;
  const ingestCost = ing.usage?.cost ?? ledger.cost - before;
  const rows = [];
  for (const q of data.questions) {
    const t1 = performance.now();
    const r = await a.retrieve(q.question, { model: ANSWER_MODEL, qid: q.id });
    if (r.skip) continue; // approach only ran on a subset of the questions
    const retrievalMs = r.retrievalMsOverride ?? performance.now() - t1 - (r.llm ?? []).reduce((s, x) => s + x.ms, 0);
    const ans = await chat(ANSWER_MODEL, [{ role: 'system', content: ANSWER_SYS }, { role: 'user', content: `MEMORY:\n${r.context}\n\nQUESTION: ${q.question}` }], { maxTokens: 120 });
    const calls = [...(r.llm ?? []), ans];
    rows.push({ id: q.id, category: q.category, question: q.question, gold: q.gold, answer: ans.text.trim(),
      contextChars: r.context.length, retrievalMs, llmMs: calls.reduce((s, x) => s + x.ms, 0),
      totalMs: retrievalMs + calls.reduce((s, x) => s + x.ms, 0),
      promptTokens: calls.reduce((s, x) => s + x.usage.prompt, 0), completionTokens: calls.reduce((s, x) => s + x.usage.completion, 0),
      costUsd: calls.reduce((s, x) => s + x.cost, 0), extra: r.files ?? r.seeds });
    process.stdout.write('.');
  }
  const out = { approach: a.name, label: a.label, answerModel: ANSWER_MODEL, ingest: { ms: ingestMs, costUsd: ingestCost, ...ing, usage: ing.usage },
    summary: { retrievalMsP50: pct(rows.map((r) => r.retrievalMs), 0.5), retrievalMsP95: pct(rows.map((r) => r.retrievalMs), 0.95),
      totalMsP50: pct(rows.map((r) => r.totalMs), 0.5), totalMsP95: pct(rows.map((r) => r.totalMs), 0.95),
      promptTokensAvg: rows.reduce((s, r) => s + r.promptTokens, 0) / rows.length, costPerQueryUsd: rows.reduce((s, r) => s + r.costUsd, 0) / rows.length }, rows };
  writeFileSync(new URL(`../results/run-${a.name}.json`, import.meta.url), JSON.stringify(out, null, 1));
  console.log(`\n${a.name}: ingest ${(ingestMs / 1000).toFixed(1)}s $${ingestCost.toFixed(4)} | p50 ${out.summary.totalMsP50.toFixed(0)}ms | ${out.summary.promptTokensAvg.toFixed(0)} tok/q`);
}
console.log(`OpenRouter total this run: ${ledger.calls} calls, $${ledger.cost.toFixed(4)}`);
