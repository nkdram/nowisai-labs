// Task loading, workspace preparation and the automatic checks.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, "..");
export const TASK_DIR = join(ROOT, "tasks");
export const WORK_DIR = join(ROOT, "out", "work");

export const taskIds = (): string[] => readdirSync(TASK_DIR).filter((d) => existsSync(join(TASK_DIR, d, "prompt.md"))).sort();

export function taskPrompt(id: string): string {
  const spec = readFileSync(join(TASK_DIR, id, "prompt.md"), "utf8").trim();
  return `${spec}\n\nThe project is in the current directory. test.mjs holds visible tests; run them with: node --test test.mjs. Work until they pass and the behaviour above is fully covered (there are extra checks you cannot see). Finish with one short sentence.`;
}

export function prepare(id: string, ws: string): void {
  rmSync(ws, { recursive: true, force: true });
  mkdirSync(ws, { recursive: true });
  cpSync(join(TASK_DIR, id, "start"), ws, { recursive: true });
}

export function runVisible(ws: string, timeoutMs = 20000): string {
  const r = spawnSync(process.execPath, ["--test", "test.mjs"], { cwd: ws, encoding: "utf8", timeout: timeoutMs });
  const out = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim();
  return (out.length > 3500 ? out.slice(0, 1500) + "\n...[cut]...\n" + out.slice(-1800) : out) + `\n[exit ${r.status ?? "timeout"}]`;
}

// The hidden check: copied in only after the agent has finished.
export function verify(id: string, ws: string): { passed: boolean; output: string } {
  cpSync(join(TASK_DIR, id, "check.mjs"), join(ws, "__check.mjs"));
  const r = spawnSync(process.execPath, ["--test", "__check.mjs"], { cwd: ws, encoding: "utf8", timeout: 60000 });
  return { passed: r.status === 0, output: `${r.stdout ?? ""}${r.stderr ?? ""}`.slice(-1500) };
}
