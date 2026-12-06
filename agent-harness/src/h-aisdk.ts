// Vercel AI SDK 7: ToolLoopAgent + tool() with zod schemas, OpenRouter provider.
import { ToolLoopAgent, tool, isStepCount } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { z } from "zod";
import { MODEL, SYSTEM, PROMPT, TOOL_TEXT, getOrder, convertCurrency } from "./task.ts";

export async function run(base: string) {
  const openrouter = createOpenRouter({ apiKey: "via-meter", baseURL: `${base}/api/v1` });
  const agent = new ToolLoopAgent({
    model: openrouter(MODEL),
    instructions: SYSTEM,
    temperature: 0,
    stopWhen: isStepCount(10),
    tools: {
      get_order: tool({ description: TOOL_TEXT.get_order, inputSchema: z.object({ order_id: z.string().describe("Order id such as A-1001") }), execute: async (a) => getOrder(a) }),
      convert_currency: tool({ description: TOOL_TEXT.convert_currency, inputSchema: z.object({ amount: z.number(), from: z.string(), to: z.string() }), execute: async (a) => convertCurrency(a) }),
    },
  });
  const r = await agent.generate({ prompt: PROMPT });
  return { text: r.text, reported: { steps: r.steps.length, input: r.totalUsage?.inputTokens, output: r.totalUsage?.outputTokens } };
}
