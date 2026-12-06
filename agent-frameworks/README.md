# DeerFlow, OpenCode and OpenHands on one small task

Spike behind the NowIsAI post "agent-frameworks-explained". Goal: install each tool without Docker on a Windows laptop, give all three the same small coding task with the same cheap OpenRouter model, and read the source to explain how each one works.

## The shared task

`task/TASK.md`: write `top_words.py` that prints the 5 most common words in `task/sample.txt`, run it, and save the output to `result.md`. The expected answer is in `task/expected.txt` (the sample was tuned so there are no ties).

Model for all runs: `deepseek/deepseek-v4-flash` on OpenRouter (list price at the time: $0.09 per million input tokens, $0.18 per million output tokens).

## Versions (cloned 2026-12-05)

| Tool | Source | Commit | Version |
|---|---|---|---|
| DeerFlow | bytedance/deer-flow | 09ab6527 | harness 2.3.0-dev |
| OpenCode | sst/opencode (anomalyco/opencode) | 7a7e07d1 | @opencode/cli 2.4.5 |
| OpenHands Agent Canvas | OpenHands/OpenHands | 4788dd6f | 1.49.0 |
| OpenHands SDK | OpenHands/software-agent-sdk | 5e7f386c | 1.66.0 |

## How to run

Needs Node 24+, uv, Git Bash on Windows (or any POSIX shell), and an OpenRouter key.

```bash
# the key: export OPENROUTER_API_KEY, or point NIA_KEYFILE at a .env file that contains it
git clone --depth 1 https://github.com/bytedance/deer-flow vendor/deer-flow   # only needed for DeerFlow's config template

# OpenCode (npm)
(cd tools/opencode && npm install @opencode/cli@2.4.5)
./run-opencode.sh json

# DeerFlow (uv, no Docker, no nginx: the embedded harness CLI)
uv venv --python 3.12 tools/deerflow/.venv
uv pip install --python tools/deerflow/.venv/Scripts/python.exe -r tools/deerflow/requirements.lock.txt "vendor/deer-flow/backend/packages/harness[tui]"
RECURSION=300 ./run-deerflow.sh json

# OpenHands (SDK with LocalWorkspace, no Docker)
uv venv --python 3.12 tools/openhands/.venv
uv pip install --python tools/openhands/.venv/Scripts/python.exe openhands-sdk==1.66.0 openhands-tools==1.66.0
./run-openhands.sh
```

`lib/with-key.mjs` reads the key at runtime, puts it in the child's environment, scrubs it from the output and times the run. Logs land in `runs/` (work folders are git-ignored).

Summaries: `node lib/summarize-opencode.mjs runs/opencode-json.out`, `python lib/summarize-deerflow.py runs/deerflow-json-run1.out`. OpenHands prints a `SUMMARY` line itself.

Screenshots need Playwright with Chrome (`npm i playwright`, or set `PW_PATH` to an installed copy): `node lib/shoot.mjs term <log> <png> "<title>"` renders a real run log as a terminal frame; `lib/shoot-opencode-web.mjs` signs in to a local `opencode serve` with a throwaway password and captures the session.

## Results

See `results.md`.

## What surprised me

- DeerFlow's default local sandbox has host bash switched off on purpose. The agent could write the script but not run it, and spent its whole step budget trying.
- An unpinned `pip install` of the DeerFlow harness pulled `mcp` 2.x and failed at import (`McpError` was renamed). Installing from the repo's `uv.lock` fixed it.
- The main OpenHands repo is now "Agent Canvas", a control center. The agent loop lives in the separate software-agent-sdk.
- On Windows, the OpenHands terminal tool uses PowerShell, and its availability probe has a 5-second timeout. On a laptop busy with antivirus scanning, the first run failed with "PowerShell is not available".
- OpenCode's JSON event stream carries the cost of every step, so the log is the bill.

## License

MIT (see the repository root).
