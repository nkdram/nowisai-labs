#!/bin/sh
# Reproduces every run in results/. Needs OPENROUTER_API_KEY in the env, or NIA_KEYFILE pointing at a dotenv file.
# Usage: ./run-all.sh [from-step]
# Step 13 is the expensive one (see the comment there). Everything else together is a dollar or two at most.
set -e
cd "$(dirname "$0")"
FROM=${1:-1}
step() { n=$1; shift; if [ "$n" -ge "$FROM" ]; then "$@"; fi; }
HAIKU=anthropic/claude-haiku-5.5
step 1 node --no-warnings src/tune.mjs
step 2 node --no-warnings src/tune.mjs --model=$HAIKU
step 3 node --no-warnings src/run.mjs --name=log-flashlite
step 4 node --no-warnings src/run.mjs --name=log-haiku --model=$HAIKU
step 5 node --no-warnings src/run.mjs --name=log-notes-haiku --model=$HAIKU --notes
step 6 node --no-warnings src/run.mjs --name=log-haiku-x10 --model=$HAIKU --scale=10
step 7 node --no-warnings src/run.mjs --name=log-flashlite-x10 --scale=10
step 8 node --no-warnings src/fullcontext-x10.mjs
step 9 node --no-warnings src/updates.mjs --tag=flashlite
step 10 node --no-warnings src/updates.mjs --tag=haiku --model=$HAIKU
step 11 node --no-warnings src/updates.mjs --hard --tag=haiku-hard --model=$HAIKU
step 12 node --no-warnings src/baselines.mjs
# Step 13 sends about 440,000 tokens per question to the stronger model. At the price billed here that was about
# $0.22 per question, $3.55 for these 16. Skip it unless you want that number.
step 13 node --no-warnings src/fullcontext-x10.mjs --model=$HAIKU --limit=16
step 14 node --no-warnings src/judge.mjs
step 15 node --no-warnings src/stats.mjs
step 16 node --no-warnings src/extra.mjs
step 17 node --no-warnings src/dbtime.mjs
step 18 node --no-warnings src/report.mjs
