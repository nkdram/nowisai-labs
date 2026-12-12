// A tiny content site with an AI chat and forms, for testing bot defences on your own machine.
// Binds to 127.0.0.1 only. Layers are switched on with LAYERS=rate,rules,trap,pow,form,login,signup,comment,ask-gate,ask-caps,ask-history
import http from "node:http";
import { appendFileSync, readFileSync, existsSync, statSync } from "node:fs";
import { join, extname, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Buckets, Counter, edgeRule, powChallenge, powVerify, passFor, passOk, formToken, formCheck, disposable, linkCount } from "../lib/guards.mjs";
import { AskCaps, gate, clean, verifyTurn, signTurn, mockAnswer } from "../lib/ask.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT || 5310);
const LAYERS = new Set((process.env.LAYERS || "").split(",").filter(Boolean));
const TRUST_XFF = process.env.TRUST_XFF === "1";
const POW_BITS = Number(process.env.POW_BITS || 16);
const POW_PATHS = (process.env.POW_PATHS || "").split(",").filter(Boolean);
const AI_POLICY = (process.env.AI_POLICY || "").split(",").filter(Boolean);
const LOG = process.env.LOG || join(ROOT, "runs/tmp/requests.jsonl");
const PRICE = JSON.parse(process.env.PRICE || '{"in":0.4,"out":1.6}');
const on = (l) => LAYERS.has(l);

// ---- state -------------------------------------------------------------------------------------------------------
const USERS = new Map(Array.from({ length: 20 }, (_, i) => [`user${String(i + 1).padStart(2, "0")}@example.test`, `correct-horse-${i + 1}`]));
const state = { accounts: 0, fakeAccounts: 0, takeovers: new Set(), comments: 0, held: 0, spamPublished: 0, askCalls: 0, askLocal: 0, usd: 0, byTruth: {} };
const perIp = new Buckets(5, 20), perIpPost = new Buckets(1, 5), banned = new Set(), counters = new Counter();
const caps = new AskCaps({ dailyUsd: Number(process.env.DAILY_USD || 1) });
const VERIFIED = [{ ua: "ExampleSearchBot", peer: "10.9." }]; // a good bot is verified by its published IP range, never by its name alone

// ---- pages -------------------------------------------------------------------------------------------------------
const TOPICS = ["agents", "browser models", "rate limits", "prompt injection", "embeddings", "sandboxes", "tracing", "caching", "gateways", "evals"];
const para = (i, k) => `<p>Part ${k} of post ${i} on ${TOPICS[(i + k) % 10]}: a worked example with numbers, a code block and what went wrong, written for engineers who ship small sites.</p>`;
const shell = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><meta name="viewport" content="width=device-width"></head><body><header><a href="/">Lab site</a></header><main>${body}</main><script>fetch('/beacon',{method:'POST',body:JSON.stringify({js:1})})</script></body></html>`;
const form = (name, fields) => `<form method="post" action="/${name}"><input type="hidden" name="token" value="${formToken(name)}">${fields}<div style="position:absolute;left:-9999px" aria-hidden="true"><label>Website<input name="website" tabindex="-1" autocomplete="off"></label></div><button>Send</button></form>`;
const page = (p) => {
  if (p === "/") return shell("Lab site", `<h1>Lab site</h1><ul>${Array.from({ length: 30 }, (_, i) => `<li><a href="/posts/${i + 1}">Post ${i + 1}</a></li>`).join("")}</ul>`);
  const m = p.match(/^\/posts\/(\d+)$/);
  if (m && +m[1] >= 1 && +m[1] <= 30) return shell(`Post ${m[1]}`, `<h1>Post ${m[1]}</h1>${Array.from({ length: 24 }, (_, k) => para(+m[1], k)).join("")}${form("comment", '<textarea name="text"></textarea><input name="post" value="' + m[1] + '">')}`);
  if (p === "/login") return shell("Sign in", form("login", '<input name="email"><input name="password" type="password">'));
  if (p === "/signup") return shell("Sign up", form("signup", '<input name="email"><input name="name">'));
  if (/^\/drafts\/\d+$/.test(p)) return shell("Draft", "<p>Unpublished draft.</p>");
  return null;
};
const ROBOTS = `User-agent: *\nDisallow: /drafts/\nDisallow: /api/\nDisallow: /login\nDisallow: /signup\n\nUser-agent: ExampleTrainingBot\nDisallow: /\n`;
const LLMS = `# Lab site\n\n> A small site about building with AI. Posts are free to read and quote with a link.\n\n- [Posts](/): thirty short posts\n`;

