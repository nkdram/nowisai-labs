// Thin helpers that write ONE canonical record into three attribute dialects:
//   - OpenTelemetry GenAI semantic conventions (gen_ai.*), the portable layer
//   - Langfuse observation fields (via the Langfuse SDK: type, metadata, usage, cost, prompt link)
//   - OpenInference (openinference.span.kind, llm.*, input.value) so Arize Phoenix renders it richly
import { startActiveObservation } from "@langfuse/tracing";
import { redact } from "./redact.ts";

export const CAPTURE = (process.env.OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT ?? "SPAN_ONLY").toUpperCase();
const captureOn = CAPTURE === "SPAN_ONLY" || CAPTURE === "SPAN_AND_EVENT";

export type RunCtx = {
  project: string; workflowId: string; runId: string; tenantId: string; sessionId: string;
  env: string; governance: string[];
};

export type Usage = { input: number; output: number; cacheRead: number; reasoning: number; cost: number; calls: number };
export const zero = (): Usage => ({ input: 0, output: 0, cacheRead: 0, reasoning: 0, cost: 0, calls: 0 });
export function add(a: Usage, b: Usage) { a.input += b.input; a.output += b.output; a.cacheRead += b.cacheRead; a.reasoning += b.reasoning; a.cost += b.cost; a.calls += b.calls; }

// Our metadata schema. Top-level keys only, so Langfuse can filter on each one.
export function baseMeta(ctx: RunCtx, x: { role: string; stage: string; purpose: string }) {
  return {
    project: ctx.project,
    workflow_id: ctx.workflowId,      // logical id: same for every run of this workflow
    run_id: ctx.runId,                // flight id: unique per execution, shared by every agent in it
    tenant_id: ctx.tenantId,
    capture: captureOn ? "redacted" : "none",
    governance_prompts: ctx.governance,
    role: x.role, stage: x.stage, purpose: x.purpose,
  };
}

const json = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));

type Kind = "agent" | "tool" | "guardrail" | "evaluator" | "chain" | "span";
const OI_KIND: Record<Kind | "generation", string> = { agent: "AGENT", tool: "TOOL", guardrail: "GUARDRAIL", evaluator: "EVALUATOR", chain: "CHAIN", span: "CHAIN", generation: "LLM" };

export async function span<T>(
  kind: Kind, name: string, ctx: RunCtx,
  m: { role: string; stage: string; purpose: string; input?: unknown; attrs?: Record<string, string | number | boolean | string[]> },
  fn: (o: { otel: any; set: (a: Record<string, unknown>) => void; output: (v: unknown) => void; meta: (k: Record<string, unknown>) => void; warn: (msg: string) => void }) => Promise<T>,
): Promise<T> {
  return startActiveObservation(name, async (obs: any) => {
    const t0 = performance.now();
    const meta: Record<string, unknown> = baseMeta(ctx, m);
    obs.otelSpan.setAttributes({ "openinference.span.kind": OI_KIND[kind], ...(m.attrs ?? {}) });
    if (m.input !== undefined) {
      const inp = redact(m.input);
      obs.update({ input: inp });
      obs.otelSpan.setAttributes({ "input.value": json(inp), "input.mime_type": "application/json" });
    }
    const api = {
      otel: obs.otelSpan,
      set: (a: Record<string, unknown>) => obs.otelSpan.setAttributes(a),
      output: (v: unknown) => { const o = redact(v); obs.update({ output: o }); obs.otelSpan.setAttributes({ "output.value": json(o) }); },
      meta: (k: Record<string, unknown>) => Object.assign(meta, k),
      warn: (msg: string) => obs.update({ level: "WARNING", statusMessage: msg }),
    };
    try {
      return await fn(api);
    } catch (e: any) {
      obs.update({ level: "ERROR", statusMessage: String(e?.message ?? e) });
      obs.otelSpan.setAttributes({ "error.type": e?.name ?? "_OTHER" });
      throw e;
    } finally {
      meta.latency_ms = Math.round(performance.now() - t0);
      obs.update({ metadata: meta });
      obs.otelSpan.setAttributes({ metadata: JSON.stringify(meta) }); // OpenInference/Phoenix reads a JSON "metadata" attribute
    }
  }, { asType: kind === "span" ? undefined : kind } as any);
}

export { captureOn };
