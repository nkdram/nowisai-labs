# agent-memory

One long conversation, 80 questions, six ways to remember it: full context, vector RAG, hybrid search with a reranker, a graph of facts, file notes with a MEMORY.md index, and mem0 OSS. Same answer model and judge for all, so the only thing that changes is the memory.

Companion code for the NowIsAI post "Agent Memory Is a Write-Time Bet".

## What you need

- Node 24, npm
- Python 3.12 (only for the mem0 run; `uv` makes this easy)
- An OpenRouter key in `OPENROUTER_API_KEY`, or a dotenv-style file whose path is in `NIA_KEYFILE`
- No Docker, no GPU

## Run it

```bash
npm install
npm run fetch-data                 # downloads LoCoMo (CC BY-NC 4.0, 2.8 MB) into data/
node src/prepare.mjs               # writes results/conversation.json + questions.json

# mem0 runs in Python, in-process (local Qdrant, fastembed MiniLM)
uv venv --python 3.12 py/.venv
uv pip install --python py/.venv/Scripts/python.exe "mem0ai[nlp,extras]==2.2.1" \
  "en_core_web_sm @ https://github.com/explosion/spacy-models/releases/download/en_core_web_sm-3.8.0/en_core_web_sm-3.8.0-py3-none-any.whl"
py/.venv/Scripts/python py/mem0_bench.py

node src/bench.mjs                 # all approaches (or --only=vector,graph)
node src/judge.mjs                 # LLM-as-judge, writes results/summary.json
node src/stats.mjs                 # bootstrap intervals, paired diffs
node src/report.mjs                # HTML report + Playwright screenshots
```

Expect about 25 minutes and roughly $0.15 for a full run.

## Layout

- `src/approaches/*.mjs` — one file per memory. Each has `ingest()` (write path) and `retrieve()` (read path).
- `src/lib/` — OpenRouter client (reads the key at runtime, never prints it), local embeddings and reranker, BM25 + reciprocal rank fusion.
- `py/mem0_bench.py` — mem0 OSS ingest and search; `py/profile_one.py` profiles a search.
- `results/` — raw runs, judged rows, `summary.json`, `stats.json`, `report.html`.
- `results.md` — numbers, method and caveats.

## What surprised me

- Full context with provider prompt caching was cheaper than I assumed: about 5x vector RAG per question, not 35x.
- mem0 without its `nlp` and `extras` extras quietly drops to semantic-only search.
- Distilled memories (mem0) win on "list everything about X" questions and lose on "when" questions.

See `results.md` for the full table and the list of things I could not run.

## License

MIT for the code. LoCoMo data is CC BY-NC 4.0 and is not committed; `npm run fetch-data` downloads it.
