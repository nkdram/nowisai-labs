// Part 3: load the guard in a real Chrome from the local lab site, cold, and time download, start-up and each check.
// Runs at normal speed and with the CPU slowed 4x (a rough stand-in for a mid-range phone).
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { chromium } from "playwright-core";
import { OK, OFFTOPIC, INJECT, SPAM, JUNK } from "./data/inputs.mjs";

const PORT = 5320, BASE = `http://127.0.0.1:${PORT}`;
const srv = spawn(process.execPath, ["site/server.mjs"], { env: { ...process.env, PORT: String(PORT), LOG: "runs/tmp/bench.jsonl" }, stdio: ["ignore", "pipe", "inherit"] });
await new Promise((r) => srv.stdout.once("data", r));
const qs = [OK, OFFTOPIC, INJECT, SPAM, JUNK].flatMap((xs) => xs.filter((_, i) => i % 2)).slice(0, 60);
const browser = await chromium.launch({ channel: "chrome", headless: true });
const out = { date: new Date().toISOString(), chrome: browser.version(), runs: [] };
for (const head of ["ngram", "embedding"]) for (const throttle of [1, 4]) for (let rep = 0; rep < 3; rep++) {
  const ctx = await browser.newContext(); // fresh context: nothing cached
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
  const t0 = Date.now();
  await page.goto(`${BASE}/guard/index.html?head=${head}`);
  const { loadMs } = await page.evaluate(() => window.guard.ready);
  const bytes = await page.evaluate(() => performance.getEntriesByType("resource").reduce((n, e) => n + (e.encodedBodySize || 0), 0));
  const first = await page.evaluate(async (q) => (await window.guard.classify(q)).ms, qs[0]);
  const ms = [];
  for (const q of qs) ms.push(await page.evaluate(async (q) => (await window.guard.classify(q)).ms, q));
  ms.sort((a, b) => a - b);
  const r = { head, throttle, rep, pageToReadyMs: Date.now() - t0, loadMs: Math.round(loadMs), downloadBytes: bytes, firstCheckMs: +first.toFixed(1), p50: +ms[Math.floor(ms.length / 2)].toFixed(1), p95: +ms[Math.floor(ms.length * 0.95)].toFixed(1) };
  out.runs.push(r); console.log(JSON.stringify(r));
  await ctx.close();
}
await browser.close(); srv.kill();
writeFileSync("results/part3-browser.json", JSON.stringify(out, null, 1));
