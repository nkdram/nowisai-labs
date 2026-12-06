// Baseline: no harness. A hand-written loop over the OpenAI-compatible chat API.
import { MODEL, SYSTEM, PROMPT, SCHEMAS, TOOL_TEXT, getOrder, convertCurrency } from "./task.ts";
export async function run(base: string) {
  const tools = (["get_order", "convert_currency"] as const).map((n) => ({ type: "function", function: { name: n, description: TOOL_TEXT[n], parameters: SCHEMAS[n] } }));
  const messages: any[] = [{ role: "system", content: SYSTEM }, { role: "user", content: PROMPT }];
  for (let i = 0; i < 10; i++) {
    const r = await fetch(`${base}/api/v1/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ model: MODEL, messages, tools, temperature: 0 }) });
    const d: any = await r.json();
    const m = d.choices[0].message; messages.push(m);
    if (!m.tool_calls?.length) return m.content as string;
    for (const tc of m.tool_calls) {
      const a = JSON.parse(tc.function.arguments || "{}");
      const out = tc.function.name === "get_order" ? getOrder(a) : convertCurrency(a);
      messages.push({ role: "tool", tool_call_id: tc.id, content: JSON.stringify(out) });
    }
  }
  return "(max turns)";
}
