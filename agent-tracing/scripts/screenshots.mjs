// Captures the local viewer (and Phoenix if it runs) with Playwright + installed Chrome.
// PLAYWRIGHT_PATH points at any playwright package; defaults to a local install.
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const pw = await import(process.env.PLAYWRIGHT_PATH ? pathToFileURL(resolve(process.env.PLAYWRIGHT_PATH, "index.mjs")).href : "playwright");
const { chromium } = pw.default ?? pw;
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5 });
const base = pathToFileURL(resolve("viewer/index.html")).href;
const shots = (process.argv[2] ? JSON.parse(process.argv[2]) : [
  ["viewer-graph.png", "?view=graph"],
  ["viewer-graph-builder.png", "?view=graph&select=invoke_agent%20builder&tab=metadata"],
  ["viewer-generation-metadata.png", "?view=graph&select=chat%20openai%2Fgpt-5.4-nano&tab=metadata"],
  ["viewer-generation-preview.png", "?view=tree&select=execute_tool%20read_file&tab=preview"],
  ["viewer-tree.png", "?view=tree&tab=scores"],
  ["viewer-timeline.png", "?view=timeline&select=invoke_agent%20tester&tab=metadata"],
  ["viewer-graph-dark.png", "?view=graph&theme=dark&select=validate&tab=metadata"],
]);
for (const [file, q] of shots) {
  if (q.startsWith("http")) await page.goto(q, { waitUntil: "networkidle" }); else await page.goto(base + q);
  await page.waitForTimeout(q.startsWith("http") ? 2500 : 300);
  await page.screenshot({ path: `screenshots/${file}`, fullPage: !q.startsWith("http") });
  console.log("saved", file);
}
await browser.close();
