// Writes the conversation and the fixed question set as JSON so the Python mem0 run uses the same inputs.
import { writeFileSync, mkdirSync } from 'node:fs';
import { loadConversation } from './dataset.mjs';
const d = loadConversation();
mkdirSync(new URL('../results/', import.meta.url), { recursive: true });
writeFileSync(new URL('../results/conversation.json', import.meta.url), JSON.stringify({ sampleId: d.sampleId, sessions: d.sessions }));
writeFileSync(new URL('../results/questions.json', import.meta.url), JSON.stringify(d.questions, null, 1));
console.log(`${d.sessions.length} sessions, ${d.turns.length} messages, ${d.questions.length} questions`);
