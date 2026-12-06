// Screenshots of out/report.html and a terminal-style render of out/bench.log.
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";
const pw = await import(process.env.PLAYWRIGHT_PATH ? pathToFileURL(resolve(process.env.PLAYWRIGHT_PATH, "index.mjs")).href : "playwright");
const { chromium } = pw.default ?? pw;
const log = readFileSync("out/bench.log", "utf8").replace(/[&<]/g, (c) => (c === "&" ? "&amp;" : "&lt;"));
writeFileSync("out/bench-log.html", `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#16161a;color:#e6e6ea;font:13px/1.6 Consolas,monospace;padding:22px"><div style="color:#8b8b95">$ N=3 node src/bench.ts</div><pre style="margin:0;white-space:pre-wrap">${log.replace(/ok=true/g, '<span style="color:#6ee7a8">ok=true</span>').replace(/ok=false/g, '<span style="color:#f87171">ok=false</span>')}</pre></body>`);
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1.5 });
for (const [file, html] of [["harness-report.png", "out/report.html"], ["bench-terminal.png", "out/bench-log.html"]]) {
  await page.goto(pathToFileURL(resolve(html)).href);
  await page.screenshot({ path: `screenshots/${file}`, fullPage: true });
  console.log("saved", file);
}
await browser.close();
