// mem0 OSS ran in Python (py/mem0_bench.py). Here we only read what its search() returned.
import { readFileSync } from 'node:fs';
export default {
  name: 'mem0', label: 'mem0 OSS (top-10 memories)',
  async ingest() {
    this.data = JSON.parse(readFileSync(new URL('../../results/mem0-retrieval.json', import.meta.url), 'utf8'));
    this.byId = new Map(this.data.results.map((r) => [r.id, r]));
    return { external: true, usage: { ...this.data.ingestUsage, cost: this.data.ingestCostUsd }, ingestMs: this.data.ingestMs, memories: this.data.memories, version: this.data.version };
  },
  async retrieve(q, ctx) {
    const r = this.byId.get(ctx.qid);
    return { context: r.memories.join('\n'), retrievalMsOverride: r.retrievalMs };
  },
};
