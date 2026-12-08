// A Vercel AI SDK agent whose only hands are a locked-down container. Context and skills are mounted read-only.
// Key: OPENROUTER_API_KEY from the environment, or a dotenv file named by NIA_KEYFILE. Never printed.
import { ToolLoopAgent, tool, isStepCount } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { z } from "zod";
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { resolve, join } from "node:path";

function key(): string {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY;
  const f = process.env.NIA_KEYFILE;
  if (!f || !existsSync(f)) throw new Error("Set OPENROUTER_API_KEY or NIA_KEYFILE");
  const m = readFileSync(f, "utf8").match(/^OPENROUTER_API_KEY=(.*)$/m);
  if (!m) throw new Error("no OPENROUTER_API_KEY in key file");
  return m[1].trim().replace(/^["']|["']$/g, "");
}

const here = resolve(import.meta.dirname);
const ctxDir = join(here, "context");
const dataDir = join(here, "data");
const MODEL = process.env.AGENT_MODEL ?? "anthropic/claude-haiku-5.5";
const IMAGE = process.env.SANDBOX_IMAGE ?? "alpine:3";

// Progressive disclosure: the prompt holds only name + description; read_skill loads the body on demand.
const skills = readdirSync(join(ctxDir, "skills")).map((n) => {
  const body = readFileSync(join(ctxDir, "skills", n, "SKILL.md"), "utf8");
  return { name: n, description: body.match(/^description:\s*(.*)$/m)?.[1] ?? "", body };
});

const calls: string[] = [];
function sandboxExec(cmd: string) {
  calls.push(cmd);
  const args = ["run", "--rm", "--network", "none", "--read-only", "--tmpfs", "/tmp:size=16m",
    "--cap-drop", "ALL", "--security-opt", "no-new-privileges", "--pids-limit", "64", "--memory", "128m", "--cpus", "1",
    "--user", "65534:65534", "-v", `${dataDir}:/data:ro`, "-v", `${ctxDir}:/context:ro`, IMAGE, "sh", "-c", cmd];
  const r = spawnSync("docker", args, { encoding: "utf8", timeout: 30_000, env: { ...process.env, MSYS_NO_PATHCONV: "1" } });
  return { exitCode: r.status, stdout: (r.stdout ?? "").slice(0, 2000), stderr: (r.stderr ?? "").slice(0, 500) };
}

const openrouter = createOpenRouter({ apiKey: key() });
const agent = new ToolLoopAgent({
  model: openrouter(MODEL),
  temperature: 0,
  stopWhen: isStepCount(8),
  instructions: readFileSync(join(ctxDir, "AGENTS.md"), "utf8") +
    "\nAvailable skills:\n" + skills.map((s) => `- ${s.name}: ${s.description}`).join("\n"),
  tools: {
    read_skill: tool({ description: "Load the full text of a skill by name.", inputSchema: z.object({ name: z.string() }),
      execute: async ({ name }) => skills.find((s) => s.name === name)?.body ?? "unknown skill" }),
    sandbox_exec: tool({ description: "Run a shell command in the sandbox. Data is at /data (read-only). No network.",
      inputSchema: z.object({ command: z.string() }), execute: async ({ command }) => sandboxExec(command) }),
  },
});

const t0 = Date.now();
const r = await agent.generate({ prompt: "What is the mean of the price column in sales.csv? Reply with the number only." });
console.log(JSON.stringify({ model: MODEL, answer: r.text.trim(), steps: r.steps.length, sandboxCalls: calls,
  inputTokens: r.totalUsage?.inputTokens, outputTokens: r.totalUsage?.outputTokens, wallMs: Date.now() - t0 }, null, 2));
