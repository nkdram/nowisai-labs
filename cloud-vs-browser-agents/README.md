# Cloud agents vs browser agents: a split-brain demo

**Goal.** Run the private, fast parts of an agent in the browser (speech to text, masking, intent routing) and hand only masked text plus an intent label to a cloud agent. Both sides use the Vercel AI SDK. Measure every hop.

**Post:** "cloud-vs-browser-agents" on NowIsAI (draft).

## What it does

1. Loads a 14.7 s spoken support request (`public/audio/request.wav`, synthesized with Windows speech so no real person is in it).
2. **Browser:** transcribes it with Whisper tiny.en through `transcribe()` from `ai` and the `@browser-ai/transformers-js` provider (transformers.js, WebGPU or WASM).
3. **Browser:** masks personal data (`src/mask.js`: spoken-form normalization, regexes, Luhn, cue words), then runs a fail-closed residual check. If anything still looks personal, nothing is sent.
4. **Browser:** routes intent with MiniLM embeddings (`embed()` + `cosineSimilarity()`), scored on a 24-sentence held-out set.
5. **Browser (optional):** asks Chrome's built-in model (Prompt API, via `@browser-ai/core`) for the intent when `LanguageModel.availability()` is `available`.
6. **Cloud:** `server.mjs` runs an AI SDK `ToolLoopAgent` on OpenRouter (`google/gemini-3.1-flash-lite`). Its tools work on placeholders like `{{EMAIL_1}}` and can only propose a refund.
7. **Browser:** puts the real values back into the reply.
8. **Baselines** (`?baseline=1`): the same intent task and the same audio sent raw to the cloud, to compare latency, accuracy and cost. Do not do this with real data.

## Run it

```bash
npm install
# your own OpenRouter key: either env var works
export OPENROUTER_API_KEY=sk-or-...            # or
export NIA_KEYFILE=/path/to/a/dotenv/file      # a file containing OPENROUTER_API_KEY=...
npm run build                                 # bundles src/ into public/app.js (transformers.js loads from a CDN import map)
npm start                                     # http://127.0.0.1:5181/  then click "Run the demo"
npm test                                      # masking unit tests, including a real garbled Whisper transcript
node check-prompt-api.mjs                     # which Chrome built-in AI APIs are available on your machine
npm run bench                                 # headless Chrome via Playwright, writes results/ and screenshots/
```

Query flags: `device=webgpu|wasm`, `baseline=1`, `llm=1` (adds SmolLM2-360M through the AI SDK), `force=1` (skip the fail-closed block; for testing only).

## Results

See [results.md](results.md). Short version, on a 2020-era laptop (Intel UHD iGPU picked by Chrome, 32 GB RAM):

- Masking: 4–17 ms. MiniLM intent: 67 ms per query on WASM, about 550 ms on WebGPU (the iGPU is slower than the CPU for a model this small).
- Whisper tiny.en: 9.4–13.3 s for 14.7 s of audio on WebGPU, 23 s on WASM. The cloud model transcribed the same clip in 0.8–2.0 s.
- The first run leaked an email: Whisper wrote `jane.porteredexample.com`, which no email regex matches. The cue-word rule and fail-closed check fixed it.
- Chrome's Prompt API reported `unavailable` in headless Chrome 157.
- Cloud spend for all runs: under $0.01.

## What surprised me

- Masking is only as good as the transcript. Speech-to-text errors are the main leak path, so check again after masking and fail closed.
- WebGPU is not automatically faster. On an integrated GPU, a 23 MB embedding model ran 8x faster on WASM.
- A tiny in-browser LLM (SmolLM2-360M) took 14–39 s for 40 tokens here. Use small models in the browser for classification, embedding and speech, not for writing.

MIT licensed. No secrets in this folder; the key is read at runtime only.
