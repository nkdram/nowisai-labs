// Runs every task under four prompt conditions on every model. Appends to data/runs.jsonl (resumable).
// Usage: node src/run.mjs [--models "label1,label2"] [--tasks G1,P1] [--budget 1.2]
import { appendFileSync, existsSync, readFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { tasks } from "./tasks.mjs";
import { chat, root, skillMd, refs } from "./lib.mjs";

import { MODELS, CONDITIONS, EXTRA } from "./config.mjs";

const args = Object.fromEntries(process.argv.slice(2).reduce((a, x, i, arr) => (x.startsWith("--") ? [...a, [x.slice(2), arr[i + 1]]] : a), []));
const budget = Number(args.budget ?? 1.2);
const rep = Number(args.rep ?? 1); // repeat number; repeats rerun only conditions A-D
const sfx = rep > 1 ? `|r${rep}` : "";
const onlyModels = args.models?.split(",");
const onlyTasks = args.tasks?.split(",");
mkdirSync(join(root, "data"), { recursive: true });
const out = join(root, "data", "runs.jsonl");
const done = new Set();
let spent = 0;
if (existsSync(out)) for (const l of readFileSync(out, "utf8").split("\n").filter(Boolean)) { const r = JSON.parse(l); done.add(r.key); spent += r.cost || 0; }

const COMPANY = "a home-appliance repair company's support desk";
function structuredSystem(task, reasonFirst = false) {
  if (reasonFirst) return `You are a careful analyst for ${COMPANY}.
Task: answer the one question about the ticket you are given.
Rules:
- Use only the facts in the ticket and the rules you have been given.
- If you need a company rule you have not been given, say so in "reason" and give your best guess.
Output contract: reply with one JSON object and nothing else: {"reason": <your working, in a few short sentences>, "answer": <string>}. Write "reason" first, then "answer".
The "answer" must be: ${task.format}.
Example: Q: "How many days from 1 March to 5 March?" -> {"reason":"5 minus 1 is 4.","answer":"4"}`;
  return `You are a careful analyst for ${COMPANY}.
Task: answer the one question about the ticket you are given.
Rules:
- Use only the facts in the ticket and the rules you have been given.
- If you need a company rule you have not been given, say so in "reason" and give your best guess.
Output contract: reply with one JSON object and nothing else: {"answer": <string>, "reason": <one short sentence>}.
The "answer" must be: ${task.format}.
Example: Q: "How many days from 1 March to 5 March?" -> {"answer":"4","reason":"5 minus 1 is 4."}`;
}
const userMsg = (t) => `${t.ticket}\n\n${t.question}`;
const TOOL = [{
  type: "function",
  function: {
    name: "read_skill_file",
    description: "Read one reference file from the skill folder, e.g. references/refunds.md. Returns the file text.",
    parameters: { type: "object", properties: { path: { type: "string" } }, required: ["path"] },
  },
}];

function build(cond, task) {
  if (cond === "A_lazy") return { messages: [{ role: "user", content: userMsg(task) }] };
  if (cond === "B_structured") return { messages: [{ role: "system", content: structuredSystem(task) }, { role: "user", content: userMsg(task) }] };
  if (cond === "C_skill_on_demand")
    return {
      messages: [
        { role: "system", content: `${structuredSystem(task)}\n\nYou have a skill folder. Its index is below. Call read_skill_file to read a reference only if the ticket needs it; do not read files you do not need.\n\n${skillMd}` },
        { role: "user", content: userMsg(task) },
      ],
      tools: TOOL,
    };
  if (cond === "E_B_reason_first") return { messages: [{ role: "system", content: structuredSystem(task, true) }, { role: "user", content: userMsg(task) }] };
  const all = Object.entries(refs).map(([k, v]) => `<file path="references/${k}.md">\n${v}</file>`).join("\n");
  return { messages: [{ role: "system", content: `${structuredSystem(task, cond === "F_D_reason_first")}\n\nCompany rules:\n${all}` }, { role: "user", content: userMsg(task) }] };
}

async function runCell(model, cond, task) {
  const { messages, tools } = build(cond, task);
  const rec = { key: `${model.label}|${cond}|${task.id}${sfx}`, rep, model: model.label, model_id: model.id, cond, task: task.id, kind: task.kind, calls: 0, prompt_tokens: 0, completion_tokens: 0, reasoning_tokens: 0, cached_tokens: 0, cost: 0, ms: 0, loaded: [], tool_errors: 0, text: "", error: null };
  try {
    for (let turn = 0; turn < 4; turn++) {
      const body = { model: model.id, messages, max_tokens: 8000, temperature: 0, ...(tools ? { tools } : {}), ...(model.reasoning ? { reasoning: model.reasoning } : {}) };
      const { json, ms } = await chat(body);
      const u = json.usage || {};
      rec.calls++; rec.ms += ms;
      rec.prompt_tokens += u.prompt_tokens || 0;
      rec.completion_tokens += u.completion_tokens || 0;
      rec.reasoning_tokens += u.completion_tokens_details?.reasoning_tokens || 0;
      rec.cached_tokens += u.prompt_tokens_details?.cached_tokens || 0;
      rec.cost += u.cost || 0;
      const msg = json.choices?.[0]?.message;
      if (!msg) throw new Error("no message in response");
      if (msg.tool_calls?.length) {
        messages.push(msg);
        for (const tc of msg.tool_calls) {
          let path = "";
          try { path = JSON.parse(tc.function.arguments || "{}").path || ""; } catch {}
          const name = path.replace(/^.*references\//, "").replace(/\.md$/, "");
          rec.loaded.push(name);
          const content = refs[name] ?? `No such file: ${path}`;
          if (!refs[name]) rec.tool_errors++;
          messages.push({ role: "tool", tool_call_id: tc.id, content });
        }
        continue;
      }
      rec.text = typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content);
      break;
    }
  } catch (e) { rec.error = String(e.message || e).slice(0, 300); }
  return rec;
}

const jobs = [];
for (const model of MODELS) {
  if (onlyModels && !onlyModels.includes(model.label)) continue;
  for (const task of tasks) {
    if (onlyTasks && !onlyTasks.includes(task.id)) continue;
    for (const cond of [...CONDITIONS, ...EXTRA]) if (cond === "E_B_reason_first" && task.kind !== "G") continue; else if (rep > 1 && EXTRA.includes(cond) && !args.extra) continue; else if (args.extra && !EXTRA.includes(cond)) continue; else if (rep > 1 && args.skipA === model.label && cond === "A_lazy") continue; else if (!done.has(`${model.label}|${cond}|${task.id}${sfx}`)) jobs.push([model, cond, task]);
  }
}
console.log(`${jobs.length} cells to run; spent so far $${spent.toFixed(4)}; budget $${budget}`);
let next = 0, n = 0;
async function worker() {
  while (next < jobs.length) {
    if (spent >= budget) { console.log("budget reached, stopping"); return; }
    const [m, c, t] = jobs[next++];
    const rec = await runCell(m, c, t);
    appendFileSync(out, JSON.stringify(rec) + "\n");
    spent += rec.cost; n++;
    if (n % 20 === 0) console.log(`${n}/${jobs.length} spent $${spent.toFixed(4)}`);
  }
}
await Promise.all(Array.from({ length: 5 }, worker));
console.log(`done. spent $${spent.toFixed(4)}`);
