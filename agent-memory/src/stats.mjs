// Bootstrap 95% intervals for the quality score, and paired comparisons on the same questions.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const names = ['full-context', 'vector', 'hybrid-rerank', 'graph', 'file-index', 'mem0', 'mem0-semantic-only'];
const runs = Object.fromEntries(names.filter((n) => existsSync(`results/scored-${n}.json`)).map((n) => [n, JSON.parse(readFileSync(`results/scored-${n}.json`, 'utf8'))]));
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const q = (xs) => Math.round((100 * xs.reduce((a, b) => a + b, 0)) / (2 * xs.length));
function ci(scores, B = 4000) { const n = scores.length, out = []; for (let b = 0; b < B; b++) { let s = 0; for (let i = 0; i < n; i++) s += scores[Math.floor(rnd() * n)]; out.push((100 * s) / (2 * n)); } out.sort((a, b) => a - b); return [Math.round(out[Math.floor(0.025 * B)]), Math.round(out[Math.floor(0.975 * B)])]; }
function pairedDiff(a, b, B = 4000) { const ids = a.map((r) => r.id).filter((id) => b.some((r) => r.id === id)); const d = ids.map((id) => a.find((r) => r.id === id).score - b.find((r) => r.id === id).score);
  const mean = (100 * d.reduce((x, y) => x + y, 0)) / (2 * d.length); const out = []; for (let k = 0; k < B; k++) { let s = 0; for (let i = 0; i < d.length; i++) s += d[Math.floor(rnd() * d.length)]; out.push((100 * s) / (2 * d.length)); } out.sort((x, y) => x - y);
  return { n: d.length, diff: Math.round(mean), ci95: [Math.round(out[Math.floor(0.025 * B)]), Math.round(out[Math.floor(0.975 * B)])] }; }
const stats = {};
for (const [n, rows] of Object.entries(runs)) stats[n] = { n: rows.length, quality: q(rows.map((r) => r.score)), ci95: ci(rows.map((r) => r.score)), vsFullContext: n === 'full-context' ? null : pairedDiff(rows, runs['full-context']) };
if (runs.mem0 && runs['mem0-semantic-only']) {
  const sub = new Set(runs['mem0-semantic-only'].map((r) => r.id));
  stats.mem0OnSameSubset = { full: q(runs.mem0.filter((r) => sub.has(r.id)).map((r) => r.score)), semanticOnly: stats['mem0-semantic-only'].quality, paired: pairedDiff(runs.mem0, runs['mem0-semantic-only']) };
}
writeFileSync('results/stats.json', JSON.stringify(stats, null, 1));
console.log(JSON.stringify(stats, null, 0).replace(/\},"/g, '},\n"'));
