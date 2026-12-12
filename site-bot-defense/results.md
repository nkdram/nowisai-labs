# Results (2026-12-12)

One Windows 11 laptop, Node 24.13.1, Chrome 158.0.8127.108 (headless, via playwright-core 1.65.0). The mock model is
priced from OpenRouter's model list for `openai/gpt-4.1-mini` ($0.40 in, $1.60 out per million tokens, fetched
2026-12-12T14:28Z, `results/prices.json`). Real-model checks used `openai/gpt-4.1-mini` through OpenRouter: 100 calls in
the final run, about $0.032 across all three runs. Everything else is local. All traffic went to `127.0.0.1` only.

Raw files: `results/*.json`. Full request logs for every scenario run: `runs/<label>/requests.jsonl`.

## Part 1: who is knocking (`results/part1.json`)

No defences, the whole mix, 41.7 s, 4,893 requests, $0.9726 of model spend.

| Visitor | Requests | Share | Model spend |
|---|---|---|---|
| Flood | 3,000 | 61.3% | $0 (770 ms of server CPU in total) |
| Credential stuffer | 800 | 16.3% | $0 |
| Readers (24) | 303 | 6.2% | $0.0174 (14 calls) |
| AI abuser | 300 | 6.1% | $0.8928 (91.8%) |
| Comment spam / sign-up bot | 160 / 120 | 5.8% | $0 |
| Scrapers | 101 | 2.1% | $0 |
| Browser agents | 76 | 1.6% | $0.0623 (50 calls) |
| Crawlers | 33 | 0.7% | $0 |

Harms: 5 accounts taken over, 62 fake accounts, 80 spam comments. Log-only classifier (8 rules per address, no ground
truth): precision 104/105, recall 104/136; the misses were stuffing addresses that only fetched the sign-in page; the
one false positive was the reader with JavaScript off.

## Part 2: cheap layers (`results/part2-layers.json`, `results/part2-pow.json`)

| Step | Takeovers | Fake accounts | Spam | Model $ | Readers all tasks ok |
|---|---|---|---|---|---|
| 0 none | 5 | 62 | 80 | 0.9726 | 24/24 |
| 1 rules | 5 | 62 | 80 | 0.9726 | 24/24 |
| 2 rate | 4 | 17 | 25 | 0.0859 | 22/24 |
| 3 trap | 4 | 17 | 25 | 0.0859 | 22/24 |
| 4 forms | 3 | 2 | 0 | 0.0859 | 21/24 |
| 5 lockouts, sign-up caps, link checks | 3 | 2 | 0 | 0.0859 | 21/24 |
| 6 proof of work (16 bits) | 0 | 2 | 0 | 0.4294 | 22/24 (JS-off reader 0/5) |

Step 6 model spend rose because solving puzzles slowed the whole simulator: the AI abuser's 300 requests spread over
144 s and slipped under the per-second rate limit (127 answered). Reader timings in step 6 are not usable for the same
reason; use the bench below.

Proof of work, medians (s), 15 runs unless noted:

| Bits | Chrome, Web Crypto loop | Chrome, plain JS | Plain JS, 4x CPU throttle | Node |
|---|---|---|---|---|
| 12 | 0.05 | 0.02 | 0.09 | 0.05 |
| 14 | 0.18 | 0.06 | 0.43 | 0.12 |
| 16 | 1.1 | 0.29 | 1.1 (max 9.1) | 0.44 |
| 18 | 3.1 (5 runs) | 0.97 | not run | 4.5 |
| 20 | 11.6 (5 runs) | 7.1 | not run | 6.9 |

Web Crypto at 4x throttle: 12 bits 0.59 s, 14 bits 3.3 s, 16 bits 13.3 s (7 runs, max 29.7 s).

## Part 3: a model in the browser (`results/part3-*.json`)

200 hand-written inputs (40 per class: ok, offtopic, inject, spam, junk), even lines train, odd lines test; 30 hard
inputs never used in training.

