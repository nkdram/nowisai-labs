// Workspace tools. Every call becomes an execute_tool span (Langfuse type "tool").
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync, existsSync, cpSync, rmSync } from "node:fs";
import { join, dirname, resolve, relative, sep } from "node:path";
import { spawnSync } from "node:child_process";
import { span, captureOn, type RunCtx } from "./telemetry.ts";
import { redact, redactText } from "./redact.ts";

export const WS = resolve("workspace");

function safe(p: string) {
  const full = resolve(WS, p);
  if (!full.startsWith(WS + sep) && full !== WS) throw new Error(`path escapes workspace: ${p}`);
  return full;
}
export function listFiles(dir = WS): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (f === "node_modules") return [];
    return statSync(p).isDirectory() ? listFiles(p) : [relative(WS, p).replaceAll("\\", "/")];
  });
}

export const todos: string[] = [];

export function runCheck(): { ok: boolean; summary: string } {
  // Custom check: run node:test under Node's permission model (read-only to the workspace,
  // no child processes, no writes) and scan the code for raw personal data.
  const r = spawnSync(process.execPath, ["--permission", `--allow-fs-read=${WS}`, "--test", "--test-isolation=none"], { cwd: WS, encoding: "utf8", timeout: 20_000 });
  const out = (r.stdout ?? "") + (r.stderr ?? "");
  const pass = Number(out.match(/ℹ pass (\d+)/)?.[1] ?? 0), fail = Number(out.match(/ℹ fail (\d+)/)?.[1] ?? 0);
  const leaks = listFiles().filter((f) => f.endsWith(".js")).filter((f) => /\b4111[ -]?1111/.test(readFileSync(join(WS, f), "utf8")));
  const failing = out.split("\n").filter((l) => l.includes("✖") || l.includes("AssertionError") || l.includes("Error:")).slice(0, 8).join("\n");
  const ok = r.status === 0 && fail === 0 && pass > 0 && leaks.length === 0;
  return { ok, summary: `tests pass=${pass} fail=${fail}; card-number literals in code: ${leaks.length}${failing ? "\n" + failing : ""}` };
}

export const TOOL_DEFS: Record<string, any> = {
  todo_write: { name: "todo_write", description: "Record or replace your todo list.", parameters: { type: "object", properties: { items: { type: "array", items: { type: "string" } } }, required: ["items"] } },
  read_file: { name: "read_file", description: "Read a UTF-8 file from the workspace.", parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] } },
  grep: { name: "grep", description: "Search workspace files for a regular expression. Returns matching lines as path:line: text.", parameters: { type: "object", properties: { pattern: { type: "string" } }, required: ["pattern"] } },
  write_file: { name: "write_file", description: "Create or overwrite a workspace file.", parameters: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"] } },
  run_check: { name: "run_check", description: "Run the project check: node:test under a read-only sandbox plus a personal-data scan. Returns pass/fail counts.", parameters: { type: "object", properties: {} } },
  delegate_tests: { name: "delegate_tests", description: "Hand test writing to the tester sub-agent. Give it the module path and the behaviour to cover.", parameters: { type: "object", properties: { instructions: { type: "string" } }, required: ["instructions"] } },
};
export const toolSchemas = (names: string[]) => names.map((n) => ({ type: "function", function: TOOL_DEFS[n] }));

export async function execTool(ctx: RunCtx, agent: string, stage: string, call: { id: string; name: string; args: any }, delegate?: (instructions: string) => Promise<string>): Promise<string> {
  return span("tool", `execute_tool ${call.name}`, ctx, {
    role: agent, stage, purpose: TOOL_DEFS[call.name]?.description ?? "unknown tool",
    input: call.args,
    attrs: {
      "gen_ai.operation.name": "execute_tool", "gen_ai.tool.name": call.name, "gen_ai.tool.type": "function",
      "gen_ai.tool.call.id": call.id, "gen_ai.agent.name": agent, "gen_ai.conversation.id": ctx.sessionId, "tool.name": call.name,
      ...(captureOn ? { "gen_ai.tool.call.arguments": JSON.stringify(redact(call.args)).slice(0, 4000) } : {}),
    },
  }, async (o) => {
    let result: string;
    try {
      const a = call.args ?? {};
      switch (call.name) {
        case "todo_write": todos.splice(0, todos.length, ...(a.items ?? [])); result = `saved ${todos.length} todos`; break;
        case "read_file": result = readFileSync(safe(a.path), "utf8"); break;
        case "grep": {
          const re = new RegExp(a.pattern, "i"); const hits: string[] = [];
          for (const f of listFiles()) readFileSync(join(WS, f), "utf8").split("\n").forEach((l, i) => { if (re.test(l)) hits.push(`${f}:${i + 1}: ${l}`); });
          result = hits.slice(0, 30).join("\n") || "no matches"; break;
        }
        case "write_file": { const p = safe(a.path); mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, a.content ?? ""); result = `wrote ${a.path} (${(a.content ?? "").length} chars)`; break; }
        case "run_check": { const c = runCheck(); o.meta({ check_ok: c.ok }); if (!c.ok) o.warn("check failed"); result = (c.ok ? "PASS " : "FAIL ") + c.summary; break; }
        case "delegate_tests": result = delegate ? await delegate(a.instructions ?? "") : "no tester available"; break;
        default: result = `unknown tool ${call.name}`; o.warn(result);
      }
    } catch (e: any) { result = `error: ${e.message}`; o.warn(result); }
    o.output(result);
    if (captureOn) o.set({ "gen_ai.tool.call.result": redactText(result).slice(0, 4000) });
    return result;
  });
}

export function seedWorkspace(seed: string) {
  if (existsSync(WS)) rmSync(WS, { recursive: true, force: true });
  cpSync(seed, WS, { recursive: true });
}
