#!/usr/bin/env bash
# runc vs gVisor vs Kata via the Docker engine installed INSIDE the WSL2 Ubuntu distro (separate from Docker Desktop).
# Needs /dev/kvm. Reuses downloads from runtimes.sh in /root/work/rt (kata at /opt/kata, runsc in /usr/local/bin).
set -uo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
export DEBIAN_FRONTEND=noninteractive
command -v dockerd >/dev/null || { apt-get update -qq >/dev/null; apt-get install -y -qq docker.io >/dev/null; }
ln -sf /opt/kata/runtime-rs/bin/containerd-shim-kata-v2 /usr/local/bin/containerd-shim-kata-v2
mkdir -p /etc/kata-containers; cp -f /opt/kata/share/defaults/kata-containers/runtime-rs/configuration.toml /etc/kata-containers/configuration.toml
cat > /etc/docker/daemon.json <<'J'
{ "runtimes": {
    "runsc": { "path": "/usr/local/bin/runsc", "runtimeArgs": ["--ignore-cgroups", "--platform=systrap"] },
    "kata":  { "runtimeType": "io.containerd.kata.v2" } } }
J
service docker restart >/dev/null 2>&1 || { (dockerd >/root/work/dockerd.log 2>&1 &); }
for i in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 1; done
docker pull -q alpine:3 >/dev/null
echo "docker $(docker version --format '{{.Server.Version}}'); runsc $(runsc --version | head -1); kata $(cat /opt/kata/VERSION 2>/dev/null); kernel $(uname -r)"
echo "kata config: $(grep -m1 -E '^path *=' /etc/kata-containers/configuration.toml)"
N="${N:-8}"
tm() { local s e rc; s=$(date +%s%N); if "$@" >/root/work/last.out 2>&1; then rc=0; else rc=$?; fi; e=$(date +%s%N); echo $(( (e-s)/1000000 )) $rc; }
bench() { local name=$1 rt=$2 cmd=$3 reps=$4 ms=() fails=0 m rc
  for i in $(seq 1 "$reps"); do read -r m rc < <(tm docker run --rm --runtime "$rt" --network none alpine:3 sh -c "$cmd"); [ "$rc" = 0 ] && ms+=("$m") || fails=$((fails+1)); done
  if [ ${#ms[@]} -eq 0 ]; then echo "$name: all $reps failed: $(tail -c 300 /root/work/last.out | tr '\n' ' ')"; return; fi
  s=($(printf '%s\n' "${ms[@]}" | sort -n)); echo "$name: median_ms=${s[$(( ${#s[@]} / 2 ))]} min=${s[0]} max=${s[-1]} ok=${#ms[@]} failed=$fails"; }
for rt in runc runsc kata; do
  echo "--- $rt ---"
  bench "echo hi (create->run->delete, N=$N)" $rt "echo hi" "$N"
  bench "20000 file creates (N=3)" $rt 'i=0; while [ $i -lt 20000 ]; do : > /tmp/f$((i%50)); i=$((i+1)); done' 3
  bench "300000-iteration CPU loop (N=3)" $rt 'i=0; while [ $i -lt 300000 ]; do i=$((i+1)); done' 3
  echo -n "guest kernel: "; docker run --rm --runtime $rt --network none alpine:3 uname -r 2>&1 | tail -1
done
