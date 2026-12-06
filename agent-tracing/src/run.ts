// Planner -> builder (tools, tester sub-agent) -> open_pr -> validate -> reviewer, fully traced.
import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { propagateAttributes } from "@langfuse/tracing";
import { startTracing } from "./otel.ts";
import { span, add, zero, type RunCtx } from "./telemetry.ts";
import { runAgent } from "./agents.ts";
import { ledger } from "./llm.ts";
import { loadPrompt, type LoadedPrompt } from "./prompts.ts";
import { seedWorkspace, listFiles, runCheck, WS } from "./tools.ts";
import { redact, totals as redactTotals } from "./redact.ts";

mkdirSync("out", { recursive: true });
const runId = randomUUID();
const tracing = await startTracing(join("out", "trace.otlp.json"));
console.log(`run_id=${runId} sinks=${tracing.sinks.join(", ")}`);

const P = {
  planner: loadPrompt("prompts/planner.md"), tester: loadPrompt("prompts/tester.md"), builder: loadPrompt("prompts/builder.md"), reviewer: loadPrompt("prompts/reviewer.md"),
  rules: [loadPrompt("prompts/governance/no-secrets.md"), loadPrompt("prompts/governance/write-tests.md"), loadPrompt("prompts/governance/house-style.md")],
};

// When Langfuse is connected, register prompts there so generations link to a real prompt version.
let lfClient: any;
async function syncPrompt(p: LoadedPrompt): Promise<LoadedPrompt> {
  if (!tracing.langfuse) return p;
  const { LangfuseClient } = await import("@langfuse/client");
  lfClient ??= new LangfuseClient();
  try { const got = await lfClient.prompt.get(p.name, { cacheTtlSeconds: 0 }); if (got.prompt.trim() === p.body) return { ...p, version: got.version }; } catch {}
  const created = await lfClient.prompt.create({ name: p.name, type: "text", prompt: p.body, labels: ["production"] });
  return { ...p, version: created.version };
}
for (const k of ["planner", "tester", "builder", "reviewer"] as const) P[k] = await syncPrompt(P[k]);
P.rules = await Promise.all(P.rules.map(syncPrompt));

const ctx: RunCtx = {
  project: "nowisai-demo", workflowId: "wf.fix-mask-email", runId, tenantId: "tenant-demo-01",
  sessionId: `sess-${new Date().toISOString().slice(0, 10)}-demo`, env: "dev",
  governance: P.rules.map((r) => `${r.name}@v${r.version}`),
};
const governanceText = P.rules.map((r) => `## ${r.name} v${r.version}\n${r.body}`).join("\n\n");
const M = { planner: "deepseek/deepseek-v4.1-flash", builder: "openai/gpt-5.4-nano", tester: "deepseek/deepseek-v4.1-flash", reviewer: "anthropic/claude-haiku-5.5" };

seedWorkspace("workspace-seed");
const before = new Map(listFiles().map((f) => [f, readFileSync(join(WS, f), "utf8")]));
const task = readFileSync(join(WS, "TASK.md"), "utf8");
const t0 = Date.now();
const scores: any[] = [];

