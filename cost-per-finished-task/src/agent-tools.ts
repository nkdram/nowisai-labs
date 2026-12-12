// The four tools the two library harnesses give the model. OpenCode brings its own (bash, read, edit, ...).
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { runVisible } from "./tasks.ts";

export const SYSTEM = "You are a coding agent working in a small Node.js project (ES modules, no dependencies). Use the tools to read the code, edit files and run the tests. Keep going until the task is done, then reply with one short sentence.";

export const TOOL_SPECS = {
  list_files: { description: "List files in the project (recursively). Optional sub-directory.", parameters: { type: "object", properties: { path: { type: "string" } } } },
  read_file: { description: "Read a text file from the project.", parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] } },
  write_file: { description: "Create or overwrite a file with the full new content.", parameters: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"] } },
  run_tests: { description: "Run the visible tests (node --test test.mjs) and return the output.", parameters: { type: "object", properties: {} } },
} as const;

export function makeTools(ws: string) {
  const safe = (p: string) => { const full = resolve(ws, p ?? "."); if (full !== resolve(ws) && !full.startsWith(resolve(ws) + sep)) throw new Error("path outside the project"); return full; };
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? (n === "node_modules" ? [] : walk(p)) : [relative(ws, p).split(sep).join("/")]; });
  const log: string[] = [];
  const impl: Record<string, (a: any) => string> = {
    list_files: (a) => walk(safe(a?.path ?? ".")).join("\n"),
    read_file: (a) => readFileSync(safe(a.path), "utf8"),
    write_file: (a) => { const f = safe(a.path); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, String(a.content)); return `wrote ${a.path} (${String(a.content).length} chars)`; },
    run_tests: () => runVisible(ws),
  };
  const call = (name: string, args: any): string => {
    log.push(name);
    try { return impl[name](args); } catch (e: any) { return `error: ${String(e?.message ?? e).slice(0, 300)}`; }
  };
  return { call, log };
}
