# Results

Headroom `headroom-ai` 0.45.0 (PyPI), Python 3.13.14, Windows 11. Run on 2026-12-07 and 2026-12-08 (local clock). Models via OpenRouter, temperature 0, max 200 output tokens: `openai/gpt-4o-mini` ($0.15/M input) and the stronger `openai/gpt-4.1-mini` ($0.40/M input). Token counts: `tiktoken` o200k_base for payloads; the model's own `prompt_tokens` for calls. Prices are OpenRouter list prices at the time (not re-verified); spend is estimated from token counts.

## 1. Compression of the payloads (offline, deterministic)

| Tool result | Before | After | Saved | What Headroom did |
|---|---:|---:|---:|---|
| `query_orders` (400 JSON records) | 28,255 | 11,087 | 61% | Repacked into a schema header + comma-separated rows. All 400 rows and all 5 failures kept. No retrieval marker. |
| `read_log` (1,200 lines) | 41,704 | 559 | 98.7% | Kept 15 lines (the WARN, 2 ERRORs, a sample of INFO); marker `[1200 lines compressed to 15. Retrieve more: hash=...]`. |
| `grep_repo` (150 hits) | 5,219 | 3,280 | 37% | Same repack. All 150 rows kept, including the culprit commit. |
| **Whole transcript** | **75,309** | **15,057** | **80%** | Headroom reported `tokens_saved` 60,252. |

Compression time (SDK): first call 51 s (cold start, one-off), warm calls 94, 90 and 156 ms for the 75k-token transcript, CPU only.

Kept log lines stay in file order (correction, 2026-12-08): an earlier note said they came back out of time order. That was our workload: workload.py gave the planted WARN, ERROR and rollout lines timestamps that do not match their position in the file. out/compressed_tools.json shows Headroom kept lines in file order, with three lines of context either side of each anomaly.

## 2. Answer quality: SDK conditions, two models (7 questions x 2 runs each = 14 answers per cell)

Conditions: `base` raw transcript; `hr` Headroom `compress()` output with no way back; `hr_ccr` the same plus a `headroom_retrieve(hash)` tool backed by Headroom's local store (retrieval loop written by me); `truncate` head/tail truncation of each tool result to the same ~15k-token total budget (half head, half tail, shared in proportion to size).

Q2 scoring note: my first checker accepted "5" anywhere, which also matched "since 5 Dec". It was fixed to ignore dates and all stored answers re-scored with `rescore.py`; the numbers below are the fixed ones.

| Model | Condition | Prompt tokens per question | Correct (of 14) |
|---|---|---:|---:|
| gpt-4o-mini | base | ~75,330 | 10 |
| gpt-4o-mini | hr | ~15,080 | 9 |
| gpt-4o-mini | hr_ccr | 15,120 (up to 72,000 when it retrieved) | 8 |
| gpt-4o-mini | truncate | ~15,170 | 4 |
| gpt-4.1-mini | base | ~75,330 | 12 |
| gpt-4.1-mini | hr | ~15,080 | 12 |
| gpt-4.1-mini | hr_ccr | 15,120 (72,000 when it retrieved) | 14 |
| gpt-4.1-mini | truncate | ~15,170 | 6 |

Per question, hits out of 2 runs (Q0 gateway+code, Q1 region, Q2 count of failures, Q3 breaker time, Q4 culprit commit, Q5 ordinary order amount, Q6 dropped INFO line):

| Model / condition | Q0 | Q1 | Q2 | Q3 | Q4 | Q5 | Q6 |
|---|---|---|---|---|---|---|---|
| 4o-mini base | 2 | 0 | 0 | 2 | 2 | 2 | 2 |
| 4o-mini hr | 2 | 2 | 0 | 2 | 2 | 1 | **0** |
| 4o-mini hr_ccr | 2 | 0 | 0 | 2 | 2 | 0 | 2 |
| 4o-mini truncate | 2 | 0 | 0 | 0 | 0 | 0 | 2 |
| 4.1-mini base | 2 | 2 | 0 | 2 | 2 | 2 | 2 |
| 4.1-mini hr | 2 | 2 | 2 | 2 | 2 | 2 | **0** |
| 4.1-mini hr_ccr | 2 | 2 | 2 | 2 | 2 | 2 | 2 |
| 4.1-mini truncate | 2 | 2 | 0 | 0 | 0 | 0 | 2 |

Findings:

