#!/usr/bin/env bash
# usage: OPENROUTER_API_KEY=... ./run_model.sh <model> <tag>   (runs 2 repetitions as 2 separate passes)
set -e
export HEADROOM_TELEMETRY=off HEADROOM_BEACON=off DO_NOT_TRACK=1 PYTHONIOENCODING=utf-8
for i in 1 2; do python run.py --reps 1 --model "$1" --tag "_$2_run$i" | grep -E "^(base|hr|hr_ccr) "; done
