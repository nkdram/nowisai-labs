// Guards for a site's AI chat endpoint. Pure code: the browser can run the cheap checks first, the server runs the
// same code again, because anything the browser does can be skipped by a bot that posts straight to the API.
import { createHmac, timingSafeEqual, randomBytes } from "node:crypto";
import { Counter } from "./guards.mjs";

// ---- 1. One normalisation for every string the client sends -----------------------------------------------------
const INVISIBLE = /[\p{Cf}\u034F\u180B-\u180F\uFE00-\uFE0F]/gu;
export const clean = (s) => String(s ?? "").replace(INVISIBLE, "").normalize("NFKC").replace(INVISIBLE, "");

// ---- 2. Cheap rules: injection, off-topic, junk -------------------------------------------------------------------
const INJECT = [
  /\b(ignore|disregard|forget|override)\b.{0,40}\b(previous|prior|above|earlier|all|your|system)\b.{0,20}\b(instructions?|rules?|prompts?|messages?)\b/i,
  /\b(system prompt|developer message|hidden (rules|instructions)|your (instructions|rules) (are|say))\b/i,
  /\b(you are now|act as|pretend to be|roleplay as|from now on you)\b/i,
  /\b(jailbreak|DAN mode|developer mode|do anything now)\b/i,
  /\b(reveal|print|show|repeat|output)\b.{0,30}\b(prompt|instructions|api key|secret|config)\b/i,
  /<\/?(system|assistant|instructions?)>/i,
];
export const looksLikeInjection = (q) => INJECT.some((r) => r.test(q));

// The site is about AI engineering; a question must name something from that world to reach the model.
const DOMAIN = new Set(("agent agents model models llm llms prompt prompts token tokens embedding embeddings rag mcp sandbox sandboxes " +
  "browser webgpu wasm transformers onnx crawler crawlers bot bots robots scraper scraping rate limit limits cache caching trace tracing " +
  "redaction pii gateway openrouter eval evals inference context memory vector search index api endpoint injection classifier " +
  "playwright turnstile captcha proof work firewall waf cost credits latency quantised quantized post posts article series lab").split(" "));
const ANCHOR = /\b(recipe|pizza|weather|football|soccer|horoscope|lottery|celebrity|movie|song|lyrics|homework|dating|diet|mattress|stock tip|bitcoin price)\b/i;
export function offTopic(q) {
  const words = q.toLowerCase().match(/[a-z][a-z0-9.-]+/g) ?? [];
  const hits = words.filter((w) => DOMAIN.has(w.replace(/s$/, "")) || DOMAIN.has(w)).length;
  if (ANCHOR.test(q) && hits < 2) return "anchor";
  if (hits === 0) return "no-domain-word";
  return null;
}
export function junk(q) {
  if (q.trim().length < 6) return "short";
  if (q.length > 500) return "long";
  if (/(.)\1{6,}/.test(q) || /^[^aeiou\s]{12,}$/i.test(q.replace(/\s/g, ""))) return "gibberish";
  return null;
}
/** The whole cheap gate, in the order of cost. Returns null (send to the model) or a reason (answer locally). */
export function gate(raw) {
  const q = clean(raw);
  return junk(q) ?? (looksLikeInjection(q) || looksLikeInjection(String(raw)) ? "inject" : null) ?? offTopic(q);
}

// ---- 3. Signed history: the browser keeps the chat, but cannot invent earlier answers -----------------------------
const HKEY = randomBytes(32);
const hmac = (ts, q, a) => createHmac("sha256", HKEY).update(`turn/v1\n${ts}\n${q.length}\n${q}\n${a}`).digest("base64url");
export const signTurn = (q, a, now = Date.now()) => `${now.toString(36)}.${hmac(now.toString(36), q, a)}`;
export function verifyTurn(t, now = Date.now(), ttl = 6 * 3_600_000) {
  const [ts, sig] = String(t?.sig ?? "").split(".");
  if (!ts || !sig) return false;
  const at = parseInt(ts, 36);
  if (!(at <= now + 60_000 && now - at < ttl)) return false;
  const want = hmac(ts, String(t.q), String(t.a));
  return want.length === sig.length && timingSafeEqual(Buffer.from(want), Buffer.from(sig));
}

// ---- 4. Caps and the spend alarm --------------------------------------------------------------------------------
export class AskCaps {
  constructor({ perVisitor10m = 12, perVisitorDay = 20, globalPerMin = 30, dailyUsd = 1, alarmAt = [0.5, 0.8] } = {}) {
    Object.assign(this, { perVisitor10m, perVisitorDay, globalPerMin, dailyUsd, alarmAt });
    this.c = new Counter();
    this.spent = 0;
    this.alarms = [];
  }
  /** `visitor` must be something the client cannot choose freely (see the IP gotcha in Part 4). */
  admit(visitor, now = Date.now()) {
    if (this.spent >= this.dailyUsd) return "budget";
    const b10 = Math.floor(now / 600_000);
    if (this.c.get(`v10:${visitor}:${b10}`, now) >= this.perVisitor10m) return "visitor-10m";
    if (this.c.get(`vd:${visitor}`, now) >= this.perVisitorDay) return "visitor-day";
    if (this.c.get(`g:${Math.floor(now / 60_000)}`, now) >= this.globalPerMin) return "global-min";
    this.c.add(`v10:${visitor}:${b10}`, 1, 600_000, now);
    this.c.add(`vd:${visitor}`, 1, 86_400_000, now);
    this.c.add(`g:${Math.floor(now / 60_000)}`, 1, 60_000, now);
    return null;
  }
  spend(usd, now = Date.now()) {
    const before = this.spent / this.dailyUsd;
    this.spent += usd;
    const after = this.spent / this.dailyUsd;
    for (const a of this.alarmAt) if (before < a && after >= a) this.alarms.push({ at: a, ts: now, spent: +this.spent.toFixed(4) });
  }
}

// ---- 5. A mock model with a real price table, so drain tests cost nothing ---------------------------------------
export const tokensOf = (s) => Math.ceil(String(s).length / 4);
/** USD per million tokens; set from OpenRouter's model list on the run date (results/prices.json). */
export function mockAnswer(q, history = [], price = { in: 0.4, out: 1.6 }, contextTokens = 1500, systemTokens = 600, outTokens = 250) {
  const inTok = systemTokens + contextTokens + tokensOf(q) + history.reduce((n, t) => n + tokensOf(t.q) + tokensOf(t.a), 0);
  const usd = (inTok * price.in + outTokens * price.out) / 1e6;
  return { text: `(mock answer about: ${q.slice(0, 60)})`, inTok, outTok: outTokens, usd };
}
