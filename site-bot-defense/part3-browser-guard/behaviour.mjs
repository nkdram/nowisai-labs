// Part 3: what behaviour signals can and cannot tell. Three kinds of automated visitor type the same on-topic question.
// None of them is a person: the point is how cheaply each one passes a simple signals rule.
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { chromium } from "playwright-core";

const PORT = 5340, BASE = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, ["site/server.mjs"], { env: { ...process.env, PORT: String(PORT), LOG: "runs/tmp/behaviour.jsonl" }, stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => srv.stdout.once("data", r));
const Q = "How do I rate limit an AI chat endpoint per visitor?";
// the rule a site might write: typed (not pasted or set), took over 1.5 s, the pointer moved
const rule = (s) => s.keys >= s.chars * 0.5 && s.ms >= 1500 && s.pointer >= 3;
const styles = {
  "fill-and-click": async (page) => { await page.fill("#q", Q); await page.click("#send"); },
  "type-with-delay": async (page) => { await page.focus("#q"); await page.keyboard.type(Q, { delay: 35 }); await page.click("#send"); },
  "human-like-script": async (page, r) => {
    for (let k = 0; k < 12; k++) await page.mouse.move(100 + r() * 500, 100 + r() * 300, { steps: 4 });
    await page.click("#q");
    for (const ch of Q) { await page.keyboard.type(ch); await page.waitForTimeout(60 + r() * 140); }
    await page.waitForTimeout(400); await page.mouse.move(300, 250, { steps: 8 }); await page.click("#send");
  },
};
let seed = 3; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const b = await chromium.launch({ channel: "chrome", headless: true });
const out = { date: new Date().toISOString(), rule: "keys >= 0.5*chars && ms >= 1500 && pointer >= 3", styles: {} };
for (const [name, fn] of Object.entries(styles)) {
  const runs = [];
  for (let i = 0; i < 10; i++) {
    const page = await (await b.newContext()).newPage();
    await page.goto(`${BASE}/guard/index.html?head=ngram`); await page.evaluate(() => window.guard.ready);
    const t0 = Date.now(); await fn(page, r); await page.waitForFunction(() => window.__last);
    const s = await page.evaluate(() => window.__last.signals);
    runs.push({ ...s, pass: rule(s), wallMs: Date.now() - t0 });
    await page.context().close();
  }
  out.styles[name] = { passed: runs.filter((x) => x.pass).length, of: runs.length, medianWallMs: runs.map((x) => x.wallMs).sort((a, c) => a - c)[5], sample: runs[0] };
  console.log(name, out.styles[name]);
}
await b.close(); srv.kill();
writeFileSync("results/part3-behaviour.json", JSON.stringify(out, null, 1));
