// Turns results/summary.json, stats.json and the earlier series' summary into markdown tables (results/tables.md),
// so every number in results.md and in the posts is copied from one generated place.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const R = new URL('../results/', import.meta.url);
const E = new URL('../../agent-memory/results/', import.meta.url);
const mine = JSON.parse(readFileSync(new URL('summary.json', R), 'utf8'));
const earlier = JSON.parse(readFileSync(new URL('summary.json', E), 'utf8'));
const stats = existsSync(new URL('stats.json', R)) ? JSON.parse(readFileSync(new URL('stats.json', R), 'utf8')) : {};
const f0 = (x) => Math.round(x).toLocaleString('en-GB');
const usd1k = (x) => (x * 1000).toFixed(3);
const ci = (k) => (stats[k] ? `${stats[k].quality} (${stats[k].ci95[0]}–${stats[k].ci95[1]})` : '');
let out = '';

out += '## Headline (80 questions, same set as the earlier series)\n\n| Approach | Answer model | Quality (95% CI) | Answerable only | Latency p50 / p95 | Model calls / q | Prompt tokens / q | $ per 1k questions | Write cost |\n|---|---|---|---|---|---|---|---|---|\n';
for (const e of earlier) {
  const k = `earlier:${e.approach}`;
  out += `| (earlier) ${e.label} | gemini-2.5-flash-lite | ${ci(k)} | ${e.answerableQuality} | ${f0(e.totalMsP50)} / ${f0(e.totalMsP95)} ms | ${e.approach === 'file-index' ? 2 : 1} | ${f0(e.promptTokensAvg)} | ${usd1k(e.costPerQueryUsd)} | $${e.ingestCostUsd.toFixed(4)} |\n`;
}
for (const m of mine.filter((m) => !m.approach.startsWith('updates-'))) {
  out += `| ${m.approach}${m.scale > 1 ? ` (x${m.scale})` : ''} | ${m.answerModel.split('/')[1]} | ${ci(m.approach)} | ${m.answerableQuality} | ${f0(m.totalMsP50)} / ${f0(m.totalMsP95)} ms | ${m.stepsAvg.toFixed(1)} | ${f0(m.promptTokensAvg)} | ${usd1k(m.costPerQueryUsd)} | $${(m.ingest?.costUsd ?? 0).toFixed(4)} |\n`;
}

out += '\n## By question type\n\n| Approach | Multi-hop | Temporal | Open-domain | Single-hop | Adversarial |\n|---|---|---|---|---|---|\n';
const cats = ['multi-hop', 'temporal', 'open-domain', 'single-hop', 'adversarial'];
for (const e of earlier) out += `| (earlier) ${e.label} | ${cats.map((c) => e.byCategory[c]).join(' | ')} |\n`;
for (const m of mine.filter((m) => !m.approach.startsWith('updates-'))) out += `| ${m.approach} | ${cats.map((c) => m.byCategory[c]).join(' | ')} |\n`;

out += '\n## Paired differences (bootstrap 95% CI, same questions)\n\n| Comparison | Diff | 95% CI |\n|---|---|---|\n';
for (const [k, v] of Object.entries(stats)) {
  if (v.diff !== undefined) out += `| ${k} | ${v.diff} | ${v.ci95[0]} to ${v.ci95[1]} |\n`;
  if (v.paired) for (const [pk, pv] of Object.entries(v.paired)) out += `| ${k} ${pk} | ${pv.diff} | ${pv.ci95[0]} to ${pv.ci95[1]} |\n`;
}

const upd = mine.filter((m) => m.approach.startsWith('updates-'));
if (upd.length) {
  out += '\n## Synthetic updates test (16 questions)\n\n| Run | Model | Quality | Current | Before | When | Control | Steps / q | $ per 1k |\n|---|---|---|---|---|---|---|---|---|\n';
  for (const m of upd) out += `| ${m.approach} | ${m.answerModel.split('/')[1]} | ${m.quality} | ${m.byCategory.current} | ${m.byCategory.before} | ${m.byCategory.when} | ${m.byCategory.control} | ${m.stepsAvg.toFixed(1)} | ${usd1k(m.costPerQueryUsd)} |\n`;
}
writeFileSync(new URL('tables.md', R), out);
console.log(out);
