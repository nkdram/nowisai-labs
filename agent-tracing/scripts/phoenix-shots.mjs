// Screenshots of the same run inside a local Arize Phoenix (http://localhost:6006).
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
const pw = await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_PATH, "index.mjs")).href);
const { chromium } = pw.default ?? pw;
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5, colorScheme: "light" });
await page.goto("http://localhost:6006/projects", { waitUntil: "commit", timeout: 90000 });
await page.getByText("default", { exact: true }).first().click({ timeout: 60000 });
await page.waitForTimeout(6000);
await page.screenshot({ path: "screenshots/phoenix-traces.png" });
await page.getByText("invoke_workflow fix-mask-email").first().click({ timeout: 60000 });
await page.waitForTimeout(5000);
await page.screenshot({ path: "screenshots/phoenix-trace.png" });
const gen = page.getByText("chat openai/gpt-5.4-nano").first();
if (await gen.count()) { await gen.click(); await page.waitForTimeout(3000); await page.screenshot({ path: "screenshots/phoenix-generation.png" }); }
const attrs = page.getByRole("tab", { name: /attributes/i }).first();
if (await attrs.count()) { await attrs.click(); await page.waitForTimeout(2000); await page.screenshot({ path: "screenshots/phoenix-attributes.png" }); }
await browser.close();
console.log("phoenix screenshots saved");
