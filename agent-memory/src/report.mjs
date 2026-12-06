// Renders results/summary.json as a small HTML report and screenshots it with Playwright (Chrome).
// Set PLAYWRIGHT to an existing playwright index.mjs, or install playwright in this folder.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const S = JSON.parse(readFileSync('results/summary.json', 'utf8'));
const rows = S.filter((s) => s.approach !== 'mem0-semantic-only');
const max = (k) => Math.max(...rows.map((r) => r[k]));
const bar = (v, m, unit = '') => `<div class="bar"><span style="width:${Math.max(2, (100 * v) / m)}%"></span><b>${v}${unit}</b></div>`;
const html = `<!doctype html><meta charset="utf-8"><title>Agent memory spike</title><style>
body{font:14px/1.4 system-ui,sans-serif;margin:24px;background:#fafaf9;color:#1c1917;width:1100px}
h1{font-size:20px;margin:0 0 4px}p{margin:0 0 16px;color:#57534e}table{border-collapse:collapse;width:100%;background:#fff}
td,th{padding:7px 10px;border-bottom:1px solid #e7e5e4;text-align:left;vertical-align:middle}th{font-size:12px;color:#57534e;font-weight:600}
.bar{position:relative;height:18px;background:#f5f5f4;border-radius:4px;min-width:150px}.bar span{position:absolute;left:0;top:0;bottom:0;background:#0d9488;border-radius:4px;opacity:.85}
.bar b{position:relative;padding-left:6px;font-weight:600;font-size:12px}td.n{font-variant-numeric:tabular-nums}</style>
<h1>Same 80 questions, six memories</h1><p>LoCoMo conversation conv-26 (19 sessions, 419 messages). Answer model ${'google/gemini-2.5-flash-lite'}, judge openai/gpt-4.1-mini, one run each, ${new Date().toISOString().slice(0, 10)}.</p>
<table><tr><th>Approach</th><th>Quality (0-100)</th><th>Answerable only</th><th>Adversarial</th><th>p50 end-to-end</th><th>Prompt tokens / question</th><th>Write cost</th></tr>
${rows.map((r) => `<tr><td>${r.label}</td><td>${bar(r.quality, 100)}</td><td class="n">${r.answerableQuality}</td><td class="n">${r.byCategory.adversarial}</td><td>${bar(Math.round(r.totalMsP50), max('totalMsP50'), ' ms')}</td><td>${bar(Math.round(r.promptTokensAvg), max('promptTokensAvg'))}</td><td class="n">$${r.ingestCostUsd.toFixed(4)}</td></tr>`).join('')}
</table>
<h1 style="margin-top:22px">By question type</h1><table><tr><th>Approach</th>${Object.keys(rows[0].byCategory).map((c) => `<th>${c}</th>`).join('')}</tr>
${rows.map((r) => `<tr><td>${r.label}</td>${Object.values(r.byCategory).map((v) => `<td>${bar(v, 100)}</td>`).join('')}</tr>`).join('')}</table>`;
writeFileSync('results/report.html', html);
// PLAYWRIGHT may point at an existing install's index.mjs; otherwise `npm i -D playwright` here
const pw = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright');
const browser = await pw.chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1150, height: 800 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL('results/report.html').href);
mkdirSync('screenshots', { recursive: true });
await page.screenshot({ path: 'screenshots/results-table.png', fullPage: true });
const idx = readFileSync('results/memory/MEMORY.md', 'utf8');
await page.setContent(`<meta charset="utf-8"><style>body{margin:0;background:#1c1917;color:#e7e5e4;font:13px/1.55 ui-monospace,Consolas,monospace;padding:20px;width:1100px}h2{font:600 13px system-ui;color:#a8a29e;margin:0 0 8px}</style><h2>results/memory/MEMORY.md (written by the file-index approach)</h2><pre>${idx.replace(/</g, '&lt;')}</pre>`);
await page.screenshot({ path: 'screenshots/memory-index.png', fullPage: true });
const g = JSON.parse(readFileSync('results/graph-sample.json', 'utf8'));
await page.setContent(`<meta charset="utf-8"><style>body{margin:0;background:#1c1917;color:#e7e5e4;font:13px/1.55 ui-monospace,Consolas,monospace;padding:20px;width:1100px}h2{font:600 13px system-ui;color:#a8a29e;margin:0 0 8px}b{color:#5eead4}</style><h2>Graph approach: entity linking + two hops for "${g.question}"</h2><pre>seeds: ${g.seeds.join(', ')}\n\n${g.facts.map((f) => f.replace(/</g, '&lt;')).join('\n')}</pre>`);
await page.screenshot({ path: 'screenshots/graph-hops.png', fullPage: true });
await browser.close();
console.log('wrote results/report.html and 3 screenshots');