- Cutting 80% of the input kept quality level with the raw transcript on both models (9 vs 10 and 12 vs 12 of 14). The questions about errors, outliers and the culprit commit survived (Q0, Q3, Q4).
- Compression sometimes helped: the stronger model counted failed orders correctly only from the compressed, repacked table (5), and said 4 from the raw 400-row JSON.
- **The one systematic loss is Q6**: the routine INFO line about the config rollout was dropped with the other 1,185 INFO lines. Both models, both runs, without retrieval: the model said NOT IN EVIDENCE (honest, not invented).
- **CCR recovered it, at full price**: with the retrieve tool, both models fetched the original and answered Q6 in both runs, but the retrieval returned the whole 41,704-token log, so that one call cost about 72,000 prompt tokens, as much as not compressing at all (the sum of the compressed call and the retrieval). Retrieval in my SDK loop was all-or-nothing by hash; there is no "give me just line X".
- The weaker model was less reliable with the retrieve tool attached (8/14 vs 9/14 without): it answered NOT IN EVIDENCE for Q1 and Q5 without trying to retrieve. Not a Headroom bug, a model-behaviour effect at small n.
- **Truncation is much worse at the same budget**: 4/14 and 6/14. It dropped the middle of the log (the ERROR lines and the breaker time), the grep hit with the culprit commit and the ordinary order row; the dropped-line question passed only by luck, because the rollout line sits near the end of the log and fell inside the kept tail.
- Sample size: 14 answers per cell, one workload. A 1 or 2 answer gap is noise; the Q6 pattern and the truncation gap are not.

## 3. Proxy mode (`headroom proxy`, Windows native, 0.45.0, `[proxy]` extra)

Setup: `headroom proxy --port 8787 --openai-api-url https://openrouter.ai/api`, client uses `base_url=http://127.0.0.1:8787/v1`. It started in roughly 20 to 120 s on this machine (cold). I did not use WSL or the Linux Docker image for Headroom itself (WSL only has the Docker Desktop distro; the native Windows proxy worked, so I stopped there). Model: gpt-4o-mini. `proxy_run.py`.

| Client behaviour (mode `cache`, the default) | Final prompt tokens | Correct | Notes |
|---|---:|---:|---|
| Send the whole raw transcript in one request | ~75,330 (7 requests, 527k total) | 5/7 | Proxy stats: `requests_compressed: 0`, `prefix_frozen: 7`. Nothing was compressed. |
| Feed tool results one turn at a time like a real agent loop (`--loop`) | ~15,200 | 4/7 | Proxy stats: avg compression 79.5%, best 83.2% (70,087 to 11,774 tokens). Same 80% as the SDK. |

Takeaways:

- In default `cache` mode the proxy only compresses the **newest** tool result; an already-existing history is treated as a frozen prefix, to protect the provider's prompt cache. If you test it by posting a pre-built long transcript, you will see zero savings and wrongly conclude it does nothing. A real agent loop gets the full ~80%.
- **The automatic retrieve loop works**: for Q5 and Q6 the proxy handled the `headroom_retrieve` round trip itself, the client saw one response, and the call reported ~57,000 prompt tokens (compressed prompt plus the retrieved original). Q6 was answered correctly this way. Again: a retrieval costs about as much as not compressing.
- 4/7 here vs 9/14 in the SDK run is the same small-model noise (Q1 NOT IN EVIDENCE, Q2 counted 1, Q5 retrieved the wrong thing and gave up).
- Token mode (`--mode token`) was not run.

## 4. LLMLingua-2 (compression ratio matched to Headroom's ~15k tokens)

**Not measured: it did not run here in reasonable time.** `baselines.py lingua` (LLMLingua-2, `llmlingua` 0.2.2, model `microsoft/llmlingua-2-bert-base-multilingual-cased-meetingbank`, CPU torch) was set up in a clean Python 3.13 venv on Windows, but the process sat at very low CPU for 10 to 25 minutes per attempt, three attempts, including during `import llmlingua` (a stack dump showed it still importing after 60 s); a first attempt also used a model id that does not exist on the Hub (the Hub has the `-meetingbank` LLMLingua-2 models, `microsoft/llmlingua-2-xlm-roberta-large-meetingbank` and the bert-base one). A Linux container route (`Dockerfile.lingua`, python:3.13-slim + CPU torch) did not finish building in ~40 minutes because Docker Desktop on this machine was starved or unresponsive (`docker pull` itself hung). Scripts are included so it can be run elsewhere; the comparison table in the brief uses the published claims for LLMLingua (not our numbers). Truncation (section 2) is the only measured alternative.

## Cost

Estimated from prompt tokens: SDK runs with gpt-4o-mini about $0.25; gpt-4.1-mini SDK runs (2 x (527k + 106k + 163k) = 1.59M tokens) about $0.64; truncation with both models about $0.11; proxy runs about $0.11. Total for the whole spike about $1.1, of which the second-round additions (stronger model, truncation, proxy, LLMLingua) are about $0.9. These are estimates, not read from the billing page.

## Method and limits

- One synthetic workload, two models, 2 runs per cell: this is a spike, not a benchmark.
- Provider prompt caching was not part of the measurement (each question is a fresh request), so the interaction of compression with a warm prefix cache was not tested.
- Headroom's text compressor (Kompress, ML) and code compressor were not exercised. Telemetry was switched off (`HEADROOM_TELEMETRY=off HEADROOM_BEACON=off DO_NOT_TRACK=1`).
- Native content detection is disabled by Headroom on Windows by default (pure-Python detection ran); numbers on Linux/macOS may differ slightly.
- Plain `pip install` on Python 3.14 was impractically slow for the dependency tree; `uv` on 3.13 installed in a few minutes.
