# agent-memory-log-search

Follow-up to [`../agent-memory`](../agent-memory). That folder ran six memory designs on one long conversation. This one tests a claim from the "bitter lesson for agent memory" essay (Hatchery, 2 December 2026): **keep every message in an append-only SQLite log and let the agent search it with FTS5 and SQL, instead of building a memory system.**

It reuses the earlier harness unchanged: the same LoCoMo conversation (`conv-26`, 419 messages), the same 80 questions, the same answer prompt and the same judge (`openai/gpt-4.1-mini`, 0/1/2 rubric), so the new numbers sit next to the old ones. It adds what the essay does not report: latency, search calls and tokens per question, a scale test, and a check on facts that change.

Companion code for the NowIsAI series "Memory Is a Log and a Search Box".

## What you need

- Node 24 (uses the built-in `node:sqlite`, which ships FTS5; checked on Node 24.13.1 with SQLite 3.51.2)
- `../agent-memory` set up first: `npm install` and `npm run fetch-data` there (this folder imports its dataset loader, approaches and local embedding code; it never writes into it)
- An OpenRouter key in `OPENROUTER_API_KEY`, or a dotenv-style file whose path is in `NIA_KEYFILE`
- No Docker, no GPU, no extra npm packages here

## Run it

```bash
./run-all.sh            # everything, in order; ./run-all.sh 4 resumes from step 4
node --no-warnings src/report.mjs   # writes results/tables.md from summary.json + stats.json
```

Or one piece at a time:

```bash
node --no-warnings src/run.mjs --name=log-haiku --model=anthropic/claude-haiku-5.5   # 80 questions, log agent
node --no-warnings src/run.mjs --name=log-haiku-x10 --model=anthropic/claude-haiku-5.5 --scale=10
node --no-warnings src/run.mjs --name=log-notes-haiku --model=anthropic/claude-haiku-5.5 --notes
node --no-warnings src/updates.mjs --tag=haiku --model=anthropic/claude-haiku-5.5
node --no-warnings src/judge.mjs && node --no-warnings src/stats.mjs
```

Expect about 40 minutes of wall time (most of it sequential model calls, because latency is part of the result). Model spend is about $1.5 without step 13, plus $3.55 for step 13 (see the comment in `run-all.sh`). The judge runs at the end, so a run that hits a spend limit can be resumed with `./run-all.sh 14`.

## Layout

- `src/log-core.mjs` the memory: `events` table plus an FTS5 index (`porter unicode61`), and the three tools `describe`, `search`, `query`.
- `src/log.mjs`, `src/log-worker.mjs` run the SQLite engine in a worker thread with a 3 s limit per statement, as a guard against a runaway model-written query. The guard never fired in any run (0 timeouts).
- `src/agent.mjs` the tool loop and the prompts (`SYSTEM_V1`, the one used for every reported run, and `SYSTEM`, a revised prompt that did not help on held-out questions).
- `src/run.mjs` runs 80 questions against a log (`--scale=10` adds the other nine conversations as distractors, `--notes` adds the consolidation step).
- `src/consolidate.mjs` the one consolidation step: dated notes per session that point back at the raw turns.
- `src/fullcontext-x10.mjs` full-context baseline at ten times the history.
- `src/baselines.mjs` re-runs full context, vector and hybrid from the earlier series with the stronger answer model, so the comparison is fair.
- `src/updates.mjs` a small synthetic test for facts that change over time (invented data, 16 questions).
- `src/tune.mjs` prompt comparison on 20 held-out questions that are not in the 80.
- `src/judge.mjs`, `src/stats.mjs`, `src/extra.mjs`, `src/dbtime.mjs`, `src/report.mjs` scoring, bootstrap intervals, descriptive numbers, database timing, tables.
- `results/` every raw run (`run-*.json`), judged rows (`scored-*.json`), `summary.json`, `stats.json`, `tables.md`, logs.
- `results.md` the numbers, the method and what could not be tested.

## What surprised me

See `results.md`. Short version: the log agent was either poor or excellent depending on the model that ran it, it tied full context on quality at a fraction of the tokens but not of the latency, and the database was never the slow part (a search takes about a millisecond; the model calls are 99.7 percent of the time).

## License

MIT for the code. LoCoMo data is CC BY-NC 4.0 and is not committed; fetch it from `../agent-memory`.