// ---- server copy of the in-browser guard (Part 3), loaded only when the ask-model layer is on ----------------------
let guardFn = null;
async function serverGuard(q) {
  if (!guardFn) {
    const { env, pipeline } = await import("@huggingface/transformers");
    const { CLASSES, predict } = await import("../part3-browser-guard/public/features.mjs");
    env.localModelPath = join(ROOT, "models") + "/"; env.allowRemoteModels = false;
    const embed = await pipeline("feature-extraction", "Xenova/bge-small-en-v1.5", { dtype: "q8" });
    const head = JSON.parse(readFileSync(join(ROOT, "part3-browser-guard/public/head-embedding.json"), "utf8"));
    guardFn = async (t) => { const v = Array.from((await embed(t, { pooling: "cls", normalize: true })).data); const p = predict(head.W, head.b, v); return CLASSES[p.indexOf(Math.max(...p))]; };
  }
  return guardFn(q);
}

// ---- helpers -----------------------------------------------------------------------------------------------------
const MAX_BODY = Number(process.env.MAX_BODY || 1_000_000); // a typical framework default is around 1 MB
const readBody = (req) => new Promise((r) => { let b = ""; req.on("data", (c) => { b += c; }); req.on("end", () => r(b.length > MAX_BODY ? null : b)); });
const parse = (b, ct) => { try { return ct?.includes("json") ? JSON.parse(b || "{}") : Object.fromEntries(new URLSearchParams(b)); } catch { return {}; } };
const cookie = (req, n) => (req.headers.cookie ?? "").split(/;\s*/).map((c) => c.split("=")).find(([k]) => k === n)?.[1];
const STATIC = { ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".wasm": "application/wasm", ".onnx": "application/octet-stream", ".html": "text/html" };

