# headroom-compression

Does a context-compression layer cut the tokens an agent sends without hurting its answers? A before/after spike of Headroom (`headroom-ai` 0.45.0, Apache-2.0) on a tool-heavy incident-investigation transcript with big JSON and log tool outputs.

Built for the NowIsAI post on context compression for agents. Numbers are in [results.md](results.md).

## The workload

`workload.py` builds the same transcript every run (fixed seed):

| Tool result | What it is | Size (o200k tokens) |
|---|---|---|
| `query_orders` | 400 JSON order records, 5 of them failed with the same error | 28,255 |
| `read_log` | 1,200 log lines, mostly repetitive INFO, a few WARN/ERROR | 41,704 |
| `grep_repo` | 150 JSON search hits, one names the culprit commit | 5,219 |

Seven questions each have one needle fact and a string checker. One is an ordinary-looking record, and one is an INFO log line that matters, both chosen because a compressor might drop them.

Conditions:

1. `base`: the raw transcript.
2. `hr`: `headroom.compress(messages)` output, no way to get dropped content back.
3. `hr_ccr`: the same compressed transcript plus a `headroom_retrieve(hash)` tool backed by Headroom's local store.

## Run it

Python 3.11+ (tested on 3.13 on Windows; Python 3.14 pip resolution of the dependencies was very slow, so use `uv` with 3.13).

```bash
uv venv --python 3.13 .venv
uv pip install --python .venv/bin/python -r requirements.txt   # Scripts/python.exe on Windows

# offline only: token counts and compression time, no key, no network calls to a model
HEADROOM_OFFLINE=1 .venv/bin/python run.py --offline-only

# full run: asks the model the seven questions in each condition (~$0.13 per run on gpt-4o-mini)
export OPENROUTER_API_KEY=...        # read from the environment at runtime only
.venv/bin/python run.py --reps 1
```

Outputs land in `out/` (git-ignored): `compressed_tools.json` shows exactly what the model saw, `answers.json` has every answer and token count.

Headroom sends an anonymous telemetry beacon by default. The runs here set `HEADROOM_TELEMETRY=off HEADROOM_BEACON=off DO_NOT_TRACK=1`.

## More runs

- `run_model.sh <model> <tag>`: the same SDK comparison for another model (two passes).
- `proxy_run.py [--loop] [--mode cache|token]`: starts `headroom proxy` (needs `headroom-ai[proxy]`) pointed at OpenRouter and sends the raw transcript through it. Use `--loop` to feed tool results turn by turn; in the default cache mode the proxy only compresses the newest tool result.
- `baselines.py truncate|lingua`: head/tail truncation and LLMLingua-2 at the same ~15k-token budget. `Dockerfile.lingua` builds a CPU container for LLMLingua-2 (it did not finish on my Windows machine, see results.md).
- `rescore.py`: re-scores every stored answer with the final checkers and prints the table.

## What surprised me

- The log file collapsed from 41,704 to 559 tokens, but the one "deploy rollout" INFO line that mattered went with the other 1,185 lines.
- The JSON array was not crushed. It was repacked into a header plus comma-separated rows (lossless, -61%).
- Retrieving through CCR works, but it hands back the whole original: the call that needed one dropped line cost about 72,000 prompt tokens, as much as not compressing.
- Kept log lines stay in file order (correction, 2026-12-08): an earlier note said they came back out of time order. That was our workload: workload.py gave the planted WARN, ERROR and rollout lines timestamps that do not match their position in the file. out/compressed_tools.json shows Headroom kept lines in file order, with three lines of context either side of each anomaly.
- Truncation at the same budget scored 4/14 and 6/14 against 10/14 and 12/14 raw; Headroom scored 9/14 and 12/14.
- Proxy cache mode compresses only the newest tool result, so a pre-built long transcript sent in one request is not compressed at all.
- First `compress()` call took 51 s here (cold start); warm calls took 90 to 160 ms.
