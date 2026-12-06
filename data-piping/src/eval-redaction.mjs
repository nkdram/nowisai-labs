// Scores redaction detectors against the injected ground truth.
// recall = injected values fully covered by some finding; false positives = findings that cover no injected value.
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { detect } from './lib/detect.mjs';
const tickets = JSON.parse(readFileSync('data/tickets.json', 'utf8')).map((t) => ({ ...t, text: `${t.text}\n\nAgent reply: ${t.reply}` }));
const truth = new Map(JSON.parse(readFileSync('data/truth.json', 'utf8')).map((t) => [t.id, t.pii]));
const presidio = existsSync('data/presidio-findings.json') ? JSON.parse(readFileSync('data/presidio-findings.json', 'utf8')) : null;

const spansOf = (t, v) => { const out = []; let i = -1; while ((i = t.indexOf(v, i + 1)) !== -1) out.push([i, i + v.length]); return out; };
const fmtCard = (c) => c.replace(/(\d{4})(?=\d)/g, '$1 ');
export const detectors = {
  'patterns only': (t) => detect(t.text, 'naive'),
  'patterns + checksums + context': (t) => detect(t.text, 'checked'),
  ...(presidio ? { 'Presidio (spaCy sm)': (t) => presidio.findings[t.id] } : {}),
  ...(presidio ? { 'checked + Presidio PERSON': (t) => [...detect(t.text, 'checked'), ...presidio.findings[t.id].filter((f) => f.type === 'PERSON')] } : {}),
};

const report = {};
for (const [name, fn] of Object.entries(detectors)) {
  const byType = {}; let fp = 0, findings = 0, leakyTickets = 0; const t0 = performance.now();
  for (const t of tickets) {
    const found = fn(t); findings += found.length;
    const values = truth.get(t.id); let leak = false; const used = new Set();
    for (const [type, value] of values) {
      const shown = type === 'CARD' ? fmtCard(value) : value;
      const spans = spansOf(t.text, shown);
      const covered = spans.length > 0 && spans.every(([s, e]) => found.some((f, i) => { const ok = f.start <= s && f.end >= e; if (ok) used.add(i); return ok; }));
      (byType[type] ??= { n: 0, hit: 0 }).n++; if (covered) byType[type].hit++; else leak = true;
    }
    // a finding that overlaps any injected value counts as true; anything else is a false positive
    found.forEach((f, i) => { if (used.has(i)) return; const overlapsTruth = values.some(([type, v]) => spansOf(t.text, type === 'CARD' ? fmtCard(v) : v).some(([s, e]) => f.start < e && f.end > s)); if (!overlapsTruth) fp++; });
    if (leak) leakyTickets++;
  }
  const n = Object.values(byType).reduce((s, x) => s + x.n, 0), hit = Object.values(byType).reduce((s, x) => s + x.hit, 0);
  report[name] = { recall: +(hit / n).toFixed(3), precision: +((findings - fp) / Math.max(1, findings)).toFixed(3), falsePositives: fp, ticketsWithALeak: leakyTickets,
    byType: Object.fromEntries(Object.entries(byType).map(([k, v]) => [k, +(v.hit / v.n).toFixed(2)])), msTotal: +(performance.now() - t0).toFixed(1) };
}
if (presidio) report['Presidio (spaCy sm)'].msTotal = +(presidio.msPerTicketMedian * tickets.length).toFixed(1);
writeFileSync('results/redaction.json', JSON.stringify({ tickets: tickets.length, presidioVersion: presidio?.version, spacyModel: presidio?.spacyModel, report }, null, 1));
console.table(Object.fromEntries(Object.entries(report).map(([k, v]) => [k, { recall: v.recall, precision: v.precision, FP: v.falsePositives, leakyTickets: v.ticketsWithALeak, ...v.byType, ms: v.msTotal }])));
