// Builds out/summary.json and out/report.html (for screenshots) from the bench result files.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";

const load = (f: string) => JSON.parse(readFileSync(`out/${f}`, "utf8"));
const haiku = [...load("results-all.json").filter((r: any) => r.harness !== "pi"), ...load("results-pi.json")];
const deep = load(readdirSync("out").find((f) => f.includes("deepseek"))!);
const oc = load("opencode-calls.json");

function agg(rows: any[]) {
  const g: Record<string, any[]> = {};
  for (const r of rows) (g[r.harness] ??= []).push(r);
  return Object.entries(g).map(([h, xs]) => {
    const ok = xs.filter((x) => x.ok);
    const avg = (f: (x: any) => number) => ok.reduce((a, x) => a + f(x), 0) / ok.length;
    const med = (f: (x: any) => number) => { const v = ok.map(f).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
    return {
      harness: h, ok: `${ok.length}/${xs.length}`, modelCalls: avg((x) => x.okCalls),
      firstCallInput: ok[0].firstCall.input, firstCallSystemChars: ok[0].firstCall.systemChars, firstCallTools: ok[0].firstCall.tools, firstCallBytes: ok[0].firstCall.reqBytes,
      inputTokens: Math.round(avg((x) => x.tokens.input)), cacheRead: Math.round(avg((x) => x.tokens.cacheRead)), outputTokens: Math.round(avg((x) => x.tokens.output)),
      costUsdReported: Number(avg((x) => x.costReportedUsd ?? 0).toFixed(6)), wallMsMedian: med((x) => x.ms),
      wire: ok[0].calls[0].path.includes("/messages") ? "Anthropic Messages" : "Chat Completions",
    };
  });
}

const summary = {
  date: "2026-12-06",
  haiku: agg(haiku),
  deepseek: agg(deep),
  opencode: {
    version: "2.4.5", note: "file-based variant (built-in glob/read tools), 1 run",
    calls: oc.map((c: any) => ({ model: c.model, tools: c.tools, systemChars: c.systemChars, reqBytes: c.reqBytes, input: c.input, cacheRead: c.cacheRead, output: c.output, cost: c.cost })),
    costUsd: Number(oc.reduce((a: number, c: any) => a + (c.cost ?? 0), 0).toFixed(6)),
  },
};
writeFileSync("out/summary.json", JSON.stringify(summary, null, 1));

const row = (r: any) => `<tr><td>${r.harness}</td><td>${r.ok}</td><td>${r.wire}</td><td>${r.firstCallTools}</td><td>${r.firstCallSystemChars.toLocaleString()}</td><td>${r.firstCallInput.toLocaleString()}</td><td>${r.inputTokens.toLocaleString()}</td><td>${r.cacheRead.toLocaleString()}</td><td>${r.outputTokens}</td><td>$${r.costUsdReported.toFixed(6)}</td><td>${(r.wallMsMedian / 1000).toFixed(1)} s</td></tr>`;
const table = (t: string, rows: any[]) => `<h2>${t}</h2><table><tr><th>Harness</th><th>Correct</th><th>Wire</th><th>Tools sent</th><th>System chars</th><th>1st call input</th><th>Input (run)</th><th>Cache read</th><th>Output</th><th>Cost (OpenRouter)</th><th>Wall (median)</th></tr>${rows.map(row).join("")}</table>`;
const bars = summary.haiku.map((r: any) => `<div class="b"><span>${r.harness}</span><i style="width:${(r.inputTokens / 15000) * 100}%"></i><em>${r.inputTokens.toLocaleString()} in · ${r.cacheRead.toLocaleString()} cached</em></div>`).join("");
const ocRows = summary.opencode.calls.map((c: any, i: number) => `<tr><td>#${i + 1}</td><td>${c.model}</td><td>${c.tools}</td><td>${c.systemChars.toLocaleString()}</td><td>${c.reqBytes.toLocaleString()}</td><td>${c.input.toLocaleString()}</td><td>${c.cacheRead.toLocaleString()}</td><td>${c.output}</td><td>$${(c.cost ?? 0).toFixed(6)}</td></tr>`).join("");

writeFileSync("out/report.html", `<!doctype html><meta charset="utf-8"><title>Harness bench</title>
<style>body{font:14px system-ui,Segoe UI,sans-serif;margin:28px;color:#1d1d1f;background:#fff}h1{font-size:20px;margin:0 0 4px}p{color:#666;margin:0 0 18px}h2{font-size:15px;margin:22px 0 8px}table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #e5e5e0;padding:6px 8px;text-align:right;white-space:nowrap}th:first-child,td:first-child{text-align:left}th{font-size:12px;color:#666;font-weight:600}.b{display:grid;grid-template-columns:190px 1fr 230px;gap:10px;align-items:center;margin:5px 0}.b i{display:block;height:16px;background:#4f46e5;border-radius:4px}.b em{font-style:normal;color:#555;font-size:12px}</style>
<h1>Same two-tool task, six harness setups</h1><p>Task: combined USD total of two orders (answer 244.43). Measured at a local proxy in front of OpenRouter, 2026-12-06.</p>
${table("anthropic/claude-haiku-5.5, 3 runs each", summary.haiku)}
${table("deepseek/deepseek-v4.1-flash, same code, model swapped, 2 runs each", summary.deepseek)}
<h2>Input tokens per run (claude-haiku-5.5)</h2>${bars}
<h2>OpenCode 2.4.5 (file-based variant with its built-in tools, 1 run)</h2><table><tr><th>Call</th><th>Model</th><th>Tools sent</th><th>System chars</th><th>Request bytes</th><th>Input</th><th>Cache read</th><th>Output</th><th>Cost</th></tr>${ocRows}</table>`);
console.log(JSON.stringify(summary, null, 1));
