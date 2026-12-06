// Screenshots with Playwright (Chrome channel).
//   node lib/shoot.mjs term <log> <out.png> "<title>"      renders a real run log as a terminal frame
//   node lib/shoot.mjs url <url> <out.png> [user] [passfile] [waitMs]
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH || "playwright");
const [mode, src, out, a, b, c] = process.argv.slice(2);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const browser = await chromium.launch({ channel: "chrome" });
if (mode === "term") {
  const text = readFileSync(src, "utf8").replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "");
  const html = `<html><body style="margin:0;background:#0f1117"><div style="margin:24px;border-radius:12px;overflow:hidden;box-shadow:0 10px 40px #0008;font:13px/1.5 Consolas,monospace">
  <div style="background:#1c1f2a;color:#9aa3b5;padding:8px 14px">● ● ●&nbsp;&nbsp; ${esc(a || src)}</div>
  <pre style="margin:0;padding:16px 18px;background:#141722;color:#d6dbe6;white-space:pre-wrap;word-break:break-word">${esc(text)}</pre></div></body></html>`;
  const page = await browser.newPage({ viewport: { width: 1200, height: 700 }, deviceScaleFactor: 2 });
  await page.setContent(html);
  await page.locator("body > div").screenshot({ path: out });
} else {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, ...(a ? { httpCredentials: { username: a, password: readFileSync(b, "utf8").trim() } } : {}) });
  const page = await ctx.newPage();
  await page.goto(src, { waitUntil: "networkidle", timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(+(c || 3000));
  await page.screenshot({ path: out });
  console.log("title:", await page.title());
}
await browser.close();
console.log("wrote", out);
