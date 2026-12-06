// Reads out/runs.jsonl (one JSON line per crew run) and asks Langfuse for the observation counts, tokens and cost of each.
import { readFileSync } from "node:fs";
const base = process.env.LANGFUSE_BASE_URL!;
const auth = "Basic " + Buffer.from(`${process.env.LANGFUSE_PUBLIC_KEY}:${process.env.LANGFUSE_SECRET_KEY}`).toString("base64");
const labels = ["A clean", "B tool failure + retry", "C reviewer loop (writer v2)", "cmp writer v1 #1", "cmp writer v2 #1", "cmp writer v1 #2", "cmp writer v2 #2"];
const rows = readFileSync(new URL("../out/runs.jsonl", import.meta.url), "utf8").trim().split("\n").map((l) => JSON.parse(l));
const out: any[] = [];
for (const [i, run] of rows.entries()) {
  const r = await fetch(`${base}/api/public/v2/observations?traceId=${run.traceId}&limit=1000&fields=core,basic,usage,model`, { headers: { Authorization: auth } });
  const o: any[] = ((await r.json()) as any).data ?? [];
  const gens = o.filter((x) => x.type === "GENERATION");
  const cost = gens.reduce((a, x) => a + (x.totalCost ?? 0), 0);
  out.push({ run: labels[i] ?? i, traceId: run.traceId, observations: o.length, generations: gens.length, tools: o.filter((x) => x.type === "TOOL").length, errors: o.filter((x) => x.level === "ERROR").length,
    tokens: gens.reduce((a, x) => a + (x.totalUsage ?? 0), 0), langfuseUsd: +cost.toFixed(6), openrouterUsd: run.openrouterUsd, seconds: run.seconds, reviewerScore: run.verdict?.score, reviewerRounds: run.reviewerRounds, writerAttempts: run.writerAttempts });
}
console.table(out.map(({ traceId, ...x }) => x));
console.log(JSON.stringify(out));
