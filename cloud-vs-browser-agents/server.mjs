// Cloud side of the split: a tiny Node server that serves the demo page and runs
// one AI SDK agent (ToolLoopAgent) on OpenRouter. It only ever receives masked text.
// Two extra endpoints exist ONLY as baselines for the benchmark: they send raw text
// or raw audio to the cloud so we can compare latency and cost with the browser path.
import { createServer } from "node:http";
import { readFile, appendFile, mkdir } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { generateText, ToolLoopAgent, Output, stepCountIs, tool } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { z } from "zod";
import { openRouterKey } from "./keyloader.mjs";

const ROOT = fileURLToPath(new URL("./public/", import.meta.url));
const PORT = Number(process.env.PORT || 5181);
const MODEL = process.env.CLOUD_MODEL || "google/gemini-3.1-flash-lite";
const openrouter = createOpenRouter({ apiKey: openRouterKey() });
const model = () => openrouter(MODEL, { usage: { include: true } });

await mkdir(new URL("./results/", import.meta.url), { recursive: true });
const LOG = fileURLToPath(new URL("./results/cloud-calls.jsonl", import.meta.url));

function usageOf(result) {
  const u = result.totalUsage || result.usage || {};
  const steps = result.steps || [result];
  const cost = steps.reduce((sum, s) => sum + (s.providerMetadata?.openrouter?.usage?.cost ?? 0), 0);
  return { inputTokens: u.inputTokens ?? 0, outputTokens: u.outputTokens ?? 0, costUsd: Number(cost.toFixed(6)) };
}
async function log(kind, ms, usage, extra = {}) {
  await appendFile(LOG, JSON.stringify({ at: new Date().toISOString(), kind, model: MODEL, ms, ...usage, ...extra }) + "\n");
}

// --- The cloud agent. Its tools work on placeholder references, never on raw personal data.
const CHARGES = {
  "{{EMAIL_1}}": [
    { id: "ch_901", amount: 120, date: "2026-11-02", plan: "annual" },
    { id: "ch_902", amount: 120, date: "2026-11-02", plan: "annual" },
  ],
};
const supportAgent = new ToolLoopAgent({
  model: model(),
  instructions:
    "You are a billing support agent. Customer details arrive as placeholders like {{NAME_1}} or {{EMAIL_1}}. " +
    "Never ask for the real values and keep placeholders exactly as written in your reply. " +
    "Use tools to look up charges. You may only PROPOSE refunds; a human approves them. Reply in at most 3 sentences.",
  tools: {
    findCharges: tool({
      description: "List recent charges for a customer reference (a placeholder such as {{EMAIL_1}}).",
      inputSchema: z.object({ customerRef: z.string() }),
      execute: async ({ customerRef }) => CHARGES[customerRef] ?? [],
    }),
    proposeRefund: tool({
      description: "Propose a refund for one charge. It waits for a human approval.",
      inputSchema: z.object({ chargeId: z.string(), amount: z.number(), reason: z.string() }),
      execute: async (r) => ({ status: "pending_approval", ...r }),
    }),
  },
  stopWhen: stepCountIs(5),
});

const IntentSchema = z.object({
  intent: z.enum(["refund_request", "cancel_plan", "change_plan", "login_help", "invoice_copy", "general_question"]),
});

const routes = {
  // The real hand-off: masked transcript + local intent go in, an approval-first answer comes out.
  "/api/agent": async ({ maskedText, intent }) => {
    const t0 = performance.now();
    const result = await supportAgent.generate({
      prompt: `Detected intent (on device): ${intent}\nCustomer message (masked): ${maskedText}`,
    });
    const ms = Math.round(performance.now() - t0);
    const usage = usageOf(result);
    const toolCalls = result.steps.flatMap((s) => s.toolCalls.map((c) => c.toolName));
    await log("agent", ms, usage, { steps: result.steps.length, toolCalls });
    return { text: result.text, ms, usage, steps: result.steps.length, toolCalls, sent: { maskedText, intent } };
  },
  // Baseline only: classify intent in the cloud from raw text.
  "/api/cloud-intent": async ({ text }) => {
    const t0 = performance.now();
    const result = await generateText({
      model: model(),
      output: Output.object({ schema: IntentSchema }),
      prompt: `Classify the support message into one intent.\nMessage: ${text}`,
    });
    const ms = Math.round(performance.now() - t0);
    const usage = usageOf(result);
    await log("cloud-intent", ms, usage);
    return { intent: result.output.intent, ms, usage };
  },
  // Baseline only: transcribe raw audio in the cloud (audio input to a multimodal model).
  "/api/cloud-stt": async ({ audioBase64 }) => {
    const t0 = performance.now();
    const result = await generateText({
      model: model(),
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "Transcribe this audio verbatim. Reply with the transcript only." },
            { type: "file", data: audioBase64, mediaType: "audio/wav" },
          ],
        },
      ],
    });
    const ms = Math.round(performance.now() - t0);
    const usage = usageOf(result);
    await log("cloud-stt", ms, usage);
    return { text: result.text.trim(), ms, usage };
  },
};

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wav": "audio/wav", ".css": "text/css" };

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${PORT}`);
    if (req.method === "POST" && routes[url.pathname]) {
      let body = "";
      for await (const chunk of req) body += chunk;
      const out = await routes[url.pathname](JSON.parse(body));
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(out));
      return;
    }
    const path = normalize(join(ROOT, url.pathname === "/" ? "index.html" : url.pathname));
    if (!path.startsWith(normalize(ROOT))) return res.writeHead(403).end();
    const data = await readFile(path);
    res.writeHead(200, { "content-type": TYPES[extname(path)] || "application/octet-stream" }).end(data);
  } catch (err) {
    const status = err.code === "ENOENT" ? 404 : 500;
    if (status === 500) console.error(err.message);
    res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ error: String(err.message) }));
  }
}).listen(PORT, () => console.log(`cloud-vs-browser-agents on http://localhost:${PORT} (cloud model ${MODEL})`));
