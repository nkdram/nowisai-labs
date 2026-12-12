// The cheap layers, each a small pure function or class so the server, the tests and the posts use the same code.
import { createHmac, createHash, timingSafeEqual, randomBytes } from "node:crypto";

const KEY = randomBytes(32); // per server start; a real site keeps this in a secret
const mac = (s) => createHmac("sha256", KEY).update(s).digest("base64url");
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Token bucket: `rate` tokens per second, up to `burst`. One bucket per key. */
export class Buckets {
  constructor(rate, burst) { this.rate = rate; this.burst = burst; this.m = new Map(); }
  take(key, now = Date.now()) {
    const b = this.m.get(key) ?? { t: now, n: this.burst };
    b.n = Math.min(this.burst, b.n + ((now - b.t) / 1000) * this.rate);
    b.t = now;
    const ok = b.n >= 1;
    if (ok) b.n -= 1;
    this.m.set(key, b);
    return ok;
  }
}

/** Fixed-window counter with expiry, for daily or 10-minute caps. */
export class Counter {
  constructor() { this.m = new Map(); }
  add(key, n = 1, ttlMs = 86_400_000, now = Date.now()) {
    const c = this.m.get(key);
    const v = c && c.exp > now ? c.v + n : n;
    this.m.set(key, { v, exp: c && c.exp > now ? c.exp : now + ttlMs });
    return v;
  }
  get(key, now = Date.now()) { const c = this.m.get(key); return c && c.exp > now ? c.v : 0; }
}

// ---- Edge-style request rules -------------------------------------------------------------------------------
const TOOL_UA = /\b(curl|wget|python-requests|python-urllib|go-http-client|okhttp|java\/|libwww|httpclient|scrapy|node-fetch|undici|axios)\b/i;
const BROWSER_UA = /Mozilla\/5\.0 .*(Chrome|Firefox|Safari)\//;

/** Returns a reason string when a request looks like a script pretending to be a browser, else null.
 *  `aiPolicy` lists AI crawler tokens the site has chosen to refuse at the edge (robots.txt alone is a request). */
export function edgeRule(h, path, aiPolicy = []) {
  const ua = h["user-agent"] ?? "";
  if (!ua) return "no-ua";
  if (TOOL_UA.test(ua)) return "tool-ua";
  for (const tok of aiPolicy) if (ua.includes(tok) && !path.startsWith("/robots.txt")) return "ai-policy";
  if (BROWSER_UA.test(ua) && (!h["accept-language"] || !h["accept"]?.includes("text/html") && path.startsWith("/posts"))) return "browser-ua-missing-headers";
  return null;
}

// ---- Proof of work (hashcash style) -------------------------------------------------------------------------
export function leadingZeroBits(buf) {
  let n = 0;
  for (const byte of buf) {
    if (byte === 0) { n += 8; continue; }
    return n + Math.clz32(byte) - 24;
  }
  return n;
}
export function powChallenge(bits, ttlMs = 120_000) {
  const salt = randomBytes(12).toString("base64url");
  const exp = Date.now() + ttlMs;
  return { salt, bits, exp, sig: mac(`pow|${salt}|${bits}|${exp}`) };
}
export function powVerify(c, nonce) {
  if (!c || typeof nonce !== "string" || nonce.length > 32) return false;
  if (!same(mac(`pow|${c.salt}|${c.bits}|${c.exp}`), String(c.sig)) || Date.now() > c.exp) return false;
  return leadingZeroBits(createHash("sha256").update(`${c.salt}:${nonce}`).digest()) >= c.bits;
}
/** Same, but yields to the event loop every few thousand hashes (the simulator runs many visitors in one process). */
export async function powSolveAsync(c) {
  for (let i = 0; ; i++) {
    if (i % 4000 === 3999) await new Promise((r) => setImmediate(r));
    const nonce = i.toString(36);
    if (leadingZeroBits(createHash("sha256").update(`${c.salt}:${nonce}`).digest()) >= c.bits) return { nonce, hashes: i + 1 };
  }
}
/** Solve a challenge (what a browser worker or a bot does). Returns the nonce and how many hashes it took. */
export function powSolve(c) {
  for (let i = 0; ; i++) {
    const nonce = i.toString(36);
    if (leadingZeroBits(createHash("sha256").update(`${c.salt}:${nonce}`).digest()) >= c.bits) return { nonce, hashes: i + 1 };
  }
}
/** A pass, valid for a day, bound to the client key so it cannot be shared across a proxy pool for free. */
export const passFor = (client, exp = Date.now() + 86_400_000) => `${exp}.${mac(`pass|${client}|${exp}`)}`;
export function passOk(client, pass) {
  const [exp, sig] = String(pass ?? "").split(".");
  return !!exp && !!sig && Number(exp) > Date.now() && same(mac(`pass|${client}|${exp}`), sig);
}

// ---- Forms: signed token with issue time, honeypot, minimum fill time ---------------------------------------
export const formToken = (form, now = Date.now()) => `${now}.${mac(`form|${form}|${now}`)}`;
/** null when the post looks human-paced, else the reason. */
export function formCheck(form, token, honeypot, now = Date.now(), minMs = 2500, maxMs = 3_600_000) {
  if (honeypot) return "honeypot";
  const [t, sig] = String(token ?? "").split(".");
  if (!t || !sig || !same(mac(`form|${form}|${t}`), sig)) return "no-token";
  const age = now - Number(t);
  if (age < minMs) return "too-fast";
  if (age > maxMs) return "stale";
  return null;
}

// ---- Content checks --------------------------------------------------------------------------------------------
const DISPOSABLE = new Set(["mailinator.test", "tempmail.test", "10minute.test", "throwaway.test", "trashbox.test"]);
export const disposable = (email) => DISPOSABLE.has(String(email).split("@")[1]?.toLowerCase() ?? "");
export const linkCount = (s) => (String(s).match(/https?:\/\//g) ?? []).length;
