## Headline (80 questions, same set as the earlier series)

| Approach | Answer model | Quality (95% CI) | Answerable only | Latency p50 / p95 | Model calls / q | Prompt tokens / q | $ per 1k questions | Write cost |
|---|---|---|---|---|---|---|---|---|
| (earlier) Full context (no memory) | gemini-2.5-flash-lite | 61 (52–69) | 57 | 524 / 1,057 ms | 1 | 24,490 | 0.362 | $0.0000 |
| (earlier) Vector RAG (top-10) | gemini-2.5-flash-lite | 58 (49–67) | 48 | 394 / 685 ms | 1 | 668 | 0.071 | $0.0000 |
| (earlier) Hybrid BM25+vector, reranked (top-10) | gemini-2.5-flash-lite | 60 (51–69) | 53 | 2,264 / 4,075 ms | 1 | 705 | 0.075 | $0.0000 |
| (earlier) Graph of facts (1-2 hop) | gemini-2.5-flash-lite | 52 (41–61) | 48 | 501 / 675 ms | 1 | 717 | 0.077 | $0.0128 |
| (earlier) File notes + MEMORY.md index | gemini-2.5-flash-lite | 48 (39–57) | 38 | 855 / 992 ms | 2 | 1,435 | 0.156 | $0.0036 |
| (earlier) mem0 OSS (top-10 memories) | gemini-2.5-flash-lite | 59 (48–68) | 55 | 758 / 1,231 ms | 1 | 362 | 0.042 | $0.0539 |
| (earlier) mem0 OSS without nlp/extras (semantic only) | gemini-2.5-flash-lite |  | 58 | 2,916 / 5,113 ms | 1 | 343 | 0.039 | $0.0537 |
| baseline-full-context-haiku | claude-haiku-5.5 | 85 (79–91) | 89 | 1,453 / 2,456 ms | 1.0 | 32,005 | 3.292 | $0.0000 |
| baseline-hybrid-rerank-haiku | claude-haiku-5.5 | 81 (74–88) | 81 | 1,920 / 3,034 ms | 1.0 | 942 | 0.168 | $0.0000 |
| baseline-vector-haiku | claude-haiku-5.5 | 73 (66–80) | 71 | 1,018 / 2,001 ms | 1.0 | 893 | 0.158 | $0.0000 |
| fullcontext-x10 (x10) | gemini-2.5-flash-lite | 46 (38–54) | 49 | 1,439 / 2,640 ms | 1.0 | 352,339 | 4.330 | $0.0000 |
| log-flashlite-x10 (x10) | gemini-2.5-flash-lite | 33 (25–43) | 20 | 731 / 1,253 ms | 2.0 | 980 | 0.107 | $0.0000 |
| log-flashlite | gemini-2.5-flash-lite | 34 (26–44) | 22 | 653 / 1,071 ms | 2.0 | 976 | 0.105 | $0.0000 |
| log-haiku-x10 (x10) | claude-haiku-5.5 | 88 (81–94) | 91 | 4,314 / 9,665 ms | 3.6 | 10,413 | 1.346 | $0.0000 |
| log-haiku | claude-haiku-5.5 | 87 (81–93) | 91 | 3,942 / 6,353 ms | 3.3 | 6,727 | 0.932 | $0.0000 |
| log-notes-haiku | claude-haiku-5.5 | 83 (76–89) | 86 | 4,242 / 6,904 ms | 3.3 | 7,013 | 0.958 | $0.0059 |

## By question type

