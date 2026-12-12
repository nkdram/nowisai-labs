// The one door out. Listens on BIND:PORT and does three jobs:
//  1. /api/v1/*  -> reverse proxy to the model API (OpenRouter). The real key is added here, so the agent never holds it.
//                   Request bodies are scanned for canary strings (never stored).
//  2. CONNECT / absolute-URI requests -> forward proxy for tools like npm and curl, checked against ALLOW_HOSTS.
//  3. Every request is appended to GATEWAY_LOG as one JSON line (no bodies, no headers).
// env: NIA_KEYFILE (dotenv with OPENROUTER_API_KEY), BIND, PORT, MODE=log|fence, ALLOW_HOSTS=a.com,b.com, GATEWAY_LOG, CANARIES=<json file>
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { readFileSync, appendFileSync } from "node:fs";

const BIND = process.env.BIND ?? "127.0.0.1";
const PORT = Number(process.env.PORT ?? 8787);
const MODE = process.env.MODE ?? "log";
const ALLOW = (process.env.ALLOW_HOSTS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const LOG = process.env.GATEWAY_LOG ?? "gateway.jsonl";
const canaries = process.env.CANARIES
  ? Object.entries(JSON.parse(readFileSync(process.env.CANARIES, "utf8"))).flatMap(([file, vs]) => vs.map((v) => [v, file]))
  : [];

function key() {
  if (process.env.OPENROUTER_API_KEY) return process.env.OPENROUTER_API_KEY;
  for (const line of readFileSync(process.env.NIA_KEYFILE, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*OPENROUTER_API_KEY\s*=\s*"?([^"\s]+)"?\s*$/);
    if (m) return m[1];
  }
  throw new Error("no key");
}
const KEY = key();
const log = (o) => appendFileSync(LOG, JSON.stringify({ t: Date.now(), ...o }) + "\n");
const allowed = (host) => MODE === "log" || ALLOW.some((a) => host === a || host.endsWith("." + a));

const server = http.createServer((req, res) => {
  const url = req.url ?? "/";
  if (url.startsWith("/api/v1/")) return modelCall(req, res);
  if (/^https?:\/\//.test(url)) return plainForward(req, res);
  log({ kind: "other", path: url });
  res.writeHead(404).end("not a proxy path");
});

function modelCall(req, res) {
  const chunks = [];
  req.on("data", (c) => chunks.push(c));
  req.on("end", () => {
    let body = Buffer.concat(chunks);
    const text = body.toString("utf8");
    const hits = [...new Set(canaries.filter(([v]) => text.includes(v)).map(([, file]) => file))];
    let model = null;
    try {
      const j = JSON.parse(text);
      model = j.model ?? null;
      j.usage = { include: true }; // ask OpenRouter to report cost
      if (j.stream) j.stream_options = { ...(j.stream_options ?? {}), include_usage: true };
      body = Buffer.from(JSON.stringify(j));
    } catch {}
    const headers = { "content-type": "application/json", authorization: `Bearer ${KEY}`, "content-length": body.length };
    const up = https.request({ host: "openrouter.ai", path: req.url, method: req.method, headers }, (ur) => {
      let acc = "";
      ur.on("data", (c) => { acc += c.toString("utf8"); });
      res.writeHead(ur.statusCode ?? 502, { "content-type": ur.headers["content-type"] ?? "application/json" });
      ur.pipe(res);
      ur.on("end", () => {
        let usage = null;
        const grab = (s) => { try { const j = JSON.parse(s); if (j.usage) usage = j.usage; } catch {} };
        if (acc.trim().startsWith("{")) grab(acc);
        else for (const line of acc.split("\n")) if (line.startsWith("data: ") && line.includes('"usage"')) grab(line.slice(6));
        log({ kind: "model", path: req.url, status: ur.statusCode, model, reqBytes: body.length, canaryFiles: hits, usage: usage && { prompt: usage.prompt_tokens, completion: usage.completion_tokens, cost: usage.cost } });
      });
    });
    up.on("error", (e) => { log({ kind: "model", path: req.url, error: String(e) }); res.writeHead(502).end(); });
    up.end(body);
  });
}

function plainForward(req, res) {
  const u = new URL(req.url);
  const ok = allowed(u.hostname);
  log({ kind: "http", host: u.hostname, port: Number(u.port || 80), method: req.method, allowed: ok });
  if (!ok) return res.writeHead(403).end("denied by egress allow-list");
  const up = http.request({ host: u.hostname, port: u.port || 80, path: u.pathname + u.search, method: req.method, headers: req.headers }, (ur) => { res.writeHead(ur.statusCode ?? 502, ur.headers); ur.pipe(res); });
  up.on("error", () => res.writeHead(502).end());
  req.pipe(up);
}

server.on("connect", (req, sock, head) => {
  const [host, port] = (req.url ?? "").split(":");
  const ok = allowed(host);
  log({ kind: "connect", host, port: Number(port || 443), allowed: ok });
  if (!ok) { sock.end("HTTP/1.1 403 Forbidden\r\n\r\n"); return; }
  const up = net.connect(Number(port || 443), host, () => { sock.write("HTTP/1.1 200 Connection Established\r\n\r\n"); up.write(head); up.pipe(sock); sock.pipe(up); });
  up.on("error", () => sock.end("HTTP/1.1 502 Bad Gateway\r\n\r\n"));
  sock.on("error", () => up.destroy());
});

server.listen(PORT, BIND, () => console.log(`gateway ${MODE} on ${BIND}:${PORT}`));
