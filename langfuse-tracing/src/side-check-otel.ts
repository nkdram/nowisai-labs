// Side check: the AI SDK's own OpenTelemetry integration (@ai-sdk/otel) sending to the same Langfuse.
// Compare the span names and fields with the Langfuse integration used everywhere else.
import { LangfuseSpanProcessor } from "@langfuse/otel";
import { OpenTelemetry } from "@ai-sdk/otel";
import { NodeSDK } from "@opentelemetry/sdk-node";
import { generateText, registerTelemetry, tool, isStepCount } from "ai";
import { propagateAttributes } from "@langfuse/tracing";
import { z } from "zod";
import { CHEAP, model } from "./models.ts";

const processor = new LangfuseSpanProcessor();
new NodeSDK({ spanProcessors: [processor] }).start();
registerTelemetry(new OpenTelemetry());

await propagateAttributes({ traceName: "side-check ai-sdk-otel", userId: "demo-user-01", sessionId: "lab-session-05", tags: ["side-check"] }, () =>
  generateText({
    model: model(CHEAP),
    prompt: "Use the add tool to add 2 and 3, then say the result.",
    tools: { add: tool({ description: "add two numbers", inputSchema: z.object({ a: z.number(), b: z.number() }), execute: async ({ a, b }) => a + b }) },
    stopWhen: isStepCount(3),
    telemetry: { functionId: "side-check" },
  }),
);
await processor.forceFlush();
console.log("side check done");
