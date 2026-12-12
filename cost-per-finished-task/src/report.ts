// Reads out/results.jsonl and writes out/summary.json, out/cost-per-pass.csv and results.md.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./tasks.ts";

const allRows: any[] = readFileSync(join(ROOT, "out", "results.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
// Headline tables use only tasks that have the same runs in every harness x effort cell. Task 05 lost two runs when the API key hit its spend limit mid-rerun (see README), so it is reported on its own.
const EXCLUDE = (process.env.EXCLUDE ?? "05").split(",").filter(Boolean);
const rows = allRows.filter((r) => !EXCLUDE.some((p) => r.task.startsWith(p)));
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const median = (a: number[]) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
// Seeded bootstrap so the report is reproducible.
let seed = 12345; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
function wilson(k: number, n: number): [number, number] { if (!n) return [NaN, NaN]; const z = 1.96, p = k / n, d = 1 + z * z / n, c = p + z * z / (2 * n), h = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [(c - h) / d, (c + h) / d]; }
function bootCostPerPass(rs: any[], key: "costUsd" | "ms"): [number, number] {
  const out: number[] = [];
  for (let b = 0; b < 2000; b++) {
    let c = 0, p = 0;
    for (let i = 0; i < rs.length; i++) { const r = rs[Math.floor(rnd() * rs.length)]; c += (r[key] ?? 0); p += r.passed ? 1 : 0; }
    if (p) out.push(c / p);
  }
  out.sort((x, y) => x - y);
  return out.length ? [out[Math.floor(out.length * 0.025)], out[Math.floor(out.length * 0.975)]] : [NaN, NaN];
}
function agg(rs: any[]) {
  const n = rs.length, k = rs.filter((r) => r.passed).length;
  const cost = sum(rs.map((r) => r.costUsd ?? 0)), failCost = sum(rs.filter((r) => !r.passed).map((r) => r.costUsd ?? 0));
  const [lo, hi] = wilson(k, n); const [clo, chi] = bootCostPerPass(rs, "costUsd");
  const pass = rs.filter((r) => r.passed);
  return {
    n, passes: k, passRate: k / n, passLo: lo, passHi: hi,
    costTotal: cost, costPerPass: k ? cost / k : null, costPerPassLo: clo, costPerPassHi: chi,
    wasteShare: cost ? failCost / cost : 0, costPerRun: cost / n,
    secPerPass: k ? sum(rs.map((r) => r.ms)) / 1000 / k : null, medianSecPassing: pass.length ? median(pass.map((r) => r.ms)) / 1000 : null,
    callsPerRun: sum(rs.map((r) => r.modelCalls)) / n, inputPerRun: sum(rs.map((r) => r.inputTokens)) / n, outputPerRun: sum(rs.map((r) => r.outputTokens)) / n, reasoningPerRun: sum(rs.map((r) => r.reasoningTokens)) / n,
    cachedShare: sum(rs.map((r) => r.cachedTokens)) / Math.max(1, sum(rs.map((r) => r.inputTokens))),
    testRunsPerRun: rs.filter((r) => r.toolCalls?.length).length ? sum(rs.map((r) => (r.toolCalls ?? []).filter((t: string) => t === "run_tests" || t === "shell" || t === "bash").length)) / n : null,
    timeouts: rs.filter((r) => r.stop === "timeout" || r.stop === "max-turns" || r.error).length,
  };
}
const by = (key: (r: any) => string) => { const m = new Map<string, any[]>(); for (const r of rows) { const k = key(r); (m.get(k) ?? m.set(k, []).get(k)!).push(r); } return m; };
const H = ["loop", "ai-sdk", "opencode"], E = ["low", "medium", "high"];
const cells = H.flatMap((h) => E.map((e) => ({ harness: h, effort: e, ...agg(rows.filter((r) => r.harness === h && r.effort === e)) })));
const byHarness = H.map((h) => ({ harness: h, ...agg(rows.filter((r) => r.harness === h)) }));
const byEffort = E.map((e) => ({ effort: e, ...agg(rows.filter((r) => r.effort === e)) }));
const tasks = [...new Set(allRows.map((r) => r.task))].sort().map((t) => ({ task: t, ...agg(allRows.filter((r) => r.task === t)) }));
const overall = agg(rows);
const usd = (x: number | null, d = 5) => (x == null || Number.isNaN(x) ? "n/a" : "$" + x.toFixed(d));
const pct = (x: number) => (x * 100).toFixed(0) + "%";
const fmt = (c: any) => `${c.passes}/${c.n} (${pct(c.passRate)}, ${pct(c.passLo)}-${pct(c.passHi)}) | ${usd(c.costPerPass)} (${usd(c.costPerPassLo)}-${usd(c.costPerPassHi)}) | ${c.secPerPass?.toFixed(0) ?? "n/a"} s | ${c.callsPerRun.toFixed(1)} | ${Math.round(c.inputPerRun + c.outputPerRun)} | ${pct(c.wasteShare)}`;
const head = "| passes / runs (pass rate, 95% CI) | cost per pass (95% CI) | wall s per pass | model calls per run | tokens per run | cost spent on failed runs |\n|---|---|---|---|---|---|";
let md = `# Results: cost per finished task\n\nModel \`${rows[0]?.model}\` through OpenRouter, ${rows.length} runs in the headline tables (tasks ${[...new Set(rows.map((r) => r.task.slice(0, 2)))].join(", ")}; ${allRows.length} runs in all, task ${EXCLUDE.join(", ")} is reported on its own), ${rows[0]?.date?.slice(0, 10)}. Cost is OpenRouter's reported \`usage.cost\` per call, summed. "Cost per pass" is the total spend on every run in the group, failures included, divided by the number of passing runs. Intervals: Wilson for pass rate, bootstrap (2,000 resamples of runs) for cost per pass. With this few runs the intervals are wide: read them before the point values.\n\nOverall: ${overall.passes}/${overall.n} passed, total spend ${usd(overall.costTotal, 4)}, cost per pass ${usd(overall.costPerPass)}.\n\n## By harness and effort\n\n`;
const table = (label: string, rowsT: any[], keys: (r: any) => string) => `| ${label} | ${head.split("\n")[0].slice(2)}\n|---|---|---|---|---|---|---|\n` + rowsT.map((r) => `| ${keys(r)} | ${fmt(r)} |`).join("\n") + "\n";
md += table("harness / effort", cells, (r) => `${r.harness} / ${r.effort}`);
md += `\n## By harness (all efforts)\n\n` + table("harness", byHarness, (r) => r.harness);
md += `\n## By effort (all harnesses)\n\n` + table("effort", byEffort, (r) => r.effort);
md += `\n## By task (all harnesses and efforts)\n\n` + table("task", tasks, (r) => r.task);
md += `\n## Reasoning and cache\n\n| harness / effort | reasoning tokens per run | input tokens per run | cached share of input |\n|---|---|---|---|\n` + cells.map((c) => `| ${c.harness} / ${c.effort} | ${Math.round(c.reasoningPerRun)} | ${Math.round(c.inputPerRun)} | ${pct(c.cachedShare)} |`).join("\n") + "\n";
md += `\n## Runs that did not end cleanly\n\n` + (rows.filter((r) => r.error || r.stop === "timeout" || r.stop === "max-turns").map((r) => `- ${r.task} ${r.harness} ${r.effort} #${r.rep}: stop=${r.stop} ${r.error ?? ""}`).join("\n") || "none") + "\n";
const summaryExtra: any = {};

// ---- failure modes, spend concentration, medians
const mode = (r: any) => r.passed ? "pass" : r.error || r.stop === "timeout" ? "error or timeout" : r.stop === "max-turns" ? "hit step limit" : !String(r.finalText ?? "").trim() ? "empty reply (gave up)" : "said done, check failed";
const modes = ["pass", "said done, check failed", "empty reply (gave up)", "hit step limit", "error or timeout"];
md += `\n## How runs ended\n\n| harness | ${modes.join(" | ")} |\n|---|${modes.map(() => "---").join("|")}|\n` + H.map((h) => { const rs = rows.filter((r) => r.harness === h); return `| ${h} | ${modes.map((m) => rs.filter((r) => mode(r) === m).length).join(" | ")} |`; }).join("\n") + "\n";
const sorted = [...rows].sort((a, b) => (b.costUsd ?? 0) - (a.costUsd ?? 0));
const top = (n: number) => sum(sorted.slice(0, n).map((r) => r.costUsd ?? 0)) / overall.costTotal;
md += `\n## Where the money went\n\nThe most expensive 5 runs (of ${rows.length}) took ${pct(top(5))} of all spend, the top 10 took ${pct(top(10))}, the top 18 (10%) took ${pct(top(Math.round(rows.length * 0.1)))}. Median cost of one run: ${usd(median(rows.map((r) => r.costUsd ?? 0)))}; median of a passing run: ${usd(median(rows.filter((r) => r.passed).map((r) => r.costUsd ?? 0)))}; median of a failing run: ${usd(median(rows.filter((r) => !r.passed).map((r) => r.costUsd ?? 0)))}.\n\n| harness / effort | median cost of a passing run | median cost of a failing run | median model calls (pass) | median model calls (fail) |\n|---|---|---|---|---|\n` + cells.map((c) => { const rs = rows.filter((r) => r.harness === c.harness && r.effort === c.effort); const P = rs.filter((r) => r.passed), F = rs.filter((r) => !r.passed); return `| ${c.harness} / ${c.effort} | ${usd(median(P.map((r) => r.costUsd ?? 0)))} | ${F.length ? usd(median(F.map((r) => r.costUsd ?? 0))) : "n/a"} | ${median(P.map((r) => r.modelCalls))} | ${F.length ? median(F.map((r) => r.modelCalls)) : "n/a"} |`; }).join("\n") + "\n";
md += `\n## Retries: test runs per run\n\nTool calls that ran the tests (\`run_tests\` for loop and ai-sdk; \`shell\` or \`bash\` for opencode, which also uses the shell for other things).\n\n| harness / effort | test or shell calls per run (pass) | per run (fail) |\n|---|---|---|\n` + cells.map((c) => { const rs = rows.filter((r) => r.harness === c.harness && r.effort === c.effort); const n = (r: any) => (r.toolCalls ?? []).filter((t: string) => t === "run_tests" || t === "shell" || t === "bash").length; const P = rs.filter((r) => r.passed), F = rs.filter((r) => !r.passed); return `| ${c.harness} / ${c.effort} | ${P.length ? (sum(P.map(n)) / P.length).toFixed(1) : "n/a"} | ${F.length ? (sum(F.map(n)) / F.length).toFixed(1) : "n/a"} |`; }).join("\n") + "\n";
(summaryExtra as any).modes = Object.fromEntries(H.map((h) => [h, Object.fromEntries(modes.map((m) => [m, rows.filter((r) => r.harness === h && mode(r) === m).length]))]));
(summaryExtra as any).top = { top5: top(5), top10: top(10), top10pct: top(Math.round(rows.length * 0.1)) };

// ---- measured retry strategy: the two repetitions of each cell are two independent attempts at the same task
md += `\n## Retry once instead of thinking harder\n\nEach (task, harness, effort) cell has two independent runs. "Retry once" = run attempt 1; only if its check fails, pay for attempt 2 as well. Cost per pass divides everything spent by the tasks finished. Pairs are built from the two real runs, not simulated.\n\n| harness / effort | single run: pass rate | single run: cost per pass | retry once: pass rate | retry once: cost per pass |\n|---|---|---|---|---|\n`;
const retryRows: any[] = [];
for (const key of [...H.map((h) => [h, null]), [null, null], ...E.map((e) => [null, e]), ...H.flatMap((h) => E.map((e) => [h, e]))] as [string | null, string | null][]) {
  const sel = rows.filter((r) => (!key[0] || r.harness === key[0]) && (!key[1] || r.effort === key[1]));
  const groups = new Map<string, any[]>(); for (const r of sel) { const k = [r.task, r.harness, r.effort].join("|"); (groups.get(k) ?? groups.set(k, []).get(k)!).push(r); }
  let n = 0, passed = 0, cost = 0, singleCost = 0, singlePass = 0, singleN = 0;
  for (const g of groups.values()) { if (g.length < 2) continue; g.sort((a, b) => a.rep - b.rep); const [a, b] = g; n++; cost += (a.costUsd ?? 0) + (a.passed ? 0 : b.costUsd ?? 0); passed += a.passed || b.passed ? 1 : 0; for (const x of g) { singleN++; singleCost += x.costUsd ?? 0; singlePass += x.passed ? 1 : 0; } }
  const label = key[0] && key[1] ? `${key[0]} / ${key[1]}` : key[0] ?? key[1] ?? "all";
  retryRows.push({ label, n, singlePassRate: singlePass / singleN, singleCostPerPass: singlePass ? singleCost / singlePass : null, retryPassRate: passed / n, retryCostPerPass: passed ? cost / passed : null });
  md += `| ${label} | ${pct(singlePass / singleN)} (${singlePass}/${singleN}) | ${usd(singlePass ? singleCost / singlePass : null)} | ${pct(passed / n)} (${passed}/${n}) | ${usd(passed ? cost / passed : null)} |\n`;
}
(summaryExtra as any).retry = retryRows;
// ---- paired: same task, harness and repetition at low vs high effort
{
  const get = (r: any) => [r.task, r.harness, r.rep].join("|");
  const low = new Map(rows.filter((r) => r.effort === "low").map((r) => [get(r), r])), high = new Map(rows.filter((r) => r.effort === "high").map((r) => [get(r), r])), med = new Map(rows.filter((r) => r.effort === "medium").map((r) => [get(r), r]));
  const ratio = (a: Map<string, any>, b: Map<string, any>, f: (r: any) => number) => { const xs: number[] = []; for (const [k, r] of a) { const o = b.get(k); if (o && r.passed && o.passed && f(r) > 0) xs.push(f(o) / f(r)); } return { n: xs.length, geo: Math.exp(sum(xs.map(Math.log)) / xs.length), median: median(xs) }; };
  const c = ratio(low, high, (r) => r.costUsd ?? 0), t = ratio(low, high, (r) => r.ms), cm = ratio(low, med, (r) => r.costUsd ?? 0);
  md += `\n## Paired: the same task, harness and repetition at different effort\n\nOnly pairs where both runs passed (so both are "finished tasks"). High vs low: cost ratio geometric mean ${c.geo.toFixed(1)}x (median ${c.median.toFixed(1)}x), time ratio ${t.geo.toFixed(1)}x (median ${t.median.toFixed(1)}x), n = ${c.n} pairs. Medium vs low: cost ratio ${cm.geo.toFixed(1)}x (median ${cm.median.toFixed(1)}x), n = ${cm.n}.\n`;
  (summaryExtra as any).paired = { highVsLowCost: c, highVsLowTime: t, mediumVsLowCost: cm };
  const lowCost = sum(rows.filter((r) => r.effort === "low").map((r) => r.costUsd ?? 0)), highCost = sum(rows.filter((r) => r.effort === "high").map((r) => r.costUsd ?? 0));
  const lowP = rows.filter((r) => r.effort === "low" && r.passed).length, highP = rows.filter((r) => r.effort === "high" && r.passed).length;
  md += `\nExtra passes bought by high effort: ${highP - lowP} (${highP} vs ${lowP}); extra spend ${usd(highCost - lowCost, 4)}, so ${highP > lowP ? usd((highCost - lowCost) / (highP - lowP), 4) : "n/a"} per extra pass.\n`;
  (summaryExtra as any).marginal = { extraPasses: highP - lowP, extraSpend: highCost - lowCost };
}
const upstream = [...new Set(rows.flatMap((r) => r.providers))].sort();
md += `\nUpstream providers seen (not pinned): ${upstream.join(", ")}. Total retries by the meter on 429/5xx: ${sum(rows.map((r) => r.meterRetries))}.\n`;
writeFileSync(join(ROOT, "results.md"), md);
writeFileSync(join(ROOT, "out", "summary.json"), JSON.stringify({ overall, cells, byHarness, byEffort, tasks, ...summaryExtra }, null, 1));
writeFileSync(join(ROOT, "out", "cost-per-pass.csv"), "harness,effort,runs,passes,pass_rate,cost_total_usd,cost_per_pass_usd,cost_per_pass_lo,cost_per_pass_hi,sec_per_pass,calls_per_run,tokens_per_run,waste_share\n" + cells.map((c) => [c.harness, c.effort, c.n, c.passes, c.passRate.toFixed(3), c.costTotal.toFixed(5), c.costPerPass?.toFixed(6) ?? "", c.costPerPassLo.toFixed(6), c.costPerPassHi.toFixed(6), c.secPerPass?.toFixed(1) ?? "", c.callsPerRun.toFixed(2), Math.round(c.inputPerRun + c.outputPerRun), c.wasteShare.toFixed(3)].join(",")).join("\n") + "\n");
console.log(md);
