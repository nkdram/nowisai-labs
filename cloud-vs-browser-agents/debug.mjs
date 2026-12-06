// Debug helper: runs the page once in headless Chrome and prints console output and progress.
// Usage: node debug.mjs "device=webgpu"
import { spawn } from "node:child_process";
import { chromium } from "playwright-core";

const q = process.argv[2] || "device=webgpu";
const server = spawn(process.execPath, ["server.mjs"], { stdio: ["ignore", "inherit", "inherit"] });
await new Promise((r) => setTimeout(r, 1500));
const b = await chromium.launch({ channel: "chrome", headless: process.env.HEADED !== "1", args: ["--enable-unsafe-webgpu"] });
const p = await b.newPage();
p.on("console", (m) => console.log("console", m.type(), m.text().slice(0, 300)));
p.on("pageerror", (e) => console.log("pageerror", e.message.slice(0, 300)));
await p.goto(`http://127.0.0.1:5181/?auto=1&${q}`);
for (let i = 0; i < 60; i++) {
  await new Promise((r) => setTimeout(r, 5000));
  const r = await p.evaluate(() => ({
    s: window.__results?.stages?.map((x) => `${x.name}:${x.ms}`),
    st: document.querySelector("#status").textContent,
    env: window.__results?.env,
    done: window.__results?.done,
    err: window.__results?.error,
  }));
  const line = JSON.stringify(r).slice(0, 900); if (line !== globalThis.__last) console.log(i * 5, line); globalThis.__last = line;
  if (r.done) break;
}
await b.close();
server.kill();
