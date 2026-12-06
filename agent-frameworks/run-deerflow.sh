#!/usr/bin/env bash
# DeerFlow 2.x harness (embedded client, no Gateway/nginx/Docker) on the shared task.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
MODEL="${MODEL:-deepseek/deepseek-v4-flash}"
RUN="$HERE/runs/deerflow"; rm -rf "$RUN/work"; mkdir -p "$RUN/work" "$RUN/home"
cp "$HERE/task/sample.txt" "$RUN/work/"
PY="$HERE/tools/deerflow/.venv/Scripts/python.exe"
"$PY" "$HERE/tools/deerflow/make-config.py" "$HERE/vendor/deer-flow/config.example.yaml" "$RUN/config.yaml" "$RUN/work" "$MODEL"
export DEER_FLOW_CONFIG_PATH="$RUN/config.yaml" PYTHONIOENCODING=utf-8
PROMPT="The task folder is /mnt/work (sample.txt is there). $(cat "$HERE/task/TASK.oneline.txt")"
node "$HERE/lib/with-key.mjs" --cwd "$RUN" --log "$RUN/${1:-print}.log" -- \
  "$HERE/tools/deerflow/.venv/Scripts/deerflow.exe" --recursion-limit "${RECURSION:-100}" --${1:-print} "$PROMPT"
echo "--- result.md"; cat "$RUN/work/result.md" 2>/dev/null || echo "(missing)"; ls "$RUN/work"
