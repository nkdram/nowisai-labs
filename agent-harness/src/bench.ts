// Runs each harness N times on the same task through the metering proxy and writes out/results.json.
import { writeFileSync } from "node:fs";
import { startMeter } from "./meter.ts";
import { EXPECTED, MODEL, toolLog } from "./task.ts";

const PRICE = { in: 0.1 / 1e6, out: 0.5 / 1e6, cacheRead: 0.01 / 1e6 }; // OpenRouter list price for the model, $/token
const N = Number(process.env.N ?? 3);
const only = process.argv.slice(2);
const HARNESSES: Record<string, () => Promise<(b: string) => Promise<any>>> = {
  "raw-loop": async () => (await import("./h-raw.ts")).run,
  "ai-sdk": async () => (await import("./h-aisdk.ts")).run,
  "openai-agents": async () => (await import("./h-openai-agents.ts")).run,
  pi: async () => (await import("./h-pi.ts")).run,
  "claude-agent-sdk": async () => (await import("./h-claude-agent-sdk.ts")).run,
  "claude-agent-sdk+preset": async () => { const m = await import("./h-claude-agent-sdk.ts"); return (b: string) => m.run(b, { preset: true }); },
};
const meter = await startMeter(8787);
const results: any[] = [];
for (const [name, load] of Object.entries(HARNESSES)) {
  if (only.length && !only.includes(name)) continue;
  const fn = await load();
  for (let i = 1; i <= N; i++) {
    meter.reset(); toolLog.length = 0;
    const t0 = performance.now();
    let out: any, error: string | undefined;
    try { out = await fn(meter.url); } catch (e: any) { error = String(e?.message ?? e).slice(0, 300); }
    const ms = Math.round(performance.now() - t0);
    const calls = meter.reset();
    const chat = calls.filter((c) => c.status === 200);
    const tok = chat.reduce((a, c) => { a.input += c.input; a.output += c.output; a.cacheRead += c.cacheRead; a.reqBytes += c.reqBytes; return a; }, { input: 0, output: 0, cacheRead: 0, reqBytes: 0 });
    const costList = tok.input * PRICE.in - tok.cacheRead * (PRICE.in - PRICE.cacheRead) + tok.output * PRICE.out;
    const costReported = chat.every((c) => c.cost != null) ? chat.reduce((a, c) => a + (c.cost ?? 0), 0) : null;
    const text = typeof out === "string" ? out : out?.text ?? "";
    const r = { harness: name, run: i, model: MODEL, ok: !error && text.includes(EXPECTED), answer: text.slice(0, 120), error, ms, modelCalls: calls.length, okCalls: chat.length,
      firstCall: chat[0] ? { systemChars: chat[0].systemChars, tools: chat[0].tools, reqBytes: chat[0].reqBytes, input: chat[0].input } : null,
      tokens: tok, costListUsd: Number(costList.toFixed(6)), costReportedUsd: costReported, toolCalls: [...toolLog], reported: out?.reported ?? null,
      calls: calls.map((c) => ({ path: c.path, status: c.status, model: c.model, stream: c.stream, tools: c.tools, systemChars: c.systemChars, messages: c.messages, input: c.input, output: c.output, cacheRead: c.cacheRead, cacheWrite: c.cacheWrite, ms: c.ms })) };
    results.push(r);
    console.log(`${name} #${i} ok=${r.ok} ${ms}ms calls=${calls.length} in=${tok.input} out=${tok.output} cache=${tok.cacheRead} $${r.costListUsd} tools=${toolLog.length} ${error ?? ""} ${text.slice(0, 60).replace(/\n/g, " ")}`);
  }
}
meter.close();
const file = `out/results-${only.join("_") || "all"}${process.env.HARNESS_MODEL ? "-" + MODEL.replace(/[^a-z0-9.]+/gi, "_") : ""}.json`;
writeFileSync(file, JSON.stringify(results, null, 1));
console.log("wrote", file);
