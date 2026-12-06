// Tiny BM25 (k1=1.2, b=0.75) for the keyword half of hybrid search.
const STOP = new Set('a an the and or of to in on at for is was are were be been it its i you he she they we my your her his their our me with that this what when where who why how did do does about from as by have has had not no'.split(' '));
export const tokenize = (s) => s.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w));

export function bm25Index(docs, textOf = (d) => d.text) {
  const toks = docs.map((d) => tokenize(textOf(d)));
  const df = new Map(); let total = 0;
  for (const t of toks) { total += t.length; for (const w of new Set(t)) df.set(w, (df.get(w) ?? 0) + 1); }
  const avg = total / docs.length, N = docs.length;
  return (query, k) => {
    const q = tokenize(query);
    return toks.map((t, i) => {
      const tf = new Map(); for (const w of t) tf.set(w, (tf.get(w) ?? 0) + 1);
      let s = 0;
      for (const w of q) {
        const f = tf.get(w); if (!f) continue;
        const idf = Math.log(1 + (N - df.get(w) + 0.5) / (df.get(w) + 0.5));
        s += idf * (f * 2.2) / (f + 1.2 * (1 - 0.75 + 0.75 * t.length / avg));
      }
      return { it: docs[i], score: s };
    }).sort((a, b) => b.score - a.score).slice(0, k);
  };
}

/** Reciprocal rank fusion of several ranked lists (k=60). */
export function rrf(lists, keyOf, k = 60) {
  const m = new Map();
  for (const list of lists) list.forEach((r, i) => {
    const key = keyOf(r.it); const cur = m.get(key) ?? { it: r.it, score: 0 };
    cur.score += 1 / (k + i + 1); m.set(key, cur);
  });
  return [...m.values()].sort((a, b) => b.score - a.score);
}
