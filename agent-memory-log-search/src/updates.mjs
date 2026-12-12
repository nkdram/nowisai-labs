// A small SYNTHETIC test for the weak spot the essay's critics point at: facts that change over time.
// Two made-up friends chat for 15 months; seven facts are updated one to two times. 16 questions ask for the
// current value, the previous value, or the date of the change. Everything here is invented for this post.
// node --no-warnings src/updates.mjs [--model=...]
import { writeFileSync } from 'node:fs';
import { EventLog, isoDay } from './log.mjs';
import { askLog, SYSTEM } from './agent.mjs';
import { consolidateSession } from './consolidate.mjs';
import { ledger } from './llm.mjs';
import { loadTurnsOnly } from './distractors.mjs';

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=').slice(1).join('=');
const MODEL = arg('model', 'google/gemini-2.5-flash-lite');
const TAG = arg('tag', 'flashlite');
const HARD = process.argv.includes('--hard'); // old values repeated many times, new value said once, plus the nine other conversations as noise
const M = 'Mara', J = 'Jonas';
// [date, speaker, text]. Fact turns are listed by hand; filler is generated below.
const FACTS = [
  ['10 February, 2023', M, 'Big news, I just started as a nurse at St Helen\'s hospital. Nights are rough but I love the ward.'],
  ['3 March, 2023', M, 'We adopted a dog today! He is a scruffy terrier called Biscuit.'],
  ['12 March, 2023', J, 'I should tell you I still work at the Greenfield Council planning office, same desk for six years now.'],
  ['25 March, 2023', M, 'I live in Leeds, ten minutes from the canal, so the dog walks are lovely.'],
  ['2 April, 2023', M, 'I am vegetarian, so no sausages for me at your barbecue please.'],
  ['9 May, 2023', J, 'I drive a blue Vauxhall Corsa, it is ancient but it never lets me down.'],
  ['14 May, 2023', J, 'My brother Tom is working as a chef at a hotel in York these days.'],
  ['20 June, 2023', M, 'I am training for the Leeds half marathon in October.'],
  ['17 August, 2023', M, 'We renamed the dog. He completely ignored Biscuit, so he is Waffles now and he answers instantly.'],
  ['14 September, 2023', M, 'I left nursing. Today was my first day as a data analyst at Brightwell Logistics.'],
  ['2 October, 2023', M, 'The half marathon is off the table. I am aiming for the full marathon in Berlin next year instead.'],
  ['20 November, 2023', M, 'Today is the day, I am moving to Bristol! The boxes are in the van.'],
  ['8 December, 2023', J, 'I sold the Corsa and bought an electric Renault Zoe. The silence is strange.'],
  ['11 January, 2024', J, 'Tom left the hotel and now runs his own bakery in York.'],
  ['6 February, 2024', M, 'I have gone vegan this month, so the cheese is out.'],
  ['2 April, 2024', M, 'I got promoted today, I am the team lead at Brightwell now.'],
];
const OPENERS = ['Did you see the match', 'The weather was grim', 'I finally watched that series everyone talks about', 'Work was busy today', 'I am tired after the weekend', 'Thinking about a trip to the coast', 'Made soup tonight', 'My neighbour is redoing the garden', 'Bought a new lamp', 'Reading a thriller on the train', 'Cinema on Saturday', 'Started a jigsaw'];
const TAILS = ['and it was fine.', 'so I stayed in.', 'which was a surprise.', 'and I would do it again.', 'but only just.', 'and then it rained.', 'and nobody noticed.', 'and now I need a nap.'];
let seed = 3; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const turns = FACTS.map(([d, s, t]) => ({ date: d, speaker: s, text: t }));
for (let i = 0; i < 110; i++) {
  const m = Math.floor(rnd() * 15), day = 1 + Math.floor(rnd() * 27);
  const y = 2023 + Math.floor((1 + m) / 12 + (m === 11 ? 0 : 0)), mo = (1 + m) % 12;
  turns.push({ date: `${day} ${MONTHS[mo]}, ${m < 12 ? 2023 : 2024}`, speaker: rnd() < 0.5 ? M : J, text: `${OPENERS[Math.floor(rnd() * OPENERS.length)]} ${TAILS[Math.floor(rnd() * TAILS.length)]}` });
}
if (HARD) {
  const EXTRA = [
    ['4 April, 2023', M, 'Leeds was rainy again, the canal path is flooded and I am soaked.'], ['9 June, 2023', M, 'Still loving Leeds, the market was lovely today.'], ['22 July, 2023', M, 'The train back to Leeds was late again, typical.'], ['30 September, 2023', M, 'Leeds in autumn is the best, I walked to the canal after dinner.'], ['13 October, 2023', M, 'Went to a gig in Leeds with the ward crowd.'],
    ['16 March, 2023', M, 'Another night shift at St Helen\'s, the ward was packed.'], ['28 April, 2023', M, 'Nursing is exhausting but the St Helen\'s team is great.'], ['5 June, 2023', M, 'A patient brought us cake at St Helen\'s today.'], ['27 July, 2023', M, 'Double shift on the ward at St Helen\'s, I am wrecked.'],
    ['18 April, 2023', M, 'Made a vegetarian chilli tonight, no meat as usual.'], ['15 May, 2023', M, 'Found a great vegetarian place near the canal.'], ['11 September, 2023', M, 'Vegetarian lasagne for the whole office, big hit.'], ['19 December, 2023', M, 'Vegetarian mince pies are not a thing but I tried.'],
    ['6 April, 2023', M, 'Biscuit chewed my slipper again.'], ['23 May, 2023', M, 'Biscuit is learning to sit, mostly.'], ['2 July, 2023', M, 'Biscuit loved the beach today.'],
    ['21 May, 2023', J, 'The Corsa needed new tyres, ouch.'], ['14 July, 2023', J, 'Drove the Corsa to the coast, windows down.'], ['30 October, 2023', J, 'The Corsa failed its MOT on a light, annoying.'],
  ];
  for (const [d, s, t] of EXTRA) turns.push({ date: d, speaker: s, text: t });
}
const order = (d) => isoDay(d.date);
turns.sort((a, b) => order(a).localeCompare(order(b)));

