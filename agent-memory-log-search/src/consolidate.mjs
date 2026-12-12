// The one consolidation step tried in part 3: per session, one model call writes dated, self-contained notes
// that point back at the verbatim turns. Notes are appended to the same log as kind='note'; turns are never altered.
import { chatTools } from './llm.mjs';

const PROMPT = `You read one chat session between two friends and write short notes for a searchable memory.
Rules: one fact per note; name the person; resolve every relative time ("yesterday", "last week", "next month") into an absolute date or period using the session date; keep exact names, places, numbers; do not guess.
Return JSON {"notes":[{"text":"...","turns":["D1:3","D1:4"]}]} where turns are the ids of the supporting messages. At most 14 notes.`;

export async function consolidateSession(model, session) {
  const body = session.turns.map((t) => `(${t.id}) ${t.speaker}: ${t.text}`).join('\n');
  const r = await chatTools(model, [{ role: 'system', content: PROMPT }, { role: 'user', content: `Session date: ${session.date}\n\n${body}` }], { json: true, maxTokens: 1500 });
  let notes = [];
  try { notes = JSON.parse(r.message.content.match(/\{[\s\S]*\}/)[0]).notes ?? []; } catch { /* keep none */ }
  return { notes, usage: r.usage, cost: r.cost, ms: r.ms };
}
