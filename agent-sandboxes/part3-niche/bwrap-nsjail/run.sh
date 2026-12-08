#!/usr/bin/env bash
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)"
docker build -q -t nia-sandbox-tools "$HERE" >/dev/null
MSYS_NO_PATHCONV=1 docker run --rm --privileged -e N="${N:-20}" -v "$HERE:/work" nia-sandbox-tools bash /work/inside.sh
