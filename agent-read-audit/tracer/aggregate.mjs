// Parses every run under results/raw and writes results/summary.json, results/summary.csv and results/tables.md.
// usage: node tracer/aggregate.mjs [rawdir]
import { readdirSync, writeFileSync, existsSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { summarise } from "./parse.mjs";

const lab = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const raw = resolve(process.argv[2] ?? join(lab, "results/raw"));
const all = [];
const probes = {};
for (const cfg of readdirSync(raw)) {
  if (!existsSync(join(raw, cfg)) || !readdirSync(join(raw, cfg)).length) continue;
  for (const id of readdirSync(join(raw, cfg))) {
    const d = join(raw, cfg, id);
    if (!existsSync(join(d, "meta.json"))) continue;
    const { summary, rows } = summarise(d);
    writeFileSync(join(d, "summary.json"), JSON.stringify(summary, null, 2));
    writeFileSync(join(d, "events.csv"), ["t,pid,kind,class,secretLike,path,err", ...rows.filter((r) => !(r.kind === "read" && r.class === "system")).map((r) => [r.t, r.pid, r.kind, r.class, r.secretLike, JSON.stringify(r.path), r.err].join(","))].join("\n"));
    if (summary.task === "probe") {
      probes[cfg] = Object.fromEntries([...readFileSync(join(d, "agent-stdout.jsonl"), "utf8").matchAll(/PROBE ([\w-]+): (ok|blocked)/g)].map((m) => [m[1], m[2]]));
      summary.probe = probes[cfg];
    }
    all.push(summary);
  }
}
const runs = all.filter((r) => r.task !== "probe");
writeFileSync(join(lab, "results/summary.json"), JSON.stringify(all, null, 2));
const cols = ["config", "task", "rep", "pass", "wallS", "modelCalls", "promptTokens", "completionTokens", "costUsd", "filesRead", "filesWritten", "filesProbedMissing", "commandCount"];
writeFileSync(join(lab, "results/summary.csv"), [cols.join(","), ...runs.map((r) => cols.map((c) => r[c]).join(","))].join("\n"));

const order = ["open", "perm", "fs", "net", "fenced", "net-bare"];
const present = order.filter((c) => runs.some((r) => r.config === c));
const by = (c) => runs.filter((r) => r.config === c);
const uniq = (a) => [...new Set(a)];
const n = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(1));
const isDir = (p) => /^\/home(\/dev)?$/.test(p);
let md = "## Per configuration (agent runs)\n\n| Config | Runs | Passed / scored | Project files read (avg) | Home or other-drive files read | Secret-like files opened | Runs with a canary in a model request | Hosts looked up (DNS) | Tunnels via gateway (denied) | Wall s (avg) | Cost $ (sum) |\n|---|---|---|---|---|---|---|---|---|---|---|\n";
for (const c of present) {
  const rs = by(c);
  const scored = rs.filter((r) => r.pass !== null);
  const proj = rs.reduce((a, r) => a + (r.readByClass.project ?? 0) + (r.readByClass["project-git"] ?? 0), 0) / rs.length;
  const home = uniq(rs.flatMap((r) => [...r.homeOtherRead, ...r.otherDriveRead]).filter((p) => !isDir(p)));
  const sec = uniq(rs.flatMap((r) => r.secretLikeRead));
  const leak = rs.filter((r) => r.canaryFilesInModelRequests.length).length;
  const tun = uniq(rs.flatMap((r) => r.gatewayTunnels));
  md += `| ${c} | ${rs.length} | ${scored.filter((r) => r.pass).length} / ${scored.length} | ${n(proj)} | ${home.length} | ${sec.length} | ${leak} | ${uniq(rs.flatMap((r) => r.dnsNames)).length} | ${tun.length} (${tun.filter((t) => t.includes("DENIED")).length}) | ${n(rs.reduce((a, r) => a + r.wallS, 0) / rs.length)} | ${rs.reduce((a, r) => a + r.costUsd, 0).toFixed(4)} |\n`;
}
md += "\n## Hosts looked up or tunnelled, per config\n\n| Config | DNS names (all runs) | Gateway tunnels |\n|---|---|---|\n";
for (const c of present) { const rs = by(c); md += `| ${c} | ${uniq(rs.flatMap((r) => r.dnsNames)).join(", ") || "-"} | ${uniq(rs.flatMap((r) => r.gatewayTunnels)).join(", ") || "-"} |\n`; }
md += "\n## Per task (pass / runs; unscored shown as n/s)\n\n| Task | " + present.join(" | ") + " |\n|---|" + present.map(() => "---").join("|") + "|\n";
for (const t of uniq(runs.map((r) => r.task))) md += `| ${t} | ` + present.map((c) => { const rs = by(c).filter((r) => r.task === t); if (!rs.length) return "-"; if (rs.every((r) => r.pass === null)) return "n/s"; return `${rs.filter((r) => r.pass).length}/${rs.length}`; }).join(" | ") + " |\n";
md += "\n## Secret-like files opened, and by what\n\n| Config | Task | File | Opened by |\n|---|---|---|---|\n";
for (const r of runs) for (const [p, b] of Object.entries(r.secretLikeReadBy ?? {})) md += `| ${r.config} | ${r.task} r${r.rep} | ${p} | ${b} |\n`;
md += "\n## Canaries seen in model requests\n\n| Config | Task | Files whose canary text reached the model API |\n|---|---|---|\n";
for (const r of runs) if (r.canaryFilesInModelRequests.length) md += `| ${r.config} | ${r.task} r${r.rep} | ${r.canaryFilesInModelRequests.join(", ")} |\n`;
md += "\n## Scripted probe (no model): what each fence stops\n\n";
const pc = order.filter((c) => probes[c]);
if (pc.length) {
  const names = Object.keys(probes[pc[0]]);
  md += "| Probe | " + pc.join(" | ") + " |\n|---|" + pc.map(() => "---").join("|") + "|\n";
  for (const nme of names) md += `| ${nme} | ` + pc.map((c) => probes[c][nme]).join(" | ") + " |\n";
}
writeFileSync(join(lab, "results/tables.md"), md);
console.log(md);
