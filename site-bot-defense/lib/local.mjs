// Every request this lab makes goes through here. Anything that is not loopback is refused, on purpose:
// the simulator is for testing your own defences on your own machine, never for sending traffic to other sites.
const LOOPBACK = new Set(["127.0.0.1", "localhost", "[::1]", "::1"]);

export function assertLocal(url) {
  const u = new URL(url);
  if (!LOOPBACK.has(u.hostname)) throw new Error(`Refusing ${u.hostname}: this simulator only targets localhost.`);
  return u;
}

/** fetch() that only talks to localhost and records time and bytes. */
export async function localFetch(url, init = {}) {
  assertLocal(url);
  const t0 = performance.now();
  let res, body;
  try { res = await fetch(url, { redirect: "manual", ...init }); body = await res.text(); }
  catch (e) { return { status: 0, body: String(e.cause?.code ?? e.message), headers: new Headers(), ms: performance.now() - t0, bytes: 0 }; }
  return { status: res.status, body, headers: res.headers, ms: performance.now() - t0, bytes: body.length };
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Small seeded random generator, so every run of a scenario sends the same traffic. */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
