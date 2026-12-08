// data/runs.jsonl + data/graded.jsonl -> results.md (tables) and data/summary.json
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { root } from "./lib.mjs";
import { MODELS, CONDITIONS } from "./config.mjs";

const rd = (f) => readFileSync(join(root, "data", f), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const runs = rd("runs.jsonl"), graded = Object.fromEntries(rd("graded.jsonl").map((g) => [g.key, g]));
const rows = runs.map((r) => ({ rep: 1, ...r, ...graded[r.key] }));
const labels = [...new Set(MODELS.map((m) => m.label))];
const sum = (a, f) => a.reduce((x, r) => x + f(r), 0);
const mean = (a, f) => (a.length ? sum(a, f) / a.length : 0);
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
const pct = (a) => `${Math.round(100 * mean(a, (r) => (r.correct ? 1 : 0)))}%`;
const usd = (x) => `$${x.toFixed(5)}`;
const sel = (m, c, k) => rows.filter((r) => r.model === m && r.cond === c && (!k || r.kind === k));
const short = { A_lazy: "A lazy", B_structured: "B structured", C_skill_on_demand: "C skill on demand", D_all_rules_inline: "D all rules inline" };
const out = [];
const P = (s = "") => out.push(s);

P("# Results: prompting, skills and model type");
P();
P(`Run on 2026-12-07 through OpenRouter. 21 tasks (6 generic "G", 15 needing private house rules "P"), ${labels.length} model set-ups, temperature 0. Conditions A to D were run three times (run 1 plus two repeats; Claude Sonnet 5.5 condition A has one run only, to stay inside the budget). Follow-up conditions E and F (reason-first) have three runs for every model except Claude Sonnet 5.5, which has one. Sections 1 to 6 are means over all available runs; section 1b shows the spread. ${rows.length} cells in total.`);
P(`Total model spend: ${usd(sum(rows, (r) => r.cost))} plus a small extractor-model grading cost (see README).`);
P();
P("Conditions: **A lazy** = ticket and question only. **B structured** = role, task, rules, JSON output contract, one example. **C skill on demand** = B plus a skill index and a `read_skill_file` tool; the model decides what to load. **D all rules inline** = B plus every reference file pasted in.");
P();
P("## 1. Accuracy by model and condition (all 21 tasks)");
P();
P(`| Model | ${CONDITIONS.map((c) => short[c]).join(" | ")} |`);
P(`|---|${CONDITIONS.map(() => "---:").join("|")}|`);
for (const m of labels) P(`| ${m} | ${CONDITIONS.map((c) => pct(sel(m, c))).join(" | ")} |`);
P(`| **All models** | ${CONDITIONS.map((c) => pct(rows.filter((r) => r.cond === c))).join(" | ")} |`);
for (const k of ["G", "P"]) {
  P();
  P(`### ${k === "G" ? "Generic tasks only (6): everything needed is in the ticket" : "Private-rule tasks only (15): need the house rules"}`);
  P();
  P(`| Model | ${CONDITIONS.map((c) => short[c]).join(" | ")} |`);
  P(`|---|${CONDITIONS.map(() => "---:").join("|")}|`);
  for (const m of labels) P(`| ${m} | ${CONDITIONS.map((c) => pct(sel(m, c, k))).join(" | ")} |`);
  P(`| **All models** | ${CONDITIONS.map((c) => pct(rows.filter((r) => r.cond === c && r.kind === k))).join(" | ")} |`);
}

P();
P("## 1b. Spread across the three runs (accuracy, all 21 tasks)");
P();
P("Each cell: mean, then run 1 / run 2 / run 3, then spread = highest minus lowest run in points (one task = 4.8 points). Claude Sonnet 5.5 condition A has one run only.");
P();
P(`| Model | ${CONDITIONS.map((c) => short[c]).join(" | ")} |`);
P(`|---|${CONDITIONS.map(() => "---:").join("|")}|`);
const accRep = (m, c, rep) => { const a = rows.filter((r) => r.model === m && r.cond === c && r.rep === rep); return a.length ? 100 * mean(a, (r) => (r.correct ? 1 : 0)) : null; };
const runsOf = (m, c) => [1, 2, 3].map((p) => accRep(m, c, p)).filter((x) => x !== null);
const fmtS = (v) => `${Math.round(v.reduce((a, b) => a + b, 0) / v.length)}% (${v.map((x) => Math.round(x)).join("/")}; spread ${Math.round(Math.max(...v) - Math.min(...v))})`;
for (const m of labels) P(`| ${m} | ${CONDITIONS.map((c) => fmtS(runsOf(m, c))).join(" | ")} |`);
P();
P("Mean of the models that have all three runs, per run:");
P();
P("| Condition | run 1 | run 2 | run 3 | mean | spread |");
P("|---|---:|---:|---:|---:|---:|");
for (const c of CONDITIONS) {
  const ms = labels.filter((m) => runsOf(m, c).length === 3);
  const v = [1, 2, 3].map((p) => ms.reduce((a, m) => a + accRep(m, c, p), 0) / ms.length);
  P(`| ${short[c]} (${ms.length} models) | ${v.map((x) => Math.round(x) + "%").join(" | ")} | ${Math.round(v.reduce((a, b) => a + b, 0) / 3)}% | ${Math.round(Math.max(...v) - Math.min(...v))} |`);
}
P();
P("Do the orderings hold in every run? For each pair, the models where the first condition scores strictly higher in all three runs, and the ones where it does not.");
P();
P("| Comparison | holds in all 3 runs | does not hold (tie or flip in at least one run) |");
P("|---|---|---|");
for (const [x, y] of [["C_skill_on_demand", "B_structured"], ["D_all_rules_inline", "B_structured"], ["B_structured", "A_lazy"], ["C_skill_on_demand", "D_all_rules_inline"]]) {
  const hold = [], no = [];
  for (const m of labels) {
    const d = [1, 2, 3].map((p) => [accRep(m, x, p), accRep(m, y, p)]).filter(([a, b]) => a !== null && b !== null);
    (d.length === 3 && d.every(([a, b]) => a > b) ? hold : no).push(m);
  }
  P(`| ${short[x]} vs ${short[y]} | ${hold.join(", ") || "none"} | ${no.join(", ") || "none"} |`);
}
P();
P("## 2. Cost per task (mean USD, as billed by OpenRouter) and what drives it");
P();
P(`| Model | ${CONDITIONS.map((c) => short[c]).join(" | ")} |`);
P(`|---|${CONDITIONS.map(() => "---:").join("|")}|`);
for (const m of labels) P(`| ${m} | ${CONDITIONS.map((c) => usd(mean(sel(m, c), (r) => r.cost))).join(" | ")} |`);
P();
P("### Cost per *correct* answer (total spend in the cell divided by tasks answered correctly)");
P();
P(`| Model | ${CONDITIONS.map((c) => short[c]).join(" | ")} |`);
P(`|---|${CONDITIONS.map(() => "---:").join("|")}|`);
for (const m of labels) P(`| ${m} | ${CONDITIONS.map((c) => { const s = sel(m, c); const ok = sum(s, (r) => (r.correct ? 1 : 0)); return ok ? usd(sum(s, (r) => r.cost) / ok) : "n/a"; }).join(" | ")} |`);

P();
P("## 3. Tokens per task (mean input / output, with thinking tokens inside output)");
P();
P(`| Model | ${CONDITIONS.map((c) => short[c]).join(" | ")} |`);
P(`|---|${CONDITIONS.map(() => "---:").join("|")}|`);
for (const m of labels) P(`| ${m} | ${CONDITIONS.map((c) => { const s = sel(m, c); return `${Math.round(mean(s, (r) => r.prompt_tokens))} / ${Math.round(mean(s, (r) => r.completion_tokens))}`; }).join(" | ")} |`);
P();
P("Thinking tokens (mean per task, all conditions): " + labels.map((m) => `${m} ${Math.round(mean(rows.filter((r) => r.model === m), (r) => r.reasoning_tokens))}`).join("; ") + ".");

P();
P("## 4. Latency per task (median seconds, all calls of the task added up)");
P();
P(`| Model | ${CONDITIONS.map((c) => short[c]).join(" | ")} |`);
P(`|---|${CONDITIONS.map(() => "---:").join("|")}|`);
for (const m of labels) P(`| ${m} | ${CONDITIONS.map((c) => (median(sel(m, c).map((r) => r.ms)) / 1000).toFixed(1)).join(" | ")} |`);

P();
P("## 5. Output contract: did the reply parse as exactly the requested JSON object?");
P();
P(`| Model | ${CONDITIONS.map((c) => short[c]).join(" | ")} |`);
P(`|---|${CONDITIONS.map(() => "---:").join("|")}|`);
for (const m of labels) P(`| ${m} | ${CONDITIONS.map((c) => `${Math.round(100 * mean(sel(m, c), (r) => (r.contract ? 1 : 0)))}%`).join(" | ")} |`);

P();
P("## 6. Skill on demand (condition C): what did the model load?");
P();
P("`needed` = tasks where the right file was loaded; `extra` = files loaded that the task did not need; `generic loads` = number of the 6 generic tasks where it loaded any file (it should load none); `errors` = cells that failed (HTTP error from the provider).");
P();
P("| Model | P tasks: right file loaded | extra files loaded (P) | generic tasks: loaded something | calls per task | errors |");
P("|---|---:|---:|---:|---:|---:|");
import("./tasks.mjs").then(({ tasks }) => {
  const need = Object.fromEntries(tasks.map((t) => [t.id, t.needs]));
  for (const m of labels) {
    const s = sel(m, "C_skill_on_demand");
    const p = s.filter((r) => r.kind === "P" && !r.error), g = s.filter((r) => r.kind === "G" && !r.error);
    const right = p.filter((r) => need[r.task].every((n) => r.loaded.includes(n))).length;
    const extra = sum(p, (r) => r.loaded.filter((n) => !need[r.task].includes(n)).length);
    const gl = g.filter((r) => r.loaded.length).length;
    P(`| ${m} | ${right}/${p.length} | ${extra} | ${gl}/${g.length} | ${mean(s.filter((r) => !r.error), (r) => r.calls).toFixed(2)} | ${s.filter((r) => r.error).length}/${s.length} |`);
  }
  P();
  P("## 7. Follow-up: does it matter which JSON field comes first?");
  P();
  P('After the first pass, several wrong answers had the right number in the "reason" and a different one in "answer": the model had to commit to the answer before it had worked it out. Two follow-up conditions swap the order. **E** = B with reason first, generic tasks only (6). **F** = D (all rules inline) with reason first, all 21 tasks. Compare with B and D from section 1 (all means over runs).');
  P();
  P("| Model | B answer-first (G) | E reason-first (G) | D answer-first (all) | F reason-first (all) | D (P tasks) | F (P tasks) | D tokens out | F tokens out |");
  P("|---|---:|---:|---:|---:|---:|---:|---:|---:|");
  const cc = (c, k) => rows.filter((r) => r.cond === c && (!k || r.kind === k));
  for (const m of labels) P(`| ${m} | ${pct(sel(m, "B_structured", "G"))} | ${pct(sel(m, "E_B_reason_first"))} | ${pct(sel(m, "D_all_rules_inline"))} | ${pct(sel(m, "F_D_reason_first"))} | ${pct(sel(m, "D_all_rules_inline", "P"))} | ${pct(sel(m, "F_D_reason_first", "P"))} | ${Math.round(mean(sel(m, "D_all_rules_inline"), (r) => r.completion_tokens))} | ${Math.round(mean(sel(m, "F_D_reason_first"), (r) => r.completion_tokens))} |`);
  P(`| **All models** | ${pct(cc("B_structured", "G"))} | ${pct(cc("E_B_reason_first"))} | ${pct(cc("D_all_rules_inline"))} | ${pct(cc("F_D_reason_first"))} | ${pct(cc("D_all_rules_inline", "P"))} | ${pct(cc("F_D_reason_first", "P"))} | | |`);
  P();
  P("Per run (run 1 / run 2 / run 3), accuracy on all 21 tasks for D and F, and on the 6 generic tasks for B and E. Claude Sonnet 5.5 has one run of E and F, so it is left out of the second and third columns.");
  P();
  P("| Model | B answer-first (G) | E reason-first (G) | D answer-first (all) | F reason-first (all) |");
  P("|---|---:|---:|---:|---:|");
  const perRun = (m, c, k) => [1, 2, 3].map((p) => { const a = rows.filter((r) => r.model === m && r.cond === c && r.rep === p && (!k || r.kind === k)); return a.length ? Math.round(100 * mean(a, (r) => (r.correct ? 1 : 0))) + "%" : "-"; }).join(" / ");
  for (const m of labels) P(`| ${m} | ${perRun(m, "B_structured", "G")} | ${perRun(m, "E_B_reason_first")} | ${perRun(m, "D_all_rules_inline")} | ${perRun(m, "F_D_reason_first")} |`);
  P();
  P("## 8. Per-task grid (correct = Y) for every condition, models in table order");
  P();
  P(`| Task | ${labels.map((m) => m).join(" | ")} |`);
  P(`|---|${labels.map(() => "---").join("|")}|`);
  for (const t of tasks) P(`| ${t.id} | ${labels.map((m) => CONDITIONS.map((c) => (sel(m, c).find((r) => r.task === t.id)?.correct ? "Y" : ".")).join("")).join(" | ")} |`);
  P();
  P("Each cell shows four characters in order A, B, C, D (first-pass conditions only).");
  writeFileSync(join(root, "results.md"), out.join("\n") + "\n");
  console.log("wrote results.md");
});
