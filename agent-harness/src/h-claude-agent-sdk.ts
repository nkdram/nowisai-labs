// Claude Agent SDK: the Claude Code loop as a library. Custom tools live in an in-process MCP server.
// Pointed at OpenRouter's Anthropic-compatible endpoint (through the local meter).
import { query, tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { mkdirSync } from "node:fs";
import { MODEL, SYSTEM, PROMPT, TOOL_TEXT, getOrder, convertCurrency } from "./task.ts";

export async function run(base: string, opts: { preset?: boolean } = {}) {
  const shop = createSdkMcpServer({
    name: "shop", version: "1.0.0",
    tools: [
      tool("get_order", TOOL_TEXT.get_order, { order_id: z.string() }, async (a) => ({ content: [{ type: "text", text: JSON.stringify(getOrder(a)) }] }), { annotations: { readOnlyHint: true } }),
      tool("convert_currency", TOOL_TEXT.convert_currency, { amount: z.number(), from: z.string(), to: z.string() }, async (a) => ({ content: [{ type: "text", text: JSON.stringify(convertCurrency(a)) }] }), { annotations: { readOnlyHint: true } }),
    ],
  });
  const cwd = "out/claude-cwd"; mkdirSync(cwd, { recursive: true });
  let text = "", reported: any = {};
  for await (const m of query({
    prompt: PROMPT,
    options: {
      model: MODEL,
      cwd,
      // Either Claude Code's full system prompt (preset) or our one-liner.
      systemPrompt: opts.preset ? { type: "preset", preset: "claude_code", append: SYSTEM } : SYSTEM,
      tools: [],                       // no built-in tools: only our two MCP tools
      mcpServers: { shop },
      allowedTools: ["mcp__shop__get_order", "mcp__shop__convert_currency"],
      permissionMode: "dontAsk",
      settingSources: [],              // ignore ~/.claude and project settings
      maxTurns: 10,
      env: {
        ...process.env,
        ANTHROPIC_BASE_URL: `${base}/api`, ANTHROPIC_AUTH_TOKEN: "via-meter", ANTHROPIC_API_KEY: "",
        ANTHROPIC_DEFAULT_HAIKU_MODEL: MODEL, ANTHROPIC_DEFAULT_SONNET_MODEL: MODEL, ANTHROPIC_DEFAULT_OPUS_MODEL: MODEL,
        CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", DISABLE_TELEMETRY: "1",
      },
    } as any,
  })) {
    if (m.type === "result") { text = (m as any).result ?? ""; reported = { turns: (m as any).num_turns, cost: (m as any).total_cost_usd, usage: (m as any).usage }; }
  }
  return { text, reported };
}
