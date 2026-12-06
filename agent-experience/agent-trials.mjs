// A/B test for AGENT visitors. A real LLM agent (AI SDK ToolLoopAgent on OpenRouter) gets one task
// and a fetch tool, and starts at the home page. Variant A = classic HTML site with JSON-LD.
// Variant B = same site plus an agent experience (Markdown on "/", llms.txt, Markdown alternates).
// Variant C = no agent files, but the human HTML states every fact in plain text (no toggle, no buried terms).
// Metric: task success (all three answers exact), plus tokens, cost, fetches and time.
import { spawn } from "node:child_process";
import { writeFile, mkdir } from "node:fs/promises";
import { ToolLoopAgent, Output, stepCountIs, tool } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { z } from "zod";
import { openRouterKey } from "./keyloader.mjs";
import { TASK } from "./site.mjs";

const PORT = 5182;
const BASE = `http://127.0.0.1:${PORT}`;
const N = Number(process.env.TRIALS || 6);
const MODEL = process.env.AGENT_MODEL || "google/gemini-3.1-flash-lite";
const openrouter = createOpenRouter({ apiKey: openRouterKey() });

// Agents usually turn HTML into text before reading it. Keep JSON-LD, drop scripts, styles and tags.
function readable(body, type) {
  if (!type.includes("html")) return body;
  const ld = [...body.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => `JSON-LD: ${m[1]}`).join("\n");
  const text = body
    .replace(/<script[\s\S]*?<\/script>/g, "")
    .replace(/<style[\s\S]*?<\/style>/g, "")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>/g, " [link $1] ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${ld}\n${text}`;
}

async function trial(variant, i) {
  const session = `${variant}-${i}-${Date.now()}`;
  const fetched = [];
  let bytes = 0;
  const agent = new ToolLoopAgent({
    model: openrouter(MODEL, { usage: { include: true } }),
    instructions: "You are a web research agent. Use fetchPage to read the site. Answer only from what you read. Paths are relative to the site root.",
    tools: {
      fetchPage: tool({
        description: "Fetch a page of the site by path, e.g. / or /pricing. Returns status, content type, Link header and the readable text.",
        inputSchema: z.object({ path: z.string() }),
        execute: async ({ path }) => {
          const r = await fetch(new URL(path, BASE), { headers: { "user-agent": `NowIsAI-LabAgent/1.0 (demo; session=${session})`, "x-lab-variant": variant, "x-lab-session": session, accept: "text/markdown, text/html;q=0.9" } });
          const raw = await r.text();
          const body = readable(raw, r.headers.get("content-type") || "").slice(0, 20000);
          fetched.push(path);
          bytes += body.length;
          return { status: r.status, contentType: r.headers.get("content-type"), link: r.headers.get("link"), body };
        },
      }),
    },
    output: Output.object({ schema: z.object({ teamAnnualPerSeatUsd: z.string(), refundWindowDays: z.string(), cheapestPlanWithSso: z.string() }) }),
    stopWhen: stepCountIs(10),
  });
  const t0 = performance.now();
  let res;
  let error = null;
  try {
    res = await agent.generate({ prompt: `Site: ${BASE}/\nTask: ${TASK.question}\nGive numbers without currency symbols.` });
  } catch (e) {
    error = e.message.slice(0, 200);
  }
  const ms = Math.round(performance.now() - t0);
  let o = {};
  try { o = res?.output || {}; } catch (e) { error = `no structured output (${res?.finishReason}, ${res?.steps?.length} steps): ${(res?.text || "").slice(0, 160)}`; }
  const ok = {
    teamAnnual: String(o.teamAnnualPerSeatUsd ?? "").replace(/[^\d.]/g, "") === TASK.answers.teamAnnual,
    refundDays: String(o.refundWindowDays ?? "").replace(/\D/g, "") === TASK.answers.refundDays,
    ssoPlan: String(o.cheapestPlanWithSso ?? "").toLowerCase().includes("business"),
  };
  const cost = (res?.steps || []).reduce((s, st) => s + (st.providerMetadata?.openrouter?.usage?.cost ?? 0), 0);
  return {
    variant, i, ms, error, answers: o, ok, success: ok.teamAnnual && ok.refundDays && ok.ssoPlan,
    inputTokens: res?.totalUsage?.inputTokens ?? 0, outputTokens: res?.totalUsage?.outputTokens ?? 0, costUsd: Number(cost.toFixed(6)),
    steps: res?.steps?.length ?? 0, fetched, charsRead: bytes,
  };
}

const server = spawn(process.execPath, ["server.mjs"], { env: { ...process.env, PORT: String(PORT) }, stdio: ["ignore", "ignore", "inherit"] });
await new Promise((r) => setTimeout(r, 1200));
const rows = [];
for (let i = 0; i < N; i++) {
  for (const v of ["A", "B", "C"]) {
    const r = await trial(v, i);
    rows.push(r);
    console.log(`${v}#${i} success=${r.success} ${JSON.stringify(r.ok)} in=${r.inputTokens} out=${r.outputTokens} $${r.costUsd} ${r.ms}ms fetched=${r.fetched.join(" ")} ${r.error || ""}`);
  }
}
server.kill();
const sum = (v) => {
  const xs = rows.filter((r) => r.variant === v);
  const med = (k) => xs.map((r) => r[k]).sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  return {
    variant: v, n: xs.length, successRate: xs.filter((r) => r.success).length / xs.length,
    medianInputTokens: med("inputTokens"), medianMs: med("ms"), medianFetches: xs.map((r) => r.fetched.length).sort((a, b) => a - b)[Math.floor(xs.length / 2)],
    totalCostUsd: Number(xs.reduce((s, r) => s + r.costUsd, 0).toFixed(5)),
    perAnswer: { teamAnnual: xs.filter((r) => r.ok.teamAnnual).length, refundDays: xs.filter((r) => r.ok.refundDays).length, ssoPlan: xs.filter((r) => r.ok.ssoPlan).length },
  };
};
const summary = { model: MODEL, at: new Date().toISOString(), A: sum("A"), B: sum("B"), C: sum("C") };
console.log(JSON.stringify(summary, null, 2));
await mkdir("results", { recursive: true });
await writeFile(`results/agent-trials-${MODEL.replace(/[^a-z0-9.]+/gi, "-")}.json`, JSON.stringify({ summary, rows }, null, 2));
