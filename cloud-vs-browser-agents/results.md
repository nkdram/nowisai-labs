# Results: browser agent + cloud agent (2026-12-05/06)

## Setup

- Laptop: Windows 11, 32 GB RAM, Intel UHD (gen-9) iGPU plus a 4 GB GTX 1650 Ti. Chrome's WebGPU adapter picked the Intel iGPU (Chrome ignores `powerPreference` on Windows).
- Browser: Chrome 157 (Playwright `channel: "chrome"`, headless). Every number is one run on one machine.
- Packages: `ai` 7.1.1, `@browser-ai/transformers-js` 3.0.5, `@browser-ai/core` 3.0.4, `@openrouter/ai-sdk-provider` 3.1.0, transformers.js 4.3.2 (CDN), onnxruntime-web 1.31.0-dev.
- Models: `onnx-community/whisper-tiny.en`, `Xenova/all-MiniLM-L6-v2`, `HuggingFaceTB/SmolLM2-360M-Instruct` (browser); `google/gemini-3.1-flash-lite` via OpenRouter (cloud).
- Audio: 14.7 s, synthesized with Windows speech (fictional name, email and card digits).
- Method: `bench.mjs` loads the page with `?auto=1` and reads `window.__results`. Times use `performance.now()` in the page; cloud times include the round trip from the page.

## Timings (ms)

| Stage | WebGPU run 1 (cold) | WebGPU run 1 (cached) | WebGPU run 2 (cold) | WASM run 2 |
|---|---:|---:|---:|---:|
| Whisper: load + first transcript | 39,895 | 40,187 | 45,869 | 143,529* |
| Whisper: warm transcript (14.7 s audio) | 10,644 | 13,305 | 9,432 | 21,356 |
| Mask | 13 | 17 | 11 | 5 |
| MiniLM: load + 18 exemplars | 18,640 | 16,125 | 16,409 | 2,324 |
| MiniLM: per query, p50 | 582 | 592 | 544 | 61 |
| Cloud agent round trip | 8,371 | 3,445 | 3,034 | 2,592 |
| Unmask | 1 | 2 | 1 | 1 |
| SmolLM2-360M: load + first reply | 157,644 | 64,614 | 135,155 | 67,232 |
| SmolLM2-360M: warm reply (≤40 tokens) | 25,929 | 14,417 | 20,259 | 23,556 |

\* WASM pulls different weight files, so its first load includes a download.

Cloud baselines (raw data sent on purpose, run 1 / run 2): intent on one message 1,446 / 2,037 ms; intent per query p50 1,084 / 946 ms (p95 1,673 / 2,012); speech to text 1,957 / 799 ms.

## Accuracy

| Task | Browser | Cloud |
|---|---|---|
| Intent, 24 held-out sentences, 6 intents | MiniLM nearest exemplar: 22/24 (all runs) | gemini-3.1-flash-lite: 24/24 (both runs) |
| Transcript of the email | `jane.porteredexample.com` (wrong, every run) | `jane.porter@example.com` (right) |
| Transcript of "four two four two" | `4242` on WebGPU, `4.2.4.2` on WASM | `4242` |

## The leak, and the fix

Run 1 used regexes only. Whisper misheard "at" as "ed", so the email regex never matched and `jane.porteredexample.com` was sent to the server (see `screenshots/webgpu-warm.png`). The WASM run also wrote the card digits as `4.2.4.2`, which slipped past the last-4 rule.

Fixes in `src/mask.js`, tested in `test-mask.mjs` with the real garbled transcript:
1. A cue-word rule: whatever follows "my email is" is masked as an email.
2. Dotted single digits are collapsed before matching.
3. A fail-closed residual check: if the masked text still has a domain-like token, an `@` or a 4+ digit number, nothing is sent.

Run 2 masked NAME, EMAIL and CARD_LAST4 on both devices, and the cloud agent completed `findCharges → proposeRefund` on placeholders.

## Built-in AI (Chrome 157, this laptop)

`check-prompt-api.mjs`, headless and headed, identical results: LanguageModel `unavailable`, Summarizer `unavailable`, LanguageDetector `unavailable`, Translator `downloadable`, Writer/Rewriter/Proofreader not defined, WebMCP not exposed. Chrome's documented requirement for the Prompt API is a GPU with more than 4 GB of VRAM or a 16 GB RAM / 4-core CPU path; this machine's GPU has exactly 4 GB. I did not trigger any model download. The Gemini Nano code path in `src/app.js` is written but was not exercised.

## Cost and tokens (OpenRouter, both bench runs)

| Call | Calls | Input tokens | Output tokens | Cost |
|---|---:|---:|---:|---:|
| Cloud agent (masked) | 5 | 2,956 | 449 | $0.00141 |
| Baseline intent | 50 | 5,566 | 595 | $0.00229 |
| Baseline speech to text | 2 | 758 | 92 | $0.00051 |
| **Total** | 57 | 9,280 | 1,136 | **$0.00421** |

Plus one debugging run (one agent call, under $0.001). Raw log: `results/cloud-calls.jsonl`.

## What I could not test

- Gemini Nano (Prompt API): unavailable on this hardware.
- The NVIDIA GPU: Chrome used the iGPU; I did not change Windows graphics settings.
- Mobile browsers, Safari, Firefox.
- Real voices, accents and noise. The audio is synthetic and clean.
