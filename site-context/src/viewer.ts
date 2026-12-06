// Builds a tiny local viewer page (data/viewer.html) from the index and the saved eval answers, for screenshots.
//   tsx src/viewer.ts      then run `node src/shots.mjs` to save PNGs into screenshots/
import fs from "node:fs";
import path from "node:path";
import { DATA, ROOT } from "./lib.js";
import { openDb } from "./db.js";
import { search } from "./search.js";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const db = openDb();
const results = JSON.parse(fs.readFileSync(path.join(ROOT, "eval/results.json"), "utf8"));
const questions = JSON.parse(fs.readFileSync(path.join(ROOT, "eval/questions.json"), "utf8"));
const hl = (text: string, q: string) => {
  const terms = [...new Set(q.toLowerCase().match(/[a-z0-9_]{4,}/g) ?? [])];
  let t = esc(text);
  for (const w of terms) t = t.replace(new RegExp(`(${w})`, "gi"), "<mark>$1</mark>");
  return t;
};

async function searchCard(q: string) {
  const t = performance.now();
  const hits = await search(db, q, 5);
  const ms = Math.round(performance.now() - t);
  const rows = hits
    .map((h, i) => `<div class="hit"><div class="n">${i + 1}</div><div><div class="hd">${esc(h.header)}</div><div class="url">${esc(h.url)}</div><div class="sn">${hl(h.text.replace(/\s+/g, " ").slice(0, 230), q)}&hellip;</div></div></div>`)
    .join("");
  return `<section id="search" class="card"><div class="q">${esc(q)}<span class="meta">${ms} ms &middot; hybrid</span></div>${rows}</section>`;
}
async function answerCard(id: number, tag: string) {
  const row = results.rows.find((r: any) => r.id === id);
  const q = questions.find((x: any) => x.id === id).q;
  const hits = await search(db, q, 6);
  const body = row.found
    ? esc(row.answer).replace(/\[(\d+(?:\s*,\s*\d+)*)\]/g, (_m: string, g: string) => g.split(",").map((n) => `<sup class="c">${n.trim()}</sup>`).join(""))
    : `I could not find that on this site.`;
  const srcs = hits
    .map((h, i) => `<li class="${row.cited.includes(i + 1) ? "cited" : ""}"><span class="n">${i + 1}</span><span>${esc(h.header)}<br><span class="url">${esc(h.url)}</span></span></li>`)
    .join("");
  const chk = row.found
    ? `citation check: ${row.invalid.length ? "FAILED" : "passed"} &middot; cited ${row.cited.join(", ")} of ${hits.length} retrieved`
    : `retrieved ${hits.length} chunks; the model replied NOT_FOUND`;
  return `<section id="${tag}" class="card"><div class="q">${esc(q)}<span class="meta">${Math.round(row.ms)} ms &middot; ${row.prompt}+${row.completion} tokens &middot; $${row.cost.toFixed(5)}</span></div><div class="ans ${row.found ? "" : "nf"}">${body.replace(/\n/g, "<br>")}</div><div class="chk">${chk}</div><ol class="src">${srcs}</ol></section>`;
}
const crawlLog = fs.readFileSync(path.join(DATA, "crawl-log.txt"), "utf8");
const retrievalRows = Object.entries(results.retrieval)
  .filter(([k]) => ["vector", "keyword", "hybrid"].includes(k))
  .map(([k, v]: any) => `<tr><td>${k}</td><td class="r">${v.top1}</td><td class="r">${v.top5}</td></tr>`)
  .join("");
const html = `<!doctype html><meta charset=utf-8><style>
body{margin:0;padding:24px;background:#fafafa;color:#161616;font:15px/1.5 'Segoe UI',Arial,sans-serif;width:860px}
.card{background:#fff;border:1.5px solid #161616;border-radius:14px;padding:20px 22px;margin-bottom:28px}
.q{font-weight:700;font-size:17px;display:flex;justify-content:space-between;gap:16px;margin-bottom:12px}.meta{font:12px Consolas,monospace;color:#8a8a8a;font-weight:400;white-space:nowrap}
.hit{display:flex;gap:12px;padding:10px 0;border-top:1px solid #e6e6e6}.n{flex:none;width:24px;height:24px;border-radius:12px;background:#4a4a4a;color:#fff;text-align:center;font:12px/24px Consolas,monospace}
.hd{font-weight:600}.url,.sn{font-size:13px;color:#6b6b6b}.url{font-family:Consolas,monospace;font-size:12px;color:#8a8a8a}mark{background:#e6e6e6;color:#161616;border-radius:3px}
.ans{background:#f1f1f1;border-radius:10px;padding:12px 14px;margin-bottom:10px}.ans.nf{color:#4a4a4a;font-style:italic}.c{background:#4a4a4a;color:#fff;border-radius:8px;padding:0 5px;margin:0 1px;font:11px Consolas,monospace}
.chk{font:12px Consolas,monospace;color:#6b6b6b;margin-bottom:10px}.src{list-style:none;margin:0;padding:0}.src li{display:flex;gap:10px;padding:5px 0;color:#8a8a8a;font-size:13px}.src li.cited{color:#161616}.src li .n{margin-top:2px}
pre{background:#1c1c1c;color:#e6e6e6;border-radius:12px;padding:18px 20px;font:13px/1.55 Consolas,monospace;margin:0 0 28px}
table{border-collapse:collapse;width:100%;font-size:14px}td,th{border-bottom:1px solid #e6e6e6;padding:6px 8px;text-align:left}th{font-weight:600}td.r{text-align:right;font-family:Consolas,monospace}
</style>
${await searchCard("how do I enable CORS")}
${await answerCard(4, "answer")}
${await answerCard(26, "notfound")}
<pre id="crawl">$ tsx src/crawl.ts\n${esc(crawlLog)}</pre>
<section id="table" class="card"><table><tr><th>Retrieval (25 answerable questions)</th><th>Right page in top 1</th><th>Right page in top 5</th></tr>${retrievalRows}</table></section>`;
fs.writeFileSync(path.join(DATA, "viewer.html"), html);
console.log("wrote data/viewer.html");
