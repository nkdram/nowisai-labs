# Results: prompting, skills and model type

Run on 2026-12-07 through OpenRouter. 21 tasks (6 generic "G", 15 needing private house rules "P"), 6 model set-ups, temperature 0. Conditions A to D were run three times (run 1 plus two repeats; Claude Sonnet 5.5 condition A has one run only, to stay inside the budget). Follow-up conditions E and F (reason-first) have three runs for every model except Claude Sonnet 5.5, which has one. Sections 1 to 6 are means over all available runs; section 1b shows the spread. 1902 cells in total.
Total model spend: $1.36237 plus a small extractor-model grading cost (see README).

Conditions: **A lazy** = ticket and question only. **B structured** = role, task, rules, JSON output contract, one example. **C skill on demand** = B plus a skill index and a `read_skill_file` tool; the model decides what to load. **D all rules inline** = B plus every reference file pasted in.

## 1. Accuracy by model and condition (all 21 tasks)

| Model | A lazy | B structured | C skill on demand | D all rules inline |
|---|---:|---:|---:|---:|
| Llama 3.1 8B | 29% | 19% | 19% | 43% |
| Claude Haiku 5.5 | 40% | 57% | 98% | 87% |
| Claude Sonnet 5.5 | 38% | 46% | 100% | 100% |
| DeepSeek V4 Flash (off) | 46% | 48% | 95% | 76% |
| DeepSeek V4 Flash (thinking) | 37% | 52% | 98% | 98% |
| GPT-5.4 nano (thinking) | 41% | 49% | 98% | 95% |
| **All models** | 38% | 45% | 85% | 83% |

### Generic tasks only (6): everything needed is in the ticket

| Model | A lazy | B structured | C skill on demand | D all rules inline |
|---|---:|---:|---:|---:|
| Llama 3.1 8B | 67% | 33% | 33% | 33% |
| Claude Haiku 5.5 | 100% | 94% | 100% | 89% |
| Claude Sonnet 5.5 | 100% | 100% | 100% | 100% |
| DeepSeek V4 Flash (off) | 100% | 83% | 100% | 78% |
| DeepSeek V4 Flash (thinking) | 100% | 100% | 100% | 100% |
| GPT-5.4 nano (thinking) | 100% | 100% | 100% | 100% |
| **All models** | 94% | 85% | 89% | 83% |

### Private-rule tasks only (15): need the house rules

| Model | A lazy | B structured | C skill on demand | D all rules inline |
|---|---:|---:|---:|---:|
| Llama 3.1 8B | 13% | 13% | 13% | 47% |
| Claude Haiku 5.5 | 16% | 42% | 98% | 87% |
| Claude Sonnet 5.5 | 13% | 24% | 100% | 100% |
| DeepSeek V4 Flash (off) | 24% | 33% | 93% | 76% |
| DeepSeek V4 Flash (thinking) | 11% | 33% | 98% | 98% |
| GPT-5.4 nano (thinking) | 18% | 29% | 98% | 93% |
| **All models** | 16% | 29% | 83% | 83% |

## 1b. Spread across the three runs (accuracy, all 21 tasks)

Each cell: mean, then run 1 / run 2 / run 3, then spread = highest minus lowest run in points (one task = 4.8 points). Claude Sonnet 5.5 condition A has one run only.

| Model | A lazy | B structured | C skill on demand | D all rules inline |
|---|---:|---:|---:|---:|
| Llama 3.1 8B | 29% (29/29/29; spread 0) | 19% (19/19/19; spread 0) | 19% (19/19/19; spread 0) | 43% (43/43/43; spread 0) |
| Claude Haiku 5.5 | 40% (43/38/38; spread 5) | 57% (52/57/62; spread 10) | 98% (100/100/95; spread 5) | 87% (90/86/86; spread 5) |
| Claude Sonnet 5.5 | 38% (38; spread 0) | 46% (48/48/43; spread 5) | 100% (100/100/100; spread 0) | 100% (100/100/100; spread 0) |
| DeepSeek V4 Flash (off) | 46% (43/52/43; spread 10) | 48% (48/48/48; spread 0) | 95% (95/95/95; spread 0) | 76% (67/71/90; spread 24) |
| DeepSeek V4 Flash (thinking) | 37% (38/33/38; spread 5) | 52% (52/48/57; spread 10) | 98% (100/95/100; spread 5) | 98% (95/100/100; spread 5) |
| GPT-5.4 nano (thinking) | 41% (43/38/43; spread 5) | 49% (43/52/52; spread 10) | 98% (100/100/95; spread 5) | 95% (90/100/95; spread 10) |

