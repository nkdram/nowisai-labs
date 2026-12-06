// Runs in the visitor's browser. Turns "where did this person come from and what were they after?"
// into a page layout, using rules plus a small on-device embedding model. Nothing about the visitor
// is sent anywhere except the outcome events (segment, variant, intent label, clicked or not).
import { pipeline, env } from "@huggingface/transformers";

const AX = window.__AX || {};
const qs = new URLSearchParams(location.search);
const state = { variant: AX.variant, segment: AX.segment, source: AX.source || null, intent: null, intentFrom: null, timings: {}, webmcp: false, promptApi: null };
window.__axState = state;
const t0 = performance.now();

const send = (event, extra = {}) =>
  navigator.sendBeacon?.("/api/event", JSON.stringify({ event, segment: state.segment, variant: state.variant, source: state.source, intent: state.intent, vid: AX.vid, ...extra })) ||
  fetch("/api/event", { method: "POST", body: JSON.stringify({ event, segment: state.segment, variant: state.variant, intent: state.intent, vid: AX.vid, ...extra }), keepalive: true });

// 1. What hints do we have? Chat assistants pass a link (sometimes with utm_source), never the user's question.
//    The best hint is usually the deep link they chose, or a topic/q parameter if you publish links that carry one.
function intentHint() {
  if (qs.get("q")) return { text: qs.get("q"), from: "q" };
  if (qs.get("topic")) return { text: qs.get("topic"), from: "topic" };
  if (qs.get("utm_term")) return { text: qs.get("utm_term"), from: "utm_term" };
  // Text fragments (#:~:text=...) are stripped from location.hash by the browser, so they are not a usable hint.
  state.fragmentVisible = location.hash.includes(":~:");
  return null;
}

// 2a. Keyword rules first: instant and explainable. Most chat links carry a word we can match.
const KEYWORDS = { security: /\b(sso|saml|scim|secur\w*|encrypt\w*|audit|complian\w*)\b/i, pricing: /\b(pric\w*|cost\w*|per (seat|user)|plan|billing|free)\b/i, migration: /\b(migrat\w*|import\w*|move|moving|switch from)\b/i, collaboration: /\b(collab\w*|together|comment\w*|share|real-?time)\b/i };
function keywordIntent(text) {
  const hit = Object.entries(KEYWORDS).find(([, re]) => re.test(text));
  return hit ? { intent: hit[0], score: 1 } : null;
}

// 2b. When keywords miss, map free text to one of our page intents with MiniLM embeddings, on device.
const EXEMPLARS = {
  security: ["does it support SSO", "SAML single sign-on and SCIM", "is my data encrypted", "audit logs and compliance"],
  pricing: ["how much does it cost", "price per seat", "is there a free plan", "annual billing discount"],
  migration: ["import from our wiki", "move our docs from another tool", "migrate markdown files", "bring existing notes"],
  collaboration: ["work together live", "comments and mentions", "share notebooks with my team", "real-time editing"],
};
let embedder;
async function embedIntent(text) {
  env.allowLocalModels = false;
  const t = performance.now();
  embedder ??= await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { device: "wasm", dtype: "q8" } /* WASM beat WebGPU for this small model on our iGPU */);
  const labels = Object.entries(EXEMPLARS).flatMap(([k, xs]) => xs.map((x) => [k, x]));
  const out = await embedder([text, ...labels.map((l) => l[1])], { pooling: "mean", normalize: true });
  const v = out.tolist();
  let best = { intent: null, score: -1 };
  for (let i = 1; i < v.length; i++) {
    const s = v[0].reduce((a, x, j) => a + x * v[i][j], 0);
    if (s > best.score) best = { intent: labels[i - 1][0], score: s };
  }
  state.timings.embedMs = Math.round(performance.now() - t);
  return best;
}

// 3. Rules are data, so the team can review them like code. First match wins.
async function applyRules() {
  const rules = await (await fetch("/rules.json")).json();
  const ctx = { segment: state.segment, source: state.source, intent: state.intent, variant: state.variant };
  const rule = rules.find((r) => Object.entries(r.when).every(([k, v]) => (Array.isArray(v) ? v.includes(ctx[k]) : v === "*" ? ctx[k] != null : ctx[k] === v)));
  if (!rule) return null;
  const t = rule.then;
  if (t.title) document.getElementById("hero-title").textContent = t.title;
  if (t.sub) document.getElementById("hero-sub").textContent = t.sub;
  if (t.cta) document.getElementById("cta").textContent = t.cta;
  if (t.order) {
    const main = document.querySelector("main");
    const hero = document.getElementById("hero");
    [...t.order].reverse().forEach((id) => { const el = document.getElementById(id); if (el) hero.after(el); });
    main.dataset.order = t.order.join(",");
  }
  if (t.banner) {
    const b = document.createElement("p");
    b.className = "continuity";
    b.textContent = t.banner;
    document.getElementById("hero").prepend(b);
  }
  return rule.id;
}

// 4. Optional: Chrome's built-in model rewrites one line. Guarded: no numbers it did not get from us.
async function polishWithPromptApi() {
  if (typeof LanguageModel === "undefined") return (state.promptApi = "not defined");
  state.promptApi = await LanguageModel.availability().catch((e) => `error ${e.message}`);
  if (state.promptApi !== "available") return;
  const s = await LanguageModel.create();
  const sub = document.getElementById("hero-sub");
  const line = await s.prompt(`Rewrite in under 15 words for a visitor interested in ${state.intent}. Do not add numbers or claims: "${sub.textContent}"`);
  if (!/\d/.test(line) && line.length < 120) sub.textContent = line.trim().replace(/^"|"$/g, "");
}

// 5. WebMCP: expose the page's actions as tools for in-browser agents, when the browser supports it.
async function exposeTools() {
  const mc = document.modelContext || navigator.modelContext;
  if (!mc?.registerTool) return;
  state.webmcp = true;
  await mc.registerTool({
    name: "get_plan_prices",
    description: "Returns Larkpad plans with per-seat monthly and annual prices in USD and whether SSO is included.",
    inputSchema: { type: "object", properties: {} },
    execute: async () => ({ content: [{ type: "text", text: await (await fetch("/pricing")).text() }] }),
  });
}

async function main() {
  const hint = intentHint();
  if (state.variant === "B" && hint) {
    const t = performance.now();
    const kw = keywordIntent(hint.text);
    state.timings.keywordMs = Math.round((performance.now() - t) * 1000) / 1000;
    state.intentPath = kw ? "keywords" : "minilm";
    const best = kw || (await embedIntent(hint.text));
    if (best.score > 0.35) { state.intent = best.intent; state.intentFrom = hint.from; state.intentScore = Number(best.score.toFixed(3)); }
  }
  if (state.variant === "B") {
    state.rule = await applyRules();
    await polishWithPromptApi().catch(() => {});
  }
  await exposeTools().catch(() => {});
  state.timings.personaliseMs = Math.round(performance.now() - t0);
  state.ready = true;
  send("view", { rule: state.rule, ms: state.timings.personaliseMs, intentFrom: state.intentFrom });
  document.getElementById("cta").addEventListener("click", (e) => { e.preventDefault(); send("cta"); state.converted = true; });
}
main().catch((e) => { state.error = String(e); state.ready = true; send("view", { error: true }); });
