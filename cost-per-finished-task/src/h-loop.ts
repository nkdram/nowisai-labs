// Harness 1: a hand-written loop over the Chat Completions API. About 30 lines, no framework.
import { SYSTEM, TOOL_SPECS, makeTools } from "./agent-tools.ts";

export async function run(base: string, ws: string, prompt: string, model: string, maxTurns = 30) {
  const { call, log } = makeTools(ws);
  const tools = Object.entries(TOOL_SPECS).map(([name, s]) => ({ type: "function", function: { name, description: s.description, parameters: s.parameters } }));
  const messages: any[] = [{ role: "system", content: SYSTEM }, { role: "user", content: prompt }];
  for (let turn = 1; turn <= maxTurns; turn++) {
    const r = await fetch(`${base}/api/v1/chat/completions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ model, messages, tools }) });
    const d: any = await r.json();
    if (!d.choices) throw new Error(`model call failed: ${r.status} ${JSON.stringify(d).slice(0, 200)}`);
    const m = d.choices[0].message;
    messages.push({ role: "assistant", content: m.content ?? "", tool_calls: m.tool_calls, ...(m.reasoning ? { reasoning: m.reasoning } : {}) });
    if (!m.tool_calls?.length) return { text: m.content ?? "", turns: turn, toolCalls: log, stop: "answer" };
    for (const tc of m.tool_calls) {
      let args: any = {}; try { args = JSON.parse(tc.function.arguments || "{}"); } catch {}
      messages.push({ role: "tool", tool_call_id: tc.id, content: call(tc.function.name, args) });
    }
  }
  return { text: "", turns: maxTurns, toolCalls: log, stop: "max-turns" };
}
