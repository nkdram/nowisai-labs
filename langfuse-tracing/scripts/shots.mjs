// Scripted screenshots of the local Langfuse UI. Usage: node scripts/shots.mjs <shotName> [traceId]
import { chromium } from "playwright";
import fs from "node:fs";
import { login, shot } from "./screenshots.mjs";

const base = "http://localhost:3300/project/agent-lab";
const ids = JSON.parse(fs.readFileSync(new URL("../out/ids.json", import.meta.url), "utf8"));
const names = process.argv.slice(2);
const browser = await chromium.launch({ headless: true });
const { ctx, page } = await login(browser);
await page.setViewportSize({ width: 1600, height: 1000 });
const go = async (p) => { await page.setViewportSize({ width: 1600, height: 1000 }); await page.goto(`${base}/${p}`); };
const click = async (text, o = {}) => { await page.getByText(text, { exact: o.exact ?? false }).nth(o.nth ?? 0).click(); await page.waitForTimeout(o.wait ?? 3000); };

const widen = async () => { await page.mouse.move(606, 600); await page.mouse.down(); await page.mouse.move(1180, 600, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(1500); await page.mouse.click(1157, 291); await page.waitForTimeout(1500); };
const open = async (id) => { await go(`traces/${id}`); await page.waitForTimeout(10000); };
const pick = async (re, idx) => { const l = page.getByText(re); const n = await l.count(); await l.nth(idx < 0 ? n + idx : idx).click(); await page.waitForTimeout(3500); };
const shots = {
  async "scores-page"() { await go("scores"); await shot(page, "p2-scores-page", { wait: 15000 }); },
  async "oc-tagged"() { await open(ids.OC2); await shot(page, "p3-opencode-tagged", { wait: 3000 }); },
  async "prompt-metrics"() { await go("prompts/crew%2Fwriter"); await page.setViewportSize({ width: 2100, height: 500 }); await page.waitForTimeout(8000); await click("Metrics", { exact: true }); await shot(page, "p2-prompt-metrics", { wait: 12000 }); },
  async "oc-list"() { await go("traces"); await page.setViewportSize({ width: 2300, height: 700 }); await shot(page, "p3-trace-list", { wait: 20000 }); },
  async "oc-turn"() { await open(ids.OC); await shot(page, "p3-opencode-turn", { wait: 3000 }); },
  async "oc-turn-gen"() { await open(ids.OC); await pick(/^opencode[.]generation$/, 1); await shot(page, "p3-opencode-generation", { wait: 3000 }); },
  async "oc-turn-err"() { await open(ids.OC); await pick(/^edit$/, 0); await shot(page, "p3-opencode-failed-edit", { wait: 3000 }); },
  async "oc-timeline"() { await open(ids.OC); await click("Timeline", { exact: true }); await shot(page, "p3-opencode-timeline", { wait: 5000 }); },
  async "oc-session"() { await go(`sessions/${ids.OC_SESSION}`); await shot(page, "p3-opencode-session", { wait: 15000 }); },
  async "parent"() { await open(ids.PARENT); await shot(page, "p3-parent-tree", { wait: 3000 }); },
  async "parent-tool"() { await open(ids.PARENT); await pick(/^run_coding_agent$/, 0); await shot(page, "p3-parent-coding-tool", { wait: 3000 }); },
  async "oc-tag"() { await go("traces"); await page.waitForTimeout(3000); await page.setViewportSize({ width: 2300, height: 700 }); await shot(page, "p3-trace-list-tag", { wait: 20000 }); },
  async "browser-tree"() { await open(ids.BROW_OK); await shot(page, "p3-browser-tree", { wait: 3000 }); },
  async "browser-act"() { await open(ids.BROW_OK); await pick(/^act 1: fill_and_enter$/, 0); await shot(page, "p3-browser-act-screenshot", { wait: 8000 }); },
  async "browser-verify"() { await open(ids.BROW_OK); await pick(/^verify$/, 0); await shot(page, "p3-browser-verify", { wait: 8000 }); },
  async "browser-fail"() { await open(ids.BROW_FAIL); await pick(/^act 4: check$/, 0); await page.getByText("PNG", { exact: true }).first().click(); await shot(page, "p3-browser-failed-step", { wait: 10000 }); },
  async "browser-observe"() { await open(ids.BROW_OK); await pick(/^observe 3$/, 0); await shot(page, "p3-browser-observe", { wait: 3000 }); },
  async "browser-timeline"() { await open(ids.BROW_OK); await click("Timeline", { exact: true }); await shot(page, "p3-browser-timeline", { wait: 5000 }); },
  async "browser-graph"() { await open(ids.BROW_OK); await click("Graph", { exact: true }); await widen(); await shot(page, "p3-browser-graph", { wait: 4000 }); },
  async "parent-browser"() { await open(ids.PARENT); await pick(/^act 2: fill_and_enter$/, 0); await shot(page, "p3-parent-browser-act", { wait: 8000 }); },
  async "side-check"() { await open(ids.SIDE); await shot(page, "p2-side-check", { wait: 3000 }); },
  async "generation"() { await open(ids.A); await pick(/^chat openai[/]gpt-4[.]1-mini$/, -2); await shot(page, "p2-generation", { wait: 3000 }); },
  async "generation-meta"() { await open(ids.A); await pick(/^chat openai[/]gpt-4[.]1-mini$/, -2); await click("Metadata", { exact: true }); await shot(page, "p2-generation-metadata", { wait: 3000 }); },
  async "tool"() { await open(ids.A); await pick(/^fetch_release_notes$/, 0); await shot(page, "p2-tool", { wait: 3000 }); },
  async "failed"() { await open(ids.B); await pick(/^fetch_release_notes$/, 1); await shot(page, "p2-failed-tool", { wait: 3000 }); },
  async "failed-tree"() { await open(ids.B); await shot(page, "p2-run-b-tree", { wait: 3000 }); },
  async "loop-graph"() { await open(ids.C); await click("Graph", { exact: true }); await click("Aggregated", { exact: true }); await widen(); await shot(page, "p2-loop-graph", { wait: 4000 }); },
  async "loop-tree"() { await open(ids.C); await pick(/^writer round 2$/, 0); await shot(page, "p2-loop-tree", { wait: 3000 }); },
  async "scores"() { await open(ids.A); await click("Scores", { exact: true, nth: 1 }); await shot(page, "p2-scores", { wait: 3000 }); },
  async "prompts"() { await go("prompts"); await shot(page, "p2-prompts", { wait: 12000 }); },
  async "prompt-detail"() { await go("prompts/crew%2Fwriter"); await shot(page, "p2-prompt-writer", { wait: 12000 }); },
  async "sessions"() { await go("sessions"); await shot(page, "p2-sessions", { wait: 12000 }); },
  async "session-detail"() { await go("sessions/lab-session-01"); await shot(page, "p2-session-detail", { wait: 15000 }); },
  async "users"() { await go("users"); await shot(page, "p2-users", { wait: 12000 }); },
  async "nocost"() { await open(ids.NOCOST); await pick(/^chat openai[/]gpt-4[.]1-mini$/, 0); await shot(page, "p2-no-cost", { wait: 3000 }); },
  async "model-defs"() { await go("settings/models"); await shot(page, "p2-models", { wait: 12000 }); },
  async "dashboard"() { await go(""); await shot(page, "p2-home", { wait: 20000 }); },
  async "traces-list"() { await go("traces"); await page.setViewportSize({ width: 2300, height: 900 }); await shot(page, "p2-traces-list", { wait: 20000 }); },
  async "trace-tree"() { await go(`traces/${ids.A}`); await shot(page, "p2-trace-tree", { wait: 12000 }); },
  async "graph"() { await go(`traces/${ids.A}`); await page.waitForTimeout(10000); await click("Graph", { exact: true }); await click("Aggregated", { exact: true }); await widen(); await shot(page, "p2-graph", { wait: 4000 }); },
  async "graph-expanded"() { await go(`traces/${ids.A}`); await page.waitForTimeout(10000); await click("Graph", { exact: true }); await click("Expanded", { exact: true }); await widen(); await shot(page, "p2-graph-expanded", { wait: 4000 }); },
  async "timeline"() { await go(`traces/${ids.A}`); await page.waitForTimeout(10000); await click("Timeline", { exact: true }); await shot(page, "p2-timeline", { wait: 6000 }); },
};
for (const name of names) {
  if (!shots[name]) throw new Error("unknown shot " + name);
  try { await shots[name](); console.log("done", name); } catch (e) { console.log("FAILED", name, String(e.message).split(String.fromCharCode(10))[0]); }
}
await browser.close();
