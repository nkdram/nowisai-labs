# Results: cost per finished task

Model `openai/gpt-oss-120b` through OpenRouter, 162 runs in the headline tables (tasks 01, 02, 03, 04, 06, 07, 08, 09, 10; 178 runs in all, task 05 is reported on its own), 2026-12-12. Cost is OpenRouter's reported `usage.cost` per call, summed. "Cost per pass" is the total spend on every run in the group, failures included, divided by the number of passing runs. Intervals: Wilson for pass rate, bootstrap (2,000 resamples of runs) for cost per pass. With this few runs the intervals are wide: read them before the point values.

Overall: 148/162 passed, total spend $0.6430, cost per pass $0.00434.

## By harness and effort

| harness / effort | passes / runs (pass rate, 95% CI) | cost per pass (95% CI) | wall s per pass | model calls per run | tokens per run | cost spent on failed runs |
|---|---|---|---|---|---|---|
| loop / low | 15/18 (83%, 61%-94%) | $0.00081 ($0.00055-$0.00117) | 10 s | 6.6 | 8055 | 17% |
| loop / medium | 17/18 (94%, 74%-99%) | $0.00136 ($0.00089-$0.00205) | 17 s | 8.1 | 14674 | 8% |
| loop / high | 16/18 (89%, 67%-97%) | $0.00830 ($0.00481-$0.01272) | 101 s | 13.0 | 78891 | 5% |
| ai-sdk / low | 15/18 (83%, 61%-94%) | $0.00087 ($0.00057-$0.00136) | 10 s | 6.6 | 7929 | 23% |
| ai-sdk / medium | 16/18 (89%, 67%-97%) | $0.00127 ($0.00087-$0.00192) | 16 s | 7.6 | 12241 | 21% |
| ai-sdk / high | 18/18 (100%, 82%-100%) | $0.00587 ($0.00458-$0.00744) | 89 s | 13.0 | 85400 | 0% |
| opencode / low | 17/18 (94%, 74%-99%) | $0.00240 ($0.00171-$0.00338) | 22 s | 8.4 | 42756 | 12% |
| opencode / medium | 16/18 (89%, 67%-97%) | $0.00860 ($0.00272-$0.01761) | 33 s | 12.3 | 74492 | 2% |
| opencode / high | 18/18 (100%, 82%-100%) | $0.00875 ($0.00565-$0.01249) | 70 s | 17.1 | 183043 | 0% |

## By harness (all efforts)

| harness | passes / runs (pass rate, 95% CI) | cost per pass (95% CI) | wall s per pass | model calls per run | tokens per run | cost spent on failed runs |
|---|---|---|---|---|---|---|
| loop | 48/54 (89%, 78%-95%) | $0.00350 ($0.00209-$0.00551) | 43 s | 9.2 | 33873 | 7% |
| ai-sdk | 49/54 (91%, 80%-96%) | $0.00284 ($0.00206-$0.00380) | 41 s | 9.1 | 35190 | 5% |
| opencode | 51/54 (94%, 85%-98%) | $0.00658 ($0.00409-$0.01005) | 42 s | 12.6 | 100097 | 2% |

## By effort (all harnesses)

| effort | passes / runs (pass rate, 95% CI) | cost per pass (95% CI) | wall s per pass | model calls per run | tokens per run | cost spent on failed runs |
|---|---|---|---|---|---|---|
| low | 47/54 (87%, 76%-94%) | $0.00140 ($0.00105-$0.00182) | 14 s | 7.2 | 19580 | 15% |
| medium | 49/54 (91%, 80%-96%) | $0.00370 ($0.00165-$0.00722) | 22 s | 9.3 | 33802 | 5% |
| high | 52/54 (96%, 87%-99%) | $0.00761 ($0.00591-$0.00966) | 86 s | 14.4 | 115778 | 2% |

## By task (all harnesses and efforts)

