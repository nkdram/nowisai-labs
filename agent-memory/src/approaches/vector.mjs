// Plain vector RAG: one chunk per message, MiniLM embeddings, cosine top-k.
import { embed, topK } from '../lib/embed.mjs';
export default {
  name: 'vector', label: 'Vector RAG (top-10)', k: 10,
  async ingest({ turns }) {
    const vecs = await embed(turns.map((t) => t.line));
    this.items = turns.map((t, i) => ({ ...t, vec: vecs[i] }));
    return {};
  },
  async retrieve(q) {
    const [qv] = await embed([q]);
    const hits = topK(qv, this.items, this.k).map((h) => h.it).sort((a, b) => a.session - b.session);
    return { context: hits.map((h) => h.line).join('\n') };
  },
};
