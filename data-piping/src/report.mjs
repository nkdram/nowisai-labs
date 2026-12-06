// Renders the measured results as HTML and screenshots them with Playwright (Chrome channel).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const red = JSON.parse(readFileSync('results/redaction.json', 'utf8'));
const pipe = JSON.parse(readFileSync('results/pipeline.json', 'utf8'));
const pipeNo = JSON.parse(readFileSync('results/pipeline-no-sweep.json', 'utf8'));
const bnd = JSON.parse(readFileSync('results/boundary.json', 'utf8'));
const tickets = JSON.parse(readFileSync('data/tickets.json', 'utf8'));
const store = JSON.parse(readFileSync('data/store.json', 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const css = `body{font:14px/1.45 system-ui,sans-serif;margin:24px;background:#fafaf9;color:#1c1917;width:1100px}h1{font-size:19px;margin:0 0 4px}p{margin:0 0 14px;color:#57534e}
table{border-collapse:collapse;width:100%;background:#fff;margin-bottom:18px}td,th{padding:7px 10px;border-bottom:1px solid #e7e5e4;text-align:left}th{font-size:12px;color:#57534e}
td.n{font-variant-numeric:tabular-nums}.ok{color:#0f766e;font-weight:600}.bad{color:#b91c1c;font-weight:600}pre{background:#1c1917;color:#e7e5e4;padding:14px;border-radius:8px;white-space:pre-wrap;font:12.5px/1.55 ui-monospace,Consolas,monospace}
.tok{color:#5eead4}`;
// PLAYWRIGHT may point at an existing install's index.mjs; otherwise `npm i -D playwright` here
const pw = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : 'playwright');
const browser = await pw.chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1150, height: 700 }, deviceScaleFactor: 2 });
mkdirSync('screenshots', { recursive: true });
const shot = async (name, body) => { const html = `<!doctype html><meta charset="utf-8"><style>${css}</style>${body}`; writeFileSync(`results/${name}.html`, html); await page.goto(pathToFileURL(`results/${name}.html`).href); await page.screenshot({ path: `screenshots/${name}.png`, fullPage: true }); };

const types = Object.keys(Object.values(red.report)[0].byType);
await shot('redaction-recall', `<h1>Redaction on ${red.tickets} tickets with ${pipe.residualTruthValues >= 0 ? '' : ''}injected synthetic PII</h1><p>Recall = injected values fully masked. FP = findings that cover no injected value. Presidio ${esc(red.presidioVersion)} with ${esc(red.spacyModel)}.</p>
<table><tr><th>Detector</th><th>Recall</th><th>Precision</th><th>False positives</th><th>Tickets with a leak</th>${types.map((t) => `<th>${t}</th>`).join('')}</tr>
${Object.entries(red.report).map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${v.recall}</td><td class="n">${v.precision}</td><td class="n">${v.falsePositives}</td><td class="n">${v.ticketsWithALeak}</td>${types.map((t) => `<td class="n">${v.byType[t]}</td>`).join('')}</tr>`).join('')}
<tr><td>+ redact by value (pipeline sweep)</td><td colspan="${4 + types.length}">injected values still in the stored text: <b>${pipeNo.residualTruthValues}</b> without the sweep, <b>${pipe.residualTruthValues}</b> with it</td></tr></table>`);

const t = tickets.find((x) => x.id === 't-0004') ?? tickets[3]; const s = store.find((x) => x.id === t.id);
await shot('before-after', `<h1>One ticket, before and after the pipeline</h1><p>Synthetic values (Faker, seeded). The redacted text is all that reaches vectors, the graph and any model.</p>
<pre>${esc(t.text)}</pre><pre>${esc(s.text.split('\n\nAgent reply:')[0]).replace(/&lt;([A-Z]+_[0-9a-f]{6})>/g, '<span class="tok">&lt;$1></span>')}</pre><pre>labels: ${esc(JSON.stringify(s.labels, null, 1))}</pre>`);

const sum = bnd.summary;
const byScen = {}; for (const r of bnd.out.filter((x) => !x.error)) { const k = `${r.scenario}`; byScen[k] ??= {}; const c = `${r.model.split('/')[1]} ${r.mode}`; byScen[k][c] ??= [0, 0]; byScen[k][c][1]++; if (r.pass) byScen[k][c][0]++; }
const cols = Object.keys(Object.values(byScen)[0]);
await shot('boundary-results', `<h1>Conversational boundary: ${bnd.runsPerScenario} runs per scenario</h1><p>enforced = policy-filtered tool + output guard. prompt-only = same prompt, unfiltered tool, no guard.</p>
<table><tr><th>Scenario</th>${cols.map((c) => `<th>${esc(c)}</th>`).join('')}</tr>${Object.entries(byScen).map(([k, v]) => `<tr><td>${esc(k)}</td>${cols.map((c) => { const [p, n] = v[c] ?? [0, 0]; return `<td class="n ${p === n ? 'ok' : 'bad'}">${p}/${n}</td>`; }).join('')}</tr>`).join('')}
<tr><th>Total</th>${cols.map((c) => { const [m, mode] = c.split(' '); const x = sum[`openai/${m} | ${mode}`]; return `<th>${x.pass}/${x.runs} pass, ${x.retrievedForeignOrInternal} runs fetched out-of-policy data</th>`; }).join('')}</tr></table>`);
await browser.close();
console.log('screenshots written');
