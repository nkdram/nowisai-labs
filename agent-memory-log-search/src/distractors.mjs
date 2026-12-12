// The other nine LoCoMo conversations, used as distractor history in the scale test. Same turn format as
// ../../agent-memory/src/dataset.mjs, but no questions (not every conversation has 16 per category).
import { readFileSync } from 'node:fs';

const FILE = new URL('../../agent-memory/data/locomo10.json', import.meta.url);

export function loadTurnsOnly(index) {
  const conv = JSON.parse(readFileSync(FILE, 'utf8'))[index];
  const c = conv.conversation;
  const sessions = Object.keys(c).filter((k) => /^session_\d+$/.test(k)).sort((a, b) => Number(a.split('_')[1]) - Number(b.split('_')[1]));
  const turns = sessions.flatMap((k) => c[k].map((t) => ({
    id: t.dia_id, speaker: t.speaker, session: Number(k.split('_')[1]), date: c[`${k}_date_time`],
    text: t.text + (t.blip_caption ? ` [shares a photo: ${t.blip_caption}]` : ''),
  })));
  return { sampleId: conv.sample_id, turns };
}
