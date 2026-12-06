// mem0 OSS ran in Python (py/mem0_bench.py). Here we only read what its search() returned.
import { readFileSync } from 'node:fs';
export default {
  name: 'mem0-semantic-only', label: 'mem0 OSS without nlp/extras (semantic only)',
  async ingest() {
    this.data = JSON.parse(readFileSync(new URL('../../results/mem0-retrieval.semantic-only.json', import.meta.url), 'utf8'));
    // that run used 8 questions per category; question k of 8 is question 2k-1 of the 16-per-category set
    this.byId = new Map(this.data.results.map((r) => { const [, cat, k] = r.id.match(/^(.*)-(\d+)$/); return [`${cat}-${2 * Number(k) - 1}`, r]; }));
    return { external: true, usage: { ...this.data.ingestUsage, cost: this.data.ingestCostUsd }, ingestMs: this.data.ingestMs, memories: this.data.memories, version: this.data.version };
  },
  async retrieve(q, ctx) {
    const r = this.byId.get(ctx.qid);
    if (!r) return { skip: true }; // this earlier run covered the first 40 questions only
    return { context: r.memories.join('\n'), retrievalMsOverride: r.retrievalMs };
  },
};
