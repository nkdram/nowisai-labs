#!/usr/bin/env bash
# OpenHands SDK (no Docker: LocalWorkspace on the host) on the shared task.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
export LLM_MODEL="${MODEL:-openrouter/deepseek/deepseek-v4-flash}" OPENHANDS_SUPPRESS_BANNER=1 PYTHONIOENCODING=utf-8 PYTHONUNBUFFERED=1
[ -n "${PY_DIR:-}" ] && export PATH="$PY_DIR:$PATH"   # optional: put a real python.exe ahead of the WindowsApps alias
RUN="$HERE/runs/openhands"; rm -rf "$RUN"; mkdir -p "$RUN/work"
cp "$HERE/task/sample.txt" "$RUN/work/"
node "$HERE/lib/with-key.mjs" --cwd "$RUN/work" --log "$RUN/run.log" -- \
  "$HERE/tools/openhands/.venv/Scripts/python.exe" "$HERE/tools/openhands/run_task.py" "$RUN/work" "$HERE/task/TASK.md"
echo "--- result.md"; cat "$RUN/work/result.md" 2>/dev/null || echo "(missing)"