await propagateAttributes({
  userId: "demo-user", sessionId: ctx.sessionId, version: "crew@0.3.0", traceName: "fix-mask-email",
  environment: "dev", tags: ["tenant:tenant-demo-01", "role:engineer", "env:dev"],
  metadata: { project: ctx.project, workflow_id: ctx.workflowId, run_id: runId, tenant_id: ctx.tenantId },
}, () => span("agent", "invoke_workflow fix-mask-email", ctx, {
  role: "orchestrator", stage: "run", purpose: "Plan, build, validate and review one small code change", input: { task },
  attrs: { "gen_ai.operation.name": "invoke_workflow", "gen_ai.agent.name": "fix-mask-email", "gen_ai.agent.invocation.root": true, "gen_ai.conversation.id": ctx.sessionId },
}, async (root) => {
  const total = zero();

  // 1. plan
  const plan = await runAgent(ctx, { name: "planner", role: "planner", stage: "plan", purpose: "Break the task into steps", model: M.planner, prompt: P.planner, system: P.planner.body, tools: [], maxTurns: 1, json: true }, task);
  add(total, plan.usage);

  // 2. build (with a tester sub-agent behind the delegate_tests tool)
  const tester = (instructions: string) => runAgent(ctx, {
    name: "tester", role: "engineer", stage: "build", purpose: "Write and run tests for the builder", model: M.tester, prompt: P.tester,
    system: `${governanceText}\n\n${P.tester.body}`,
    tools: ["read_file", "write_file", "run_check"], maxTurns: 6,
  }, instructions).then((r) => { add(total, r.usage); return r.text; });
  const build = await runAgent(ctx, {
    name: "builder", role: "engineer", stage: "build", purpose: "Implement the change with tools", model: M.builder, prompt: P.builder,
    system: `${governanceText}\n\n${P.builder.body}`,
    tools: ["todo_write", "read_file", "grep", "write_file", "run_check", "delegate_tests"], maxTurns: 10,
  }, `Plan from the planner:\n${plan.text}\n\nTask:\n${task}`, tester);
  add(total, build.usage);

  // 3. open a PR (local patch file)
  const diff = await span("tool", "execute_tool open_pr", ctx, { role: "orchestrator", stage: "pr", purpose: "Write the change as a patch", attrs: { "gen_ai.operation.name": "execute_tool", "gen_ai.tool.name": "open_pr", "gen_ai.tool.type": "function", "tool.name": "open_pr" } }, async (o) => {
    const parts: string[] = [];
    for (const f of listFiles()) { const now = readFileSync(join(WS, f), "utf8"); if (before.get(f) !== now) parts.push(`+++ b/${f}\n` + now.split("\n").map((l) => "+" + l).join("\n")); }
    const d = parts.join("\n");
    writeFileSync("out/pr.patch", d);
    o.output({ files: parts.length, chars: d.length });
    return d;
  });

  // 4. validate: deterministic guardrail on the raw diff (counts what redaction WOULD remove)
  const check = runCheck();
  await span("guardrail", "validate", ctx, { role: "orchestrator", stage: "validate", purpose: "Check passes and no personal data in the diff", input: { check: check.summary } }, async (o) => {
    const found: Record<string, number> = {};
    redact(diff, found);
    o.meta({ check_ok: check.ok, pii_in_diff: JSON.stringify(found) });
    if (!check.ok || Object.keys(found).length) o.warn(`check_ok=${check.ok} pii=${JSON.stringify(found)}`);
    o.output({ check_ok: check.ok, pii_in_diff: found });
  });
  scores.push({ name: "check_passed", value: check.ok ? 1 : 0, dataType: "BOOLEAN", source: "API" });

  // 5. review + score
  const review = await runAgent(ctx, { name: "reviewer", role: "reviewer", stage: "review", purpose: "Review the diff and score it", model: M.reviewer, prompt: P.reviewer, system: P.reviewer.body, tools: [], maxTurns: 1, json: true },
    `Diff:\n${diff.slice(0, 12000)}\n\nCheck output:\n${check.summary}`);
  add(total, review.usage);
  let verdict: any = {};
  try { verdict = JSON.parse(review.text.replace(/^```json\s*|```$/g, "")); } catch { verdict = { verdict: "unparsed", score: 0 }; }
  await span("evaluator", "score review", ctx, { role: "reviewer", stage: "review", purpose: "Record the reviewer verdict as a score", input: verdict }, async (o) => {
    scores.push({ name: "review_score", value: Number(verdict.score ?? 0), dataType: "NUMERIC", source: "EVAL", comment: (verdict.notes ?? []).join(" | ").slice(0, 500) });
    scores.push({ name: "review_verdict", value: verdict.verdict ?? "unknown", dataType: "CATEGORICAL", source: "EVAL" });
    o.output(verdict);
  });

  root.set({ "gen_ai.usage.input_tokens": total.input, "gen_ai.usage.output_tokens": total.output, "gen_ai.usage.cache_read.input_tokens": total.cacheRead });
  root.meta({ cost_usd: Number(total.cost.toFixed(6)), model_calls: total.calls, redactions: JSON.stringify(redactTotals) });
  root.output({ verdict: verdict.verdict, score: verdict.score, check_ok: check.ok });
  if (tracing.langfuse) {
    const { LangfuseClient } = await import("@langfuse/client");
    lfClient ??= new LangfuseClient();
    for (const s of scores) lfClient.score.trace({ otelSpan: root.otel }, { name: s.name, value: s.value, dataType: s.dataType, comment: s.comment });
  }
  const traceId = root.otel.spanContext().traceId;
  writeFileSync("out/scores.json", JSON.stringify({ traceId, scores }, null, 1));
  return traceId;
}));

if (lfClient) await lfClient.flush?.();
await tracing.shutdown();
const sum = ledger.reduce((a, l) => { a.in += l.usage.input; a.out += l.usage.output; a.cache += l.usage.cacheRead; a.cost += l.usage.cost; return a; }, { in: 0, out: 0, cache: 0, cost: 0 });
const result = { runId, wallMs: Date.now() - t0, calls: ledger.length, tokens: sum, redactions: redactTotals, scores, ledger: ledger.map((l) => ({ agent: l.agent, model: l.model, upstream: l.upstream, ms: l.ms, ...l.usage })) };
writeFileSync(`out/run-${runId.slice(0, 8)}.json`, JSON.stringify(result, null, 1));
console.log(JSON.stringify({ wallMs: result.wallMs, calls: result.calls, tokens: sum, redactions: redactTotals, scores }, null, 1));
