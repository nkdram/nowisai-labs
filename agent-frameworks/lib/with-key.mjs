// Runs a command with an OpenRouter key in its environment, and times it.
// The key is read at runtime from the .env-style file named in NIA_KEYFILE, or from an
// OPENROUTER_API_KEY already in the environment. It is never printed or written anywhere.
// Usage: node lib/with-key.mjs [--cwd DIR] [--log FILE] -- <command> [args...]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname } from "node:path";

export function loadKey() {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY;
  const file = process.env.NIA_KEYFILE;
  if (!file) throw new Error("Set OPENROUTER_API_KEY, or NIA_KEYFILE to a .env file that contains it");
  const line = readFileSync(file, "utf8").split(/\r?\n/).find((l) => /^\s*OPENROUTER_API_KEY\s*=/.test(l));
  if (!line) throw new Error(`OPENROUTER_API_KEY not found in ${file}`);
  return line.split("=").slice(1).join("=").trim().replace(/^['"]|['"]$/g, "");
}

const args = process.argv.slice(2);
let cwd = process.cwd(), log = null;
while (args[0] !== "--") {
  const a = args.shift();
  if (a === "--cwd") cwd = args.shift();
  else if (a === "--log") log = args.shift();
  else if (a === undefined) { console.error("missing --"); process.exit(2); }
}
args.shift();
const key = loadKey();
const env = { ...process.env, OPENROUTER_API_KEY: key, LLM_API_KEY: key };
const t0 = performance.now();
const child = spawn(args[0], args.slice(1), { cwd, env, shell: false, stdio: ["ignore", "pipe", "pipe"] });
let out = "";
const scrub = (s) => s.split(key).join("[redacted]");
child.stdout.on("data", (d) => { const s = scrub(d.toString()); out += s; process.stdout.write(s); });
child.stderr.on("data", (d) => { const s = scrub(d.toString()); out += s; process.stderr.write(s); });
child.on("close", (code) => {
  const secs = ((performance.now() - t0) / 1000).toFixed(1);
  const tail = `\n[with-key] exit=${code} wall=${secs}s\n`;
  process.stdout.write(tail);
  if (log) { mkdirSync(dirname(log), { recursive: true }); writeFileSync(log, out + tail); }
  process.exit(code ?? 1);
});
