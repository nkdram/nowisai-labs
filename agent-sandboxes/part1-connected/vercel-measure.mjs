// Measures a real Vercel Sandbox lifecycle. Needs part1-connected/.env.local from `vercel link` + `vercel env pull .env.local`
// (personal scope). The token is loaded into process.env at runtime and never printed. Writes vercel-results.json.
// Calls used are those in Vercel's docs (checked 2026-12-07): Sandbox.create, runCommand, stdout(), snapshot, stop.
// File write/read uses runCommand with sh so it does not depend on SDK file helpers.
import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { Sandbox } from "@vercel/sandbox";

const envFile = new URL("./.env.local", import.meta.url);
if (!existsSync(envFile)) { console.error("No .env.local: run `vercel link` and `vercel env pull .env.local` here first."); process.exit(2); }
for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const ms = (t0) => +(performance.now() - t0).toFixed(1);
const out = { date: new Date().toISOString(), runs: [] };
const N = Number(process.env.RUNS ?? 3);

for (let i = 0; i < N; i++) {
  const r = { };
  let t = performance.now();
  const sb = await Sandbox.create({ timeout: 5 * 60 * 1000 });
  r.create_ms = ms(t);

  t = performance.now();
  const hello = await sb.runCommand("echo", ["hello"]);
  const hs = await hello.stdout();
  r.first_command_ms = ms(t); r.first_command_ok = hs.trim() === "hello";

  t = performance.now();
  await sb.runCommand("sh", ["-c", "echo 'measured payload' > /tmp/probe.txt"]);
  const rd = await (await sb.runCommand("cat", ["/tmp/probe.txt"])).stdout();
  r.file_write_read_ms = ms(t); r.file_roundtrip_ok = rd.trim() === "measured payload";

  t = performance.now();
  const cpu = await sb.runCommand("sh", ["-c", "i=0; while [ $i -lt 300000 ]; do i=$((i+1)); done"]);
  r.cpu_loop_ms = ms(t); void cpu;

  t = performance.now();
  try { const snap = await sb.snapshot(); r.snapshot_ms = ms(t); r.snapshot_id_present = !!snap.snapshotId;
    t = performance.now();
    const warm = await Sandbox.create({ source: { type: "snapshot", snapshotId: snap.snapshotId } });
    r.create_from_snapshot_ms = ms(t);
    const back = await (await warm.runCommand("cat", ["/tmp/probe.txt"])).stdout();
    r.snapshot_restored_file_ok = back.trim() === "measured payload";
    t = performance.now(); await warm.stop(); r.stop_ms = ms(t);
    try { await snap.delete(); } catch { /* retention applies */ }
  } catch (e) { r.snapshot_error = String(e).slice(0, 160); try { await sb.stop(); } catch {} }
  out.runs.push(r);
}
const med = (k) => { const v = out.runs.map((r) => r[k]).filter((x) => typeof x === "number").sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
out.median = Object.fromEntries(["create_ms", "first_command_ms", "file_write_read_ms", "cpu_loop_ms", "snapshot_ms", "create_from_snapshot_ms", "stop_ms"].map((k) => [k, med(k)]));
// Indicative cost from list prices (Pro, iad1, 2026-12-07 pricing page): default 2 vCPU / 4 GB; active CPU ~ measured busy time. Estimate only.
const busySec = out.runs.reduce((a, r) => a + (r.cpu_loop_ms ?? 0), 0) / 1000;
out.cost_estimate_usd = { note: "estimate from list prices, not billed usage; check the Vercel usage dashboard for the real figure", active_cpu_hours_est: +(busySec * 2 / 3600).toFixed(6), usd_cpu: +((busySec * 2 / 3600) * 0.128).toFixed(6), creations_usd: +(out.runs.length * 2 * 0.6 / 1e6).toFixed(8) };
writeFileSync(new URL("./vercel-results.json", import.meta.url), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out.median), "runs:", out.runs.length);
