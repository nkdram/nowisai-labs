// Runs every cell (task x harness x effort x repetition) through the meter and appends one JSON line per run to out/results.jsonl.
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT, prepare, taskIds, taskPrompt, verify } from "./tasks.ts";
import { startMeter } from "./meter.ts";

const MODEL = process.env.MODEL ?? "openai/gpt-oss-120b";
const HARNESSES = (process.env.HARNESSES ?? "loop,ai-sdk,opencode").split(",");
const EFFORTS = (process.env.EFFORTS ?? "low,medium,high").split(",");
const REPS = (process.env.REPS ?? "1,2").split(",").map(Number);
const TASKS = process.env.TASKS ? process.env.TASKS.split(",") : taskIds();
const CONC = Number(process.env.CONC ?? 4);
const OUT = process.env.OUT ?? join(ROOT, "out", "results.jsonl");
const WORK = join(tmpdir(), "cpft-work");
const RUN_TIMEOUT_MS = 480000;

const done = new Set<string>();
if (existsSync(OUT)) for (const l of readFileSync(OUT, "utf8").split("\n")) { try { const r = JSON.parse(l); done.add(`${r.task}|${r.harness}|${r.effort}|${r.rep}`); } catch {} }
const cells = REPS.flatMap((rep) => TASKS.flatMap((task) => HARNESSES.flatMap((harness) => EFFORTS.map((effort) => ({ task, harness, effort, rep })))))
  .filter((c) => !done.has(`${c.task}|${c.harness}|${c.effort}|${c.rep}`));
console.log(`model=${MODEL} cells to run: ${cells.length} (already done: ${done.size}) concurrency=${CONC}`);

const meter = await startMeter(Number(process.env.PORT ?? 8790));
let spent = 0, finished = 0; const BUDGET = Number(process.env.BUDGET_USD ?? 2);
const impls: Record<string, () => Promise<(b: string, w: string, p: string, m: string) => Promise<any>>> = {
  loop: async () => (await import("./h-loop.ts")).run,
  "ai-sdk": async () => (await import("./h-aisdk.ts")).run,
  opencode: async () => (await import("./h-opencode.ts")).run,
};

async function one(c: { task: string; harness: string; effort: string; rep: number }) {
  const runId = `${c.harness}-${c.task.slice(0, 2)}-${c.effort}-${c.rep}-${Date.now() % 100000}`;
  const ws = join(WORK, runId);
  prepare(c.task, ws);
  const base = meter.register(runId, c.effort);
  const fn = await impls[c.harness]();
  const t0 = performance.now();
  let res: any = null, error: string | undefined;
  try { res = await Promise.race([fn(base, ws, taskPrompt(c.task), MODEL), new Promise((_, rej) => setTimeout(() => rej(new Error("run timeout")), RUN_TIMEOUT_MS + 30000))]); } catch (e: any) { error = String(e?.message ?? e).slice(0, 200); }
  const ms = Math.round(performance.now() - t0);
  const calls = meter.take(runId);
  const v = verify(c.task, ws);
  const ok = calls.filter((x) => x.status === 200);
  const sum = (f: (x: any) => number) => ok.reduce((a, x) => a + f(x), 0);
  const costKnown = ok.length > 0 && ok.every((x) => x.cost != null);
  const rec = {
    date: new Date().toISOString(), model: MODEL, ...c, passed: v.passed, ms, error, stop: res?.stop ?? "error",
    modelCalls: calls.length, failedCalls: calls.length - ok.length, meterRetries: calls.reduce((a, x) => a + x.retries, 0),
    inputTokens: sum((x) => x.input), outputTokens: sum((x) => x.output), reasoningTokens: sum((x) => x.reasoning), cachedTokens: sum((x) => x.cacheRead),
    costUsd: costKnown ? Number(sum((x) => x.cost).toFixed(7)) : null, modelMs: sum((x) => x.ms),
    firstCall: ok[0] ? { tools: ok[0].tools, systemChars: ok[0].systemChars, input: ok[0].input } : null,
    providers: [...new Set(ok.map((x) => x.provider).filter(Boolean))], toolCalls: res?.toolCalls ?? [],
    finalText: String(res?.text ?? "").slice(0, 200), checkTail: v.passed ? "" : v.output.slice(-400),
  };
  appendFileSync(OUT, JSON.stringify(rec) + "\n");
  spent += rec.costUsd ?? 0; finished++;
  console.log(`[${finished}/${cells.length}] ${c.task} ${c.harness} ${c.effort} #${c.rep} ${v.passed ? "PASS" : "fail"} ${(ms / 1000).toFixed(0)}s calls=${calls.length} in=${rec.inputTokens} out=${rec.outputTokens} $${rec.costUsd ?? "?"} total=$${spent.toFixed(3)} ${error ?? ""}`);
}

const queue = [...cells];
await Promise.all(Array.from({ length: CONC }, async () => {
  while (queue.length) {
    if (spent > BUDGET) { console.log("budget stop"); queue.length = 0; break; }
    const c = queue.shift()!; await one(c);
  }
}));
meter.close();
console.log(`done, spent $${spent.toFixed(3)}`);
