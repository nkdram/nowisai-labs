# Prompting, skills and model type: one experiment

Companion to the NowIsAI post on prompts, skills and model selection.

**Question.** When an answer goes wrong, what fixes it: a better prompt, a skill (a reference file loaded on demand), or a different model?

**Method.** 21 small support-desk tasks for a made-up appliance-repair firm, run on 6 model set-ups through [OpenRouter](https://openrouter.ai), under four prompts:

| | Condition | What the model gets |
|---|---|---|
| A | lazy | the ticket and the question, nothing else |
| B | structured | role, task, rules, a JSON output contract and one example |
| C | skill on demand | B plus a one-screen skill index and a `read_skill_file` tool; the model decides what to read |
| D | all rules inline | B plus every reference file pasted into the prompt |

Two follow-up conditions swap the order of the JSON fields (reason before answer): E (B, generic tasks) and F (D, all tasks).

The tasks come in two kinds. 6 **generic** tasks need only the ticket (a due date, a sentiment, three small arithmetic and logic puzzles). 15 **private-rule** tasks need house rules the model cannot know (refund windows, response times, warranty, travel fees, who approves what, reply style). The rules are in [`skill/halden-desk/`](skill/halden-desk), a normal Agent-Skill-shaped folder: `SKILL.md` (name, description, an index) and six reference files. Everything is invented for the experiment.

Models (temperature 0): Llama 3.1 8B (small, open weights, no thinking), Claude Haiku 5.5 (small, hosted), Claude Sonnet 5.5 (frontier, hosted, lowest adaptive-thinking effort), DeepSeek V4 Flash with thinking off and with thinking on (the same open weights, so the only difference is thinking), GPT-5.4 nano with thinking (small hosted reasoning model).

**Grading.** Ground truth is computed by hand in `src/tasks.mjs`. A small model (Claude Haiku 5.5) only *extracts* the final answer from each reply, without seeing the expected value; plain code compares it. The reply-style task is checked by code alone (greeting, no exclamation mark, ticket reference, 80 words, exact sign-off). Extractor spend is tiny (about $0.02) and is not in the per-task costs.

**Costs and tokens** are the figures OpenRouter returns in `usage` for each call (`usage.cost`), summed over every call a task needed (condition C can take two). Latency is wall-clock time for those calls.

## Run it

Needs Node 24 and an OpenRouter key in the environment (never committed, never printed):

```bash
export OPENROUTER_API_KEY=...           # or: node --env-file=your.env src/run.mjs
node src/run.mjs --budget 1.0           # appends to data/runs.jsonl, resumable, stops at the budget
node src/grade.mjs                      # data/graded.jsonl
node src/report.mjs                     # results.md
```

No dependencies. Conditions A to D ran three times (`--rep 2` and `--rep 3` are the repeats; Sonnet 5.5 condition A has one run to save budget); the reason-first follow-ups E and F (`--extra 1`) ran three times for all but Sonnet. Total spend: about $1.36 of model calls plus about $0.05 for grading.

## Files

- `results.md` - every table (accuracy, cost, tokens, latency, contract validity, what the skill loaded, per-task grid).
- `data/runs.jsonl` - one line per cell with raw reply, tokens, cost, latency. `data/graded.jsonl` - the grade for each.
- `skill/halden-desk/` - the skill folder used in conditions C and D.

## Limits (read these before quoting a number)

- Three runs per cell at temperature 0, 21 tasks. One task is 4.8 points; run-to-run spread reached 24 points in one cell, so treat gaps under about 10 points as unproven. results.md section 1b shows the spread.
- The tasks are small and clean; they say little about hard reasoning or long documents. Frontier models are not stretched here.
- The private rules total about 1,300 tokens. That is small, which favours "paste it all in"; a bigger rule set would favour the skill. We did not measure that.
- Prompt caching was not used on purpose (the point was the raw token bill), so inline rules are priced higher than they would be in a real, cached deployment.
- Llama 3.1 8B failed 14 of 21 tool-call runs because it emitted malformed or doubled tool calls that the provider rejected. That is a result about tool-calling reliability, not about its knowledge.
- Model names, prices and behaviour change monthly. Run on 2026-12-07.
