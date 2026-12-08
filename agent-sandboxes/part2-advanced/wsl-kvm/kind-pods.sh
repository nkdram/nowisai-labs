#!/usr/bin/env bash
# Stage 2 (kind cluster 'nia' already running with runsc registered): time pods per RuntimeClass, then install agent-sandbox.
k() { docker exec -i nia-control-plane kubectl --kubeconfig /etc/kubernetes/admin.conf "$@"; }  # k run inside the node: host-side k was ~60 s per call here
AS=${AS:-v1.0.2}
k delete pod --all --force --grace-period=0 >/dev/null 2>&1
podtime() { local n=$1 rc=$2 s e phase=""
  s=$(date +%s%N)
  k apply -f - >/dev/null <<Y
apiVersion: v1
kind: Pod
metadata: { name: $n }
spec:
  restartPolicy: Never
$( [ -n "$rc" ] && echo "  runtimeClassName: $rc" )
  containers: [ { name: c, image: alpine:3, imagePullPolicy: IfNotPresent, command: [sh, -c, "echo hi"] } ]
Y
  for i in $(seq 1 400); do phase=$(k get pod $n -o jsonpath='{.status.phase}' 2>/dev/null); [ "$phase" = Succeeded ] || [ "$phase" = Failed ] && break; sleep 0.1; done
  e=$(date +%s%N); echo "$n runtimeClass=${rc:-default(runc)}: phase=$phase $(( (e-s)/1000000 )) ms"
  k delete pod $n --wait=true --timeout=60s >/dev/null 2>&1; }
echo "--- pod apply -> Succeeded (alpine cached on node) ---"
podtime warm-up ""
for i in 1 2 3 4 5; do podtime runc-$i ""; done
for i in 1 2 3 4 5; do podtime gvisor-$i gvisor; done
echo "--- agent-sandbox $AS ---"
s=$(date +%s)
curl -fsSL https://github.com/kubernetes-sigs/agent-sandbox/releases/download/$AS/sandbox-with-extensions.yaml | k apply -f - 2>&1 | tail -4
k get crd 2>/dev/null | grep -i x-k8s.io
k -n agent-sandbox-system rollout status deploy --timeout=240s 2>&1 | tail -2
echo "install+rollout: $(( $(date +%s)-s )) s"
k get pods -A 2>/dev/null | grep -i sandbox
