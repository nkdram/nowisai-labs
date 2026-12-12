// Sanity-check the task set: the starter must FAIL the hidden check and the reference solution must PASS it.
import { cpSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { TASK_DIR, WORK_DIR, prepare, taskIds, verify } from "./tasks.ts";

let bad = 0;
for (const id of taskIds()) {
  const ws = join(WORK_DIR, "validate", id);
  prepare(id, ws);
  const before = verify(id, ws);
  const ref = join(TASK_DIR, id, "ref");
  if (id === "10-rename") {
    cpSync(join(ref, "api.mjs"), join(ws, "src/api.mjs"));
    for (const f of ["README.md", "src/service.mjs", "src/cli.mjs", "src/db.mjs"]) writeFileSync(join(ws, f), readFileSync(join(ws, f), "utf8").replaceAll("fetchUser", "loadUser"));
    // the reference api.mjs already uses the new name
  } else if (existsSync(ref)) cpSync(ref, ws, { recursive: true });
  const after = verify(id, ws);
  const ok = !before.passed && after.passed;
  if (!ok) bad++;
  console.log(`${ok ? "ok " : "BAD"} ${id}  starter=${before.passed ? "PASS(!)" : "fail"}  reference=${after.passed ? "pass" : "FAIL"}`);
  if (!after.passed) console.log(after.output);
}
process.exit(bad ? 1 : 0);