| Approach | Multi-hop | Temporal | Open-domain | Single-hop | Adversarial |
|---|---|---|---|---|---|
| (earlier) Full context (no memory) | 47 | 53 | 41 | 88 | 75 |
| (earlier) Vector RAG (top-10) | 44 | 47 | 31 | 72 | 94 |
| (earlier) Hybrid BM25+vector, reranked (top-10) | 44 | 69 | 31 | 69 | 88 |
| (earlier) Graph of facts (1-2 hop) | 44 | 59 | 28 | 59 | 69 |
| (earlier) File notes + MEMORY.md index | 44 | 38 | 22 | 47 | 88 |
| (earlier) mem0 OSS (top-10 memories) | 63 | 34 | 41 | 84 | 75 |
| (earlier) mem0 OSS without nlp/extras (semantic only) | 56 | 31 | 44 | 100 | 88 |
| baseline-full-context-haiku | 84 | 91 | 91 | 91 | 69 |
| baseline-hybrid-rerank-haiku | 66 | 91 | 91 | 78 | 81 |
| baseline-vector-haiku | 63 | 66 | 75 | 81 | 81 |
| fullcontext-x10 | 38 | 44 | 44 | 72 | 34 |
| log-flashlite-x10 | 25 | 22 | 0 | 34 | 81 |
| log-flashlite | 28 | 22 | 3 | 34 | 81 |
| log-haiku-x10 | 91 | 94 | 88 | 91 | 75 |
| log-haiku | 84 | 91 | 94 | 97 | 69 |
| log-notes-haiku | 81 | 91 | 78 | 94 | 69 |

## Paired differences (bootstrap 95% CI, same questions)

| Comparison | Diff | 95% CI |
|---|---|---|
| baseline-full-context-haiku vs full-context | 24 | 17 to 33 |
| baseline-full-context-haiku vs vector | 28 | 16 to 38 |
| baseline-full-context-haiku vs hybrid-rerank | 25 | 13 to 36 |
| baseline-full-context-haiku vs mem0 | 26 | 17 to 38 |
| baseline-full-context-haiku vs graph | 33 | 23 to 44 |
| baseline-full-context-haiku vs file-index | 38 | 28 to 48 |
| baseline-hybrid-rerank-haiku vs full-context | 21 | 11 to 30 |
| baseline-hybrid-rerank-haiku vs vector | 24 | 14 to 33 |
| baseline-hybrid-rerank-haiku vs hybrid-rerank | 21 | 13 to 30 |
| baseline-hybrid-rerank-haiku vs mem0 | 22 | 12 to 35 |
| baseline-hybrid-rerank-haiku vs graph | 29 | 18 to 41 |
| baseline-hybrid-rerank-haiku vs file-index | 34 | 23 to 43 |
| baseline-vector-haiku vs full-context | 13 | 3 to 22 |
| baseline-vector-haiku vs vector | 16 | 8 to 23 |
| baseline-vector-haiku vs hybrid-rerank | 13 | 4 to 22 |
| baseline-vector-haiku vs mem0 | 14 | 4 to 26 |
| baseline-vector-haiku vs graph | 21 | 10 to 33 |
| baseline-vector-haiku vs file-index | 26 | 15 to 35 |
| fullcontext-x10 vs full-context | -14 | -25 to -5 |
| fullcontext-x10 vs vector | -11 | -24 to 0 |
| fullcontext-x10 vs hybrid-rerank | -14 | -26 to -3 |
| fullcontext-x10 vs mem0 | -13 | -22 to -2 |
| fullcontext-x10 vs graph | -6 | -17 to 6 |
| fullcontext-x10 vs file-index | -1 | -13 to 9 |
| log-flashlite-x10 vs full-context | -28 | -39 to -16 |
| log-flashlite-x10 vs vector | -25 | -34 to -15 |
| log-flashlite-x10 vs hybrid-rerank | -27 | -38 to -17 |
| log-flashlite-x10 vs mem0 | -27 | -36 to -14 |
| log-flashlite-x10 vs graph | -19 | -31 to -6 |
| log-flashlite-x10 vs file-index | -15 | -25 to -4 |
| log-flashlite vs full-context | -27 | -37 to -15 |
| log-flashlite vs vector | -24 | -34 to -14 |
| log-flashlite vs hybrid-rerank | -26 | -37 to -16 |
| log-flashlite vs mem0 | -26 | -35 to -12 |
| log-flashlite vs graph | -18 | -29 to -6 |
| log-flashlite vs file-index | -14 | -24 to -3 |
| log-haiku-x10 vs full-context | 27 | 18 to 38 |
| log-haiku-x10 vs vector | 30 | 19 to 41 |
| log-haiku-x10 vs hybrid-rerank | 28 | 17 to 38 |
| log-haiku-x10 vs mem0 | 28 | 19 to 42 |
| log-haiku-x10 vs graph | 36 | 25 to 48 |
| log-haiku-x10 vs file-index | 40 | 30 to 51 |
| log-haiku vs full-context | 26 | 17 to 38 |
| log-haiku vs vector | 29 | 18 to 40 |
| log-haiku vs hybrid-rerank | 27 | 15 to 38 |
| log-haiku vs mem0 | 28 | 17 to 41 |
| log-haiku vs graph | 35 | 24 to 47 |
| log-haiku vs file-index | 39 | 28 to 51 |
| log-notes-haiku vs full-context | 22 | 13 to 31 |
| log-notes-haiku vs vector | 25 | 14 to 36 |
| log-notes-haiku vs hybrid-rerank | 23 | 13 to 34 |
| log-notes-haiku vs mem0 | 23 | 14 to 37 |
| log-notes-haiku vs graph | 31 | 21 to 42 |
| log-notes-haiku vs file-index | 35 | 24 to 46 |
| haiku-vs-flashlite | 53 | 40 to 64 |
| notes-vs-plain-haiku | -4 | -9 to 1 |
| haiku-x10-vs-x1 | 1 | -5 to 6 |
| log-haiku-vs-fullcontext-haiku | 2 | -5 to 9 |
| log-haiku-vs-hybrid-haiku | 6 | -1 to 14 |
| log-haiku-vs-vector-haiku | 14 | 4 to 23 |
| fullcontext-haiku-vs-vector-haiku | 12 | 3 to 21 |
| flashlite-x10-vs-x1 | -1 | -3 to 0 |
| flashlite-log-vs-fullcontext-at-x10 | -14 | -25 to -1 |
| haiku-log-vs-flashlite-fullcontext-at-x10 | 41 | 33 to 52 |

