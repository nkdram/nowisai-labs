// How long the database itself takes: build the log plus FTS5 index at 1x and 10x, then time 200 searches.
// No model calls. Writes results/dbtime.json.
import { writeFileSync } from 'node:fs';
import { LogCore, isoDay } from './log-core.mjs';
import { loadConversation } from '../../agent-memory/src/dataset.mjs';
import { loadTurnsOnly } from './distractors.mjs';

const out = {};
for (const scale of [1, 10]) {
  const t0 = performance.now();
  const log = new LogCore();
  const c = loadConversation(0);
  for (const t of c.turns) log.append({ kind: 'turn', conv: 'conv-26', day: isoDay(t.date), speaker: t.speaker, text: t.text });
  for (let i = 1; i < scale; i++) for (const t of loadTurnsOnly(i).turns) log.append({ kind: 'turn', conv: `c${i}`, day: isoDay(t.date), speaker: t.speaker, text: t.text });
  const buildMs = performance.now() - t0;
  const q0 = performance.now();
  for (let i = 0; i < 200; i++) log.search('Caroline adoption agencies', 10);
  out[`x${scale}`] = { events: log.count(), buildMsIncludingDataLoad: Math.round(buildMs), searchMsAvg: +((performance.now() - q0) / 200).toFixed(2) };
}
writeFileSync(new URL('../results/dbtime.json', import.meta.url), JSON.stringify(out, null, 1));
console.log(out);
