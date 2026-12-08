// Grades data/runs.jsonl -> data/graded.jsonl.
// A small model only EXTRACTS the final answer from each response (it never sees the expected value);
// the comparison with the ground truth is plain code. The reply task is checked by code alone.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tasks, checkReply } from "./tasks.mjs";
import { chat, root } from "./lib.mjs";

const runs = readFileSync(join(root, "data", "runs.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const gpath = join(root, "data", "graded.jsonl");
const cache = new Map();
if (existsSync(gpath)) for (const l of readFileSync(gpath, "utf8").trim().split("\n").filter(Boolean)) { const g = JSON.parse(l); cache.set(g.key, g); }
const byId = Object.fromEntries(tasks.map((t) => [t.id, t]));

function contractValid(text) {
  try {
    const t = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
    const j = JSON.parse(t);
    return typeof j === "object" && j !== null && "answer" in j && "reason" in j && Object.keys(j).length === 2;
  } catch { return false; }
}
async function extract(task, text) {
  const { json } = await chat({
    model: "anthropic/claude-haiku-5.5", temperature: 0, max_tokens: 60, reasoning: { enabled: false },
    messages: [{ role: "user", content: `Question: ${task.question}\n\nResponse to grade:\n"""\n${text.slice(0, 6000)}\n"""\n\nWhat single final answer does the response commit to? Reply with only that value: a number (digits only), a weekday, a date as YYYY-MM-DD, a one-word label, or a role name. If it gives no single answer, reply NONE.` }],
  });
  return { value: (json.choices?.[0]?.message?.content || "").trim(), cost: json.usage?.cost || 0 };
}
const norm = (s) => String(s).toLowerCase().replace(/[£,*`"'.]+$/g, "").replace(/^[£*`"']+/g, "").trim();
function same(task, got) {
  if (task.type === "num") { const n = parseFloat(String(got).replace(/[^0-9.\-]/g, "")); return Number.isFinite(n) && Math.abs(n - task.expect) < 0.01; }
  const g = norm(got), e = norm(task.expect);
  if (e === "dpo") return /\bdpo\b|data protection/.test(g);
  return g === e;
}

let gradeCost = 0, i = 0;
const rows = [];
const queue = [...runs];
async function worker() {
  while (queue.length) {
    const r = queue.shift();
    if (cache.has(r.key)) { rows.push(cache.get(r.key)); continue; }
    const task = byId[r.task];
    let correct = false, got = "";
    if (r.error || !r.text) { got = r.error ? "ERROR" : "EMPTY"; }
    else if (task.type === "reply") {
      let t = r.text; try { const j = JSON.parse(r.text.trim().replace(/^```(?:json)?\s*|\s*```$/g, "")); if (j.answer) t = String(j.answer); } catch {}
      correct = checkReply(t); got = correct ? "pass" : "fail";
    } else {
      const x = await extract(task, r.text); gradeCost += x.cost; got = x.value; correct = same(task, got);
    }
    const g = { key: r.key, correct, got, contract: contractValid(r.text || "") };
    rows.push(g); cache.set(r.key, g);
    if (++i % 100 === 0) console.log("graded", i);
  }
}
await Promise.all(Array.from({ length: 6 }, worker));
writeFileSync(gpath, rows.map((g) => JSON.stringify(g)).join("\n") + "\n");
console.log(`graded ${rows.length}; extractor cost $${gradeCost.toFixed(4)}`);
writeFileSync(join(root, "data", "grade-cost.txt"), String((Number(existsSync(join(root, "data", "grade-cost.txt")) ? readFileSync(join(root, "data", "grade-cost.txt"), "utf8") : 0)) + gradeCost));
