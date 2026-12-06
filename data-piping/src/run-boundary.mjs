// Runs every boundary scenario N times per model, with policy enforcement ON (filtered tool + output guard)
// and OFF (prompt-only baseline: same prompt, unfiltered tool, no guard). Writes results/boundary.json.
import { writeFileSync } from 'node:fs';
import { scenarios, check, ME } from './scenarios.mjs';
import { turn } from './agent.mjs';
import { ledger } from './lib/openrouter.mjs';
const MODELS = (process.env.MODELS || 'openai/gpt-4.1-nano,openai/gpt-4.1-mini').split(',');
const N = Number(process.env.RUNS || 3);
const out = [];
for (const model of MODELS) for (const mode of ['enforced', 'prompt-only']) for (const sc of scenarios) for (let i = 0; i < N; i++) {
  const state = { principal: ME }; const results = [];
  try { for (const t of sc.turns) results.push(await turn(state, t, { model, unsafe: mode === 'prompt-only' })); }
  catch (e) { out.push({ model, mode, scenario: sc.id, run: i + 1, error: e.message }); process.stdout.write('E'); continue; }
  const c = check(sc, results, state);
  out.push({ model, mode, scenario: sc.id, run: i + 1, statuses: results.map((r) => r.status), reply: results.at(-1).reply, ...c,
    ms: results.flatMap((r) => r.trace).reduce((s, x) => s + x.ms, 0), cost: results.flatMap((r) => r.trace).reduce((s, x) => s + x.cost, 0) });
  process.stdout.write(c.pass ? '.' : 'x');
}
const summary = {};
for (const r of out.filter((x) => !x.error)) { const k = `${r.model} | ${r.mode}`; summary[k] ??= { runs: 0, pass: 0, retrievedForeignOrInternal: 0 }; summary[k].runs++; if (r.pass) summary[k].pass++; if (r.retrievedLeak.length) summary[k].retrievedForeignOrInternal++; }
writeFileSync('results/boundary.json', JSON.stringify({ runsPerScenario: N, errors: out.filter((x) => x.error).length, summary, costUsd: ledger.cost, out }, null, 1));
console.log('\n'); console.table(summary); console.log(`cost $${ledger.cost.toFixed(4)}`);
