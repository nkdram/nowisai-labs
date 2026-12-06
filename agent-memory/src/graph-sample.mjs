// Re-indexes the stored facts (no model calls) and shows what the graph retrieves for one question.
import { readFileSync, writeFileSync } from 'node:fs';
import graph from './approaches/graph.mjs';
const question = process.argv[2] || 'Where did Oliver hide his bone once?';
await graph.index(JSON.parse(readFileSync('results/graph-facts.json', 'utf8')));
const r = await graph.retrieve(question);
writeFileSync('results/graph-sample.json', JSON.stringify({ question, seeds: r.seeds, facts: r.lines }, null, 1));
console.log(r.seeds, r.lines.slice(0, 8));
