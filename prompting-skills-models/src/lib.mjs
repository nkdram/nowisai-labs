import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const skillDir = join(root, "skill", "halden-desk");
export const skillMd = readFileSync(join(skillDir, "SKILL.md"), "utf8");
export const refs = Object.fromEntries(
  readdirSync(join(skillDir, "references")).map((f) => [f.replace(/\.md$/, ""), readFileSync(join(skillDir, "references", f), "utf8")]),
);

// The key is read from the environment at runtime only. It is never printed or written.
export async function chat(body, { retries = 3 } = {}) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) throw new Error("OPENROUTER_API_KEY is not set in the environment");
  let last;
  for (let i = 0; i <= retries; i++) {
    const t0 = performance.now();
    try {
      const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, usage: { include: true } }),
      });
      const j = await r.json();
      const ms = performance.now() - t0;
      if (r.status === 429 || r.status >= 500) { last = new Error(`HTTP ${r.status}`); await new Promise((s) => setTimeout(s, 1500 * (i + 1))); continue; }
      if (!r.ok || j.error) throw new Error(`HTTP ${r.status}: ${JSON.stringify(j.error || j).slice(0, 300)}`);
      return { json: j, ms };
    } catch (e) { last = e; if (i === retries) throw e; await new Promise((s) => setTimeout(s, 1000)); }
  }
  throw last;
}
