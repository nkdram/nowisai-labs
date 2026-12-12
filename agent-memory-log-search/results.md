# Results: a raw log and a search box, against the six earlier memories

Measured 2026-12-12 on one Windows 11 laptop (CPU only, no GPU, no Docker), Node 24.13.1 with its built-in SQLite 3.51.2. One run per configuration. Treat the numbers as one honest data point, not a leaderboard. Every number below is generated from the files in `results/` (`tables.md`, `stats.json`, `extra.json`, `dbtime.json`).

## What was tested

The claim: the "bitter lesson for agent memory" essay (Arjun Kumar, Hatchery, 2 December 2026) says an agent that searches its own append-only event log with SQLite FTS5 and read-only SQL can match or beat purpose-built memory systems. The essay reports accuracy and cost on its own benchmarks; it gives no latency and no number of search calls per question. This folder measures those on the benchmark used in the earlier series.

- **Data and questions.** Identical to `../agent-memory`: LoCoMo conversation `conv-26`, 419 messages, 80 fixed questions (16 per category). Note for reproducibility: the open-domain pool has only 13 distinct questions, so the 16 open-domain slots contain repeats. That is true of the earlier series too, and affects every approach equally.
- **The memory.** One SQLite table `events` (id, kind, conv, session, day, ts, speaker, ref, text) plus an FTS5 index (`porter unicode61`, `bm25` ranking). Every message is appended verbatim.
- **The agent.** A plain tool loop, at most 8 steps, three tools shaped after the essay's single-session setup: `describe` (layout and sample rows), `search` (FTS5 query, up to 30 rows) and `query` (one read-only SELECT, up to 40 rows). The model decides what to search. No embeddings, no reranker, no write-time extraction.
- **Same judge as before.** `openai/gpt-4.1-mini`, the 0/1/2 rubric copied from the earlier judge, quality = points / max points x 100. Bootstrap 95% intervals and paired differences as before (`src/stats.mjs`).
- **Two answer models.** `google/gemini-2.5-flash-lite` (the earlier series' model) and `anthropic/claude-haiku-5.5`. Flash-lite cannot run the search loop well (below), so a stronger model was needed. That changes the comparison: the earlier six approaches used flash-lite. To make a fair comparison, three of them (full context, vector, hybrid + rerank) were re-run with the same stronger model using the earlier series' own approach code and prompt (`src/baselines.mjs`).
- **Latency** is the sum of model-call time and tool time for one question, run sequentially, including the network round trip to OpenRouter. **Cost** is OpenRouter's `usage.cost` per call.

## Headline: same stronger model for every approach (80 questions)

| Approach (answer model claude-haiku-5.5) | Quality (95% CI) | Latency p50 / p95 | Model calls / q | Prompt tokens / q | $ per 1k questions |
|---|---|---|---|---|---|
| Full context | 85 (79–91) | 1,453 / 2,456 ms | 1 | 32,005 | 3.292 |
| Hybrid BM25 + vector + rerank, top-10 | 81 (74–88) | 1,920 / 3,034 ms | 1 | 942 | 0.168 |
| Vector RAG, top-10 | 73 (66–80) | 1,018 / 2,001 ms | 1 | 893 | 0.158 |
| **Raw log + FTS5 agent** | **87 (81–93)** | **3,942 / 6,353 ms** | **3.3** | **6,727** | **0.932** |
| Raw log + FTS5 agent, plus dated notes | 83 (76–89) | 4,242 / 6,904 ms | 3.3 | 7,013 | 0.958 |

Paired differences on the same 80 questions (bootstrap 95% CI): log agent minus full context +2 (−5 to +9), minus hybrid +6 (−1 to +14), minus vector +14 (+4 to +23). Full context minus vector +12 (+3 to +21). The log agent and full context are statistically tied; the log agent is ahead of plain vector search; the hybrid is not clearly different.

The log agent spent 3.3 model calls per question (describe, then about 2.4 searches and 0.4 SQL queries on average) and about 518 completion tokens per question, mostly the model's hidden reasoning. Cost is 3.5x lower than full context here and 5.5x higher than hybrid retrieval. Latency is 2.7x full context and 2x hybrid.

## The weak-model result: flash-lite as the answer model

| Approach (answer model gemini-2.5-flash-lite) | Quality (95% CI) | Latency p50 / p95 | Model calls / q | Prompt tokens / q | $ per 1k |
|---|---|---|---|---|---|
| (earlier) Full context | 61 (52–69) | 524 / 1,057 ms | 1 | 24,490 | 0.362 |
| (earlier) Vector RAG | 58 (49–67) | 394 / 685 ms | 1 | 668 | 0.071 |
| (earlier) Hybrid + rerank | 60 (51–69) | 2,264 / 4,075 ms | 1 | 705 | 0.075 |
| (earlier) mem0 OSS | 59 (48–68) | 758 / 1,231 ms | 1 | 362 | 0.042 |
| Raw log + FTS5 agent | 34 (26–44) | 653 / 1,071 ms | 2.0 | 976 | 0.105 |

Same agent, same prompt, same log: 34 with flash-lite vs 87 with claude-haiku-5.5 (paired +53, +40 to +64). Flash-lite searched exactly once on 67 of 80 questions (and not at all on 8) and answered "I don't know" on 45 of the 64 answerable ones. The provider also returned an empty response 24 times (across 16 questions) after a tool result, which the loop handled with a one-line nudge (this probably depresses the flash-lite number somewhat; it is a provider quirk, counted in `extra.json`).

**Prompt tuning (held out).** A first-draft prompt (`SYSTEM_V1`) was compared with a revised one that adds search craft (use OR, do not search on speaker names alone, at least three different searches before giving up, read neighbouring rows). On 20 held-out questions that are not in the 80 (`src/tune.mjs`): flash-lite 53 vs 40 (revised worse), haiku 95 vs 88 (revised worse). The revised prompt was dropped; every reported run uses `SYSTEM_V1`. With 20 questions these differences are within noise, so the honest reading is "the longer prompt did not help". The failure patterns that prompted the revision were read from the 80-question flash-lite run, which is a form of peeking at the evaluation set; the held-out comparison is what decided.

## By question type (quality, 16 questions each)

| Approach | Multi-hop | Temporal | Open-domain | Single-hop | Adversarial |
|---|---|---|---|---|---|
| haiku: full context | 84 | 91 | 91 | 91 | 69 |
| haiku: hybrid + rerank | 66 | 91 | 91 | 78 | 81 |
| haiku: vector | 63 | 66 | 75 | 81 | 81 |
| haiku: raw log agent | 84 | 91 | 94 | 97 | 69 |
| haiku: raw log + dated notes | 81 | 91 | 78 | 94 | 69 |
| flash-lite: raw log agent | 28 | 22 | 3 | 34 | 81 |
| (earlier, flash-lite) full context | 47 | 53 | 41 | 88 | 75 |

On the adversarial questions (no answer in the conversation), the log agent answered confidently and wrongly on 5 of 16 with haiku and 3 of 16 with flash-lite. Haiku with full context also scored 69 there; retrieval with a top-10 cut scored 81.

## Cost and latency: where the time goes

From `results/extra.json` (haiku log agent, 80 questions):

| Measure | 1x (419 messages) | 10x (5,882 messages) |
|---|---|---|
| Model calls per question (avg) | 3.3 | 3.6 |
| Search calls / SQL queries per question | 2.4 / 0.4 | 2.6 / 0.6 |
| Prompt tokens per question | 6,727 | 10,413 |
| Completion tokens per question | 518 | 609 |
| Latency p50 / p95 | 3,942 / 6,353 ms | 4,314 / 9,665 ms |
| Time inside the database per question, p50 / p95 / max | 7 / 27 / 109 ms | 20 / 38 / 99 ms |
| Share of time spent waiting for the model | 99.7% | 99.5% |
| $ per 1k questions | 0.932 | 1.346 |
| Quality (95% CI) | 87 (81–93) | 88 (81–94) |

Database alone (`results/dbtime.json`, in-process, no model): building the log plus FTS5 index took 191 ms for 419 events and 1,648 ms for 5,882 events (both including reading the data file); one FTS5 search took 0.65 ms and 1.03 ms on average over 200 runs. The SQL timeout guard (3 s, worker thread) never fired in any run.

## Scale: ten times the history

Distractors are the nine other LoCoMo conversations (different speakers), appended to the same log; the question set is unchanged. The agent was not told which conversation matters. This is easier than a log full of one user's similar events, so read it as "more rows", not "harder rows".

| Approach | Quality | Prompt tokens / q | Latency p50 / p95 | $ per 1k |
|---|---|---|---|---|
| haiku log agent, 10x | 88 (81–94) | 10,413 | 4,314 / 9,665 ms | 1.346 |
| flash-lite log agent, 10x | 33 (25–43) | 980 | 731 / 1,253 ms | 0.107 |
| flash-lite full context, 10x | 46 (38–54) | 352,339 (343,438 cached) | 1,439 / 2,640 ms | 4.330 |
| haiku full context, 10x, 16-question subset | not judged | 443,327 | 3,174 / 3,374 ms | 221.952 |

Paired: haiku log agent 10x minus 1x +1 (−5 to +6); flash-lite log agent 10x minus 1x −1 (−3 to 0). Flash-lite full context fell from 61 to 46 (−14, −25 to −5). The last row is a 16-question subset (every fifth question); it was not judged because the API key hit its spend limit before the judge ran, so only its cost, tokens and latency are reported. At that length the provider billed about $0.22 per question, around five times the list price per token, which looks like a long-context tier.

## Facts that change over time (synthetic, 16 questions)

Invented data: two made-up friends chat over 15 months; seven facts are updated one or two times (job, city, dog's name, diet, car, race, a sibling's job). Questions ask for the current value, the previous value, the date of the change, or an unchanged control. The "hard" version repeats each old value 3 to 5 times before the change, says the new value once, and adds the nine other LoCoMo conversations as noise (5,608 events).

| Run | Quality | Current | Before | When | Control | Steps / q | $ per 1k |
|---|---|---|---|---|---|---|---|
| haiku, plain log | 100 | 100 | 100 | 100 | 100 | 4.1 | 1.076 |
| haiku, plain log + recency hint | 100 | 100 | 100 | 100 | 100 | 3.6 | 0.895 |
| haiku, log + dated notes | 100 | 100 | 100 | 100 | 100 | 3.8 | 0.986 |
| haiku, hard, plain log | 100 | 100 | 100 | 100 | 100 | 4.0 | 1.382 |
| haiku, hard, plain log + recency hint | 100 | 100 | 100 | 100 | 100 | 4.3 | 1.703 |
| haiku, hard, log + dated notes | 97 | 100 | 88 | 100 | 100 | 3.7 | 1.249 |
| flash-lite, plain log | 28 | 7 | 0 | 75 | 100 | 2.0 | 0.136 |
| flash-lite, plain log + recency hint | 22 | 7 | 0 | 75 | 0 | 2.4 | 0.059 |
| flash-lite, log + dated notes | 31 | 14 | 0 | 75 | 100 | 2.0 | 0.138 |

With the stronger model, updates did not break the plain log at all; the consolidation step added nothing and, in the hard version, lost one point on a "before" question. With flash-lite the failure is "I don't know" before it has searched twice, not a confusion between old and new values. 16 questions per run, one run each: a clean 100 means "this test was not hard enough to break it", not "it cannot break".

## One consolidation step (dated notes)

One model call per session (19 calls) wrote dated, self-contained notes pointing at the raw turns, appended to the same log (252 notes, $0.0059, 22,313 prompt and 9,113 completion tokens, 2.7 s in parallel). With haiku: 83 vs 87 for the plain log (paired −4, −9 to +1), same latency and cost. It did not help on LoCoMo or on the synthetic updates test. Not run: the same step with flash-lite as the answer model, where the essay says consolidation helps weaker models (the API key ran out first).

## What could not be run or checked

- **The essay's own benchmarks and its libraries.** Not run. The essay's numbers (for example 85.7% at $4.73 on its DolphinBench) are quoted from the essay, are self-reported for some systems, and come from a different benchmark, models and judge. They are not comparable with the numbers above.
- **Full context at 10x with the stronger model on all 80 questions** (about $18 at the price billed) and its quality on the 16-question subset.
- **flash-lite plus consolidation**, and any third model (for example the essay's GPT-5.6 Luna; it is also the judge's model family, which would add a bias).
- **Graph, file-index and mem0 re-run with the stronger model.** The write-time approaches need their ingest redone with it; only the three read-time baselines were re-run.
- **Multi-session logs and a real update stream.** One conversation, one reader; the updates test is synthetic and small.
- **Temperature and repeat runs.** Temperature 0, one run per configuration; no repeat-run variance.

## Spend

Final-run model spend in this folder, from the raw files: about $4.61 for the runs, of which $3.55 is the single 16-question haiku full-context run at 10x, plus about $0.2 for judging and prompt tuning. Roughly $5 in total including a few abandoned attempts, which is above the $3 target; the 10x full-context run was the cause (long-context pricing was not expected). The OpenRouter key's total limit was reached right after that run.
