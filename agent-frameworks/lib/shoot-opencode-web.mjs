// Opens the local OpenCode web app, signs in with the throwaway local server password, and screenshots the session list and the spike session.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_PATH || "playwright");
const url = process.argv[2] || "http://127.0.0.1:4097/";
const pass = readFileSync(process.argv[3] || "runs/ui/.oc-pass", "utf8").trim();
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await page.goto(url, { waitUntil: "networkidle" });
await page.getByText("Use password").click();
await page.waitForTimeout(800);
const inputs = page.locator("input");
console.log("inputs:", await inputs.count());
for (let i = 0; i < await inputs.count(); i++) {
  const el = inputs.nth(i); const t = await el.getAttribute("type"); const ph = await el.getAttribute("placeholder");
  console.log(i, t, ph);
  if (t === "password") await el.fill(pass);
  else if (/url|server|http/i.test(ph || "")) await el.fill(url.replace(/\/$/, ""));
}
await page.screenshot({ path: "runs/ui/oc-login.png" });
await page.getByRole("button", { name: /connect|sign in|continue/i }).first().click();
await page.waitForTimeout(8000);
await page.screenshot({ path: "screenshots/opencode-web-sessions.png" });
const s = page.getByText(/shared-task/i).first();
if (await s.count()) { await s.click(); await page.waitForTimeout(20000); await page.mouse.wheel(0, -4000); await page.waitForTimeout(2000); await page.screenshot({ path: "screenshots/opencode-web-session.png" }); }
console.log("done", page.url());
await browser.close();
