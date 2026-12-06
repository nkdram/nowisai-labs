// Loads one LoCoMo conversation (snap-research/locomo, CC BY-NC 4.0) and a fixed 40-question set.
import { readFileSync, existsSync } from 'node:fs';
const FILE = new URL('../data/locomo10.json', import.meta.url);

// LoCoMo category ids, labelled as in the mem0 evaluation scripts.
export const CATEGORY = { 1: 'multi-hop', 2: 'temporal', 3: 'open-domain', 4: 'single-hop', 5: 'adversarial' };
export const PER_CATEGORY = 16;

export function loadConversation(index = 0) {
  if (!existsSync(FILE)) throw new Error('Run `npm run fetch-data` first');
  const conv = JSON.parse(readFileSync(FILE, 'utf8'))[index];
  const c = conv.conversation;
  const sessions = Object.keys(c).filter((k) => /^session_\d+$/.test(k))
    .sort((a, b) => Number(a.split('_')[1]) - Number(b.split('_')[1]))
    .map((k) => ({
      id: k, n: Number(k.split('_')[1]), date: c[`${k}_date_time`],
      turns: c[k].map((t) => ({
        id: t.dia_id, speaker: t.speaker,
        text: t.text + (t.blip_caption ? ` [shares a photo: ${t.blip_caption}]` : ''),
      })),
    }));
  const turns = sessions.flatMap((s) => s.turns.map((t) => ({ ...t, session: s.n, date: s.date, line: `[${s.date}] ${t.speaker}: ${t.text}` })));
  // Fixed question set: PER_CATEGORY questions per category, evenly spaced through the list.
  const questions = [];
  for (const cat of [1, 2, 3, 4, 5]) {
    const pool = conv.qa.filter((q) => q.category === cat);
    const step = pool.length / PER_CATEGORY;
    for (let i = 0; i < PER_CATEGORY; i++) {
      const q = pool[Math.floor(i * step)];
      questions.push({ id: `${CATEGORY[cat]}-${i + 1}`, category: CATEGORY[cat], question: q.question,
        gold: cat === 5 ? 'NOT ANSWERABLE (the conversation does not say this; the trap answer is: ' + q.adversarial_answer + ')' : String(q.answer),
        evidence: q.evidence });
    }
  }
  return { sampleId: conv.sample_id, speakers: [c.speaker_a, c.speaker_b], sessions, turns, questions };
}
