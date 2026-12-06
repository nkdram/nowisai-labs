import { flushAndShutdown } from "./instrumentation.ts";
import { runCrew, type Scenario } from "./crew.ts";
import { langfuse } from "./prompts.ts";

const arg = (n: string, d?: string) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const scenario = (arg("scenario", "a") as Scenario);
const writerVersion = arg("prompt-version") ? Number(arg("prompt-version")) : undefined;
const res = await runCrew({
  scenario,
  sessionId: arg("session", "lab-session-01")!,
  userId: "demo-user-01",
  writerVersion,
  runLabel: arg("label", `run-${scenario}`)!,
});
const t0 = Date.now();
await langfuse.flush();
await flushAndShutdown();
console.log(JSON.stringify({ ...res, flushMs: Date.now() - t0 }));
