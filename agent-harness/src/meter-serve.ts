// Standalone meter for CLI harnesses: node src/meter-serve.ts <seconds> <out.json>
import { writeFileSync } from "node:fs";
import { startMeter } from "./meter.ts";
const m = await startMeter(8787);
console.log("meter on", m.url);
setTimeout(() => { writeFileSync(process.argv[3] ?? "out/meter-calls.json", JSON.stringify(m.calls, null, 1)); m.close(); process.exit(0); }, Number(process.argv[2] ?? 120) * 1000);
