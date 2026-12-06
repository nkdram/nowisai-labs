# Results: six agent memories on one conversation

Measured 2026-12-06 on one Windows 11 laptop (CPU only, no GPU, no Docker). One run per approach. Treat the numbers as one honest data point, not a leaderboard.

## Method

- **Data.** LoCoMo (snap-research/locomo, CC BY-NC 4.0), conversation `conv-26`: 19 sessions, 419 messages, about 24,500 tokens with dates.
- **Questions.** 80 fixed questions: 16 per LoCoMo category (multi-hop, temporal, open-domain, single-hop, adversarial), evenly spaced through the file (`src/dataset.mjs`). Category labels follow the mem0 evaluation scripts. Adversarial questions have no answer in the conversation: the right move is to abstain.
- **Same everything except memory.** Every approach feeds the same answer model (`google/gemini-2.5-flash-lite` via OpenRouter, temperature 0) with the same prompt. Only the MEMORY block changes.
- **Embeddings.** `Xenova/all-MiniLM-L6-v2` (384 dims) in-process with transformers.js 3 for the Node approaches; the same MiniLM model through fastembed 0.9.1 for mem0.
- **Judge.** `openai/gpt-4.1-mini` (a different model family) with a fixed rubric: 2 = correct, 1 = partly correct, 0 = wrong. Adversarial: 2 for abstaining, 0 for the trap answer. Quality = points / max points × 100.
- **Latency.** `retrieval` = local work to build the context (embedding the question, search, rerank). `end-to-end` = retrieval + all model calls for one question (the file index makes 2 calls). Network to OpenRouter is included and noisy.
- **Cost.** Taken from OpenRouter's `usage.cost` per call, so it includes the provider's prompt caching.

## Headline table (80 questions)

| Approach | Quality | 95% CI | Answerable only | Retrieval p50 | End-to-end p50 / p95 | Prompt tokens / q | $ per 1k questions | Write time | Write cost |
|---|---|---|---|---|---|---|---|---|---|
| Full context (no memory) | 61 | 52–68 | 57 | 0 ms | 524 / 1057 ms | 24,490 | 0.362 | 0 s | $0 |
| Vector RAG, top-10 | 58 | 49–67 | 48 | 20 ms | 394 / 685 ms | 668 | 0.071 | 28 s (embed) | $0 |
| Hybrid BM25 + vector + rerank, top-10 | 60 | 51–69 | 53 | 1,859 ms | 2,264 / 4,075 ms | 705 | 0.075 | 25 s (embed) | $0 |
| Graph of facts, 1–2 hops | 52 | 41–61 | 48 | 91 ms | 501 / 675 ms | 717 | 0.077 | 31 s, 19 LLM calls | $0.0128 |
| File notes + MEMORY.md index | 48 | 39–57 | 38 | 22 ms | 855 / 992 ms | 1,435 | 0.156 | 3 s, 19 LLM calls (parallel) | $0.0036 |
| mem0 OSS 2.2.1, top-10 | 59 | 48–68 | 55 | 369 ms | 758 / 1,231 ms | 362 | 0.042 | 336 s, 49 LLM calls | $0.0539 |

Paired difference against full context on the same 80 questions (bootstrap 95% CI): vector −3 (−11 to +7), hybrid −1 (−10 to +10), mem0 −1 (−10 to +5), graph −9 (−19 to +1), file index −13 (−21 to −4). Only the file index is clearly worse at this sample size.

## By question type (quality, 16 questions each)

| Approach | Multi-hop | Temporal | Open-domain | Single-hop | Adversarial |
|---|---|---|---|---|---|
| Full context | 47 | 53 | 41 | 88 | 75 |
| Vector | 44 | 47 | 31 | 72 | 94 |
| Hybrid + rerank | 44 | **69** | 31 | 69 | 88 |
| Graph | 44 | 59 | 28 | 59 | 69 |
| File index | 44 | 38 | 22 | 47 | 88 |
| mem0 | **63** | 34 | 41 | 84 | 75 |

## Things we did not expect

1. **Prompt caching changes the full-context maths.** The first full-context question cost $0.00246; every later one cost about $0.00033, because the 24k-token history is an identical prefix and the provider cached it. Without caching, full context would be about 35x the cost of vector RAG per question; with it, about 5x.
2. **mem0 needs its extras.** Installed as plain `pip install mem0ai`, version 2.2.1 logged that spaCy and fastembed were missing and silently fell back to semantic-only search (no BM25, no entity boost). Its search then took 2.5 s per query here, almost all of it a PyTorch MiniLM forward pass on CPU (cProfile in `results/mem0-profile.txt`). With `mem0ai[nlp,extras]` and the fastembed embedder, search dropped to 369 ms p50. On the 40 questions both runs share, the full install scored 70 vs 64 (paired diff +6, CI −5 to +18).
3. **Distilled memories lose time.** mem0's extracted sentences rarely keep the date, so temporal questions scored 34. Raw messages carry their date stamp, so hybrid search scored 69. The graph kept a `when` field and scored 59.
4. **Distilled memories help aggregation.** "What are Melanie's pets' names?" needs facts from several sessions. mem0's short, deduplicated memories fit more of them into top-10, and multi-hop was its best category (63).
5. **mem0's write path is prompt-heavy.** 49 calls used 472k prompt tokens for 17k completion tokens, because each `add()` sends existing related memories and recent messages. It cost $0.054 and 5.6 minutes for 419 messages.
6. **The reranker is the slow part of hybrid search on a CPU.** Scoring 30 pairs with a quantised MiniLM cross-encoder in transformers.js took about 1.8 s. BM25 and fusion took a few milliseconds.
7. **Write-time extraction freezes one reading.** The source is ambiguous: Oliver is "a kitty" in one session and hides "his bone" in another. The graph stored "Oliver is a cat"; mem0 stored memories calling Oliver a dog. Raw-message memories keep the ambiguity for the answer model to see; distilled memories pick one interpretation at write time.

## What could not be run

- **Graphiti / Zep.** Not run. Graphiti needs a graph database (Neo4j or FalkorDB as a server; the README lists embedded options too), and tonight's rule was no Docker. The "graph of facts" approach here is a small in-process stand-in: LLM-extracted dated triples, entity linking, two hops, similarity ranking. It has no bi-temporal edge invalidation, which is Graphiti's key feature.
- **mem0 graph memory.** The current OSS configuration docs say graph memory is a mem0 Platform feature, not part of OSS. In 2.2.1 OSS, search is semantic + BM25 + entity boosting.
- **Letta / MemGPT.** Not run. Its self-hosting docs now point to the Letta app/CLI local mode or an app server. The design (core memory blocks, archival memory, conversation search) is described from the docs. The file-index approach approximates the tiered idea: a small always-loaded index plus files read on demand.
- **GraphRAG.** Not run. It targets global questions over a whole corpus (community summaries), not chat recall, so LoCoMo is the wrong test for it.

## Spend

About $0.31 in OpenRouter calls for this folder, including development runs: final runs $0.08 (answers and graph/file writes), two mem0 ingests $0.11, judging $0.07, earlier 40-question runs $0.05.
