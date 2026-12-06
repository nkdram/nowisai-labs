// A local metering proxy: every harness talks to http://127.0.0.1:<port>/api/... instead of
// https://openrouter.ai/api/... . We forward the request with the real key added, and record
// request size, tool count, system-prompt size and token usage from the (JSON or SSE) response.
// This measures what each harness ACTUALLY sends, independent of what it reports.
import { createServer, type Server } from "node:http";
import { openRouterKey } from "./key.ts";

export type Call = { path: string; reqBytes: number; tools: number; systemChars: number; messages: number; stream: boolean; model: string; input: number; output: number; cacheRead: number; cacheWrite: number; cost: number | null; status: number; ms: number };

export function startMeter(port = 8787): Promise<{ calls: Call[]; reset: () => Call[]; close: () => void; url: string }> {
  const calls: Call[] = [];
  const KEY = openRouterKey(); // read once: harnesses may overwrite env vars with placeholders later
  const server: Server = createServer(async (req, res) => {
    const t0 = performance.now();
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    let body = Buffer.concat(chunks).toString("utf8");
    let j: any = {};
    try { j = JSON.parse(body); } catch {}
    // Ask OpenRouter to include usage + cost on chat-completions calls.
    if (req.url?.includes("/chat/completions") && j && typeof j === "object") { j.usage = { include: true }; if (j.stream) j.stream_options = { ...(j.stream_options ?? {}), include_usage: true }; body = JSON.stringify(j); }
    const sys = typeof j.system === "string" ? j.system : Array.isArray(j.system) ? j.system.map((b: any) => b.text ?? "").join("") : (j.messages ?? []).filter((m: any) => m.role === "system" || m.role === "developer").map((m: any) => typeof m.content === "string" ? m.content : JSON.stringify(m.content)).join("");
    const headers: Record<string, string> = { "content-type": "application/json", authorization: `Bearer ${KEY}`, "x-title": "nowisai-agent-harness" };
    for (const h of ["anthropic-version", "anthropic-beta", "accept"]) if (req.headers[h]) headers[h] = String(req.headers[h]);
    if (process.env.METER_DEBUG) console.error("[meter]", req.method, req.url, req.headers["anthropic-beta"]);
    let upstream: Response;
    try {
      upstream = await fetch("https://openrouter.ai" + req.url, { method: req.method, headers, body: req.method === "GET" ? undefined : body });
    } catch (e: any) { res.writeHead(502); res.end(String(e)); return; }
    res.writeHead(upstream.status, { "content-type": upstream.headers.get("content-type") ?? "application/json" });
    let text = "";
    const reader = upstream.body!.getReader(); const dec = new TextDecoder();
    for (;;) { const { done, value } = await reader.read(); if (done) break; res.write(value); text += dec.decode(value, { stream: true }); }
    res.end();
    if (process.env.METER_DEBUG && upstream.status >= 400) console.error("[meter] upstream", upstream.status, text.slice(0, 300), "| req head:", body.slice(0, 120), "| enc:", req.headers["content-encoding"]);
    // Pull usage out of JSON or the SSE stream (OpenAI-style and Anthropic-style shapes).
    const u = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: null as number | null };
    const docs = text.trim().startsWith("{") ? [text] : text.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim()).filter((l) => l && l !== "[DONE]");
    for (const d of docs) {
      let o: any; try { o = JSON.parse(d); } catch { continue; }
      const us = o.usage ?? o.message?.usage;
      if (!us) continue;
      if (us.prompt_tokens != null) { u.input = us.prompt_tokens; u.output = us.completion_tokens ?? 0; u.cacheRead = us.prompt_tokens_details?.cached_tokens ?? 0; if (us.cost != null) u.cost = us.cost; }
      else {
        if (us.input_tokens != null) u.input = Math.max(u.input, us.input_tokens + (us.cache_read_input_tokens ?? 0) + (us.cache_creation_input_tokens ?? 0));
        if (us.output_tokens != null) u.output = Math.max(u.output, us.output_tokens);
        if (us.cache_read_input_tokens != null) u.cacheRead = Math.max(u.cacheRead, us.cache_read_input_tokens);
        if (us.cache_creation_input_tokens != null) u.cacheWrite = Math.max(u.cacheWrite, us.cache_creation_input_tokens);
        if (us.cost != null) u.cost = us.cost;
      }
    }
    if (req.method !== "GET" && upstream.status !== 404) calls.push({ path: req.url ?? "", reqBytes: Buffer.byteLength(body), tools: (j.tools ?? []).length, systemChars: sys.length, messages: (j.messages ?? []).length, stream: !!j.stream, model: j.model ?? "", status: upstream.status, ms: Math.round(performance.now() - t0), ...u });
  });
  return new Promise((ok) => server.listen(port, "127.0.0.1", () => ok({ calls, reset: () => calls.splice(0, calls.length), close: () => server.close(), url: `http://127.0.0.1:${port}` })));
}
