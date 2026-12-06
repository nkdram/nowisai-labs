#!/usr/bin/env bash
# OpenCode 2.4.5 on the shared task, headless, OpenRouter model, isolated HOME and workdir.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
MODEL="${MODEL:-openrouter/deepseek/deepseek-v4-flash}"
RUN="$HERE/runs/opencode"; rm -rf "$RUN/work"; mkdir -p "$RUN/work" "$RUN/home"
cp "$HERE/task/sample.txt" "$RUN/work/"
cat > "$RUN/work/opencode.json" <<JSON
{ "\$schema": "https://opencode.ai/config.json", "model": "$MODEL", "share": "disabled" }
JSON
export HOME="$RUN/home" USERPROFILE="$RUN/home" XDG_CONFIG_HOME="$RUN/home/.config" XDG_DATA_HOME="$RUN/home/.local/share" XDG_STATE_HOME="$RUN/home/.local/state" XDG_CACHE_HOME="$RUN/home/.cache"
node "$HERE/lib/with-key.mjs" --cwd "$RUN/work" --log "$RUN/${1:-default}.log" -- \
  "$HERE/tools/opencode/node_modules/@opencode/cli/bin/opencode.exe" run --standalone --auto --format "${1:-default}" --title shared-task "$(cat "$HERE/task/TASK.oneline.txt")"
echo "--- result.md"; cat "$RUN/work/result.md" 2>/dev/null || echo "(missing)"
