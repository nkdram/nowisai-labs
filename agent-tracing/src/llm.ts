// One chat completion through OpenRouter, traced as a GenAI inference span + Langfuse generation.
import { startActiveObservation } from "@langfuse/tracing";
import { openRouterKey } from "./key.ts";
import { redact } from "./redact.ts";
import { baseMeta, captureOn, type RunCtx, type Usage } from "./telemetry.ts";

export type Msg = { role: "system" | "user" | "assistant" | "tool"; content: string | null; tool_calls?: any[]; tool_call_id?: string; name?: string };
export type PromptRef = { name: string; version: number };

export const CATALOG: Record<string, { family: string; vendor: string }> = {
  "deepseek/deepseek-v4.1-flash": { family: "deepseek-v4", vendor: "deepseek" },
  "openai/gpt-5.4-nano": { family: "gpt-5", vendor: "openai" },
  "anthropic/claude-haiku-5.5": { family: "claude-haiku", vendor: "anthropic" },
  "google/gemini-3.1-flash-lite": { family: "gemini-3", vendor: "google" },
};

export const ledger: Array<{ model: string; agent: string; usage: Usage; upstream: string; ms: number }> = [];

export async function chat(ctx: RunCtx, a: {
  agent: string; role: string; stage: string; purpose: string; model: string; prompt: PromptRef;
  messages: Msg[]; tools?: any[]; json?: boolean; temperature?: number;
}): Promise<{ message: Msg; usage: Usage }> {
  return startActiveObservation(`chat ${a.model}`, async (gen: any) => {
    const t0 = performance.now();
    const body: any = {
      model: a.model, messages: a.messages, temperature: a.temperature ?? 0.2,
      usage: { include: true }, max_tokens: 2000,
    };
    if (a.tools?.length) body.tools = a.tools;
    if (a.json) body.response_format = { type: "json_object" };
    if (a.model.startsWith("openai/gpt-5")) body.reasoning = { effort: "low" };

    gen.otelSpan.setAttributes({
      "gen_ai.operation.name": "chat",
      "gen_ai.provider.name": "openrouter",
      "gen_ai.request.model": a.model,
      "gen_ai.request.temperature": body.temperature,
      "gen_ai.request.max_tokens": body.max_tokens,
      "gen_ai.agent.name": a.agent,
      "gen_ai.conversation.id": ctx.sessionId,
      "server.address": "openrouter.ai",
      "openinference.span.kind": "LLM",
      "llm.model_name": a.model, "llm.provider": "openrouter", "llm.system": CATALOG[a.model]?.vendor ?? "unknown",
      "llm.prompt_template.version": String(a.prompt.version),
    });
    const inputMsgs = redact(a.messages);
    if (captureOn) {
      gen.otelSpan.setAttributes({
        "gen_ai.input.messages": JSON.stringify(inputMsgs),
        "input.value": JSON.stringify(inputMsgs), "input.mime_type": "application/json",
      });
      if (a.tools?.length) gen.otelSpan.setAttributes({ "gen_ai.tool.definitions": JSON.stringify(a.tools.map((t) => t.function)) });
    }
    gen.update({ input: captureOn ? inputMsgs : "[content capture off]", model: a.model, modelParameters: { temperature: body.temperature, max_tokens: body.max_tokens } });

    let res: Response | undefined, data: any;
    for (let attempt = 1; attempt <= 3; attempt++) {
      res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${openRouterKey()}`, "Content-Type": "application/json", "X-Title": "nowisai-agent-tracing-demo" },
        body: JSON.stringify(body), signal: AbortSignal.timeout(120_000),
      });
      data = await res.json().catch(() => ({}));
      if (res.ok && data.choices?.length) break;
      if (attempt === 3) throw new Error(`OpenRouter ${res.status}: ${JSON.stringify(data?.error ?? data).slice(0, 300)}`);
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
    const ms = Math.round(performance.now() - t0);
    const u = data.usage ?? {};
    const usage: Usage = {
      input: u.prompt_tokens ?? 0, output: u.completion_tokens ?? 0,
      cacheRead: u.prompt_tokens_details?.cached_tokens ?? 0,
      reasoning: u.completion_tokens_details?.reasoning_tokens ?? 0,
      cost: u.cost ?? 0, calls: 1,
    };
    const choice = data.choices[0];
    const message: Msg = choice.message;
    const outMsg = redact({ role: "assistant", content: message.content, tool_calls: message.tool_calls?.map((t: any) => ({ name: t.function.name, arguments: t.function.arguments })) });

    gen.otelSpan.setAttributes({
      "gen_ai.response.model": data.model ?? a.model,
      "gen_ai.response.id": data.id ?? "",
      "gen_ai.response.finish_reasons": [choice.finish_reason ?? "unknown"],
      "gen_ai.usage.input_tokens": usage.input,
      "gen_ai.usage.output_tokens": usage.output,
      "gen_ai.usage.cache_read.input_tokens": usage.cacheRead,
      "gen_ai.usage.reasoning.output_tokens": usage.reasoning,
      "gen_ai.usage.cost": usage.cost,
      "llm.token_count.prompt": usage.input, "llm.token_count.completion": usage.output,
      "llm.token_count.total": usage.input + usage.output,
      "llm.token_count.prompt_details.cache_read": usage.cacheRead,
      "llm.cost.total": usage.cost,
    });
    if (captureOn) gen.otelSpan.setAttributes({ "gen_ai.output.messages": JSON.stringify([outMsg]), "output.value": JSON.stringify(outMsg), "output.mime_type": "application/json" });

    const cat = CATALOG[a.model] ?? { family: "unknown", vendor: "unknown" };
    const meta = {
      ...baseMeta(ctx, a),
      latency_ms: ms,
      provider: "openrouter",
      upstream_provider: data.provider ?? "unknown",  // who actually served it behind the router
      family: cat.family,
      catalog_model: a.model,
      prompt: `${a.prompt.name}@v${a.prompt.version}`,
      "gen_ai.usage.cache_read.input_tokens": usage.cacheRead,
    };
    gen.otelSpan.setAttributes({ metadata: JSON.stringify(meta) });
    gen.update({
      output: captureOn ? outMsg : "[content capture off]",
      usageDetails: { input: usage.input - usage.cacheRead, cache_read_input_tokens: usage.cacheRead, output: usage.output, total: usage.input + usage.output },
      costDetails: { total: usage.cost },   // ingested cost wins over Langfuse's inferred price
      prompt: { name: a.prompt.name, version: a.prompt.version, isFallback: false },
      metadata: meta,
    });
    ledger.push({ model: a.model, agent: a.agent, usage, upstream: data.provider ?? "unknown", ms });
    return { message, usage };
  }, { asType: "generation" });
}