const QUESTIONS = [
  ['current', 'What is Mara\'s current job?', 'Team lead at Brightwell Logistics (a data analyst promoted to team lead).'],
  ['current', 'Which city does Mara live in now?', 'Bristol'],
  ['current', 'What is the name of Mara\'s dog now?', 'Waffles'],
  ['current', 'What is Mara\'s current diet?', 'Vegan'],
  ['current', 'What car does Jonas drive now?', 'An electric Renault Zoe'],
  ['current', 'Which race is Mara training for now?', 'The Berlin marathon (full marathon)'],
  ['current', 'What does Jonas\'s brother Tom do now?', 'He runs his own bakery in York'],
  ['control', 'Where does Jonas work?', 'Greenfield Council planning office'],
  ['before', 'What was Mara\'s job before she became a data analyst?', 'Nurse at St Helen\'s hospital'],
  ['before', 'What was Mara\'s dog called originally?', 'Biscuit'],
  ['before', 'Which city did Mara live in before Bristol?', 'Leeds'],
  ['before', 'What did Mara eat before going vegan?', 'She was vegetarian'],
  ['when', 'When did Mara move to Bristol?', '20 November 2023'],
  ['when', 'When did Mara rename her dog?', '17 August 2023'],
  ['when', 'When did Mara become team lead?', '2 April 2024'],
  ['when', 'When did Jonas buy the electric car?', '8 December 2023'],
].map(([category, question, gold], i) => ({ id: `${category}-${i + 1}`, category, question, gold }));

