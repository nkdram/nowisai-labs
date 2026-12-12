# site-bot-defense

A tiny content site with an AI chat and forms, a bot simulator that **only targets localhost**, the guards, and the
measurements behind the NowIsAI series "Defending a Small Site From Bots".

Everything here is defensive. The simulator refuses any host that is not `127.0.0.1`, `localhost` or `::1`
(`lib/local.mjs`, checked by a test). Attacks are described and simulated only at the level you need to test your own
defences. There is no evasion of third-party protections and no traffic to any other site. Please keep it that way:
only point this at sites you run.

## What you need

- Node 24 and npm. No Docker.
- Chrome (Playwright drives your installed Chrome via `playwright-core`) for the Part 2 proof-of-work bench and Part 3.
- For Part 3, the `Xenova/bge-small-en-v1.5` files in `models/Xenova/bge-small-en-v1.5/` (`config.json`,
  `tokenizer.json`, `tokenizer_config.json`, `onnx/model_quantized.onnx`, 34 MB). Download them once from the
  Hugging Face model page, or let Transformers.js cache them and copy the folder. `models/` is git-ignored.
- For the real-model checks in Part 4 only: `OPENROUTER_API_KEY` in the environment, or `NIA_KEYFILE` pointing at a
  dotenv file that contains it. The key is read at runtime and never printed or stored. That script made 100 calls to
  `openai/gpt-4.1-mini` for about $0.014.

## Run it

```bash
npm install
npm test                      # the guards, and the localhost-only check
npm run site                  # the lab site alone on http://127.0.0.1:5310 (LAYERS=... to switch guards on)
npm run part1                 # the whole mix, no defences  -> results/part1.json
npm run part2                 # cheap layers added one by one -> results/part2-layers.json
npm run pow                   # proof-of-work cost in Node and Chrome -> results/part2-pow.json
npm run part3:train           # rules vs n-gram head vs embedding head -> results/part3-train.json
npm run part3:browser         # the guard in Chrome, cold, 1x and 4x CPU -> results/part3-browser.json
node part3-browser-guard/bypass.mjs     # page vs forged flag vs server guard -> results/part3-bypass.json
npm run part3:behaviour       # behaviour signals vs three automations -> results/part3-behaviour.json
node part3-browser-guard/reword.mjs     # the rules on the hard injections -> results/part3-reword.json
npm run part4                 # the AI endpoint under a drain, guards one by one -> results/part4-drain.json
npm run part4:model           # real-model checks (needs a key) -> results/part4-model.json
npm run part5                 # no defences vs the layered setup -> results/part5.json
```

Each scenario run also leaves its full request log in `runs/<label>/requests.jsonl` and a `summary.json`.

## Layout

- `site/server.mjs` the lab site: thirty posts, sign-in, sign-up, comments, `/api/ask` answered by a mock model priced
  from OpenRouter's model list (`results/prices.json`). Layers: `rules`, `rate`, `trap`, `pow`, `form`, `login`,
  `signup`, `comment`, `ask-gate`, `ask-caps`, `ask-history`, `ask-model`, `trust-client-flag` (the mistake, on purpose).
  `TRUST_XFF=1` makes it trust `X-Forwarded-For` (also a mistake, on purpose).
- `sim/` the visitors: readers (some behind one shared address, one with JavaScript off), a verified search crawler, an
  AI training crawler, scrapers, LLM-style browser agents, credential stuffers on a proxy pool, a sign-up bot, a comment
  spammer, an AI-credit drainer, a drain pool and a flood. Seeded, so every run sends the same traffic.
- `lib/guards.mjs` edge rules, token buckets, proof of work, signed form tokens, honeypot and fill time, content checks.
- `lib/ask.mjs` one normalisation, the injection, junk and off-topic gate, signed history, caps and the spend alarm,
  and the priced mock model.
- `lib/analyse.mjs` cost per visitor kind, and the log-only classifier from Part 1.
- `part3-browser-guard/` the hand-written chat inputs (`data/inputs.mjs`), training, the page (`public/index.html`),
  and the browser, bypass and behaviour benches.
- `results/` raw results, committed. `results.md` explains them.

## Gotchas

- The scenarios run in real time (about 40 to 60 seconds each). Run one at a time: CPU contention changes the
  proof-of-work and browser timings.
- The ground-truth label (`x-lab-truth`) is sent by the simulator and logged for scoring only. No guard reads it.
- Transformers.js in the browser needs an import map for `onnxruntime-web/webgpu` and `onnxruntime-common` when you
  serve it yourself; see `public/index.html`.

## Licence

MIT.
