// Render plain text (from stdin) as a light terminal screenshot. Usage: docker compose ps | node scripts/term-shot.mjs name "$ command"
import { chromium } from "playwright";
import fs from "node:fs";
const [name, cmd] = process.argv.slice(2);
const text = fs.readFileSync(0, "utf8").replace(/&/g, "&amp;").replace(/</g, "&lt;");
const html = `<body style="margin:0;background:#fafafa"><div style="display:inline-block;margin:24px;background:#fff;border:1px solid #d6d6d6;border-radius:12px;box-shadow:0 6px 18px rgba(0,0,0,.08);overflow:hidden;font-family:Consolas,'Cascadia Mono',monospace;font-size:15px;color:#1c1c1c">
<div style="background:#f1f1f1;padding:10px 16px;border-bottom:1px solid #e0e0e0;color:#777;font-size:13px">terminal</div>
<pre style="margin:0;padding:16px 20px;line-height:1.5"><span style="color:#777">$ ${cmd.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</span>\n${text}</pre></div></body>`;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1500, height: 400 }, deviceScaleFactor: 1 });
await p.setContent(html);
const el = await p.locator("div").first();
await el.screenshot({ path: new URL(`../screenshots/${name}.png`, import.meta.url).pathname.replace(/^\/([A-Za-z]):/, "$1:") });
await b.close();
