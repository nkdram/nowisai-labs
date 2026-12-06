// List recent traces (grouped from observations): trace id, root name, user, session, count. Usage: node scripts/recent.ts [minutes]
const base = process.env.LANGFUSE_BASE_URL!;
const auth = "Basic " + Buffer.from(`${process.env.LANGFUSE_PUBLIC_KEY}:${process.env.LANGFUSE_SECRET_KEY}`).toString("base64");
const from = new Date(Date.now() - Number(process.argv[2] ?? 60) * 60000).toISOString();
const r = await fetch(`${base}/api/public/v2/observations?limit=1000&fromStartTime=${from}&fields=core,basic`, { headers: { Authorization: auth } });
const j: any = await r.json();
const by = new Map<string, any[]>();
for (const x of j.data ?? []) by.set(x.traceId, [...(by.get(x.traceId) ?? []), x]);
for (const [id, o] of by) {
  o.sort((a, b) => +new Date(a.startTime) - +new Date(b.startTime));
  const root = o.find((x) => !x.parentObservationId) ?? o[0];
  console.log(id, "|", o.length, "|", root.type, root.name, "|", root.userId ?? "", "|", root.sessionId ?? "", "|", root.startTime);
}
