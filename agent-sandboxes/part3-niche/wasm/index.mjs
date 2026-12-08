// Run untrusted, agent-written JavaScript inside QuickJS compiled to WebAssembly.
// The guest has no fs, no network, no process: only what the host injects. CPU and memory are capped by the host.
import { getQuickJS } from "quickjs-emscripten";

const QuickJS = await getQuickJS();
const now = () => Number(process.hrtime.bigint()) / 1e6;

function runUntrusted(code, { memoryBytes = 32 * 1024 * 1024, deadlineMs = 200 } = {}) {
  const t0 = now();
  const rt = QuickJS.newRuntime();
  rt.setMemoryLimit(memoryBytes);
  rt.setMaxStackSize(128 * 1024);
  let end = Infinity;
  rt.setInterruptHandler(() => Date.now() > end); // host-controlled CPU budget
  const ctx = rt.newContext();
  // the only capability we hand over: a logging function
  const logs = [];
  const log = ctx.newFunction("log", (...args) => { logs.push(args.map((a) => ctx.dump(a)).join(" ")); });
  ctx.setProp(ctx.global, "log", log); log.dispose();
  end = Date.now() + deadlineMs;
  let r;
  try { r = ctx.evalCode(code); } catch (e) { ctx.dispose(); rt.dispose(); return { ok: false, error: "HOST EXCEPTION: " + String(e).slice(0, 80), logs, ms: +(now() - t0).toFixed(2) }; }
  let out;
  if (r.error) { out = { ok: false, error: JSON.stringify(ctx.dump(r.error)).slice(0, 120) }; r.error.dispose(); }
  else { out = { ok: true, value: ctx.dump(r.value) }; r.value.dispose(); }
  ctx.dispose(); rt.dispose();
  return { ...out, logs, ms: +(now() - t0).toFixed(2) };
}

const cases = {
  "hello": `log("hi"); 6*7`,
  "reads process/env": `typeof process + "," + typeof require + "," + typeof fetch`,
  "infinite loop (200 ms CPU budget)": `while(true){}`,
  "memory bomb (32 MB cap)": `let s="x"; while(true){ s = s + s; }`,
  "deep recursion": `function f(){ return f()+1 } f()`,
};
for (const [name, code] of Object.entries(cases)) {
  console.log(name.padEnd(36), JSON.stringify(runUntrusted(code)));
}
// start-up cost: fresh runtime + context + trivial eval
const N = 200; const t0 = now();
for (let i = 0; i < N; i++) runUntrusted("1+1");
console.log(`fresh sandbox per call, mean ms: ${((now() - t0) / N).toFixed(3)} (N=${N})`);
