// Captures Langfuse UI screenshots from the LOCAL instance (org demo-org, project agent-lab) with headless Playwright.
// Usage: node scripts/screenshots.mjs <name> <path> [--full] [--click "text"] [--wait ms]
// Credentials come from .env (never printed). Output goes to screenshots/<name>.png.
import fs from "node:fs";
import { chromium } from "playwright";

const env = Object.fromEntries(
  fs.readFileSync(new URL("../.env", import.meta.url), "utf8").split("\n").filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]),
);
const base = env.LANGFUSE_BASE_URL;
const state = new URL("../.auth.json", import.meta.url).pathname.replace(/^\/([A-Za-z]):/, "$1:");

export async function login(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1, colorScheme: "light" });
  const page = await ctx.newPage();
  await page.goto(`${base}/auth/sign-in`);
  await page.locator("input").nth(0).fill(env.LANGFUSE_INIT_USER_EMAIL);
  await page.locator("input").nth(1).fill(env.LANGFUSE_INIT_USER_PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/(project|organization)\//, { timeout: 30000 });
  return { ctx, page };
}

export async function shot(page, name, { full = false, wait = Number(process.env.SHOT_WAIT ?? 2500) } = {}) {
  await page.waitForFunction(() => !document.querySelector('[class*="animate-pulse"]'), null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(wait);
  fs.mkdirSync(new URL("../screenshots/", import.meta.url), { recursive: true });
  await page.screenshot({ path: new URL(`../screenshots/${name}.png`, import.meta.url).pathname.replace(/^\/([A-Za-z]):/, "$1:"), fullPage: full });
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}`) {
  const [name, path] = process.argv.slice(2);
  const browser = await chromium.launch({ headless: true });
  const { page } = await login(browser);
  await page.goto(`${base}/${path.replace(/^[/]+/, "")}`);
  const click = process.argv.indexOf("--click");
  if (click > 0) await page.getByText(process.argv[click + 1], { exact: false }).first().click();
  await shot(page, name, { full: process.argv.includes("--full") });
  await browser.close();
  console.log("saved", name);
}
