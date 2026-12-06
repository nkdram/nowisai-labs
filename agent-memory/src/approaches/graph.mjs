// Graph of facts (a small Graphiti/Mem0g-style memory): an LLM turns each session into dated
// (subject, relation, object) facts at write time. At read time we link entities named in the
// question, walk one or two hops, and rank the candidate facts by similarity to the question.
import { chat, parseJson } from '../lib/openrouter.mjs';
import { embed, cosine } from '../lib/embed.mjs';
import { writeFileSync } from 'node:fs';

const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9 ]/g, '').trim();
const PROMPT = `You build a knowledge graph from a chat between two friends.
Return JSON {"facts":[{"s":subject,"p":relation,"o":object,"when":date_or_period_or_null,"src":message_id}]}.
Rules: one fact per atomic claim; use full names for people; resolve relative dates ("last week", "yesterday") to absolute dates using the session date; keep objects short (max 8 words); include hobbies, plans, feelings, possessions, family, pets, books, places and events. Skip greetings.`;

export default {
  name: 'graph', label: 'Graph of facts (1-2 hop)', k: 20,
  async ingest({ sessions }, { model }) {
    let facts = []; const usage = { prompt: 0, completion: 0, cost: 0, calls: 0 };
    await Promise.all(sessions.map(async (s) => {
      const text = s.turns.map((t) => `${t.id} ${t.speaker}: ${t.text}`).join('\n');
      const r = await chat(model, [{ role: 'system', content: PROMPT }, { role: 'user', content: `Session date: ${s.date}\n\n${text}` }], { json: true, maxTokens: 4000 });
      usage.prompt += r.usage.prompt; usage.completion += r.usage.completion; usage.cost += r.cost; usage.calls++;
      try { facts.push(...(parseJson(r.text).facts ?? []).map((f) => ({ ...f, session: s.n, date: s.date }))); } catch { /* skip a bad batch */ }
    }));
    facts = facts.filter((f) => f.s && f.p && f.o);
    writeFileSync(new URL('../../results/graph-facts.json', import.meta.url), JSON.stringify(facts, null, 1));
    await this.index(facts);
    return { usage, facts: facts.length, entities: this.adj.size };
  },
  /** Builds the in-memory graph (adjacency by entity) and fact embeddings. */
  async index(facts) {
    facts.forEach((f) => { f.line = `${f.s} ${f.p} ${f.o}${f.when ? ` (when: ${f.when})` : ''} [said ${f.date}]`; });
    const vecs = await embed(facts.map((f) => `${f.s} ${f.p} ${f.o} ${f.when ?? ''}`));
    facts.forEach((f, i) => { f.vec = vecs[i]; });
    this.adj = new Map();
    for (const f of facts) for (const e of [norm(f.s), norm(f.o)]) { if (!this.adj.has(e)) this.adj.set(e, []); this.adj.get(e).push(f); }
    this.facts = facts; this.entities = [...this.adj.keys()].filter((e) => e.length >= 3);
  },
  async retrieve(q) {
    const [qv] = await embed([q]);
    const nq = ` ${norm(q)} `;
    const seeds = this.entities.filter((e) => nq.includes(` ${e} `) || (e.length > 4 && nq.includes(e)));
    const cand = new Set();
    for (const e of seeds) for (const f of this.adj.get(e)) cand.add(f);
    // hop 2: objects of the best first-hop facts become new seeds (e.g. pet name -> what the pet did)
    const hop1 = [...cand].sort((a, b) => cosine(qv, b.vec) - cosine(qv, a.vec)).slice(0, 10);
    for (const f of hop1) for (const g of this.adj.get(norm(f.o)) ?? []) cand.add(g);
    // always add global semantic hits so questions with no linked entity still get facts
    const global = [...this.facts].sort((a, b) => cosine(qv, b.vec) - cosine(qv, a.vec)).slice(0, 10);
    global.forEach((f) => cand.add(f));
    const ranked = [...cand].sort((a, b) => cosine(qv, b.vec) - cosine(qv, a.vec)).slice(0, this.k);
    return { context: ranked.map((f) => f.line).join('\n'), seeds, lines: ranked.map((f) => f.line) };
  },
};
