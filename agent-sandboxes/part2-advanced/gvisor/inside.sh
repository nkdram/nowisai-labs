#!/usr/bin/env bash
# Runs INSIDE a privileged Ubuntu container. Compares runc and gVisor (runsc) on the same OCI bundle.
set -euo pipefail
N="${N:-20}"
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq >/dev/null && apt-get install -y -qq curl ca-certificates runc zstd jq >/dev/null
ARCH=$(uname -m)
URL="https://storage.googleapis.com/gvisor/releases/release/latest/${ARCH}"
cd /tmp
curl -fsSL -O "$URL/gvisor.tar.zstd" -O "$URL/gvisor.tar.zstd.sha512"
sha512sum -c gvisor.tar.zstd.sha512
tar --zstd -xf gvisor.tar.zstd -C /usr/local/bin
runsc --version | head -1

# Build a bundle from the alpine rootfs (supplied as a tar at /work/rootfs.tar)
mkdir -p /bundle/rootfs && tar -xf /work/rootfs.tar -C /bundle/rootfs
cd /bundle
runc spec
# plain command, no terminal, no network namespace sharing
jq '.process.terminal=false | .process.args=["/bin/sh","-c","echo hi"] | .root.readonly=false' config.json > c.json && mv c.json config.json

t() { # name, cmd...
  local name=$1; shift; local s e tot=0
  for i in $(seq 1 "$N"); do
    s=$(date +%s%N); "$@" >/dev/null 2>&1 || true; e=$(date +%s%N); tot=$((tot+(e-s)))
  done
  echo "$name mean_ms=$((tot/N/1000000))"
}
RS="runsc --ignore-cgroups --network=none --platform=${PLATFORM:-systrap} --rootless=false"
echo "== cold start: create+run+delete of 'echo hi' (N=$N) =="
t runc  bash -c 'runc run b1'
t runsc bash -c "$RS run b2"

# syscall-heavy and cpu-heavy workloads
for variant in A B; do :; done
jq '.process.args=["/bin/sh","-c","i=0; while [ $i -lt 20000 ]; do : > /tmp/f$((i%50)); i=$((i+1)); done"]' config.json > sys.json
jq '.process.args=["/bin/sh","-c","i=0; while [ $i -lt 300000 ]; do i=$((i+1)); done"]' config.json > cpu.json
cp config.json config.orig
echo "== syscall-heavy (20000 file creates/truncates, N=3) =="
cp sys.json config.json; N=3 t runc bash -c 'runc run b3'; N=3 t runsc bash -c "$RS run b4"
echo "== cpu-bound shell loop (300000 iterations, N=3) =="
cp cpu.json config.json; N=3 t runc bash -c 'runc run b5'; N=3 t runsc bash -c "$RS run b6"
cp config.orig config.json
echo "== what the guest sees =="
jq '.process.args=["/bin/sh","-c","uname -a; head -3 /proc/version; ls /dev | head -5"]' config.json > id.json; cp id.json config.json
echo "-- runc:";  runc run b7
echo "-- runsc:"; $RS run b8
