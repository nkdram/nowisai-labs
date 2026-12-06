// File-based memory with an index (CLAUDE.md / MEMORY.md style, also MemGPT-like tiers):
// at write time an LLM writes one note file per session plus a one-line entry in MEMORY.md.
// At read time the model sees only the index, picks up to 3 files, and answers from them.
import { mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { chat, parseJson } from '../lib/openrouter.mjs';
const DIR = new URL('../../results/memory/', import.meta.url);

const NOTE = `Write a memory note about this chat session between two friends.
Line 1: "TITLE: " then at most 25 words naming the people and the key topics/events (this goes in an index).
Then 6-15 bullet facts. Resolve relative dates to absolute dates using the session date. Keep names, titles, places, numbers.`;

export default {
  name: 'file-index', label: 'File notes + MEMORY.md index', maxFiles: 3,
  async ingest({ sessions }, { model }) {
    rmSync(DIR, { recursive: true, force: true }); mkdirSync(DIR, { recursive: true });
    const usage = { prompt: 0, completion: 0, cost: 0, calls: 0 }; const index = [];
    await Promise.all(sessions.map(async (s) => {
      const text = s.turns.map((t) => `${t.speaker}: ${t.text}`).join('\n');
      const r = await chat(model, [{ role: 'system', content: NOTE }, { role: 'user', content: `Session date: ${s.date}\n\n${text}` }], { maxTokens: 900 });
      usage.prompt += r.usage.prompt; usage.completion += r.usage.completion; usage.cost += r.cost; usage.calls++;
      const file = `session-${String(s.n).padStart(2, '0')}.md`;
      const title = (r.text.match(/TITLE:\s*(.+)/)?.[1] ?? '').trim();
      writeFileSync(new URL(file, DIR), `# ${s.date}\n${r.text}\n`);
      index[s.n] = `- ${file} (${s.date}): ${title}`;
    }));
    this.index = index.filter(Boolean).join('\n');
    writeFileSync(new URL('MEMORY.md', DIR), `# MEMORY.md\n${this.index}\n`);
    return { usage, indexChars: this.index.length };
  },
  async retrieve(q, { model }) {
    const r = await chat(model, [
      { role: 'system', content: `You manage a memory folder. Given the index, pick up to ${this.maxFiles} files most likely to answer the question. Return JSON {"files":["session-01.md"]}.` },
      { role: 'user', content: `MEMORY.md\n${this.index}\n\nQUESTION: ${q}` }], { json: true, maxTokens: 80 });
    let files = [];
    try { files = (parseJson(r.text).files ?? []).slice(0, this.maxFiles); } catch { /* none */ }
    const notes = files.map((f) => { try { return readFileSync(new URL(f.replace(/[^a-z0-9.-]/gi, ''), DIR), 'utf8'); } catch { return ''; } });
    return { context: notes.join('\n'), llm: [r], files };
  },
};