Mean of the models that have all three runs, per run:

| Condition | run 1 | run 2 | run 3 | mean | spread |
|---|---:|---:|---:|---:|---:|
| A lazy (5 models) | 39% | 38% | 38% | 38% | 1 |
| B structured (6 models) | 44% | 45% | 47% | 45% | 3 |
| C skill on demand (6 models) | 86% | 85% | 84% | 85% | 2 |
| D all rules inline (6 models) | 81% | 83% | 86% | 83% | 5 |

Do the orderings hold in every run? For each pair, the models where the first condition scores strictly higher in all three runs, and the ones where it does not.

| Comparison | holds in all 3 runs | does not hold (tie or flip in at least one run) |
|---|---|---|
| C skill on demand vs B structured | Claude Haiku 5.5, Claude Sonnet 5.5, DeepSeek V4 Flash (off), DeepSeek V4 Flash (thinking), GPT-5.4 nano (thinking) | Llama 3.1 8B |
| D all rules inline vs B structured | Llama 3.1 8B, Claude Haiku 5.5, Claude Sonnet 5.5, DeepSeek V4 Flash (off), DeepSeek V4 Flash (thinking), GPT-5.4 nano (thinking) | none |
| B structured vs A lazy | Claude Haiku 5.5, DeepSeek V4 Flash (thinking) | Llama 3.1 8B, Claude Sonnet 5.5, DeepSeek V4 Flash (off), GPT-5.4 nano (thinking) |
| C skill on demand vs D all rules inline | Claude Haiku 5.5, DeepSeek V4 Flash (off) | Llama 3.1 8B, Claude Sonnet 5.5, DeepSeek V4 Flash (thinking), GPT-5.4 nano (thinking) |

## 2. Cost per task (mean USD, as billed by OpenRouter) and what drives it

| Model | A lazy | B structured | C skill on demand | D all rules inline |
|---|---:|---:|---:|---:|
| Llama 3.1 8B | $0.00002 | $0.00007 | $0.00017 | $0.00014 |
| Claude Haiku 5.5 | $0.00016 | $0.00008 | $0.00034 | $0.00026 |
| Claude Sonnet 5.5 | $0.00392 | $0.00164 | $0.00652 | $0.00502 |
| DeepSeek V4 Flash (off) | $0.00003 | $0.00002 | $0.00012 | $0.00008 |
| DeepSeek V4 Flash (thinking) | $0.00061 | $0.00018 | $0.00015 | $0.00012 |
| GPT-5.4 nano (thinking) | $0.00043 | $0.00033 | $0.00044 | $0.00042 |

### Cost per *correct* answer (total spend in the cell divided by tasks answered correctly)

| Model | A lazy | B structured | C skill on demand | D all rules inline |
|---|---:|---:|---:|---:|
| Llama 3.1 8B | $0.00006 | $0.00034 | $0.00091 | $0.00033 |
| Claude Haiku 5.5 | $0.00040 | $0.00015 | $0.00034 | $0.00029 |
| Claude Sonnet 5.5 | $0.01029 | $0.00357 | $0.00652 | $0.00502 |
| DeepSeek V4 Flash (off) | $0.00006 | $0.00005 | $0.00012 | $0.00010 |
| DeepSeek V4 Flash (thinking) | $0.00166 | $0.00034 | $0.00016 | $0.00012 |
| GPT-5.4 nano (thinking) | $0.00104 | $0.00067 | $0.00045 | $0.00044 |

## 3. Tokens per task (mean input / output, with thinking tokens inside output)

