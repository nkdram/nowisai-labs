// pi (earendil-works/pi, formerly pi-mono): pi-agent-core Agent on top of pi-ai's unified model API.
import { Agent } from "@earendil-works/pi-agent-core";
import { createModels } from "@earendil-works/pi-ai";
import { openrouterProvider } from "@earendil-works/pi-ai/providers/openrouter";
import { MODEL, SYSTEM, PROMPT, SCHEMAS, TOOL_TEXT, getOrder, convertCurrency } from "./task.ts";

export async function run(base: string) {
  process.env.OPENROUTER_API_KEY = "via-meter"; // the meter swaps in the real key
  const models = createModels();
  models.setProvider(openrouterProvider());
  const found = models.getModel("openrouter", MODEL);
  if (!found) throw new Error(`pi-ai has no catalog entry for ${MODEL}`);
  // pi-ai picks the wire format per model: Claude models on OpenRouter use Anthropic Messages at /api.
  const model = { ...found, baseUrl: found.baseUrl.replace("https://openrouter.ai", base) };
  const mk = (name: "get_order" | "convert_currency", fn: (a: any) => unknown) => ({
    name, label: name, description: TOOL_TEXT[name], parameters: SCHEMAS[name],
    execute: async (_id: string, params: any) => ({ content: [{ type: "text", text: JSON.stringify(fn(params)) }], details: {} }),
  });
  const agent = new Agent({
    initialState: { systemPrompt: SYSTEM, model, tools: [mk("get_order", getOrder), mk("convert_currency", convertCurrency)] as any },
    streamFn: models.streamSimple.bind(models),
  } as any);
  await agent.prompt(PROMPT);
  const err = (agent as any).state?.errorMessage ?? (agent as any).errorMessage;
  if (err) throw new Error(`pi: ${err}`);
  const msgs: any[] = (agent as any).state.messages;
  const last = [...msgs].reverse().find((m) => m.role === "assistant");
  const text = (last?.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
  const usage = msgs.filter((m) => m.role === "assistant").reduce((a, m) => { a.input += m.usage?.input ?? 0; a.output += m.usage?.output ?? 0; a.cost += m.usage?.cost?.total ?? 0; return a; }, { input: 0, output: 0, cost: 0 });
  return { text, reported: usage };
}
