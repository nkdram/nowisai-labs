#!/usr/bin/env bash
# Run one small coding task in the sample repo with OpenCode, traced into the local Langfuse.
# Needs in the environment: OPENROUTER_API_KEY, LANGFUSE_PUBLIC_KEY, LANGFUSE_SECRET_KEY, LANGFUSE_BASE_URL.
# OC_PLUGIN=official (default) or pdbr (community; fails to load on OpenCode 2.4.5, see the article).
# LANGFUSE_TRACE_ID, when set by a parent run, is written into a tag so the two traces can be found from each other.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
sed "s/__PARENT__/${LANGFUSE_TRACE_ID:-none}/" "$HERE/opencode.${OC_PLUGIN:-official}.json" > "$HERE/sample-repo/opencode.json"
export LANGFUSE_BASEURL="${LANGFUSE_BASEURL:-${LANGFUSE_BASE_URL:-}}"   # the community plugin reads this spelling
cd "$HERE/sample-repo"
"$HERE/node_modules/.bin/opencode" run --format json -m "${OC_MODEL:-openrouter/openai/gpt-4.1-mini}" \
  "${1:-Add a function whisper(s) to src/text.js that lower-cases a string, and add a test for it in test/text.test.js. Run npm test.}"