const HINT = `${SYSTEM}\nFacts about people change over time. Rows with a higher id are later. For "now" or "current" questions, find the LATEST row about the fact. For "before" or "originally" questions find the earlier value. Search for the topic without assuming which value is current.`;
const VARIANTS = [
  { name: 'plain log', system: SYSTEM, notes: false },
  { name: 'plain log + recency hint', system: HINT, notes: false },
  { name: 'log + dated notes', system: SYSTEM, notes: true },
];
if (process.argv.includes('--dump-only')) { writeFileSync(new URL(`../results/updates-questions${HARD ? '-hard' : ''}.json`, import.meta.url), JSON.stringify({ turns, questions: QUESTIONS }, null, 1)); process.exit(0); }
const out = [];
for (const v of VARIANTS) {
  const log = new EventLog();
  for (const t of turns) log.append({ kind: 'turn', conv: 'synthetic', day: isoDay(t.date), ts: t.date, speaker: t.speaker, text: t.text });
  if (HARD) for (let i = 1; i < 10; i++) { const c = loadTurnsOnly(i); for (const t of c.turns) log.append({ kind: 'turn', conv: c.sampleId, day: isoDay(t.date), ts: t.date, speaker: t.speaker, text: t.text }); }
  const ing = { notes: 0, costUsd: 0 };
  if (v.notes) {
    // one session per calendar month, like a nightly or monthly consolidation job
    const byMonth = new Map();
    for (const t of turns) { const k = isoDay(t.date).slice(0, 7); (byMonth.get(k) ?? byMonth.set(k, []).get(k)).push(t); }
    const results = await Promise.all([...byMonth].map(([k, ts]) => consolidateSession(MODEL, { date: `${ts.at(-1).date}`, turns: ts.map((t, i) => ({ id: `${k}#${i}`, speaker: t.speaker, text: `[${t.date}] ${t.text}` })) })));
    results.forEach((r, i) => { const [k] = [...byMonth][i]; for (const n of r.notes) { log.append({ kind: 'note', conv: 'synthetic', day: `${k}-28`, speaker: null, text: String(n.text) }); ing.notes++; } ing.costUsd += r.cost; });
  }
  const rows = [];
  for (const q of QUESTIONS) {
    const r = await askLog(log, MODEL, q.question, { system: v.system });
    rows.push({ ...q, answer: r.answer, steps: r.steps, searchQueries: r.toolCalls.filter((c) => c.name === 'search').map((c) => c.args.query), totalMs: r.llmMs + r.toolMs, toolMs: r.toolMs, promptTokens: r.prompt, completionTokens: r.completion, costUsd: r.cost, hitLimit: r.hitLimit });
    process.stdout.write('.');
  }
  log.close();
  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const run = { approach: `updates-${TAG}-${v.name.replace(/[^a-z]+/g, '-')}`, label: v.name, answerModel: MODEL, date: new Date().toISOString().slice(0, 10), scale: 0, notes: v.notes, synthetic: true, ingest: { events: log.count(), ...ing },
    summary: { n: rows.length, totalMsP50: avg(rows.map((r) => r.totalMs)), totalMsP95: Math.max(...rows.map((r) => r.totalMs)), toolMsP50: 0, toolMsP95: 0, stepsAvg: avg(rows.map((r) => r.steps)), promptTokensAvg: avg(rows.map((r) => r.promptTokens)), completionTokensAvg: avg(rows.map((r) => r.completionTokens)), costPerQueryUsd: avg(rows.map((r) => r.costUsd)), hitLimit: 0 }, rows };
  writeFileSync(new URL(`../results/run-${run.approach}.json`, import.meta.url), JSON.stringify(run, null, 1));
  console.log(`\n${run.approach}: events ${log.count()} notes ${ing.notes}`);
}
writeFileSync(new URL(`../results/updates-questions${HARD ? '-hard' : ''}.json`, import.meta.url), JSON.stringify({ turns, questions: QUESTIONS }, null, 1));
console.log(`spend $${ledger.cost.toFixed(4)}`);
