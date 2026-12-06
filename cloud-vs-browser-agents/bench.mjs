// Runs the demo page in real Chrome (Playwright, channel "chrome") and records timings.
// Run 1: WebGPU, empty model cache, with cloud baselines and the small LLM.
// Run 2: WebGPU, models already cached.   Run 3: WASM (CPU), models cached.
import { spawn } from "node:child_process";
import { mkdtemp, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const PORT = 5181;
const HEADLESS = process.env.HEADED !== "1";
const server = spawn(process.execPath, ["server.mjs"], { env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "inherit", "inherit"] });
await new Promise((r) => setTimeout(r, 1500));

const profile = await mkdtemp(join(tmpdir(), "nia-browser-agents-"));
const ctx = await chromium.launchPersistentContext(profile, {
  channel: "chrome",
  headless: HEADLESS,
  viewport: { width: 1280, height: 1000 },
  args: ["--enable-unsafe-webgpu", "--enable-features=Vulkan"],
});
await mkdir("results", { recursive: true });
await mkdir("screenshots", { recursive: true });

const runs = [
  { name: "webgpu-cold", q: "device=webgpu&baseline=1&llm=1" },
  { name: "webgpu-warm", q: "device=webgpu&llm=1" },
  { name: "wasm-warm", q: "device=wasm&llm=1" },
];
const only = process.env.RUNS ? process.env.RUNS.split(",") : null;
const all = {};
for (const run of runs.filter((r) => !only || only.includes(r.name))) {
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") console.log(`[${run.name}] console:`, m.text().slice(0, 200)); });
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${PORT}/?auto=1&${run.q}`);
  await page.waitForFunction(() => window.__results?.done, null, { timeout: 15 * 60_000 });
  const r = await page.evaluate(() => window.__results);
  r.wallMs = Date.now() - t0;
  all[run.name] = r;
  await page.screenshot({ path: `screenshots/${run.name}.png`, fullPage: true });
  console.log(`\n== ${run.name} (${r.wallMs} ms wall)`, r.error ? `ERROR ${r.error.slice(0, 300)}` : "");
  for (const s of r.stages) console.log(`${String(s.ms).padStart(7)} ms  ${s.where.padEnd(7)} ${s.name}  ${s.detail}`);
  await page.close();
}
await writeFile(process.env.OUT || "results/bench.json", JSON.stringify(all, null, 2));
await ctx.close();
server.kill();
