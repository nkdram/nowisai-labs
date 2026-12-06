// Polite, resumable crawl: robots.txt -> sitemap -> data/raw/*.html (one connection, >= 1 s apart).
import fs from "node:fs";
import path from "node:path";
import { XMLParser } from "fast-xml-parser";
import { config, RAW, DATA, slugOf } from "./lib.js";

fs.mkdirSync(RAW, { recursive: true });
const log: string[] = [];
const say = (s: string) => { console.log(s); log.push(s); };
let last = 0;
const stats = { requests: 0, ok: 0, notModified: 0, r429: 0, r503: 0, other: 0, bytes: 0 };

async function politeFetch(url: string, headers: Record<string, string> = {}): Promise<Response> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const wait = Math.max(0, last + config.minDelayMs - Date.now());
    if (wait) await new Promise((r) => setTimeout(r, wait));
    last = Date.now();
    stats.requests++;
    const res = await fetch(url, { headers: { "User-Agent": config.userAgent, Accept: "text/html,application/xml", ...headers }, redirect: "follow" });
    if (res.status === 429 || res.status === 503) {
      res.status === 429 ? stats.r429++ : stats.r503++;
      const ra = Number(res.headers.get("retry-after")) || 2 ** (attempt + 2);
      say(`  ${res.status} on ${url}; waiting ${ra}s (Retry-After honoured)`);
      await new Promise((r) => setTimeout(r, ra * 1000));
      continue;
    }
    return res;
  }
  throw new Error("gave up on " + url);
}

const t0 = Date.now();
// 1. robots.txt: read it, log it, honour Disallow for our agent.
const robots = await (await politeFetch(config.site + "/robots.txt")).text();
const disallow = [...robots.matchAll(/^\s*Disallow:\s*(\S+)/gim)].map((m) => m[1]);
const delay = robots.match(/^\s*Crawl-delay:\s*(\d+)/im);
const signals = [...robots.matchAll(/^\s*Content-Signal:\s*(.+)$/gim)].map((m) => m[1]);
say(`robots.txt: ${robots.split("\n").length} lines, Disallow rules: ${disallow.length}, Crawl-delay: ${delay?.[1] ?? "none"}, Content-Signal lines: ${signals.length}`);
if (delay) config.minDelayMs = Math.max(config.minDelayMs, Number(delay[1]) * 1000);

// 2. sitemap
const sm = await (await politeFetch(config.sitemap)).text();
const parsed = new XMLParser().parse(sm);
const all: string[] = [parsed.urlset.url].flat().map((u: { loc: string }) => u.loc);
const urls = all.filter((u) => {
  const p = new URL(u).pathname;
  return !config.excludePrefixes.some((x) => p.startsWith(x)) && !disallow.some((d) => d !== "/" ? p.startsWith(d) : false) && !disallow.includes("/");
});
say(`sitemap: ${all.length} URLs, ${urls.length} after exclusions`);

// 3. fetch with conditional requests (ETag), cache to disk
const meta: Record<string, { etag?: string; fetchedAt: string; status: number }> = fs.existsSync(path.join(DATA, "meta.json")) ? JSON.parse(fs.readFileSync(path.join(DATA, "meta.json"), "utf8")) : {};
let i = 0;
for (const url of urls) {
  i++;
  const file = path.join(RAW, slugOf(url) + ".html");
  const prev = meta[url];
  const headers: Record<string, string> = prev?.etag && fs.existsSync(file) ? { "If-None-Match": prev.etag } : {};
  const res = await politeFetch(url, headers);
  if (res.status === 304) { stats.notModified++; continue; }
  if (!res.ok) { stats.other++; say(`  ${res.status} ${url}`); continue; }
  const body = await res.text();
  fs.writeFileSync(file, body);
  stats.ok++; stats.bytes += Buffer.byteLength(body);
  meta[url] = { etag: res.headers.get("etag") ?? undefined, fetchedAt: new Date().toISOString(), status: res.status };
  if (i % 20 === 0) say(`  ${i}/${urls.length} fetched`);
}
fs.writeFileSync(path.join(DATA, "meta.json"), JSON.stringify(meta, null, 1));
const secs = (Date.now() - t0) / 1000;
say(`done: ${urls.length} pages in ${secs.toFixed(1)} s. requests ${stats.requests}, ok ${stats.ok}, 304 ${stats.notModified}, 429 ${stats.r429}, 503 ${stats.r503}, other ${stats.other}, HTML ${(stats.bytes / 1e6).toFixed(2)} MB`);
fs.writeFileSync(path.join(DATA, "crawl-log.txt"), log.join("\n") + "\n");
fs.writeFileSync(path.join(DATA, "crawl-stats.json"), JSON.stringify({ pages: urls.length, seconds: secs, ...stats, robotsLines: robots.split("\n").length, disallowRules: disallow.length, contentSignalLines: signals.length }, null, 1));
