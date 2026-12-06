// OpenAI Agents SDK (JS): Agent + tool() with zod, run() loop, OpenRouter through the Chat Completions model.
import { Agent, run as runAgent, tool, setTracingDisabled, OpenAIChatCompletionsModel } from "@openai/agents";
import OpenAI from "openai";
import { z } from "zod";
import { MODEL, SYSTEM, PROMPT, TOOL_TEXT, getOrder, convertCurrency } from "./task.ts";

export async function run(base: string) {
  setTracingDisabled(true); // otherwise traces go to OpenAI's dashboard and need an OpenAI key
  const client = new OpenAI({ apiKey: "via-meter", baseURL: `${base}/api/v1` });
  const agent = new Agent({
    name: "order-assistant",
    instructions: SYSTEM,
    model: new OpenAIChatCompletionsModel(client as any, MODEL),
    modelSettings: { temperature: 0 },
    tools: [
      tool({ name: "get_order", description: TOOL_TEXT.get_order, parameters: z.object({ order_id: z.string() }), execute: async (a) => JSON.stringify(getOrder(a)) }),
      tool({ name: "convert_currency", description: TOOL_TEXT.convert_currency, parameters: z.object({ amount: z.number(), from: z.string(), to: z.string() }), execute: async (a) => JSON.stringify(convertCurrency(a)) }),
    ],
  });
  const r = await runAgent(agent, PROMPT, { maxTurns: 10 });
  return { text: String(r.finalOutput ?? ""), reported: { input: r.state?.usage?.inputTokens, output: r.state?.usage?.outputTokens } };
}
