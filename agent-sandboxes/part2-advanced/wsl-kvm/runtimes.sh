#!/usr/bin/env bash
# runc vs gVisor (runsc) vs Kata Containers under containerd + nerdctl, same workloads. Run as root in WSL2 Ubuntu with /dev/kvm.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; W=/root/work/rt; mkdir -p $W; cd $W
[ -c /dev/kvm ] || { echo "no /dev/kvm"; exit 1; }
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq >/dev/null; apt-get install -y -qq curl zstd xz-utils iptables >/dev/null
NERD=2.4.3; KATA=4.4.0
[ -x /usr/local/bin/nerdctl ] || { curl -fsSL -o nerdctl-full.tgz https://github.com/containerd/nerdctl/releases/download/v$NERD/nerdctl-full-$NERD-linux-amd64.tar.gz && tar -xzf nerdctl-full.tgz -C /usr/local; }
if [ ! -x /opt/kata/bin/containerd-shim-kata-v2 ]; then
  curl -fsSL -o kata.tzst https://github.com/kata-containers/kata-containers/releases/download/$KATA/kata-static-$KATA-amd64.tar.zst
  tar --zstd -xf kata.tzst -C /   # unpacks into /opt/kata
fi
ln -sf /opt/kata/bin/containerd-shim-kata-v2 /usr/local/bin/containerd-shim-kata-v2
if [ ! -x /usr/local/bin/runsc ]; then
  U=https://storage.googleapis.com/gvisor/releases/release/latest/x86_64
  curl -fsSL -O $U/gvisor.tar.zstd -O $U/gvisor.tar.zstd.sha512 && sha512sum -c gvisor.tar.zstd.sha512 && tar --zstd -xf gvisor.tar.zstd -C /usr/local/bin
fi
pgrep containerd >/dev/null || { (containerd >/root/work/containerd.log 2>&1 &); sleep 4; }
nerdctl pull -q docker.io/library/alpine:3 >/dev/null
echo "nerdctl $(nerdctl --version | head -1); kata $KATA; runsc $(runsc --version | head -1); kernel $(uname -r)"
echo "kata hypervisor config: $(grep -m1 -E '^path *=' /opt/kata/share/defaults/kata-containers/configuration.toml 2>/dev/null)"

N="${N:-8}"
declare -A RT=( [runc]="io.containerd.runc.v2" [gvisor]="io.containerd.runsc.v1" [kata]="io.containerd.kata.v2" )
t() { local s e rc; s=$(date +%s%N); if "$@" >/root/work/last.out 2>&1; then rc=0; else rc=$?; fi; e=$(date +%s%N); echo $(( (e-s)/1000000 )) $rc; }
bench() { # name, runtime, shell-command, reps
  local name=$1 rt=$2 cmd=$3 reps=$4 ms=() fails=0
  for i in $(seq 1 "$reps"); do read -r m rc < <(t nerdctl run --rm --net none --runtime "$rt" alpine:3 sh -c "$cmd"); [ "$rc" = 0 ] && ms+=("$m") || fails=$((fails+1)); done
  if [ ${#ms[@]} -eq 0 ]; then echo "$name: all $reps runs failed: $(tail -c 300 /root/work/last.out | tr "
" " ")"; return; fi
  sorted=($(printf '%s\n' "${ms[@]}" | sort -n)); echo "$name: median_ms=${sorted[$(( ${#sorted[@]} / 2 ))]} min=${sorted[0]} max=${sorted[-1]} ok=${#ms[@]} failed=$fails"
}
for r in runc gvisor kata; do
  echo "--- $r (${RT[$r]}) ---"
  bench "echo hi (create->run->delete, N=$N)" "${RT[$r]}" "echo hi" "$N"
  bench "20000 file creates (N=3)" "${RT[$r]}" 'i=0; while [ $i -lt 20000 ]; do : > /tmp/f$((i%50)); i=$((i+1)); done' 3
  bench "300000-iteration CPU loop (N=3)" "${RT[$r]}" 'i=0; while [ $i -lt 300000 ]; do i=$((i+1)); done' 3
  echo -n "guest kernel: "; nerdctl run --rm --net none --runtime "${RT[$r]}" alpine:3 uname -r 2>&1 | tail -1
done
