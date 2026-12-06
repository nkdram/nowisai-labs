// Builds viewer/index.html from out/trace.otlp.json (+ out/scores.json). No dependencies.
import { readFileSync, writeFileSync, existsSync } from "node:fs";

const src = process.argv[2] ?? "out/trace.otlp.json";
const otlp = JSON.parse(readFileSync(src, "utf8"));
const val = (v: any): any => {
  if (!v) return null;
  if ("stringValue" in v) return v.stringValue;
  if ("intValue" in v) return Number(v.intValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("boolValue" in v) return v.boolValue;
  if ("arrayValue" in v) return (v.arrayValue.values ?? []).map(val);
  return JSON.stringify(v);
};
const spans: any[] = [];
let resource: Record<string, any> = {};
for (const rs of otlp.resourceSpans) {
  for (const a of rs.resource?.attributes ?? []) resource[a.key] = val(a.value);
  for (const ss of rs.scopeSpans) for (const s of ss.spans) {
    const attrs: Record<string, any> = {};
    for (const a of s.attributes ?? []) attrs[a.key] = val(a.value);
    spans.push({ id: s.spanId, parent: s.parentSpanId || null, traceId: s.traceId, name: s.name, start: Number(BigInt(s.startTimeUnixNano) / 1000n) / 1000, end: Number(BigInt(s.endTimeUnixNano) / 1000n) / 1000, status: s.status?.code ?? 0, scope: ss.scope?.name, attrs });
  }
}
spans.sort((a, b) => a.start - b.start);
const scores = existsSync("out/scores.json") ? JSON.parse(readFileSync("out/scores.json", "utf8")).scores : [];
const data = { resource, spans, scores, source: src };
const tpl = readFileSync("viewer/template.html", "utf8");
writeFileSync("viewer/index.html", tpl.replace("/*__DATA__*/null", JSON.stringify(data).replace(/</g, "\u003c")));
console.log(`viewer/index.html: ${spans.length} spans, ${scores.length} scores`);
