// Hybrid search: sqlite-vec nearest neighbours + FTS5 BM25, fused with reciprocal rank fusion.
import { fileURLToPath } from "node:url";
import { openDb } from "./db.js";
import { embedQuery } from "./embed.js";

export interface Hit { id: number; url: string; title: string; header: string; text: string; score: number; vecRank?: number; kwRank?: number }
type Db = ReturnType<typeof openDb>;
const STOP = new Set("a an the is are was were be to of in on for with and or how do does can i my you your it this that what which when where why should use using from by as at not".split(" "));

export function keywordIds(db: Db, q: string, k: number): number[] {
  const terms = [...new Set(q.toLowerCase().match(/[a-z0-9_]+/g) ?? [])].filter((t) => !STOP.has(t) && t.length > 1);
  if (!terms.length) return [];
  const match = terms.map((t) => `"${t}"`).join(" OR ");
  return (db.prepare("select rowid from fts where fts match ? order by bm25(fts, 3.0, 1.0) limit ?").all(match, k) as { rowid: number }[]).map((r) => r.rowid);
}
export function vectorIds(db: Db, qv: Float32Array, k: number): number[] {
  return (db.prepare("select rowid from vec where embedding match ? and k = ? order by distance").all(new Uint8Array(qv.buffer), k) as { rowid: number }[]).map((r) => Number(r.rowid));
}

export interface Opts { minLen?: number; kwWeight?: number }
export async function search(db: Db, q: string, k = 5, mode: "hybrid" | "vector" | "keyword" = "hybrid", o: Opts = {}): Promise<Hit[]> {
  const { minLen = Number(process.env.MIN_LEN ?? 0), kwWeight = Number(process.env.KW_WEIGHT ?? 1) } = o;
  const pool = 30;
  const longEnough = (ids: number[]) => minLen ? ids.filter((id) => (db.prepare("select length(text) n from chunks where id = ?").get(id) as { n: number }).n >= minLen) : ids;
  const v = mode === "keyword" ? [] : longEnough(vectorIds(db, await embedQuery(q), pool * 2)).slice(0, pool);
  const w = mode === "vector" ? [] : longEnough(keywordIds(db, q, pool * 2)).slice(0, pool);
  const score = new Map<number, number>();
  const add = (ids: number[], wt: number) => ids.forEach((id, r) => score.set(id, (score.get(id) ?? 0) + wt / (60 + r + 1)));
  add(v, 1); add(w, kwWeight);
  const top = [...score.entries()].sort((a, b) => b[1] - a[1]).slice(0, k);
  const get = db.prepare("select id, url, title, header, text from chunks where id = ?");
  return top.map(([id, s]) => ({ ...(get.get(id) as Omit<Hit, "score">), score: s, vecRank: v.indexOf(id) + 1 || undefined, kwRank: w.indexOf(id) + 1 || undefined }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const q = process.argv.slice(2).join(" ");
  if (!q) { console.log('usage: tsx src/search.ts "your question"'); process.exit(1); }
  const db = openDb();
  const t = performance.now();
  const hits = await search(db, q, 5);
  console.log(`\nQuery: ${q}   (${(performance.now() - t).toFixed(0)} ms, hybrid)\n`);
  hits.forEach((h, i) => {
    console.log(`${i + 1}. ${h.header}\n   ${h.url}   [vec #${h.vecRank ?? "-"}, keyword #${h.kwRank ?? "-"}]`);
    console.log("   " + h.text.replace(/\s+/g, " ").slice(0, 200) + "...\n");
  });
}
