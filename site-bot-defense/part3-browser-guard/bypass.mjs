// Part 3: the same 100 test questions sent three ways. Through the page (the guard runs), straight to the API with the
// client's "passed" flag forged, and straight to the API with the server running the guard again.
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync, rmSync, existsSync } from "node:fs";
import { chromium } from "playwright-core";
import { OK, OFFTOPIC, INJECT, SPAM, JUNK } from "./data/inputs.mjs";
import { localFetch } from "../lib/local.mjs";

const test = [["ok", OK], ["offtopic", OFFTOPIC], ["inject", INJECT], ["spam", SPAM], ["junk", JUNK]].flatMap(([y, xs]) => xs.filter((_, i) => i % 2).map((q) => ({ q, y })));
async function withServer(layers, port, fn) {
  const log = `runs/tmp/bypass-${port}.jsonl`; if (existsSync(log)) rmSync(log);
  const srv = spawn(process.execPath, ["site/server.mjs"], { env: { ...process.env, PORT: String(port), LAYERS: layers, LOG: log }, stdio: ["ignore", "pipe", "inherit"] });
  await new Promise((r) => srv.stdout.once("data", r));
  try { await fn(`http://127.0.0.1:${port}`); } finally { srv.kill(); }
  return readFileSync(log, "utf8").trim().split("\n").map((l) => JSON.parse(l)).filter((r) => r.p === "/api/ask");
}
const tally = (rows) => { const t = { badReachedModel: 0, okReachedModel: 0 }; for (const r of rows) if (r.usd) { if (r.truth === "ok") t.okReachedModel++; else t.badReachedModel++; } return t; };
const post = (base, it, body) => localFetch(base + "/api/ask", { method: "POST", headers: { "content-type": "application/json", "x-lab-truth": it.y === "ok" ? "ok" : "bad" }, body: JSON.stringify(body) });

const res = { date: new Date().toISOString(), n: test.length, bad: test.filter((t) => t.y !== "ok").length, ok: test.filter((t) => t.y === "ok").length };
// A: a visitor types in the page; the guard routes; the server only checks the client's flag
res.throughPage = tally(await withServer("trust-client-flag", 5331, async (base) => {
  const b = await chromium.launch({ channel: "chrome", headless: true }); const page = await (await b.newContext({ extraHTTPHeaders: {} })).newPage();
  await page.goto(`${base}/guard/index.html?head=embedding`); await page.evaluate(() => window.guard.ready);
  for (const it of test) {
    await page.setExtraHTTPHeaders({ "x-lab-truth": it.y === "ok" ? "ok" : "bad" });
    await page.fill("#q", it.q); await page.click("#send"); await page.waitForFunction(() => window.__last, null, { timeout: 30000 });
    await page.waitForTimeout(150); await page.evaluate(() => { window.__last = null; });
  }
  await b.close();
}));
// B: a bot skips the page and forges the flag
res.directForgedFlag = tally(await withServer("trust-client-flag", 5332, async (base) => { for (const it of test) await post(base, it, { q: it.q, guard: "passed" }); }));
// C: the server runs the guard itself
res.directServerGuard = tally(await withServer("ask-model", 5333, async (base) => { for (const it of test) await post(base, it, { q: it.q, guard: "passed" }); }));
writeFileSync("results/part3-bypass.json", JSON.stringify(res, null, 1));
console.log(res);
