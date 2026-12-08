#!/usr/bin/env bash
# Kata Containers (runtime-rs, 4.4.0) with three VMMs under the WSL2 Docker engine: QEMU, Cloud Hypervisor, Dragonball.
set -uo pipefail
service docker start >/dev/null 2>&1; for i in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 1; done
D=/opt/kata/share/defaults/kata-containers/runtime-rs
tm() { local s e rc; s=$(date +%s%N); if "$@" >/root/work/last.out 2>&1; then rc=0; else rc=$?; fi; e=$(date +%s%N); echo $(( (e-s)/1000000 )) $rc; }
bench() { local name=$1 cmd=$2 reps=$3 ms=() fails=0 m rc
  for i in $(seq 1 "$reps"); do read -r m rc < <(tm timeout 200 docker run --rm --runtime kata --network none alpine:3 sh -c "$cmd"); [ "$rc" = 0 ] && ms+=("$m") || fails=$((fails+1)); done
  if [ ${#ms[@]} -eq 0 ]; then echo "  $name: all $reps failed: $(grep -o 'failed to connect[^,]*\|Error response[^\]*' /root/work/last.out | head -1 | cut -c1-160)"; return; fi
  s=($(printf '%s\n' "${ms[@]}" | sort -n)); echo "  $name: median_ms=${s[$(( ${#s[@]} / 2 ))]} min=${s[0]} max=${s[-1]} ok=${#ms[@]} failed=$fails"; }
for v in ${VARIANTS:-qemu clh dragonball}; do
  f=$D/configuration-$v-runtime-rs.toml; [ "$v" = dragonball ] && f=$D/configuration-dragonball.toml; [ "$v" = clh ] && f=$D/configuration-clh-runtime-rs.toml
  [ -f "$f" ] || { echo "--- kata/$v: config missing"; continue; }
  cp -f "$f" /etc/kata-containers/configuration.toml; sed -i "s/^reconnect_timeout_ms *=.*/reconnect_timeout_ms = ${RECONNECT_MS:-3000}/" /etc/kata-containers/configuration.toml
  echo "--- kata/$v ($(grep -m1 -E '^path *=' $f)) ---"
  bench "echo hi (N=5)" "echo hi" 5
  bench "20000 file creates (N=2)" 'i=0; while [ $i -lt 20000 ]; do : > /tmp/f$((i%50)); i=$((i+1)); done' 2
  bench "300000-iteration CPU loop (N=2)" 'i=0; while [ $i -lt 300000 ]; do i=$((i+1)); done' 2
done
