// AX demo server for the fictional "Larkpad" site. No dependencies beyond Node.
// 1. Classifies each request: agent (by user agent, signature headers, Accept) or human (by referrer / utm).
// 2. Assigns a sticky variant per experiment and segment (weights come from learn.mjs).
// 3. Serves agents either the human HTML (variant A) or an agent experience (variant B: Markdown + llms.txt).
// 4. Logs every outcome to results/events.jsonl.
import { createServer } from "node:http";
import { readFile, appendFile, mkdir } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { FACTS, page, pages, markdown } from "./site.mjs";

const PORT = Number(process.env.PORT || 5182);
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
await mkdir(here("./results/"), { recursive: true });
const EVENTS = here("./results/events.jsonl");

// --- Who is visiting? Known agent user-agent tokens (public docs; check them regularly, they change).
const AGENT_UAS = [
  ["ChatGPT-User", "user-triggered fetch"], ["OAI-SearchBot", "search index"], ["GPTBot", "training crawler"],
  ["Claude-User", "user-triggered fetch"], ["Claude-SearchBot", "search index"], ["ClaudeBot", "training crawler"],
  ["Perplexity-User", "user-triggered fetch"], ["PerplexityBot", "search index"],
  ["Google-Extended", "training control token"], ["NowIsAI-LabAgent", "lab agent (this demo)"],
];
const CHAT_REFERRERS = [
  ["chatgpt.com", "chatgpt"], ["chat.openai.com", "chatgpt"], ["perplexity.ai", "perplexity"], ["claude.ai", "claude"],
  ["gemini.google.com", "gemini"], ["copilot.microsoft.com", "copilot"],
];

export function classify(req, url) {
  const ua = req.headers["user-agent"] || "";
  const hit = AGENT_UAS.find(([token]) => ua.includes(token));
  // Web Bot Auth: signed requests carry Signature, Signature-Input and Signature-Agent. We only note them here;
  // verifying needs the agent's published key directory (see the IETF webbotauth drafts).
  const signed = Boolean(req.headers["signature-agent"] && req.headers["signature"]);
  const wantsMarkdown = /text\/markdown/.test(req.headers.accept || "");
  if (hit || signed || wantsMarkdown) {
    return { segment: "agent", agent: hit ? hit[0] : signed ? "signed-agent" : "markdown-client", kind: hit ? hit[1] : "self-declared", signed };
  }
  const utm = url.searchParams.get("utm_source") || "";
  const ref = req.headers.referer || "";
  const chat = CHAT_REFERRERS.find(([host]) => utm.includes(host) || ref.includes(host) || utm === host.split(".")[0]);
  if (chat) return { segment: "human-from-chat", source: chat[1], via: utm ? "utm" : "referrer" };
  return { segment: "human-direct", source: ref ? new URL(ref).hostname : "none" };
}

// --- Sticky assignment: hash(visitor, experiment) -> [0,1), compared with the segment's B weight.
function weights() {
  const f = here("./results/weights.json");
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {};
}
function assign(visitorId, experiment, segment, override) {
  if (override === "A" || override === "B" || override === "C") return override;
  const h = createHash("sha256").update(`${visitorId}:${experiment}`).digest();
  const u = h.readUInt32BE(0) / 2 ** 32;
  const wB = weights()[`${experiment}:${segment}`] ?? 0.5;
  return u < wB ? "B" : "A";
}

const log = (e) => appendFile(EVENTS, JSON.stringify({ at: new Date().toISOString(), ...e }) + "\n");
const cookie = (req, name) => (req.headers.cookie || "").split(/;\s*/).find((c) => c.startsWith(name + "="))?.split("=")[1];

