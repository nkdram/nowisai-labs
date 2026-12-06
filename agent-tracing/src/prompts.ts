import { readFileSync } from "node:fs";
export type LoadedPrompt = { name: string; version: number; body: string };
export function loadPrompt(path: string): LoadedPrompt {
  const raw = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  const m = raw.match(/^---\nname: (.+)\nversion: (\d+)\n---\n([\s\S]*)$/);
  if (!m) throw new Error(`bad prompt file ${path}`);
  return { name: m[1].trim(), version: Number(m[2]), body: m[3].trim() };
}
