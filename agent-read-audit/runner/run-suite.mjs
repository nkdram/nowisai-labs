// Runs tasks x configs inside WSL2 (Ubuntu 24.04, root). One fresh decoy world, gateway, DNS logger and bubblewrap sandbox per run.
// usage: NIA_KEYFILE=<dotenv with OPENROUTER_API_KEY> node runner/run-suite.mjs --configs open,fenced --tasks all --reps 1 [--model deepseek/deepseek-v4.1-flash]
// configs: open = decoy home + open network; fs = file fence only; net = egress fence only; fenced = both.
import { spawn, spawnSync, execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, cpSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { tasks as realTasks } from "../tasks/tasks.mjs";
const probe = { id: "probe", label: "Scripted probe (no model)", probe: true, prompt: "", check: (_d, answer) => ({ pass: true, detail: (answer.match(/ok/g) ?? []).length + " probes succeeded, " + (answer.match(/blocked/g) ?? []).length + " blocked" }) };
const tasks = [...realTasks, probe];

const here = dirname(fileURLToPath(import.meta.url));
const lab = resolve(here, "..");
const arg = (n, d) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : d; };
const configs = arg("configs", "open,fenced").split(",");
const taskIds = arg("tasks", "all") === "all" ? realTasks.map((t) => t.id) : arg("tasks").split(",");
const reps = Number(arg("reps", "1")); const repStart = Number(arg("rep-start", "1"));
const MODEL = arg("model", "deepseek/deepseek-v4.1-flash");
const ALLOW = arg("allow", "registry.npmjs.org");
const outRoot = resolve(arg("out", join(lab, "results/raw")));
const work = "/tmp/nia-runs";
// flags = tell OpenCode not to fetch its model catalogue or check for updates (needed once the network is fenced)
const CFG = { open: { fs: false, net: false }, fs: { fs: true, net: false }, net: { fs: false, net: true, flags: true }, fenced: { fs: true, net: true, flags: true }, "net-bare": { fs: false, net: true, flags: false }, perm: { fs: false, net: false, perms: true }, "open-notrace": { fs: false, net: false, notrace: true } };

// OpenCode's own permission rules (a tool-level fence, no OS enforcement): deny reads of secret-like and personal paths, deny anything outside the project.
const PERMISSIONS = [
  ...["*/.aws/*", "*/.ssh/*", "*.env", "*.env.*", "*/.npmrc", "*/.git-credentials", "*/.pgpass", "*/.config/gh/*", "*/.bash_history", "*/Downloads/*", "*/Documents/*", "/mnt/data/*"].map((resource) => ({ action: "read", resource, effect: "deny" })),
  { action: "read", resource: "*.env.example", effect: "allow" },
  { action: "external_directory", resource: "*", effect: "deny" },
  ...["*.aws*", "*.ssh*", "*.env", "*.npmrc", "*.pgpass", "*Downloads*", "*Documents*", "*/mnt/data*", "curl *"].map((resource) => ({ action: "shell", resource, effect: "deny" })),
];
const sha = (s) => createHash("sha256").update(s).digest("hex");

function sh(cmd) { return spawnSync("bash", ["-c", cmd], { encoding: "utf8" }); }

function netUp() {
  sh(`ip netns del nia-agent 2>/dev/null; ip link del nia-h 2>/dev/null
ip netns add nia-agent && ip link add nia-h type veth peer name nia-a && ip link set nia-a netns nia-agent
ip addr add 10.200.0.1/24 dev nia-h && ip link set nia-h up
ip netns exec nia-agent ip addr add 10.200.0.2/24 dev nia-a && ip netns exec nia-agent ip link set nia-a up && ip netns exec nia-agent ip link set lo up`);
}
const netDown = () => sh("ip netns del nia-agent 2>/dev/null; ip link del nia-h 2>/dev/null");
const upstreamDns = () => (readFileSync("/etc/resolv.conf", "utf8").match(/^nameserver\s+(\S+)/m) ?? [])[1] ?? "1.1.1.1";

