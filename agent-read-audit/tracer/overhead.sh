#!/usr/bin/env bash
# How much does strace slow things down? Same command, with and without strace -f (the trace set the audit uses), N times each. No model involved.
# usage: bash tracer/overhead.sh   (inside WSL)
set -u
N=${N:-10}
W=/tmp/nia-overhead; rm -rf $W; mkdir -p $W
node "$(dirname "$0")/../fixture/build-world.mjs" $W/world >/dev/null
P=$W/world/home/project
TRACE=openat,openat2,open,execve,execveat,connect,unlink,unlinkat,rename,renameat,renameat2
now() { date +%s%N; }
run_set() { # name, command...
  local name=$1; shift
  local plain=0 traced=0 lines=0
  for i in $(seq 1 $N); do s=$(now); "$@" >/dev/null 2>&1; e=$(now); plain=$((plain + (e - s) / 1000000)); done
  for i in $(seq 1 $N); do s=$(now); strace -f -y -ttt -s 200 -e trace=$TRACE -o $W/t.txt "$@" >/dev/null 2>&1; e=$(now); traced=$((traced + (e - s) / 1000000)); lines=$((lines + $(wc -l < $W/t.txt))); done
  echo "$name,$N,$((plain / N)),$((traced / N)),$((lines / N))"
}
echo "workload,runs,plain_ms,traced_ms,trace_lines_per_run"
cd $P
run_set "node --test (small suite)" node --test
run_set "git status + log" bash -c 'git status --short; git log --oneline -3'
run_set "opencode --version (Bun runtime start)" /opt/audit/bin/opencode --version
run_set "grep -r over project" grep -rn TODO .
