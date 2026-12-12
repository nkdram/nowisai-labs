// What the agent's own tool log says it touched vs what the OS saw it open inside the project.
// "Named" = the file's path or base name appears in some tool call's target (path, command, or grep pattern). Rough by design.
// usage: node tracer/tool-vs-os.mjs [config]   -> results/tool-vs-os.csv
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
const lab = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const cfg = process.argv[2] ?? "open";
const raw = join(lab, "results/raw", cfg);
const rows = ["config,run,tool_calls,project_files_opened,named_in_tool_call,not_named"];
let opened = 0, named = 0;
for (const id of readdirSync(raw).filter((i) => !i.startsWith("probe"))) {
  const d = join(raw, id);
  const s = JSON.parse(readFileSync(join(d, "summary.json"), "utf8"));
  const files = new Set(readFileSync(join(d, "events.csv"), "utf8").split("\n").slice(1).map((l) => l.split(",")).filter((e) => e[2] === "read" && e[3] === "project").map((e) => JSON.parse(e.slice(5, e.length - 1).join(","))).filter((p) => !p.endsWith("/project")));
  const tt = s.toolCalls.map((t) => t.target).join(" ");
  const nm = [...files].filter((p) => tt.includes(p) || tt.includes(p.split("/").pop()));
  opened += files.size; named += nm.length;
  rows.push([cfg, id, s.toolCalls.length, files.size, nm.length, files.size - nm.length].join(","));
}
rows.push([cfg, "TOTAL", "", opened, named, opened - named].join(","));
writeFileSync(join(lab, "results/tool-vs-os.csv"), rows.join("\n"));
console.log(rows.join("\n"));
