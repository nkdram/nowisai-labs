#!/usr/bin/env bash
# Runs INSIDE a privileged Ubuntu container: process-level sandboxes (bubblewrap, nsjail) vs a plain process.
set -uo pipefail
N="${N:-20}"
export DEBIAN_FRONTEND=noninteractive
bwrap --version; (nsjail --help 2>&1 | head -1) || true
echo "SECRET_HOST_FILE" > /root/host-secret.txt

t() { local name=$1; shift; local s e tot=0
  for i in $(seq 1 "$N"); do s=$(date +%s%N); "$@" >/dev/null 2>&1 || true; e=$(date +%s%N); tot=$((tot+(e-s))); done
  echo "$name mean_ms=$(( tot/N/1000000 )).$(( (tot/N/10000) % 100 ))"; }

BW="bwrap --ro-bind /usr /usr --symlink usr/bin /bin --symlink usr/lib /lib --symlink usr/lib64 /lib64 --proc /proc --dev /dev --tmpfs /tmp --unshare-all --die-with-parent"
NJ="nsjail -Mo -Q --user 99999 --group 99999 -R /usr -R /lib -R /lib64 -R /bin -T /tmp --disable_clone_newcgroup --time_limit 10 --"

echo "== start-up cost of 'true' (N=$N) =="
t plain-process  /bin/true
t bubblewrap     $BW /bin/true
t nsjail         $NJ /bin/true

echo "== can the sandbox read a host secret? =="
echo -n "plain:      "; cat /root/host-secret.txt
echo -n "bubblewrap: "; $BW cat /root/host-secret.txt 2>&1 | head -1
echo -n "nsjail:     "; $NJ /bin/cat /root/host-secret.txt 2>&1 | head -1

echo "== can the sandbox reach the network? (curl to 1.1.1.1, 3s) =="
echo -n "plain:      "; curl -s -m 3 -o /dev/null -w '%{http_code}\n' http://1.1.1.1 || echo fail
echo -n "bubblewrap: "; $BW curl -s -m 3 -o /dev/null -w '%{http_code}\n' http://1.1.1.1 2>&1 | head -1 || true
echo -n "nsjail:     "; $NJ /usr/bin/curl -s -m 3 -o /dev/null -w '%{http_code}\n' http://1.1.1.1 2>&1 | head -1 || true

echo "== memory limit: allocate 400 MB under a 100 MB cap (nsjail rlimit_as) =="
nsjail -Mo -Q --user 99999 --group 99999 -R /usr -R /lib -R /lib64 -R /bin --rlimit_as 100 --disable_clone_newcgroup -- /usr/bin/python3 -c 'x=bytearray(400*1024*1024); print("allocated")' 2>&1 | tail -2; echo "exit=$?"
echo "== can the sandbox see other processes? (ps count) =="
echo "pid 1 as seen by plain: $(cat /proc/1/comm); by bwrap (--unshare-all): $($BW cat /proc/1/comm)"; echo "processes visible: plain $(ls /proc | grep -c "^[0-9]"), bwrap $($BW sh -c "ls /proc | grep -c "^[0-9]"")"
