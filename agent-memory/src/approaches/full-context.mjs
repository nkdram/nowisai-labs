// Baseline: no memory system at all. Put the whole history in the prompt every time.
export default {
  name: 'full-context', label: 'Full context (no memory)',
  async ingest({ turns }) { this.text = turns.map((t) => t.line).join('\n'); return {}; },
  async retrieve() { return { context: this.text }; },
};
