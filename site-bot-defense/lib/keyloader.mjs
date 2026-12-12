// Reads OPENROUTER_API_KEY at runtime without printing or storing it.
// Order: env OPENROUTER_API_KEY, then the dotenv file named in NIA_KEYFILE.
import { readFileSync, existsSync } from "node:fs";

export function openRouterKey() {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY;
  const file = process.env.NIA_KEYFILE;
  if (!file || !existsSync(file)) {
    throw new Error("Set OPENROUTER_API_KEY, or NIA_KEYFILE to a dotenv file that contains it.");
  }
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*(?:export\s+)?OPENROUTER_API_KEY\s*=\s*(.*)\s*$/);
    if (m) return m[1].replace(/^["']|["']$/g, "");
  }
  throw new Error("OPENROUTER_API_KEY not found in NIA_KEYFILE.");
}
