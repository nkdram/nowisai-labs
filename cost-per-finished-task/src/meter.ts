// A local metering proxy. Every harness talks to http://127.0.0.1:<port>/r/<runId>/api/v1 instead of OpenRouter.
// The proxy (1) adds the real key, (2) sets the SAME reasoning effort on every call so no harness decides it,
// (3) asks OpenRouter for usage and cost, (4) records tokens, cost, provider and time per call.
// Harnesses never see the key. Transient 429/5xx answers are retried here and counted, not blamed on the harness.
import { createServer, type Server } from "node:http";
import { openRouterKey } from "./key.ts";

export type Call = { status: number; ms: number; input: number; output: number; reasoning: number; cacheRead: number; cost: number | null; provider: string; model: string; reqBytes: number; tools: number; systemChars: number; stream: boolean; retries: number };
type Run = { effort: string; calls: Call[] };

export async function startMeter(port = 8790) {
  const KEY = openRouterKey(); // read once, never logged
  const runs = new Map<string, Run>();
  const server: Server = createServer(async (req, res) => {
    const t0 = performance.now();
    const m = /^\/r\/([\w-]+)(\/.*)$/.exec(req.url ?? "");
    if (process.env.METER_DEBUG) console.error("[meter]", req.method, req.url); if (!m) { res.writeHead(404); res.end("no run"); return; }
    const run = runs.get(m[1]);
    if (!run) { res.writeHead(410); res.end("unknown run"); return; }
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    let body = Buffer.concat(chunks).toString("utf8");
    let j: any = {};
    try { j = JSON.parse(body); } catch {}
    const isChat = m[2].includes("/chat/completions") && j && typeof j === "object";
    if (isChat) {
      j.usage = { include: true };
      if (j.stream) j.stream_options = { ...(j.stream_options ?? {}), include_usage: true };
      delete j.reasoning_effort;
      j.reasoning = { effort: run.effort };
      body = JSON.stringify(j);
    }
    const sys = (j.messages ?? []).filter((x: any) => x.role === "system" || x.role === "developer").map((x: any) => typeof x.content === "string" ? x.content : JSON.stringify(x.content)).join("");
    let upstream: Response | null = null; let retries = 0;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        upstream = await fetch("https://openrouter.ai" + m[2], { method: req.method, headers: { "content-type": "application/json", authorization: `Bearer ${KEY}`, "x-title": "nowisai-cost-per-finished-task" }, body: req.method === "GET" ? undefined : body });
      } catch { upstream = null; }
      if (upstream && upstream.status !== 429 && upstream.status < 500) break;
      retries++;
      if (attempt < 3) await new Promise((r) => setTimeout(r, 1500 * 2 ** attempt));
    }
    if (!upstream) { res.writeHead(502); res.end("upstream unreachable"); return; }
    res.writeHead(upstream.status, { "content-type": upstream.headers.get("content-type") ?? "application/json" });
    let text = ""; const reader = upstream.body!.getReader(); const dec = new TextDecoder();
    for (;;) { const { done, value } = await reader.read(); if (done) break; res.write(value); text += dec.decode(value, { stream: true }); }
    res.end();
    const u = { input: 0, output: 0, reasoning: 0, cacheRead: 0, cost: null as number | null, provider: "", model: "" };
    const docs = text.trim().startsWith("{") ? [text] : text.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).filter((l) => l && l !== "[DONE]");
    for (const d of docs) {
      let o: any; try { o = JSON.parse(d); } catch { continue; }
      if (o.provider) u.provider = o.provider;
      if (o.model) u.model = o.model;
      const us = o.usage; if (!us) continue;
      u.input = us.prompt_tokens ?? u.input; u.output = us.completion_tokens ?? u.output;
      u.reasoning = us.completion_tokens_details?.reasoning_tokens ?? u.reasoning;
      u.cacheRead = us.prompt_tokens_details?.cached_tokens ?? u.cacheRead;
      if (us.cost != null) u.cost = us.cost;
    }
    if (isChat) run.calls.push({ status: upstream.status, ms: Math.round(performance.now() - t0), ...u, reqBytes: Buffer.byteLength(body), tools: (j.tools ?? []).length, systemChars: sys.length, stream: !!j.stream, retries });
  });
  await new Promise<void>((ok) => server.listen(port, "127.0.0.1", () => ok()));
  return {
    register(runId: string, effort: string) { runs.set(runId, { effort, calls: [] }); return `http://127.0.0.1:${port}/r/${runId}`; },
    take(runId: string): Call[] { const r = runs.get(runId)?.calls ?? []; runs.delete(runId); return r; },
    close() { server.close(); },
  };
}
