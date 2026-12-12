// A small tool loop: the model decides what to search, reads results, and answers. No retrieval pipeline.
import { chatTools } from './llm.mjs';
import { TOOLS } from './log.mjs';

export const SYSTEM_V1 = `You answer questions about a long chat history between two friends. The history is stored as an append-only SQLite log you can search with tools.
Use ONLY what the log says. If the log does not contain the answer, reply exactly: I don't know.
Call describe first if you are unsure of the layout. Search with specific names and keywords, try synonyms if the first search is empty, and read the turns around a hit when the hit alone is unclear.
Each row carries the date of its message. For "when" questions give an absolute date or period: resolve "last week" or "yesterday" from the date of the message that says it.
For "would" or "likely" questions you may reason from what you found. Rows of kind 'note' (when present) are derived summaries and may be wrong: check them against kind 'turn' rows.
Answer in one short sentence.`;

// v2: the same job, plus search craft. Tuned on 25 held-out questions that are NOT in the 80 (see tune.mjs).
export const SYSTEM = `${SYSTEM_V1}

How to search well:
- Words in one search are ANDed. The speakers' names appear in nearly every row, so do not search on a name alone: use the distinctive content words. Use OR for synonyms, for example (pottery OR clay OR bowl OR cup), and a trailing * for word forms.
- Do not give up after one search. Say "I don't know" only after at least three different searches (other words, synonyms, a person's other topics) found nothing relevant.
- For questions that ask for a list (which, what kinds, where, how many ways), search for each aspect and collect every item you find, with limit 20.
- A hit can be a short reply that only makes sense next to its neighbours: read the surrounding rows with query, for example SELECT id, day, speaker, text FROM events WHERE id BETWEEN 120 AND 128 ORDER BY id.
- For dates, take the day of the message that mentions the event, then apply words like "last week" or "yesterday" to it.`;

export async function askLog(log, model, question, { maxSteps = 8, system = SYSTEM } = {}) {
  const messages = [{ role: 'system', content: system }, { role: 'user', content: question }];
  const t = { llmMs: 0, toolMs: 0, prompt: 0, completion: 0, cached: 0, cost: 0, steps: 0, toolCalls: [], sqlMsEach: [] };
  for (let step = 0; step < maxSteps; step++) {
    let r;
    try { r = await chatTools(model, messages, { tools: TOOLS, maxTokens: 500 }); }
    catch (e) {
      if (e.code !== 'EMPTY') throw e;
      // The provider sometimes returns nothing after a tool result. Nudge once per step and carry on; counted in the results.
      t.emptyResponses = (t.emptyResponses ?? 0) + 1;
      messages.push({ role: 'user', content: 'Continue: answer from what you have found, or search again.' });
      continue;
    }
    t.llmMs += r.ms; t.prompt += r.usage.prompt; t.completion += r.usage.completion; t.cached += r.usage.cached; t.cost += r.cost; t.steps++;
    const calls = r.message.tool_calls ?? [];
    if (!calls.length) return { answer: (r.message.content ?? '').trim(), ...t, hitLimit: false };
    messages.push({ role: 'assistant', content: r.message.content || null, tool_calls: calls });
    for (const c of calls) {
      let args = {}; try { args = JSON.parse(c.function.arguments || '{}'); } catch { /* model sent bad JSON */ }
      const t0 = performance.now();
      const out = c.function.name === 'describe' ? await log.describe() : c.function.name === 'search' ? await log.search(args.query ?? '', args.limit) : c.function.name === 'query' ? await log.query(args.sql ?? '') : `Unknown tool ${c.function.name}`;
      const ms = performance.now() - t0; t.toolMs += ms; if (process.env.DEBUG_TOOLS) console.error('TOOL', c.function.name, JSON.stringify(args).slice(0, 200), '->', out.slice(0, 120).replace(/\n/g, ' | '), Math.round(ms) + 'ms'); t.sqlMsEach.push(ms);
      t.toolCalls.push({ name: c.function.name, args, resultChars: out.length });
      messages.push({ role: 'tool', tool_call_id: c.id, content: out });
    }
  }
  // out of steps: force an answer without tools
  messages.push({ role: 'user', content: 'Out of search steps. Answer now from what you found, or say: I don\'t know.' });
  const r = await chatTools(model, messages, { maxTokens: 200 });
  t.llmMs += r.ms; t.prompt += r.usage.prompt; t.completion += r.usage.completion; t.cached += r.usage.cached; t.cost += r.cost; t.steps++;
  return { answer: (r.message.content ?? '').trim(), ...t, hitLimit: true };
}
