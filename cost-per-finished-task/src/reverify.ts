// Re-run the CURRENT hidden check on the saved workspaces of some tasks and update results.jsonl.
// Used when a check turned out to be wrong (flaky timer, or asserting something the spec never said).
// The first verdict is kept in `passedFirstCheck`; `recheck` says why.
// Usage: node src/reverify.ts "<reason>" 07 09
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT, verify } from "./tasks.ts";

const [reason, ...prefixes] = process.argv.slice(2);
const OUT = join(ROOT, "out", "results.jsonl"), WORK = join(tmpdir(), "cpft-work");
const dirs = readdirSync(WORK);
const rows = readFileSync(OUT, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
let changed = 0, checked = 0;
for (const r of rows) {
  if (!prefixes.some((p) => r.task.startsWith(p))) continue;
  const m = dirs.filter((d) => d.startsWith(`${r.harness}-${r.task.slice(0, 2)}-${r.effort}-${r.rep}-`));
  if (m.length !== 1) { console.log("no unique workspace for", r.task, r.harness, r.effort, r.rep, m.length); continue; }
  const v = verify(r.task, join(WORK, m[0])); checked++;
  r.passedFirstCheck ??= r.passed;
  r.recheck = reason;
  if (v.passed !== r.passed) { changed++; r.passed = v.passed; r.checkTail = v.passed ? "" : v.output.slice(-400); }
}
writeFileSync(OUT, rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
console.log(`rechecked ${checked}, verdict changed on ${changed}`);