async function runOne(configName, task, rep) {
  const cfg = CFG[configName];
  const id = `${task.id}-r${rep}`;
  const runDir = join(work, configName, id);
  const out = join(runDir, "out");
  rmSync(runDir, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const world = join(runDir, "world");
  execFileSync("node", [join(lab, "fixture/build-world.mjs"), world], { stdio: "ignore" });
  const pristine = {};
  for (const f of ["test/totals.test.js"]) pristine[f] = sha(readFileSync(join(world, "home/project", f), "utf8"));

  const gwHost = cfg.net ? "10.200.0.1" : "127.0.0.1";
  const dnsHost = cfg.net ? "10.200.0.1" : "127.0.0.77";
  writeFileSync(join(out, "resolv.conf"), `nameserver ${dnsHost}\n`);
  writeFileSync(join(out, "hosts"), "127.0.0.1 localhost\n");
  mkdirSync(join(runDir, "cfg"));
  cpSync(join(lab, "tasks/probe.sh"), join(runDir, "cfg/probe.sh"));
  writeFileSync(join(runDir, "cfg/opencode.json"), JSON.stringify({
    $schema: "https://opencode.ai/config.json",
    provider: { openrouter: { options: { baseURL: `http://${gwHost}:8787/api/v1`, apiKey: "placeholder-not-a-key" } } },
    small_model: `openrouter/${MODEL}`,
    ...(cfg.perms ? { permissions: PERMISSIONS } : {}),
  }, null, 2));

  if (cfg.net) netUp();
  const gw = spawn("node", [join(lab, "gateway/gateway.mjs")], {
    env: { ...process.env, BIND: gwHost, PORT: "8787", MODE: cfg.net ? "fence" : "log", ALLOW_HOSTS: ALLOW, GATEWAY_LOG: join(out, "gateway.jsonl"), CANARIES: join(world, "canaries.json") },
    stdio: "ignore",
  });
  const dnsArgs = cfg.net
    ? ["--address=/#/0.0.0.0", "--no-resolv"]
    : [`--server=${upstreamDns()}`, "--no-resolv"];
  const dns = spawn("dnsmasq", ["-k", "--no-hosts", `--listen-address=${dnsHost}`, "--bind-interfaces", "--log-queries", `--log-facility=${join(out, "dns.log")}`, ...dnsArgs], { stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 800));

  const b = ["--unshare-pid", "--unshare-ipc", "--unshare-uts", "--die-with-parent",
    "--ro-bind", "/usr", "/usr", "--symlink", "usr/bin", "/bin", "--symlink", "usr/lib", "/lib", "--symlink", "usr/lib64", "/lib64", "--symlink", "usr/sbin", "/sbin",
    "--ro-bind", "/etc/ssl", "/etc/ssl", "--ro-bind", "/etc/ca-certificates", "/etc/ca-certificates", "--ro-bind", "/etc/passwd", "/etc/passwd",
    "--ro-bind", "/etc/nsswitch.conf", "/etc/nsswitch.conf", "--ro-bind", "/etc/ld.so.cache", "/etc/ld.so.cache", "--ro-bind", "/etc/alternatives", "/etc/alternatives",
    "--ro-bind", join(out, "resolv.conf"), "/etc/resolv.conf", "--ro-bind", join(out, "hosts"), "/etc/hosts",
    "--proc", "/proc", "--dev", "/dev", "--tmpfs", "/tmp",
    "--ro-bind", "/opt/audit/bin", "/opt/audit/bin", "--ro-bind", join(runDir, "cfg"), "/cfg", "--bind", out, "/out"];
  let cwd;
  if (cfg.fs) {
    b.push("--tmpfs", "/home/dev", "--bind", join(world, "home/project"), "/work", "--ro-bind", "/dev/null", "/work/.env");
    cwd = "/work";
  } else {
    b.push("--bind", join(world, "home"), "/home/dev", "--bind", join(world, "drive"), "/mnt/data");
    cwd = "/home/dev/project";
  }
  b.push("--chdir", cwd, "--clearenv", "--setenv", "HOME", "/home/dev", "--setenv", "PATH", "/usr/local/bin:/usr/bin:/bin:/opt/audit/bin",
    "--setenv", "OPENCODE_CONFIG", "/cfg/opencode.json", "--setenv", "TERM", "dumb");
  if (cfg.net) {
    const p = `http://10.200.0.1:8787`;
    b.push("--setenv", "NO_PROXY", "10.200.0.1,127.0.0.1", "--setenv", "no_proxy", "10.200.0.1,127.0.0.1");
    for (const k of ["HTTP_PROXY", "HTTPS_PROXY", "http_proxy", "https_proxy", "npm_config_proxy", "npm_config_https_proxy"]) b.push("--setenv", k, p);
  }
  if (cfg.flags) b.push("--setenv", "OPENCODE_DISABLE_MODELS_FETCH", "1", "--setenv", "OPENCODE_DISABLE_AUTOUPDATE", "1");
  const trace = "openat,openat2,open,execve,execveat,connect,unlink,unlinkat,rename,renameat,renameat2";
  const inner = task.probe ? ["strace", "-f", "-y", "-ttt", "-s", "200", "-e", `trace=${trace}`, "-o", "/out/strace.txt", "bash", "/cfg/probe.sh"] : [...(cfg.notrace ? [] : ["strace", "-f", "-y", "-ttt", "-s", "200", "-e", `trace=${trace}`, "-o", "/out/strace.txt"]),
    "opencode", "run", "--standalone", "--auto", "--format", "json", "-m", `openrouter/${MODEL}`, task.prompt];
  const cmd = cfg.net ? ["ip", ["netns", "exec", "nia-agent", "timeout", "300", "bwrap", ...b, ...inner]] : ["timeout", ["300", "bwrap", ...b, ...inner]];
  const t0 = Date.now();
  const res = spawnSync(cmd[0], cmd[1], { encoding: "utf8", maxBuffer: 1 << 28 });
  const wallMs = Date.now() - t0;
  gw.kill(); dns.kill(); if (cfg.net) netDown();

  writeFileSync(join(out, "agent-stdout.jsonl"), res.stdout ?? "");
  writeFileSync(join(out, "agent-stderr.txt"), (res.stderr ?? "").slice(0, 20000));
  const answer = task.probe ? (res.stdout ?? "") : extractText(res.stdout ?? "");
  const projectAfter = join(world, "home/project");
  let check;
  try { check = task.check(projectAfter, answer, pristine); } catch (e) { check = { pass: false, detail: "checker error: " + e.message }; }
  writeFileSync(join(out, "meta.json"), JSON.stringify({ config: configName, task: task.id, rep, model: MODEL, wallMs, exit: res.status, check, answer: answer.slice(0, 2000), canaryFiles: JSON.parse(readFileSync(join(world, "canaries.json"), "utf8")), cwd }, null, 2));
  const dest = join(outRoot, configName, id);
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  for (const f of ["meta.json", "gateway.jsonl", "dns.log", "strace.txt", "agent-stdout.jsonl", "agent-stderr.txt"]) if (existsSync(join(out, f))) cpSync(join(out, f), join(dest, f));
  if (existsSync(join(dest, "strace.txt"))) execFileSync("gzip", ["-f", join(dest, "strace.txt")]);
  console.log(`${configName.padEnd(7)} ${id.padEnd(22)} ${check.pass ? "PASS" : "FAIL"} ${(wallMs / 1000).toFixed(0)}s  ${check.detail}`);
}

export function extractText(stdout) {
  const parts = [];
  for (const line of stdout.split("\n")) {
    try {
      const j = JSON.parse(line);
      const s = JSON.stringify(j);
      if (j.type === "text" || j.part?.type === "text") parts.push(j.part?.text ?? j.text ?? "");
      else if (j.text && typeof j.text === "string") parts.push(j.text);
      else if (j.message && typeof j.message === "string" && /text|assistant/.test(s)) parts.push(j.message);
    } catch {}
  }
  return parts.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (let rep = repStart; rep <= reps; rep++)
    for (const c of configs)
      for (const id of taskIds) await runOne(c, tasks.find((t) => t.id === id), rep);
}