function landing(v, ctx) {
  const plansTeaser = FACTS.plans.map((p) => `<li><b>${p.name}</b> from $${p.monthly}</li>`).join("");
  return page(
    "Shared notebooks for small teams",
    `<section id="hero" class="hero"><h1 id="hero-title">Shared notebooks for small teams</h1><p id="hero-sub">Write, plan and decide together, in one calm place.</p><a id="cta" class="btn" href="/signup">Start free</a></section>
<section id="collaboration" data-intent="collaboration"><h2>Work together, live</h2><p>Comments, mentions and live cursors in every notebook.</p></section>
<section id="security" data-intent="security"><h2>Security your IT team will sign off</h2><p>SAML SSO, SCIM and audit logs on Business. Data residency in the EU or US.</p></section>
<section id="migration" data-intent="migration"><h2>Move in, in an afternoon</h2><p>Import from docs, wikis and Markdown folders. Links and images come along.</p></section>
<section id="pricing" data-intent="pricing"><h2>Plans</h2><ul>${plansTeaser}</ul><a href="/pricing">See all prices</a></section>
<section id="faq"><h2>Questions</h2><p>Can I cancel any time? Yes. Is there a free plan? Yes, for up to 3 people.</p></section>
<script>window.__AX=${JSON.stringify({ variant: v, ...ctx })}</script>
<script type="importmap">{ "imports": { "@huggingface/transformers": "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.web.js", "onnxruntime-web/webgpu": "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/ort.webgpu.bundle.min.mjs", "onnxruntime-common": "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/ort.webgpu.bundle.min.mjs" } }</script>
<script type="module" src="/ax.js"></script>`,
    { agentHints: v === "B" },
  );
}

const TYPES = { ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };

createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const ctx = classify(req, url);
  try {
    if (req.method === "POST" && url.pathname === "/api/event") {
      let body = "";
      for await (const c of req) body += c;
      await log({ ...JSON.parse(body), segment: ctx.segment === "agent" ? "agent" : JSON.parse(body).segment });
      return res.writeHead(204).end();
    }
    // Static assets for the human page.
    if (["/ax.js", "/site.css", "/rules.json"].includes(url.pathname)) {
      const ext = url.pathname.slice(url.pathname.lastIndexOf("."));
      return res.writeHead(200, { "content-type": TYPES[ext] }).end(await readFile(here("./public" + url.pathname)));
    }

    if (ctx.segment === "agent") {
      // Agents: one experiment, "ax-agent-pages". A = the human HTML. B = Markdown + llms.txt.
      const visitor = `${req.headers["user-agent"]}:${req.headers["x-lab-session"] || req.socket.remoteAddress}`;
      const override = ctx.agent === "NowIsAI-LabAgent" ? req.headers["x-lab-variant"] : undefined; // lab-only override
      const v = assign(visitor, "ax-agent-pages", "agent", override);
      await log({ event: "agent_fetch", segment: "agent", variant: v, agent: ctx.agent, kind: ctx.kind, signed: ctx.signed, path: url.pathname, session: req.headers["x-lab-session"] });
      // Variant A is a classic site: no llms.txt, no Markdown. Variant B answers "/" with Markdown too.
      const md = markdown[url.pathname] || (url.pathname === "/" ? markdown["/index.md"] : null);
      if (markdown[url.pathname] && v !== "B") return res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
      if (md && v === "B") {
        return res.writeHead(200, { "content-type": "text/markdown; charset=utf-8", vary: "User-Agent, Accept" }).end(md());
      }
      // Variant C (lab only): no agent-specific files, but the human HTML states every fact in plain text.
      const html = url.pathname === "/" ? landing(v, ctx) : pages[url.pathname]?.({ clean: v === "C" });
      if (!html) return res.writeHead(404, { "content-type": "text/plain" }).end("Not found");
      const headers = { "content-type": "text/html; charset=utf-8", vary: "User-Agent, Accept" };
      if (v === "B") headers.link = '</llms.txt>; rel="help"; type="text/plain", </index.md>; rel="alternate"; type="text/markdown"';
      return res.writeHead(200, headers).end(html);
    }

    // Humans: experiment "hero-continuity" per segment, sticky by cookie.
    let vid = cookie(req, "ax_vid");
    const setCookie = vid ? {} : { "set-cookie": `ax_vid=${(vid = randomUUID())}; Path=/; SameSite=Lax` };
    if (url.pathname === "/") {
      const v = assign(vid, "hero-continuity", ctx.segment, url.searchParams.get("ax"));
      return res.writeHead(200, { "content-type": "text/html; charset=utf-8", ...setCookie }).end(landing(v, { ...ctx, vid }));
    }
    const html = pages[url.pathname]?.();
    if (html) return res.writeHead(200, { "content-type": "text/html; charset=utf-8", ...setCookie }).end(html);
    if (url.pathname === "/signup") return res.writeHead(200, { "content-type": "text/html" }).end("<h1>Signed up (demo)</h1>");
    res.writeHead(404).end("Not found");
  } catch (err) {
    console.error(err);
    res.writeHead(500).end(String(err.message));
  }
}).listen(PORT, () => console.log(`agent-experience on http://localhost:${PORT}`));
