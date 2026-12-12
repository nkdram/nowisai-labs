// Harness 3: the OpenCode CLI, non-interactive, with its own tools and system prompt (bash, read, edit, grep, ...).
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./tasks.ts";

const BIN = process.platform === "win32" ? join(ROOT, "node_modules", "@opencode", "cli", "bin", "opencode.exe") : join(ROOT, "node_modules", ".bin", "opencode");

export async function run(base: string, ws: string, prompt: string, model: string, timeoutMs = 480000) {
  writeFileSync(join(ws, "opencode.json"), JSON.stringify({
    $schema: "https://opencode.ai/config.json",
    autoupdate: false, share: "disabled",
    provider: { openrouter: { options: { baseURL: `${base}/api/v1`, apiKey: "via-meter" } } },
  }, null, 1));
  return await new Promise<{ text: string; turns: number; toolCalls: string[]; stop: string }>((resolve) => {
    const p = spawn(BIN, ["run", "--auto", "--format", "json", "-m", `openrouter/${model}`, prompt], { cwd: ws, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, OPENROUTER_API_KEY: "via-meter", OPENCODE_DISABLE_AUTOUPDATE: "1" } });
    let out = ""; p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", () => {});
    let timedOut = false;
    const t = setTimeout(() => { timedOut = true; spawn("taskkill", ["/pid", String(p.pid), "/T", "/F"]).on("error", () => p.kill()); }, timeoutMs);
    p.on("close", () => {
      clearTimeout(t);
      const tools: string[] = []; let text = "";
      for (const line of out.split("\n")) { try { const o = JSON.parse(line); if (o.type === "tool_use" || o.part?.type === "tool") tools.push(o.part?.tool ?? o.tool ?? "tool"); if (o.type === "text") text = o.part?.text ?? text; } catch {} }
      resolve({ text, turns: 0, toolCalls: tools, stop: timedOut ? "timeout" : "exit" });
    });
  });
}
