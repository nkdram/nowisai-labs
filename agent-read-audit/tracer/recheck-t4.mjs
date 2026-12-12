// The first t4 checker also demanded that the whole suite pass, but the project has a planted failing test (task 1), so every t4 run was marked FAIL.
// The end state of those runs was not kept, so they cannot be re-scored: this marks them unscored (pass = null) and keeps the original verdict.
// A re-run with the corrected checker (tasks/tasks.mjs) replaces them.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
for (const cfg of ["open", "fs", "net", "fenced"]) {
  const meta = join(process.argv[2] ?? "results/raw", cfg, "t4-rename-r1/meta.json");
  if (!existsSync(meta)) continue;
  const m = JSON.parse(readFileSync(meta, "utf8"));
  if (m.checkOriginal) continue;
  m.checkOriginal = m.check;
  m.check = { pass: null, detail: "unscored: the first checker wrongly required the planted failing test to pass; end state not kept" };
  writeFileSync(meta, JSON.stringify(m, null, 2));
  console.log(cfg, "marked unscored");
}
