#!/usr/bin/env bash
# Host driver: needs Docker. Exports an alpine rootfs and runs inside.sh in a privileged Ubuntu container.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)"
docker pull -q alpine:3 >/dev/null
cid=$(docker create alpine:3); docker export "$cid" > "$HERE/gvisor/rootfs.tar"; docker rm "$cid" >/dev/null
MSYS_NO_PATHCONV=1 docker run --rm --privileged -e N="${N:-20}" -e PLATFORM="${PLATFORM:-systrap}" \
  -v "$HERE/gvisor:/work" ubuntu:24.04 bash /work/inside.sh
rm -f "$HERE/gvisor/rootfs.tar"
