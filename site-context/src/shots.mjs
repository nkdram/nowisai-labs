// Saves PNGs of the viewer page into screenshots/. Needs playwright (set PLAYWRIGHT to an index.mjs, or npm i -D playwright).
import { pathToFileURL } from "node:url";
import path from "node:path";
const pw = await import(process.env.PLAYWRIGHT ? pathToFileURL(process.env.PLAYWRIGHT).href : "playwright");
const chromium = pw.chromium ?? pw.default.chromium;
const root = path.resolve(import.meta.dirname, "..");
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 920, height: 900 }, deviceScaleFactor: 2 });
await page.goto(pathToFileURL(path.join(root, "data/viewer.html")).href);
for (const [id, file] of [["search", "search-results"], ["answer", "answer-card"], ["notfound", "not-found-card"], ["crawl", "crawl-terminal"], ["table", "retrieval-table"]]) {
  await page.locator("#" + id).screenshot({ path: path.join(root, "screenshots", file + ".png") });
}
await browser.close();
console.log("screenshots saved");