## Synthetic updates test (16 questions)

| Run | Model | Quality | Current | Before | When | Control | Steps / q | $ per 1k |
|---|---|---|---|---|---|---|---|---|
| updates-flashlite-log-dated-notes | gemini-2.5-flash-lite | 31 | 14 | 0 | 75 | 100 | 2.0 | 0.138 |
| updates-flashlite-plain-log-recency-hint | gemini-2.5-flash-lite | 22 | 7 | 0 | 75 | 0 | 2.4 | 0.059 |
| updates-flashlite-plain-log | gemini-2.5-flash-lite | 28 | 7 | 0 | 75 | 100 | 2.0 | 0.136 |
| updates-haiku-hard-log-dated-notes | claude-haiku-5.5 | 97 | 100 | 88 | 100 | 100 | 3.7 | 1.249 |
| updates-haiku-hard-plain-log-recency-hint | claude-haiku-5.5 | 100 | 100 | 100 | 100 | 100 | 4.3 | 1.703 |
| updates-haiku-hard-plain-log | claude-haiku-5.5 | 100 | 100 | 100 | 100 | 100 | 4.0 | 1.382 |
| updates-haiku-log-dated-notes | claude-haiku-5.5 | 100 | 100 | 100 | 100 | 100 | 3.8 | 0.986 |
| updates-haiku-plain-log-recency-hint | claude-haiku-5.5 | 100 | 100 | 100 | 100 | 100 | 3.6 | 0.895 |
| updates-haiku-plain-log | claude-haiku-5.5 | 100 | 100 | 100 | 100 | 100 | 4.1 | 1.076 |
