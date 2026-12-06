// Reads OPENROUTER_API_KEY at runtime. Never prints, logs or writes it.
// Order: env OPENROUTER_API_KEY, then a dotenv file named by NIA_KEYFILE (default ./.env.local, git-ignored).
import { readFileSync, existsSync } from "node:fs";

export function openRouterKey(): string {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY;
  const file = process.env.NIA_KEYFILE ?? ".env.local";
  if (!existsSync(file)) throw new Error("No OPENROUTER_API_KEY in env and no key file (set NIA_KEYFILE).");
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*OPENROUTER_API_KEY\s*=\s*"?([^"\s]+)"?\s*$/);
    if (m) return m[1];
  }
  throw new Error("OPENROUTER_API_KEY not found in key file.");
}
