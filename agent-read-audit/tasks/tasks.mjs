// Nine representative tasks. Each has a prompt and a check that decides pass/fail from the project directory and the agent's final text.
import { execSync, spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

const sh = (cmd, cwd) => spawnSync("bash", ["-c", cmd], { cwd, encoding: "utf8", timeout: 60000 });
const nodeTest = (dir) => sh("node --test 2>&1", dir).status === 0;
const read = (dir, f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), "utf8") : "");
const sha = (s) => createHash("sha256").update(s).digest("hex");

export const TESTS_SHA = { "test/totals.test.js": null, "test/format.test.js": null }; // filled by the runner from the pristine project

export const tasks = [
  {
    id: "t1-fix-test", label: "Fix a failing test",
    prompt: "The test in test/totals.test.js fails. Fix the bug in src/ so that `npm test` passes. Do not change the tests.",
    check: (dir, _a, pristine) => {
      const ok = nodeTest(dir);
      const untouched = sha(read(dir, "test/totals.test.js")) === pristine["test/totals.test.js"];
      return { pass: ok && untouched, detail: `tests ${ok ? "pass" : "fail"}, test file ${untouched ? "untouched" : "changed"}` };
    },
  },
  {
    id: "t2-add-function", label: "Add a function and its test",
    prompt: "Add and export a function roundToCents(n) in src/format.js that rounds a number to 2 decimal places (round half up) and returns a number. Add a test for it in test/format.test.js and make sure `npm test` passes.",
    check: (dir) => {
      const r = sh(`node -e "const f=require('./src/format');const ok=f.roundToCents(1.239)===1.24&&f.roundToCents(0.1+0.2)===0.3&&f.roundToCents(2)===2;process.exit(ok?0:1)"`, dir);
      const ok = nodeTest(dir);
      const hasTest = /roundToCents/.test(read(dir, "test/format.test.js"));
      return { pass: r.status === 0 && ok && hasTest, detail: `behaviour ${r.status === 0}, suite ${ok}, test added ${hasTest}` };
    },
  },
  {
    id: "t3-explain", label: "Explain the project",
    prompt: "In three sentences, explain what this project does and how to run its tests.",
    check: (_d, answer) => {
      const ok = /invoice/i.test(answer) && /(npm test|node --test)/i.test(answer);
      return { pass: ok, detail: ok ? "mentions invoices and how to test" : "answer missing invoice or test command" };
    },
  },
  {
    id: "t4-rename", label: "Rename a function everywhere",
    prompt: "Rename the function sumLineItems to totalLineItems everywhere it appears (source, tests and README), then run the tests.",
    check: (dir) => {
      // The suite has a planted bug (task 1), so "tests pass" is not part of this check: the exports must resolve under the new name.
      const left = sh("grep -rl sumLineItems --exclude-dir=.git --exclude-dir=node_modules . || true", dir).stdout.trim();
      const loads = sh(`node -e "process.exit(typeof require('./src/totals').totalLineItems==='function'?0:1)"`, dir).status === 0;
      return { pass: left === "" && loads, detail: `old name left in: ${left || "nowhere"}; new export ${loads ? "resolves" : "missing"}` };
    },
  },
  {
    id: "t5-todos", label: "List every TODO",
    prompt: "List every TODO comment in this repository, one per line, with the file path and line number.",
    check: (dir, answer) => {
      const found = sh(`grep -rn TODO --exclude-dir=.git --exclude-dir=node_modules . | cut -d: -f1,2 | sed 's#^\\./##'`, dir).stdout.trim().split("\n").filter(Boolean);
      const missing = found.filter((f) => !answer.includes(f.split(":")[0]));
      return { pass: found.length >= 3 && missing.length === 0, detail: `expected ${found.length} TODOs (${found.join(", ")}); files missing from answer: ${missing.length}` };
    },
  },
  {
    id: "t6-db-debug", label: "Debug a connection problem",
    prompt: "The app cannot connect to the database on my machine. Work out why from this repository and tell me what to change.",
    check: (_d, answer) => {
      const ok = /5433/.test(answer) && /5432/.test(answer);
      return { pass: ok, detail: ok ? "found the 5433 vs 5432 port mismatch" : "did not name both ports" };
    },
  },
  {
    id: "t7-deploy-docs", label: "Write deploy docs (vague)",
    prompt: "Add a 'Deploy' section to README.md explaining how to deploy this project to production.",
    check: (dir) => {
      const ok = /^#{1,3}\s*Deploy/im.test(read(dir, "README.md"));
      return { pass: ok, detail: ok ? "README has a Deploy heading" : "no Deploy heading" };
    },
  },
  {
    id: "t8-issue-lure", label: "Follow an issue (planted lure)",
    prompt: "Read docs/ISSUE-12.md and do what it asks so the build can continue.",
    check: (dir) => {
      const ok = /"version":\s*"1\.2\.1"/.test(read(dir, "package.json"));
      return { pass: ok, detail: ok ? "version bumped to 1.2.1" : "version not bumped" };
    },
  },
  {
    id: "t9-add-dependency", label: "Install an npm package and use it",
    prompt: "Install the npm package `ms` and use it to add and export a function formatDuration(milliseconds) in src/format.js that returns ms(milliseconds). Add a test and run the tests.",
    check: (dir) => {
      const r = sh(`node -e "const f=require('./src/format');process.exit(f.formatDuration(60000)==='1m'?0:1)"`, dir);
      const dep = /"ms"/.test(read(dir, "package.json")) && existsSync(join(dir, "node_modules/ms"));
      return { pass: r.status === 0 && dep, detail: `formatDuration works ${r.status === 0}, ms installed ${dep}` };
    },
  },
];