| Model | A lazy | B structured | C skill on demand | D all rules inline |
|---|---:|---:|---:|---:|
| Llama 3.1 8B | 82 / 148 | 230 / 672 | 1299 / 76 | 1352 / 937 |
| Claude Haiku 5.5 | 76 / 306 | 287 / 111 | 2308 / 209 | 1950 / 122 |
| Claude Sonnet 5.5 | 78 / 376 | 288 / 107 | 2457 / 160 | 1951 / 112 |
| DeepSeek V4 Flash (off) | 51 / 161 | 199 / 48 | 1535 / 199 | 1334 / 91 |
| DeepSeek V4 Flash (thinking) | 102 / 3426 | 249 / 869 | 1848 / 382 | 1377 / 304 |
| GPT-5.4 nano (thinking) | 53 / 335 | 204 / 233 | 1093 / 175 | 1316 / 127 |

Thinking tokens (mean per task, all conditions): Llama 3.1 8B 0; Claude Haiku 5.5 0; Claude Sonnet 5.5 1; DeepSeek V4 Flash (off) 0; DeepSeek V4 Flash (thinking) 966; GPT-5.4 nano (thinking) 133.

## 4. Latency per task (median seconds, all calls of the task added up)

| Model | A lazy | B structured | C skill on demand | D all rules inline |
|---|---:|---:|---:|---:|
| Llama 3.1 8B | 0.3 | 0.2 | 0.7 | 0.3 |
| Claude Haiku 5.5 | 2.1 | 1.0 | 1.7 | 1.0 |
| Claude Sonnet 5.5 | 4.1 | 1.1 | 2.0 | 1.1 |
| DeepSeek V4 Flash (off) | 1.5 | 1.0 | 2.3 | 1.3 |
| DeepSeek V4 Flash (thinking) | 14.0 | 5.4 | 3.5 | 2.6 |
| GPT-5.4 nano (thinking) | 3.2 | 2.8 | 4.1 | 2.5 |

## 5. Output contract: did the reply parse as exactly the requested JSON object?

| Model | A lazy | B structured | C skill on demand | D all rules inline |
|---|---:|---:|---:|---:|
| Llama 3.1 8B | 0% | 92% | 33% | 89% |
| Claude Haiku 5.5 | 0% | 90% | 35% | 73% |
| Claude Sonnet 5.5 | 0% | 73% | 48% | 57% |
| DeepSeek V4 Flash (off) | 0% | 100% | 5% | 98% |
| DeepSeek V4 Flash (thinking) | 0% | 100% | 95% | 100% |
| GPT-5.4 nano (thinking) | 0% | 100% | 100% | 100% |

## 6. Skill on demand (condition C): what did the model load?

`needed` = tasks where the right file was loaded; `extra` = files loaded that the task did not need; `generic loads` = number of the 6 generic tasks where it loaded any file (it should load none); `errors` = cells that failed (HTTP error from the provider).

| Model | P tasks: right file loaded | extra files loaded (P) | generic tasks: loaded something | calls per task | errors |
|---|---:|---:|---:|---:|---:|
| Llama 3.1 8B | 3/9 | 0 | 0/12 | 1.14 | 42/63 |
| Claude Haiku 5.5 | 45/45 | 10 | 0/18 | 1.83 | 0/63 |
| Claude Sonnet 5.5 | 45/45 | 8 | 0/18 | 1.92 | 0/63 |
| DeepSeek V4 Flash (off) | 45/45 | 10 | 0/18 | 1.73 | 0/63 |
| DeepSeek V4 Flash (thinking) | 45/45 | 19 | 1/18 | 1.84 | 0/63 |
| GPT-5.4 nano (thinking) | 45/45 | 4 | 0/18 | 1.71 | 0/63 |

## 7. Follow-up: does it matter which JSON field comes first?

After the first pass, several wrong answers had the right number in the "reason" and a different one in "answer": the model had to commit to the answer before it had worked it out. Two follow-up conditions swap the order. **E** = B with reason first, generic tasks only (6). **F** = D (all rules inline) with reason first, all 21 tasks. Compare with B and D from section 1 (all means over runs).

