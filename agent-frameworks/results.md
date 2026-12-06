# Results (2026-12-05/06)

## Method
- Task: `task/TASK.md` on `task/sample.txt`. Expected output in `task/expected.txt` (`the 18 / agent 6 / task 5 / model 4 / tool 3`).
- Model: `deepseek/deepseek-v4-flash` via OpenRouter for every run. List price read from the OpenRouter models API on 2026-12-05: $0.09 / M input, $0.18 / M output.
- Machine: Windows 11 laptop, Node 24.13, uv 0.11, Python 3.12 venvs. No Docker. Real-time antivirus scanning kept the CPU near 100% all night, so wall times include heavy cold-start overhead (the OpenHands SDK import alone took 246 s once). Compare steps and tokens, not seconds.
- Each tool ran in its no-container mode: DeerFlow embedded harness (`deerflow --json`) with `LocalSandboxProvider` and `/mnt/work` mounted to the task folder; OpenCode `opencode run --standalone --auto --format json`; OpenHands SDK `Conversation` with a local workspace and the default terminal, file editor and task tracker tools.
- One or two runs per tool. These are anecdotes with numbers, not benchmarks.

## Numbers

| Run | Outcome | Model calls | Tool calls | Input tokens | Output tokens | Cost (USD) | Agent time | Wall time |
|---|---|---|---|---|---|---|---|---|
| OpenCode 2.4.5 | Correct, script executed | 6 steps | 5 (shell, write, write, shell, write) | 5,946 fresh + 26,624 cached | 716 (+141 reasoning) | 0.000505 (from event log) | 49.4 s | 156.8 s |
| DeerFlow run 1 (recursion 100) | Failed: GraphRecursionError after 7 model calls; script written, never run | 7 | 7 (ls, read×3, write×3; 1 write blocked by read-before-write) | 57,982 | 6,294 | ~0.0064 (list price) | n/a | 661.7 s |
| DeerFlow run 2 (recursion 300) | Correct `result.md`, but counted by the model; script never run; result saved to `/mnt/user-data/outputs`, not the task folder | 6 | 6 (read×2, write×3, present_files) | 48,709 | 7,891 | ~0.0058 (list price) | n/a | 183.2 s |
| OpenHands run 1 | Wrong: `the 17` (hand count); terminal never returned output | 35 | 35 actions incl. finish | 423,303 (409,344 cached) | 10,038 | 0.02237 (LiteLLM metrics) | 549.5 s | 730.4 s |
| OpenHands run 2 (real python.exe first on PATH) | Correct `result.md` by hand count; still no terminal output; killed by my 20-min timeout | ~50 | 50 actions (40 terminal, 10 file editor) | ~656,000 (95.9% cached) | ~9,630 | ~0.0155 at kill time (console total) | ~960 s | 1,198.9 s |

Total model spend for the spike: about $0.051.

## Install

| Tool | Command | Time here | Notes |
|---|---|---|---|
| OpenCode | `npm install @opencode/cli@2.4.5` | a few minutes (not timed precisely) | postinstall picked the native `opencode.exe`; `opencode --version` → v2.4.5 |
| DeerFlow | `uv pip install "deerflow-harness[tui]"` from source | 21 min 51 s | Import failed: `mcp` 2.3.0 renamed `McpError`. |
| DeerFlow (fixed) | `uv export --locked --package deerflow-harness --extra tui` then `uv pip install -r` | 12 min 57 s | 207 pinned packages, `mcp` 1.30.0, langgraph 1.2.14, langchain 1.3.14 |
| OpenHands SDK | `uv pip install openhands-sdk==1.66.0 openhands-tools==1.66.0` | a few minutes | |
| Agent Canvas | `npm install @openhands/agent-canvas@1.49.0` | fails | 1.49.0 is on `main` but npm has 1.48.0 (checked 2026-12-06) |
| Agent Canvas | `npm install @openhands/agent-canvas@1.48.0` | stopped after ~35 min | still installing under antivirus load; not retried |

## What could not be run
- DeerFlow web UI (`make dev`): needs nginx and the pnpm frontend; skipped tonight. The embedded harness is the same agent code.
- DeerFlow with bash: needs the AIO container sandbox (Docker) or a cloud sandbox provider.
- OpenHands DockerWorkspace and per-conversation containers: need Docker.
- OpenHands terminal on native Windows: failed in both runs on this machine (see above); traced in `openhands-tools/.../terminal/factory.py` and `windows_terminal.py`.
- Agent Canvas UI: not driven tonight; architecture traced from `bin/agent-canvas.mjs`, `scripts/dev-safe.mjs`, `config/defaults.json` and the docs.

## Notable behaviors
- OpenCode rewrote the input `sample.txt` (same text, trailing newline dropped) before writing the script. `--auto` allowed it.
- DeerFlow's final message in run 2 says "The output is:" without saying the script was never executed.
- OpenHands run 1's finish message did disclose it: the script could not be run, so the counts were computed manually (and `the` was off by one).
- OpenHands labelled every action `security_risk=UNKNOWN` with this model, so `ConfirmRisky` (which confirms UNKNOWN by default) would have paused on every action. I ran with the default (no confirmation) policy.
