// One tracer provider, up to three destinations:
//   1. always: an OTLP/JSON file in out/ (feeds the local viewer)
//   2. if Phoenix answers on :6006, OTLP/proto to Phoenix
//   3. if LANGFUSE_PUBLIC_KEY + LANGFUSE_SECRET_KEY exist, the Langfuse span processor
import { writeFileSync } from "node:fs";
import { NodeTracerProvider } from "@opentelemetry/sdk-trace-node";
import { SimpleSpanProcessor, BatchSpanProcessor, type ReadableSpan, type SpanExporter, type SpanProcessor } from "@opentelemetry/sdk-trace-base";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-proto";
import { JsonTraceSerializer } from "@opentelemetry/otlp-transformer";
import { LangfuseSpanProcessor } from "@langfuse/otel";
import { getPropagatedAttributesFromContext } from "@langfuse/core";
import type { Context } from "@opentelemetry/api";
import { redact } from "./redact.ts";

// Gotcha: propagateAttributes() only stores values in the OTel context. The Langfuse span processor
// copies them onto each span in onStart(). Without that processor (no keys yet), the file and Phoenix
// exports would miss session, user, tags and trace metadata. This processor does the same copy.
class PropagatedAttributesProcessor implements SpanProcessor {
  onStart(span: any, parent: Context) { span.setAttributes(getPropagatedAttributesFromContext(parent)); }
  onEnd() {}
  async shutdown() {}
  async forceFlush() {}
}

class OtlpJsonFileExporter implements SpanExporter {
  spans: ReadableSpan[] = [];
  path: string;
  constructor(path: string) { this.path = path; }
  export(spans: ReadableSpan[], done: (r: { code: number }) => void) { this.spans.push(...spans); done({ code: 0 }); }
  async shutdown() {
    const bytes = JsonTraceSerializer.serializeRequest(this.spans)!;
    writeFileSync(this.path, JSON.stringify(JSON.parse(new TextDecoder().decode(bytes)), null, 1));
  }
  async forceFlush() {}
}

export const PHOENIX = process.env.PHOENIX_COLLECTOR_ENDPOINT ?? "http://localhost:6006";

async function phoenixUp(): Promise<boolean> {
  try { const r = await fetch(PHOENIX, { signal: AbortSignal.timeout(1500) }); return r.ok; } catch { return false; }
}

export async function startTracing(outFile: string) {
  const processors: SpanProcessor[] = [];
  if (!(process.env.LANGFUSE_PUBLIC_KEY && process.env.LANGFUSE_SECRET_KEY)) processors.push(new PropagatedAttributesProcessor());
  const sinks: string[] = [];
  const file = new OtlpJsonFileExporter(outFile);
  processors.push(new SimpleSpanProcessor(file)); sinks.push(`file:${outFile}`);

  if (process.env.NO_PHOENIX !== "1" && (await phoenixUp())) {
    processors.push(new BatchSpanProcessor(new OTLPTraceExporter({ url: `${PHOENIX}/v1/traces` })));
    sinks.push(`phoenix:${PHOENIX}`);
  }
  const lf = process.env.LANGFUSE_PUBLIC_KEY && process.env.LANGFUSE_SECRET_KEY;
  if (lf) {
    processors.push(new LangfuseSpanProcessor({
      baseUrl: process.env.LANGFUSE_HOST ?? process.env.LANGFUSE_BASE_URL,
      environment: "dev",
      release: "agent-tracing-demo@0.1.0",
      // Defence in depth: we already redact at capture; mask catches anything a library adds later.
      mask: ({ data }) => redact(data),
    }));
    sinks.push("langfuse");
  }

  const provider = new NodeTracerProvider({
    resource: resourceFromAttributes({
      "service.name": "agent-tracing-demo",
      "service.version": "0.1.0",
      "deployment.environment.name": "dev",
    }),
    spanProcessors: processors,
  });
  provider.register();
  return { sinks, langfuse: !!lf, shutdown: () => provider.shutdown() };
}