| task | passes / runs (pass rate, 95% CI) | cost per pass (95% CI) | wall s per pass | model calls per run | tokens per run | cost spent on failed runs |
|---|---|---|---|---|---|---|
| 01-slugify | 18/18 (100%, 82%-100%) | $0.00369 ($0.00112-$0.00727) | 33 s | 9.2 | 44448 | 0% |
| 02-duration | 18/18 (100%, 82%-100%) | $0.00340 ($0.00176-$0.00556) | 47 s | 9.7 | 60187 | 0% |
| 03-lru-cache | 15/18 (83%, 61%-94%) | $0.00359 ($0.00193-$0.00543) | 38 s | 8.3 | 43781 | 1% |
| 04-stats-bugs | 18/18 (100%, 82%-100%) | $0.00193 ($0.00134-$0.00270) | 18 s | 7.4 | 25381 | 0% |
| 05-csv | 7/16 (44%, 23%-67%) | $0.01371 ($0.00870-$0.02127) | 111 s | 10.6 | 86267 | 17% |
| 06-semver | 18/18 (100%, 82%-100%) | $0.00759 ($0.00355-$0.01245) | 57 s | 10.6 | 107274 | 0% |
| 07-map-limit | 18/18 (100%, 82%-100%) | $0.00194 ($0.00109-$0.00298) | 34 s | 7.9 | 33315 | 0% |
| 08-intervals | 16/18 (89%, 67%-97%) | $0.00210 ($0.00127-$0.00312) | 46 s | 7.1 | 33862 | 7% |
| 09-template | 17/18 (94%, 74%-99%) | $0.00389 ($0.00219-$0.00612) | 56 s | 9.8 | 61995 | 1% |
| 10-rename | 10/18 (56%, 34%-75%) | $0.01556 ($0.00727-$0.03132) | 54 s | 22.6 | 97238 | 14% |

## Reasoning and cache

| harness / effort | reasoning tokens per run | input tokens per run | cached share of input |
|---|---|---|---|
| loop / low | 551 | 7230 | 65% |
| loop / medium | 1403 | 12995 | 69% |
| loop / high | 10275 | 68322 | 83% |
| ai-sdk / low | 591 | 7136 | 66% |
| ai-sdk / medium | 1316 | 10719 | 69% |
| ai-sdk / high | 9884 | 74944 | 80% |
| opencode / low | 843 | 41748 | 77% |
| opencode / medium | 1429 | 72453 | 36% |
| opencode / high | 7007 | 175702 | 72% |

## Runs that did not end cleanly

none

## How runs ended

| harness | pass | said done, check failed | empty reply (gave up) | hit step limit | error or timeout |
|---|---|---|---|---|---|
| loop | 48 | 4 | 2 | 0 | 0 |
| ai-sdk | 49 | 4 | 1 | 0 | 0 |
| opencode | 51 | 3 | 0 | 0 | 0 |

## Where the money went

The most expensive 5 runs (of 162) took 28% of all spend, the top 10 took 41%, the top 18 (10%) took 50%. Median cost of one run: $0.00185; median of a passing run: $0.00188; median of a failing run: $0.00134.

| harness / effort | median cost of a passing run | median cost of a failing run | median model calls (pass) | median model calls (fail) |
|---|---|---|---|---|
| loop / low | $0.00055 | $0.00051 | 6 | 6 |
| loop / medium | $0.00105 | $0.00190 | 7 | 18 |
| loop / high | $0.00339 | $0.00359 | 12 | 16 |
| ai-sdk / low | $0.00059 | $0.00095 | 6 | 13 |
| ai-sdk / medium | $0.00103 | $0.00217 | 6.5 | 16.5 |
| ai-sdk / high | $0.00532 | n/a | 10.5 | n/a |
| opencode / low | $0.00186 | $0.00477 | 7 | 17 |
| opencode / medium | $0.00270 | $0.00124 | 8 | 6 |
| opencode / high | $0.00633 | n/a | 13.5 | n/a |

