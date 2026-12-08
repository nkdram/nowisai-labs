#!/usr/bin/env bash
# One WSL session: start docker, restart the kind node if needed, wait for the API, run the inner script in the node.
service docker start >/dev/null 2>&1; for i in $(seq 1 60); do docker info >/dev/null 2>&1 && break; sleep 1; done
docker start nia-control-plane >/dev/null 2>&1
for i in $(seq 1 120); do docker exec nia-control-plane kubectl --kubeconfig /etc/kubernetes/admin.conf get nodes 2>/dev/null | grep -q " Ready" && break; sleep 3; done
echo "api ready after loop i=$i"
docker exec nia-control-plane crictl images 2>/dev/null | grep -c alpine
docker exec -i nia-control-plane bash -s < "$(dirname "$0")/${1:-agent-sandbox-inner.sh}"