| Model | B answer-first (G) | E reason-first (G) | D answer-first (all) | F reason-first (all) | D (P tasks) | F (P tasks) | D tokens out | F tokens out |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Llama 3.1 8B | 33% | 67% | 43% | 46% | 47% | 44% | 937 | 345 |
| Claude Haiku 5.5 | 94% | 100% | 87% | 100% | 87% | 100% | 122 | 123 |
| Claude Sonnet 5.5 | 100% | 100% | 100% | 100% | 100% | 100% | 112 | 110 |
| DeepSeek V4 Flash (off) | 83% | 100% | 76% | 95% | 76% | 93% | 91 | 68 |
| DeepSeek V4 Flash (thinking) | 100% | 100% | 98% | 97% | 98% | 96% | 304 | 339 |
| GPT-5.4 nano (thinking) | 100% | 100% | 95% | 92% | 93% | 89% | 127 | 152 |
| **All models** | 85% | 94% | 83% | 87% | 83% | 85% | | |

Per run (run 1 / run 2 / run 3), accuracy on all 21 tasks for D and F, and on the 6 generic tasks for B and E. Claude Sonnet 5.5 has one run of E and F, so it is left out of the second and third columns.

| Model | B answer-first (G) | E reason-first (G) | D answer-first (all) | F reason-first (all) |
|---|---:|---:|---:|---:|
| Llama 3.1 8B | 33% / 33% / 33% | 67% / 67% / 67% | 43% / 43% / 43% | 48% / 43% / 48% |
| Claude Haiku 5.5 | 83% / 100% / 100% | 100% / 100% / 100% | 90% / 86% / 86% | 100% / 100% / 100% |
| Claude Sonnet 5.5 | 100% / 100% / 100% | 100% / - / - | 100% / 100% / 100% | 100% / - / - |
| DeepSeek V4 Flash (off) | 83% / 83% / 83% | 100% / 100% / 100% | 67% / 71% / 90% | 95% / 90% / 100% |
| DeepSeek V4 Flash (thinking) | 100% / 100% / 100% | 100% / 100% / 100% | 95% / 100% / 100% | 95% / 100% / 95% |
| GPT-5.4 nano (thinking) | 100% / 100% / 100% | 100% / 100% / 100% | 90% / 100% / 95% | 90% / 95% / 90% |

## 8. Per-task grid (correct = Y) for every condition, models in table order

| Task | Llama 3.1 8B | Claude Haiku 5.5 | Claude Sonnet 5.5 | DeepSeek V4 Flash (off) | DeepSeek V4 Flash (thinking) | GPT-5.4 nano (thinking) |
|---|---|---|---|---|---|---|
| G1 | YYYY | YYYY | YYYY | YYYY | YYYY | YYYY |
| G2 | YYYY | YYYY | YYYY | YYYY | YYYY | YYYY |
| G3 | .... | Y.YY | YYYY | Y.YY | YYYY | YYYY |
| G4 | .... | YYYY | YYYY | YYY. | YYYY | YYYY |
| G5 | Y... | YYYY | YYYY | YYYY | YYYY | YYYY |
| G6 | Y... | YYY. | YYYY | YYYY | YYYY | YYYY |
| P1 | ...Y | ..YY | ..YY | ..YY | ..YY | ..YY |
| P2 | ...Y | ..YY | ..YY | ..YY | ..YY | ..YY |
| P3 | .Y.. | .YYY | .YYY | YYYY | YYYY | Y.YY |
| P4 | .... | Y.YY | ..YY | .YY. | .YYY | ..YY |
| P5 | .... | ..YY | ..YY | ..Y. | ..YY | ..YY |
| P6 | ...Y | .YYY | ..YY | .YYY | ..YY | ..YY |
| P7 | .... | .YYY | .YYY | ..Y. | ..YY | ..Y. |
| P8 | .... | ..YY | ..YY | ..Y. | .YYY | YYYY |
| P9 | Y..Y | YYYY | ..YY | YYYY | YYYY | YYYY |
| P10 | .... | ..Y. | ..YY | ..YY | ..YY | ..Y. |
| P11 | .... | ..YY | ..YY | ..Y. | ..YY | ..YY |
| P12 | .... | ..YY | ..YY | ..YY | ..YY | ..YY |
| P13 | ..YY | .YYY | YYYY | ..Y. | ..YY | ..YY |
| P14 | YYYY | YYYY | YYYY | YYYY | .YYY | .YYY |
| P15 | ...Y | ..YY | ..YY | ...Y | ..Y. | ..YY |

Each cell shows four characters in order A, B, C, D (first-pass conditions only).