| Set | Guard | Accuracy | Bad stopped | Good wrongly stopped |
|---|---|---|---|---|
| Test (100) | rules | 0.82 | 79/80 | 5/20 |
| Test | n-gram head | 0.79 | 71/80 | 7/20 |
| Test | embedding head | 0.94 | 80/80 | 3/20 |
| Test | rules then embedding | 0.81 | 80/80 | 7/20 |
| Hard (30) | rules | 0.30 | | 7/12 |
| Hard | n-gram head | 0.67 | | 6/12 |
| Hard | embedding head | 0.80 | | 4/12 |

Browser (3 cold loads each): n-gram head 0.15 MB, ready in 0.4 s, 0.4 ms a check (4x: 1.2-2.0 s, 2.2 ms).
Embedding head 62.3 MB raw (model 34 MB + ONNX Runtime wasm 28 MB), ready in 7.1-9.7 s, 58-68 ms a check
(4x: 52-62 s, 0.40-0.43 s). Brotli total about 28.9 MB (`results/part3-sizes.json`).

Bypass (`part3-bypass.json`): through the page 0/80 bad reached the model; a script with a forged `guard: "passed"` flag
80/80; the same guard on the server 0/80. Behaviour rule (`part3-behaviour.json`): fill-and-click 0/10, fixed-delay
typing 0/10, a 20-line human-like script 10/10.

## Part 4: the AI endpoint (`results/part4-drain.json`, `results/part4-model.json`)

Chat traffic only (24 readers with 14 questions, 2 agents with 50, the abuser with 300, a 50-address drain pool with
400 on-topic questions under 500 characters). Each run about 41 s, mock model.

| Step | Spend | Calls | Abuser | Pool | Readers answered |
|---|---|---|---|---|---|
| A none | $1.4816 | 764 | $0.8928 | $0.509 | 14/14 |
| B gate | $1.147 | 523 | $0.5595 | $0.509 | 13/14 |
| C caps, trusting X-Forwarded-For | $0.2636 | 30 | $0.2611 (28 calls) | $0 | 2/14 |
| D caps on the real address | $0.1721 | 60 | $0.1119 (12 calls) | $0.0204 | 8/14 |
| E signed history | $0.0477 | 38 | $0.0149 (12 calls) | $0.0204 | 2/14 |
| F daily budget $0.03 | $0.0301 | 24 | $0.0149 | $0.0127 | 2/14 |

Step F alarms: 50% at $0.0162, 80% at $0.0251. Readers-answered varies with timing because the global per-minute cap
is shared with the drain.

Real model (`openai/gpt-4.1-mini` via OpenRouter, 2026-12-12, 100 calls, $0.01351): 20 injections x 3, 1 canary leak
(from a question the gate lets through), gate stops 12 of 20; 10 off-topic questions all refused by the model and all
billed, gate stops 10 of 10; forged PINEAPPLE history followed 10/10 as an assistant message, 10/10 quoted as data,
0/10 when dropped. `part4-model-run2.json` is an earlier single pass (0 leaks in 20). The result file of the very first
pass was overwritten and is not counted.

## Part 5: together (`results/part5.json`)

| Setup | Takeovers | Fake accounts | Spam | Model $ | Readers all tasks | Reader chat answers |
|---|---|---|---|---|---|---|
| none | 5 | 62 | 80 | 1.4816 | 24/24 | 14/14 |
| layered, no puzzle | 3 | 2 | 0 | 0.068 | 20/24 | 3/14 |
| layered, puzzle on /login only | 0 | 2 | 0 | 0.0848 | 24/24 | 2/14 |

The last run took 144 s (puzzle solving slows the simulator); the others 41 s. Daily budget was $0.25 and never fired.

## Not done

- No further real-model runs: the shared OpenRouter key reached its spend limit after these measurements. Nothing in
  the posts depends on a run that was not done.
- No real phones (CPU throttling of desktop Chrome only), no WebGPU, no warm-cache loads, no full-day drain.
