#!/usr/bin/env bash
# Runs the three scenarios plus four comparison runs (writer v1 x2, v2 x2). Assumes: .env sourced, Langfuse keys exported,
# OPENROUTER_API_KEY in the environment, prompts v1 seeded and `seed-prompts.ts --v2-only` already run.
set -u
cd "$(dirname "$0")/.."
mkdir -p out
run() { node src/run.ts "$@" | tail -n 1 | tee -a out/runs.jsonl; }
run --scenario a --session lab-session-01 --label "A clean"
run --scenario b --session lab-session-01 --label "B tool failure and retry"
run --scenario c --session lab-session-01 --prompt-version 2 --label "C reviewer loop"
for i in 1 2; do
  run --scenario a --session lab-session-02 --prompt-version 1 --label "cmp writer v1 #$i"
  run --scenario a --session lab-session-02 --prompt-version 2 --label "cmp writer v2 #$i"
done
