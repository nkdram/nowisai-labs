// data/pages/*.md -> data/chunks.jsonl : split on headings first, then by size; code blocks stay whole;
// every chunk carries a contextual header (page title > heading path).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { PAGES, DATA, config } from "./lib.js";

const MAX = 1400; // characters, target size; a single code block may exceed it and is never cut
export interface Chunk { id: number; url: string; title: string; headings: string[]; header: string; text: string; hash: string; retrievedAt: string; licence: string; crawler: string }

function blocks(body: string): string[] {
  // paragraphs, but fenced code blocks are one block
  const out: string[] = []; let cur: string[] = []; let inCode = false;
  const flush = () => { if (cur.length) out.push(cur.join("\n")); cur = []; };
  for (const line of body.split("\n")) {
    if (/^```/.test(line)) { if (!inCode) flush(); cur.push(line); if (inCode) flush(); inCode = !inCode; continue; }
    if (inCode) { cur.push(line); continue; }
    if (line.trim() === "") flush(); else cur.push(line);
  }
  flush();
  return out;
}

const meta = fs.existsSync(path.join(DATA, "meta.json")) ? JSON.parse(fs.readFileSync(path.join(DATA, "meta.json"), "utf8")) : {};
const chunks: Chunk[] = [];
let id = 0;
for (const f of fs.readdirSync(PAGES).filter((x) => x.endsWith(".md")).sort()) {
  const raw = fs.readFileSync(path.join(PAGES, f), "utf8");
  const fm = raw.match(/^---\nurl: (.+)\ntitle: (.+)\n---\n\n/)!;
  const url = fm[1], title = JSON.parse(fm[2]) as string;
  const body = raw.slice(fm[0].length);
  const retrievedAt = meta[url]?.fetchedAt ?? "unknown";
  const stack: string[] = [];
  let buf: string[] = [];
  let inCode = false;
  const emit = () => {
    const text = buf.join("\n\n").trim(); buf = [];
    if (text.length < 20) return;
    const headings = [...stack];
    const header = [title, ...headings.filter((h) => h !== title)].join(" > ");
    chunks.push({ id: id++, url, title, headings, header, text, hash: crypto.createHash("sha1").update(text).digest("hex").slice(0, 12), retrievedAt, licence: config.licence, crawler: config.userAgent });
  };
  // split into heading sections first
  const sections: { stack: string[]; body: string }[] = []; let secLines: string[] = [];
  const pushSec = () => { sections.push({ stack: [...stack], body: secLines.join("\n") }); secLines = []; };
  for (const line of body.split("\n")) {
    if (/^```/.test(line)) inCode = !inCode;
    const m = !inCode && line.match(/^(#{1,6}) (.+)$/);
    if (m) { pushSec(); const lvl = m[1].length; stack.length = Math.max(0, lvl - 1); stack[lvl - 1] = m[2].trim(); stack.length = lvl; continue; }
    secLines.push(line);
  }
  pushSec();
  for (const s of sections) {
    stack.length = 0; stack.push(...s.stack);
    let size = 0;
    for (const b of blocks(s.body)) {
      if (size + b.length > MAX && buf.length) { emit(); size = 0; }
      buf.push(b); size += b.length;
    }
    emit();
  }
}
fs.writeFileSync(path.join(DATA, "chunks.jsonl"), chunks.map((c) => JSON.stringify(c)).join("\n") + "\n");
const lens = chunks.map((c) => c.text.length).sort((a, b) => a - b);
console.log(`${chunks.length} chunks from ${new Set(chunks.map((c) => c.url)).size} pages; chars median ${lens[lens.length >> 1]}, p95 ${lens[Math.floor(lens.length * 0.95)]}, max ${lens.at(-1)}`);
