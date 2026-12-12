#!/usr/bin/env bash
# Run the suite inside WSL2 as root. usage: NIA_KEYFILE=/mnt/.../.env.local bash runner/wsl.sh --configs open --tasks t3-explain
exec wsl -d Ubuntu-24.04 -u root -- env NIA_KEYFILE="$NIA_KEYFILE" node "$(wslpath -a "$(dirname "$0")")/run-suite.mjs" "$@"
