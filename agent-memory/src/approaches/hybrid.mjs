// Hybrid search: BM25 + vector, fused with reciprocal rank fusion, then a local cross-encoder rerank.
import { embed, topK, rerank } from '../lib/embed.mjs';
import { bm25Index, rrf } from '../lib/bm25.mjs';
export default {
  name: 'hybrid-rerank', label: 'Hybrid BM25+vector, reranked (top-10)', k: 10, pool: 30,
  async ingest({ turns }) {
    const vecs = await embed(turns.map((t) => t.line));
    this.items = turns.map((t, i) => ({ ...t, vec: vecs[i] }));
    this.bm25 = bm25Index(this.items, (d) => d.line);
    return {};
  },
  async retrieve(q) {
    const [qv] = await embed([q]);
    const fused = rrf([topK(qv, this.items, this.pool), this.bm25(q, this.pool)], (it) => it.id).slice(0, this.pool).map((r) => r.it);
    const ranked = await rerank(q, fused, (d) => d.line);
    const hits = ranked.slice(0, this.k).map((r) => r.d).sort((a, b) => a.session - b.session);
    return { context: hits.map((h) => h.line).join('\n') };
  },
};
