import { flushAndShutdown } from "../src/instrumentation.ts";
import { runBrowserAgent } from "./agent.ts";
import { langfuse } from "../src/prompts.ts";

const res = await runBrowserAgent({ sessionId: "lab-session-03" });
const t0 = Date.now();
await langfuse.flush();
await flushAndShutdown();
console.log(JSON.stringify({ ...res, flushMs: Date.now() - t0 }));
