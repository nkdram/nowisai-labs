// data/chunks.jsonl -> data/site.db : one SQLite file with a sqlite-vec table and an FTS5 table.
import fs from "node:fs";
import path from "node:path";
import { DATA, DB_PATH } from "./lib.js";
import { openDb } from "./db.js";
import { embed, DIM } from "./embed.js";
import type { Chunk } from "./chunk.js";

const chunks: Chunk[] = fs.readFileSync(path.join(DATA, "chunks.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
for (const f of [DB_PATH, DB_PATH + "-wal", DB_PATH + "-shm"]) fs.rmSync(f, { force: true });
const db = openDb();
db.exec(`
create table chunks(id integer primary key, url text, title text, header text, text text, hash text, retrieved_at text, licence text, crawler text);
create virtual table fts using fts5(header, text, content='chunks', content_rowid='id', tokenize='porter unicode61');
create virtual table vec using vec0(embedding float[${DIM}] distance_metric=cosine);
`);
const tm = performance.now();
const vecs = await embed(chunks.map((c) => c.header + "\n" + c.text));
const embedMs = performance.now() - tm;
const ins = db.prepare("insert into chunks values (?,?,?,?,?,?,?,?,?)");
const insV = db.prepare("insert into vec(rowid, embedding) values (?, ?)");
db.exec("begin");
for (const [i, c] of chunks.entries()) {
  ins.run(c.id, c.url, c.title, c.header, c.text, c.hash, c.retrievedAt, c.licence, c.crawler);
  insV.run(BigInt(c.id), new Uint8Array(vecs[i].buffer));
}
db.exec("insert into fts(rowid, header, text) select id, header, text from chunks");
db.exec("commit");
db.close();
const size = fs.statSync(DB_PATH).size;
const stats = { chunks: chunks.length, embedSeconds: embedMs / 1000, perChunkMs: embedMs / chunks.length, dbBytes: size };
fs.writeFileSync(path.join(DATA, "index-stats.json"), JSON.stringify(stats, null, 1));
console.log(`indexed ${chunks.length} chunks: embedding ${(embedMs / 1000).toFixed(1)} s (${(embedMs / chunks.length).toFixed(1)} ms per chunk), site.db ${(size / 1e6).toFixed(2)} MB`);
