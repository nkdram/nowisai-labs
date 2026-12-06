// Summarise one trace through the v2 observations API (the old traces API is off in Langfuse v4).
// Usage: node scripts/inspect-trace.ts <traceId> [--list]
const base = process.env.LANGFUSE_BASE_URL!;
const auth = "Basic " + Buffer.from(`${process.env.LANGFUSE_PUBLIC_KEY}:${process.env.LANGFUSE_SECRET_KEY}`).toString("base64");
const traceId = process.argv[2];
const r = await fetch(`${base}/api/public/v2/observations?traceId=${traceId}&limit=1000&fields=core,basic,usage,model,prompt,io,time`, { headers: { Authorization: auth } });
const j: any = await r.json();
const o: any[] = j.data ?? [];
const byType: Record<string, number> = {};
for (const x of o) byType[x.type] = (byType[x.type] ?? 0) + 1;
const gens = o.filter((x) => x.type === "GENERATION");
const tokens = (x: any) => (x.usageDetails?.total ?? x.usageDetails?.input + x.usageDetails?.output) || 0;
const cost = gens.reduce((a, x) => a + (x.calculatedTotalCost ?? x.totalCost ?? 0), 0);
const start = Math.min(...o.map((x) => +new Date(x.startTime)));
const end = Math.max(...o.map((x) => +new Date(x.endTime ?? x.startTime)));
console.log(JSON.stringify({ observations: o.length, byType, generations: gens.length, tokens: gens.reduce((a, x) => a + tokens(x), 0), cost: +cost.toFixed(6), seconds: (end - start) / 1000, errors: o.filter((x) => x.level === "ERROR").length, keys: Object.keys(o[0] ?? {}) }));
if (process.argv.includes("--list"))
  for (const x of o.sort((a, b) => +new Date(a.startTime) - +new Date(b.startTime)))
    console.log([x.type, x.name, x.level, x.model ?? "", x.promptName ? `${x.promptName}@${x.promptVersion}` : "", x.calculatedTotalCost ?? "", JSON.stringify(x.usageDetails ?? {}), x.statusMessage ?? ""].join(" | "));
