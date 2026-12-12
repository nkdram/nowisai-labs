# cost-per-finished-task

Price per **passing** task, not per token. Ten small coding tasks with automatic checks, run through three harnesses at three effort levels on one cheap model, with every call metered.

Built for the NowIsAI series "What a Finished Task Costs". The older [agent-harness](../agent-harness) lab compared what harnesses send on one task where everything passed; here runs can fail, so the question becomes what a finished task costs once retries, wasted tokens and time are counted.

## The tasks

`tasks/NN-name/` has, for each of ten tasks:

| File | Role |
|---|---|
| `prompt.md` | The written spec the agent receives. Every behaviour the hidden check tests is stated here. |
| `start/` | The starting project (a stub to fill in, or buggy code to fix). Includes `test.mjs`, a smaller visible test the agent may run. |
| `check.mjs` | The hidden check, copied in only after the agent has finished. A run passes only if `node --test __check.mjs` exits 0. |
| `ref/` | A reference solution, used only by `npm run validate` to prove the check is satisfiable. |

Tasks: slugify, duration parser, LRU cache, fix a stats library, CSV parser, semver, `mapLimit`, fix interval merging, a tiny template engine, and a multi-file rename with a small behaviour change.

`npm run validate` checks every task: the starter must fail the hidden check and the reference must pass it.

## The harnesses

| Name | What it is | Tools the model gets |
|---|---|---|
| `loop` | About 20 lines of TypeScript over the Chat Completions API (`src/h-loop.ts`) | `list_files`, `read_file`, `write_file`, `run_tests` |
| `ai-sdk` | Vercel AI SDK 7 `ToolLoopAgent` (`src/h-aisdk.ts`) | the same four tools |
| `opencode` | OpenCode 2.4.5 CLI, `opencode run --auto` (`src/h-opencode.ts`) | its own: glob, read, edit, shell, grep and more, plus its own system prompt |

The first two share one system prompt and one tool set, so their difference is the loop code. OpenCode is a different kind of thing: more tools, a long built-in system prompt, a real shell. That is the point of including it.

## The meter and the effort level

`src/meter.ts` is a local proxy. Each run gets its own URL (`/r/<run-id>/api/v1`), the proxy adds the OpenRouter key (read at runtime from `OPENROUTER_API_KEY`, or a dotenv file named by `NIA_KEYFILE`; never logged), sets `reasoning.effort` to low, medium or high on every call so the harness cannot choose, asks OpenRouter for usage and cost, and records tokens, reasoning tokens, cost, provider and time per call. It retries a 429 or 5xx up to three times and counts those retries.

Cost is OpenRouter's reported `usage.cost`, summed per run. "Cost per pass" divides the total spend of a group, failed runs included, by its passes.

## Run it

Needs Node 24 and an OpenRouter key.

```bash
npm install
npm run validate                      # starters fail, references pass
REPS=1,2 CONC=4 BUDGET_USD=2.5 npm run bench   # 10 tasks x 3 harnesses x 3 efforts x 2 repetitions
npm run report                        # results.md, out/summary.json, out/cost-per-pass.csv
```

Useful variables: `MODEL` (default `openai/gpt-oss-120b`), `HARNESSES`, `EFFORTS`, `TASKS`, `REPS`, `CONC`, `BUDGET_USD` (the bench stops starting runs past it), `OUT`. The bench skips cells already present in `out/results.jsonl`, so it can be resumed.

Agent-written code is run on your machine (in a temporary directory, with a 20 to 60 second timeout). The tasks are small and benign, but run it somewhere you are comfortable with that.

## Results

Raw: `out/results.jsonl` (one line per run, including a tail of the failing check). Tables: [results.md](results.md). Few runs per cell: read the intervals before the point values.

MIT licensed.

## Run history and caveats (read before quoting a number)

Everything below happened on 2026-12-12 with `openai/gpt-oss-120b`, ai 7.1.5, @openrouter/ai-sdk-provider 3.1.0, @opencode/cli 2.4.5, Node 24.13.

| File | What it is |
|---|---|
| `out/results.jsonl` | The runs behind every table: 178 runs, one JSON line each. |
| `out/results.first-pass.jsonl` | The first 180 runs exactly as recorded, before the checks were corrected. |
| `out/results.05-csv-spec-v1.jsonl` | Task 5 with its first, ambiguous spec (2 of 18 passed). Superseded. |
| `out/results.aborted-key-limit.jsonl` | A third repetition that was cut short when the API key reached its account spend limit, plus two task 5 runs in flight at the time. Kept for transparency, not used in any table. |

What was corrected, and how:

1. **Task 7 (`mapLimit`)**: the first check used 40 ms timer margins and failed correct solutions when the machine was busy. Margins widened; the saved workspaces were re-checked (`src/reverify.ts`). The first verdict stays in `passedFirstCheck`.
2. **Task 9 (template)**: the first check asserted `{{a.length}}` on a string, which the spec never stated. Removed and re-checked the same way.
3. **Task 5 (CSV)**: the spec was ambiguous about blank lines and `""`. The spec was rewritten and the task run again from scratch.

The headline tables leave out task 5, because two of its OpenCode high-effort runs were lost to the key limit and the cells would otherwise have different task mixes. It is reported by itself in `results.md`.

Known limits: two runs per cell, one model, upstream providers not pinned (nine served it), small tasks, agent-written code run locally. "Retry once" is built from the two real runs of each cell, not simulated.
