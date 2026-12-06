// A parent run that calls a coding agent (OpenCode, separate process) and a browser agent (same process).
//   browser agent: same process, so it nests under the parent span with no extra code.
//   OpenCode: the official plugin starts its own trace, so we link the two both ways:
//     the parent passes its trace id into an OpenCode tag, and records OpenCode's session id on its tool span.
import { spawn } from "node:child_process";
import { flushAndShutdown } from "../src/instrumentation.ts";
import { propagateAttributes, startActiveObservation } from "@langfuse/tracing";
import { runBrowserAgent } from "../browser/agent.ts";
import { langfuse } from "../src/prompts.ts";

const runOpenCode = (env: Record<string, string>) =>
  new Promise<{ code: number; sessionId?: string; steps: number; cost: number }>((resolve) => {
    const p = spawn("bash", ["opencode/run-opencode.sh"], { env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "inherit"] });
    let buf = "", sessionId: string | undefined, steps = 0, cost = 0;
    p.stdout.on("data", (d) => (buf += d));
    p.on("close", (code) => {
      for (const line of buf.split("\n")) {
        try {
          const e = JSON.parse(line);
          sessionId ??= e.sessionID;
          if (e.type === "step_finish") { steps++; cost += e.part?.cost ?? 0; }
        } catch { /* not a JSON line */ }
      }
      resolve({ code: code ?? 1, sessionId, steps, cost });
    });
  });

await propagateAttributes({ traceName: "parent: code then browse", userId: "demo-user-01", sessionId: "lab-session-04", tags: ["parent"] }, () =>
  startActiveObservation("parent", async (root) => {
    root.update({ input: { task: "add a helper to the sample repo, then check the practice site" } });
    await startActiveObservation("run_coding_agent", async (tool) => {
      tool.update({ input: { agent: "opencode", repo: "sample-repo" } });
      const r = await runOpenCode({ LANGFUSE_TRACE_ID: tool.traceId });
      tool.update({ output: { exitCode: r.code, opencodeSessionId: r.sessionId, steps: r.steps, opencodeCostUsd: +r.cost.toFixed(6) } });
    }, { asType: "tool" });
    await startActiveObservation("run_browser_agent", async () => {
      await runBrowserAgent({ standalone: false });
    }, { asType: "tool" });
  }, { asType: "agent" }),
);
await langfuse.flush();
await flushAndShutdown();
console.log("parent done");
