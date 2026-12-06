import { createOpenRouter } from "@openrouter/ai-sdk-provider";

// The key is read from the environment of the command that runs this file.
// It is never printed, logged or attached to a span.
const apiKey = process.env.OPENROUTER_API_KEY;
if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set in this shell");

const openrouter = createOpenRouter({ apiKey });

export const CHEAP = process.env.CREW_CHEAP_MODEL ?? "openai/gpt-4.1-nano";
export const MAIN = process.env.CREW_MAIN_MODEL ?? "openai/gpt-4.1-mini";

// Ask OpenRouter to report the real cost of each call; we add it up per run to compare with Langfuse.
export const spend = { usd: 0, calls: 0 };
export const model = (id: string) => openrouter.chat(id, { usage: { include: true } });

/** Wrap a model so its first call fails like a rate limit. Used for the retry scenario. */
export function failOnce<T extends object>(m: T): T {
  let armed = true;
  const wrapped = Object.create(m) as any;
  wrapped.doGenerate = async (options: unknown) => {
    if (armed) {
      armed = false;
      const err = new Error("429 Too Many Requests (simulated for the lab)");
      (err as any).statusCode = 429;
      throw err;
    }
    return (m as any).doGenerate(options);
  };
  return wrapped as T;
}
