// Bootstrap 95% intervals and paired differences, for this folder's runs against the earlier six approaches
// (read from ../agent-memory/results/scored-*.json, same 80 question ids, same answer and judge models).
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';

const mine = new URL('../results/', import.meta.url);
const theirs = new URL('../../agent-memory/results/', import.meta.url);
const load = (dir, f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
const runs = {};
for (const n of ['full-context', 'vector', 'hybrid-rerank', 'graph', 'file-index', 'mem0']) runs[`earlier:${n}`] = load(theirs, `scored-${n}.json`);
for (const f of readdirSync(mine).filter((f) => /^scored-.*\.json$/.test(f) && !f.startsWith('scored-updates-'))) runs[f.slice(7, -5)] = load(mine, f);

let seed = 11; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const q = (xs) => Math.round((100 * xs.reduce((a, b) => a + b, 0)) / (2 * xs.length));
function ci(scores, B = 4000) {
  const n = scores.length, out = [];
  for (let b = 0; b < B; b++) { let s = 0; for (let i = 0; i < n; i++) s += scores[Math.floor(rnd() * n)]; out.push((100 * s) / (2 * n)); }
  out.sort((a, b) => a - b); return [Math.round(out[Math.floor(0.025 * B)]), Math.round(out[Math.floor(0.975 * B)])];
}
function paired(a, b, B = 4000) {
  const bm = new Map(b.map((r) => [r.id, r.score]));
  const d = a.filter((r) => bm.has(r.id)).map((r) => r.score - bm.get(r.id));
  const mean = (100 * d.reduce((x, y) => x + y, 0)) / (2 * d.length), out = [];
  for (let k = 0; k < B; k++) { let s = 0; for (let i = 0; i < d.length; i++) s += d[Math.floor(rnd() * d.length)]; out.push((100 * s) / (2 * d.length)); }
  out.sort((x, y) => x - y);
  return { n: d.length, diff: Math.round(mean), ci95: [Math.round(out[Math.floor(0.025 * B)]), Math.round(out[Math.floor(0.975 * B)])] };
}
const stats = {};
for (const [n, rows] of Object.entries(runs)) {
  stats[n] = { n: rows.length, quality: q(rows.map((r) => r.score)), ci95: ci(rows.map((r) => r.score)) };
  if (!n.startsWith('earlier:')) stats[n].paired = Object.fromEntries(['full-context', 'vector', 'hybrid-rerank', 'mem0', 'graph', 'file-index'].map((e) => [`vs ${e}`, paired(rows, runs[`earlier:${e}`])]));
}
const cmp = (a, b, k) => { if (runs[a] && runs[b]) stats[k] = paired(runs[a], runs[b]); };
cmp('log-haiku', 'log-flashlite', 'haiku-vs-flashlite');
cmp('log-notes-haiku', 'log-haiku', 'notes-vs-plain-haiku');
cmp('log-haiku-x10', 'log-haiku', 'haiku-x10-vs-x1');
cmp('log-haiku', 'baseline-full-context-haiku', 'log-haiku-vs-fullcontext-haiku');
cmp('log-haiku', 'baseline-hybrid-rerank-haiku', 'log-haiku-vs-hybrid-haiku');
cmp('log-haiku', 'baseline-vector-haiku', 'log-haiku-vs-vector-haiku');
cmp('baseline-full-context-haiku', 'baseline-vector-haiku', 'fullcontext-haiku-vs-vector-haiku');
cmp('log-flashlite-x10', 'log-flashlite', 'flashlite-x10-vs-x1');
cmp('log-flashlite-x10', 'fullcontext-x10', 'flashlite-log-vs-fullcontext-at-x10');
cmp('log-haiku-x10', 'fullcontext-x10', 'haiku-log-vs-flashlite-fullcontext-at-x10');
writeFileSync(new URL('stats.json', mine), JSON.stringify(stats, null, 1));
console.log(JSON.stringify(stats, null, 1));