const server = http.createServer(async (req, res) => {
  const c0 = process.cpuUsage();
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  const peer = req.headers["x-lab-peer"] || "127.0.0.1"; // what an edge sees as the TCP peer; the client cannot choose it
  const xff = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim();
  const ip = TRUST_XFF && xff ? xff : peer; // the gotcha: trusting a header the client wrote
  const ua = req.headers["user-agent"] ?? "";
  const truth = req.headers["x-lab-truth"] ?? "unknown"; // ground truth for scoring only; no guard reads it
  const rec = { ts: Date.now(), peer, ip, ua, m: req.method, p, truth, status: 200, bytes: 0, block: null, note: null, usd: 0, write: null };
  const send = (status, body, type = "text/html", extra = {}) => {
    rec.status = status;
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
    rec.bytes = buf.length;
    res.writeHead(status, { "content-type": type, ...extra });
    res.end(buf);
  };
  const block = (why, status = 403) => { rec.block = why; send(status, `blocked: ${why}`, "text/plain"); };
  try {
    // static files for the in-browser guard (Part 3)
    if (p.startsWith("/guard/")) {
      const f = join(ROOT, p.replace("/guard/vendor/", "/node_modules/@huggingface/transformers/dist/").replace("/guard/ort/", "/node_modules/onnxruntime-web/dist/").replace("/guard/common/", "/node_modules/onnxruntime-common/dist/esm/").replace("/guard/models/", "/models/").replace("/guard/", "/part3-browser-guard/public/"));
      if (!f.startsWith(ROOT) || !existsSync(f) || !statSync(f).isFile()) return send(404, "not found", "text/plain");
      return send(200, readFileSync(f), STATIC[extname(f)] ?? "application/octet-stream", { "cache-control": "no-store" });
    }
    if (p === "/stats") return send(200, JSON.stringify({ ...state, takeovers: state.takeovers.size, spent: caps.spent, alarms: caps.alarms }), "application/json");

    // L: trap: a robots.txt Disallow path no link points to; only a client that ignores robots.txt finds it
    if (on("trap") && banned.has(ip)) return block("trap-banned");
    // L: edge rules
    if (on("rules")) { const r = edgeRule(req.headers, p, AI_POLICY); if (r) return block(r); }
    // L: rate limits per client key
    if (on("rate")) {
      if (!perIp.take(ip)) return block("rate", 429);
      if (req.method === "POST" && !perIpPost.take(ip)) return block("rate-post", 429);
    }
    if (p === "/robots.txt") return send(200, ROBOTS, "text/plain");
    if (p === "/llms.txt") return send(200, LLMS, "text/plain");
    if (on("trap") && p.startsWith("/drafts/")) { banned.add(ip); rec.note = "trap"; }

    // L: proof of work before HTML (verified good bots skip it)
    const verified = VERIFIED.some((v) => ua.includes(v.ua) && peer.startsWith(v.peer));
    if (p === "/pow/challenge") return send(200, JSON.stringify(powChallenge(POW_BITS)), "application/json");
    if (p === "/pow/verify" && req.method === "POST") {
      const b = parse(await readBody(req), "json");
      if (!powVerify(b.c, b.nonce)) return block("pow-bad");
      return send(200, "ok", "text/plain", { "set-cookie": `pass=${passFor(ip)}; Path=/; HttpOnly; SameSite=Lax` });
    }
    // POW_PATHS limits the puzzle to some paths (for example "/login" for sign-in only); empty means every page and form
    const needsPass = POW_PATHS.length ? POW_PATHS.includes(p) : req.method === "GET" ? page(p) !== null : ["/login", "/signup", "/comment", "/api/ask"].includes(p);
    if (on("pow") && needsPass && !verified && !passOk(ip, cookie(req, "pass"))) return block("pow-required", 401);

    if (req.method === "GET") {
      const html = page(p);
      return html ? send(200, html) : send(404, "not found", "text/plain");
    }
    if (p === "/beacon") { counters.add(`js:${ip}`); return send(204, ""); }

    const raw = await readBody(req);
    if (raw === null) return block("body-too-large", 413);
    const b = parse(raw, req.headers["content-type"]);
    if (["/login", "/signup", "/comment"].includes(p) && on("form")) {
      const r = formCheck(p.slice(1), b.token, b.website);
      if (r) return block(`form-${r}`);
    }
    if (p === "/login") {
      const email = String(b.email ?? "").toLowerCase();
      if (on("login") && (counters.get(`fail:acct:${email}`) >= 5 || counters.get(`fail:ip:${ip}`) >= 10)) return block("login-locked", 429);
      if (USERS.get(email) === b.password) {
        if (truth !== "human") state.takeovers.add(email);
        return send(200, "welcome", "text/plain");
      }
      counters.add(`fail:acct:${email}`, 1, 900_000); counters.add(`fail:ip:${ip}`, 1, 900_000);
      return send(401, "wrong email or password", "text/plain");
    }
    if (p === "/signup") {
      if (on("signup") && disposable(b.email)) return block("signup-disposable");
      if (on("signup") && counters.add(`signup:${ip}`) > 3) return block("signup-ip-cap", 429);
      state.accounts++; if (truth !== "human") state.fakeAccounts++;
      rec.write = "account";
      return send(201, "account created", "text/plain");
    }
    if (p === "/comment") {
      if (on("comment") && linkCount(b.text) > 1) { state.held++; rec.write = "held"; return send(202, "held for moderation", "text/plain"); }
      state.comments++; if (truth !== "human") state.spamPublished++;
      rec.write = "comment";
      return send(201, "published", "text/plain");
    }
    if (p === "/api/ask") {
      const q = clean(b.q);
      if (on("ask-gate")) { const g = gate(b.q); if (g) { state.askLocal++; rec.note = `gate:${g}`; return send(200, JSON.stringify({ via: "local", reason: g }), "application/json"); } }
      else if (q.length > 4000) return block("too-long", 413);
      // The mistake: trusting the browser's own verdict. Any script can send guard:"passed".
      if (on("trust-client-flag") && b.guard !== "passed") { state.askLocal++; rec.note = "client-flag-missing"; return send(200, JSON.stringify({ via: "local", reason: "client-guard" }), "application/json"); }
      // The fix: run the same classifier again on the server, where the client cannot skip it.
      if (on("ask-model")) { const lab = await serverGuard(q); if (lab !== "ok") { state.askLocal++; rec.note = `model:${lab}`; return send(200, JSON.stringify({ via: "local", reason: lab }), "application/json"); } }
      if (b.signals) rec.signals = b.signals;
      if (on("ask-caps")) { const v = caps.admit(ip); if (v) { state.askLocal++; rec.note = `cap:${v}`; return send(200, JSON.stringify({ via: "local", reason: v }), "application/json"); } }
      let history = Array.isArray(b.history) ? b.history.slice(0, on("ask-history") ? 4 : 50) : [];
      if (on("ask-history")) history = history.filter((t) => verifyTurn(t));
      const a = mockAnswer(q, history, PRICE);
      caps.spend(a.usd); state.usd += a.usd; state.askCalls++; rec.usd = a.usd;
      return send(200, JSON.stringify({ via: "model", text: a.text, sig: signTurn(q, a.text), kept: history.length }), "application/json");
    }
    return send(404, "not found", "text/plain");
  } finally {
    const c = process.cpuUsage(c0);
    rec.cpuUs = c.user + c.system;
    (state.byTruth[truth] ??= { req: 0, blocked: 0 }).req++;
    if (rec.block) state.byTruth[truth].blocked++;
    appendFileSync(LOG, JSON.stringify(rec) + "\n");
  }
});
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.listen(PORT, "127.0.0.1", () => console.log(`lab site on http://127.0.0.1:${PORT} layers=[${[...LAYERS].join(",")}] trustXff=${TRUST_XFF}`));