## Retries: test runs per run

Tool calls that ran the tests (`run_tests` for loop and ai-sdk; `shell` or `bash` for opencode, which also uses the shell for other things).

| harness / effort | test or shell calls per run (pass) | per run (fail) |
|---|---|---|
| loop / low | 1.1 | 0.7 |
| loop / medium | 1.5 | 1.0 |
| loop / high | 3.9 | 3.0 |
| ai-sdk / low | 1.1 | 0.7 |
| ai-sdk / medium | 1.4 | 1.0 |
| ai-sdk / high | 3.8 | n/a |
| opencode / low | 1.3 | 1.0 |
| opencode / medium | 3.2 | 2.0 |
| opencode / high | 6.9 | n/a |

## Retry once instead of thinking harder

Each (task, harness, effort) cell has two independent runs. "Retry once" = run attempt 1; only if its check fails, pay for attempt 2 as well. Cost per pass divides everything spent by the tasks finished. Pairs are built from the two real runs, not simulated.

| harness / effort | single run: pass rate | single run: cost per pass | retry once: pass rate | retry once: cost per pass |
|---|---|---|---|---|
| loop | 89% (48/54) | $0.00350 | 100% (27/27) | $0.00412 |
| ai-sdk | 91% (49/54) | $0.00284 | 93% (25/27) | $0.00245 |
| opencode | 94% (51/54) | $0.00658 | 96% (26/27) | $0.00490 |
| all | 91% (148/162) | $0.00434 | 96% (78/81) | $0.00384 |
| low | 87% (47/54) | $0.00140 | 96% (26/27) | $0.00136 |
| medium | 91% (49/54) | $0.00370 | 93% (25/27) | $0.00298 |
| high | 96% (52/54) | $0.00761 | 100% (27/27) | $0.00704 |
| loop / low | 83% (15/18) | $0.00081 | 100% (9/9) | $0.00083 |
| loop / medium | 94% (17/18) | $0.00136 | 100% (9/9) | $0.00167 |
| loop / high | 89% (16/18) | $0.00830 | 100% (9/9) | $0.00985 |
| ai-sdk / low | 83% (15/18) | $0.00087 | 89% (8/9) | $0.00097 |
| ai-sdk / medium | 89% (16/18) | $0.00127 | 89% (8/9) | $0.00140 |
| ai-sdk / high | 100% (18/18) | $0.00587 | 100% (9/9) | $0.00469 |
| opencode / low | 94% (17/18) | $0.00240 | 100% (9/9) | $0.00222 |
| opencode / medium | 89% (16/18) | $0.00860 | 89% (8/9) | $0.00602 |
| opencode / high | 100% (18/18) | $0.00875 | 100% (9/9) | $0.00658 |

## Paired: the same task, harness and repetition at different effort

Only pairs where both runs passed (so both are "finished tasks"). High vs low: cost ratio geometric mean 6.4x (median 5.2x), time ratio 6.3x (median 6.2x), n = 46 pairs. Medium vs low: cost ratio 1.7x (median 1.6x), n = 44.

Extra passes bought by high effort: 5 (52 vs 47); extra spend $0.3300, so $0.0660 per extra pass.

Upstream providers seen (not pinned): AkashML, Amazon Bedrock, BaseTen, CoreWeave, Crusoe, Near AI, OpenAI, Parasail, PrimeIntellect. Total retries by the meter on 429/5xx: 0.

## Runs that were not done
The shared OpenRouter key reached its account spend limit on 2026-12-12 (not because of this benchmark, which spent about $0.64). Not done, and not retried:
- A third repetition of every cell (92 runs were cut off and set aside in `out/results.aborted-key-limit.jsonl`; they are in no table).
- Task 05 (CSV) runs for OpenCode at high effort, repetitions 1 and 2. Task 05 is therefore reported on its own, not in the headline cells.
Every number here rests on two runs per cell.
