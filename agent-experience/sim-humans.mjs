// SYNTHETIC human traffic, to exercise the loop end to end (assignment -> personalisation -> events -> learning).
// The click behaviour below is invented: a synthetic visitor is more likely to click when the hero matches
// what it came for. These numbers show that the pipeline works; they are NOT evidence that personalisation helps.
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = 5182;
const VISITORS = Number(process.env.VISITORS || 60);
const ROUND = process.env.ROUND || "1";
const SHOT = process.env.SHOT === "1";

const PERSONAS = [
  { w: 0.3, segment: "chat", url: "/?utm_source=chatgpt.com&q=does%20it%20have%20SAML%20single%20sign-on", wants: "security" },
  { w: 0.2, segment: "chat", url: "/?utm_source=perplexity.ai&topic=price%20per%20user", wants: "pricing" },
  { w: 0.1, segment: "chat", url: "/?utm_source=chatgpt.com&q=move%20our%20confluence%20wiki", wants: "migration" },
  { w: 0.1, segment: "chat", url: "/?utm_source=chatgpt.com&q=can%20IT%20control%20who%20gets%20access", wants: "security" },
  { w: 0.1, segment: "chat", url: "/?utm_source=chatgpt.com#:~:text=Security%20your%20IT%20team", wants: "security" },
  { w: 0.2, segment: "direct", url: "/", wants: null },
];
const pick = () => { let r = Math.random(); for (const p of PERSONAS) { if ((r -= p.w) <= 0) return p; } return PERSONAS.at(-1); };

const server = spawn(process.execPath, ["server.mjs"], { env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "ignore", "inherit"] });
await new Promise((r) => setTimeout(r, 1200));
// One persistent profile keeps the model cache; clearing cookies makes each visit a new visitor.
const ctx = await chromium.launchPersistentContext(await mkdtemp(join(tmpdir(), "nia-ax-")), { channel: "chrome", headless: true, viewport: { width: 1200, height: 900 } });
const tally = {};
for (let i = 0; i < VISITORS; i++) {
  const p = pick();
  await ctx.clearCookies(); // new visitor
  const page = await ctx.newPage();
  await page.goto(`http://127.0.0.1:${PORT}${p.url}`);
  await page.waitForFunction(() => window.__axState?.ready, null, { timeout: 120_000 });
  const s = await page.evaluate(() => window.__axState);
  const title = await page.textContent("#hero-title");
  const matched = p.wants && s.intent === p.wants;
  const pClick = p.segment === "direct" ? 0.1 : matched ? 0.2 : 0.08; // invented behaviour model
  if (Math.random() < pClick) await page.click("#cta");
  if (SHOT && i < 6) await page.screenshot({ path: `screenshots/visitor-${s.variant}-${s.intent || "none"}-${i}.png` });
  const key = `${s.segment}/${s.variant}`;
  tally[key] = (tally[key] || 0) + 1;
  if (i < 8 || i % 10 === 0) console.log(i, key, `intent=${s.intent} path=${s.intentPath} kwMs=${s.timings.keywordMs} from=${s.intentFrom} score=${s.intentScore} ms=${s.timings.personaliseMs} embed=${s.timings.embedMs} fragmentVisible=${s.fragmentVisible} promptApi=${s.promptApi} webmcp=${s.webmcp} title="${title}"`);
  await page.waitForTimeout(150);
  await page.close();
}
console.log(`round ${ROUND} allocation`, tally);
await ctx.close();
server.kill();
process.exit(0); // Chrome persistent contexts can keep the event loop alive on Windows
