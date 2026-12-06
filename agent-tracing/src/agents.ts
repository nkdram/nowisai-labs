import { span, add, zero, type RunCtx, type Usage } from "./telemetry.ts";
import { chat, type Msg, type PromptRef } from "./llm.ts";
import { execTool, toolSchemas } from "./tools.ts";

export type AgentSpec = {
  name: string; role: string; stage: string; purpose: string; model: string;
  prompt: PromptRef; system: string; tools: string[]; maxTurns: number; json?: boolean;
};

// The agent loop: call the model, run any tool calls, feed results back, stop on a plain answer.
export async function runAgent(ctx: RunCtx, spec: AgentSpec, user: string, delegate?: (i: string) => Promise<string>): Promise<{ text: string; usage: Usage; turns: number }> {
  return span("agent", `invoke_agent ${spec.name}`, ctx, {
    role: spec.role, stage: spec.stage, purpose: spec.purpose, input: { task: user },
    attrs: { "gen_ai.operation.name": "invoke_agent", "gen_ai.agent.name": spec.name, "gen_ai.request.model": spec.model, "gen_ai.conversation.id": ctx.sessionId, "agent.name": spec.name },
  }, async (o) => {
    const total = zero();
    const messages: Msg[] = [{ role: "system", content: spec.system }, { role: "user", content: user }];
    let text = "", turns = 0;
    for (; turns < spec.maxTurns; ) {
      turns++;
      const { message, usage } = await chat(ctx, { agent: spec.name, role: spec.role, stage: spec.stage, purpose: spec.purpose, model: spec.model, prompt: spec.prompt, messages, tools: spec.tools.length ? toolSchemas(spec.tools) : undefined, json: spec.json });
      add(total, usage);
      messages.push({ role: "assistant", content: message.content ?? "", tool_calls: message.tool_calls });
      if (!message.tool_calls?.length) { text = message.content ?? ""; break; }
      for (const tc of message.tool_calls) {
        let args: any = {};
        try { args = JSON.parse(tc.function.arguments || "{}"); } catch { args = { _raw: tc.function.arguments }; }
        const result = await execTool(ctx, spec.name, spec.stage, { id: tc.id, name: tc.function.name, args }, delegate);
        messages.push({ role: "tool", tool_call_id: tc.id, content: result.slice(0, 6000) });
      }
    }
    if (!text) text = "(stopped at max turns)";
    // GenAI semconv recommends usage on invoke_agent; we also roll up cost for attribution by role.
    o.set({
      "gen_ai.usage.input_tokens": total.input, "gen_ai.usage.output_tokens": total.output,
      "gen_ai.usage.cache_read.input_tokens": total.cacheRead,
    });
    o.meta({ turns, model_calls: total.calls, cost_usd: Number(total.cost.toFixed(6)), "gen_ai.usage.cache_read.input_tokens": total.cacheRead });
    o.output(text);
    return { text, usage: total, turns };
  });
}
