// Checks whether Chrome's built-in model (Prompt API) is available, headless and headed.
// It only calls LanguageModel.availability(); it never triggers the multi-GB model download.
import { createServer } from "node:http";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const server = createServer((_, res) => res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>check</title>")).listen(5199);
const out = {};
for (const headless of [true, false]) {
  const ctx = await chromium.launchPersistentContext(await mkdtemp(join(tmpdir(), "nia-pa-")), { channel: "chrome", headless });
  const page = await ctx.newPage();
  await page.goto("http://127.0.0.1:5199/");
  out[headless ? "headless" : "headed"] = await page.evaluate(async () => {
    const r = { version: navigator.userAgent.match(/Chrome\/([\d.]+)/)?.[1] };
    for (const api of ["LanguageModel", "Summarizer", "Translator", "LanguageDetector", "Writer", "Rewriter", "Proofreader"]) {
      try {
        r[api] = typeof self[api] === "undefined" ? "not defined" : await self[api].availability(api === "Translator" ? { sourceLanguage: "en", targetLanguage: "de" } : undefined);
      } catch (e) {
        r[api] = `error: ${e.message.slice(0, 80)}`;
      }
    }
    r.webmcp = Boolean(document.modelContext || navigator.modelContext);
    return r;
  });
  await ctx.close();
}
console.log(JSON.stringify(out, null, 2));
server.close();
