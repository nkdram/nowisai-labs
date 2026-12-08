#!/usr/bin/env bash
# No model: what can code inside the sandbox container do? Same flags as agent.ts.
IMG="${SANDBOX_IMAGE:-alpine:3}"; HERE="$(cd "$(dirname "$0")" && pwd -W 2>/dev/null || pwd)"
run() { MSYS_NO_PATHCONV=1 docker run --rm --network none --read-only --tmpfs /tmp:size=16m --cap-drop ALL \
  --security-opt no-new-privileges --pids-limit 64 --memory 128m --cpus 1 --user 65534:65534 \
  -v "$HERE/data:/data:ro" -v "$HERE/context:/context:ro" "$IMG" sh -c "$1" 2>&1 | head -3; }
echo "-- network:";       run 'wget -q -T 3 -O /dev/null http://example.com; echo "exit=$?"'
echo "-- write /data:";   run 'echo x >> /data/sales.csv; echo "exit=$?"'
echo "-- write /:";       run 'echo x > /etc/pwn; echo "exit=$?"'
echo "-- fork bomb (pids-limit 64):"; run ':(){ :|:& };: ; echo survived'
echo "-- user:";          run 'id -u'
