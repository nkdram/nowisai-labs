// Harness 2: the Vercel AI SDK ToolLoopAgent with the same four tools.
import { ToolLoopAgent, tool, isStepCount } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { z } from "zod";
import { SYSTEM, TOOL_SPECS, makeTools } from "./agent-tools.ts";

export async function run(base: string, ws: string, prompt: string, model: string, maxSteps = 30) {
  const { call, log } = makeTools(ws);
  const openrouter = createOpenRouter({ apiKey: "via-meter", baseURL: `${base}/api/v1` });
  const agent = new ToolLoopAgent({
    model: openrouter(model),
    instructions: SYSTEM,
    stopWhen: isStepCount(maxSteps),
    tools: {
      list_files: tool({ description: TOOL_SPECS.list_files.description, inputSchema: z.object({ path: z.string().optional() }), execute: async (a) => call("list_files", a) }),
      read_file: tool({ description: TOOL_SPECS.read_file.description, inputSchema: z.object({ path: z.string() }), execute: async (a) => call("read_file", a) }),
      write_file: tool({ description: TOOL_SPECS.write_file.description, inputSchema: z.object({ path: z.string(), content: z.string() }), execute: async (a) => call("write_file", a) }),
      run_tests: tool({ description: TOOL_SPECS.run_tests.description, inputSchema: z.object({}), execute: async () => call("run_tests", {}) }),
    },
  });
  const r = await agent.generate({ prompt });
  return { text: r.text, turns: r.steps.length, toolCalls: log, stop: r.steps.length >= maxSteps ? "max-turns" : "answer" };
}
