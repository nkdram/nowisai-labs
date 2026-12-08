#!/usr/bin/env bash
# After kind-setup.sh: register runsc and kata in the node's containerd, create RuntimeClasses, time pods, install agent-sandbox.
set -uo pipefail
AS=${AS:-v1.0.2}; N=nia-control-plane
ver=$(docker exec $N containerd --version | awk '{print $3}'); echo "node containerd $ver"
cfg=$(docker exec $N cat /etc/containerd/config.toml | head -3 | tr '\n' ' '); echo "config head: $cfg"
if docker exec $N grep -q "io.containerd.cri.v1.runtime" /etc/containerd/config.toml; then P="io.containerd.cri.v1.runtime"; else P="io.containerd.grpc.v1.cri"; fi
docker exec $N test -d /usr/local/bin/gvisor-bin || docker cp /usr/local/bin/gvisor-bin $N:/usr/local/bin/gvisor-bin
if ! docker exec $N grep -q runtimes.runsc /etc/containerd/config.toml; then docker exec -i $N bash -c "cat >> /etc/containerd/config.toml" <<T

[plugins.'$P'.containerd.runtimes.runsc]
  runtime_type = 'io.containerd.runsc.v1'
T
fi
mkdir -p /root/work/kind && printf '[runsc_config]\n  ignore-cgroups = "true"\n' > /root/work/kind/runsc.toml
docker cp /root/work/kind/runsc.toml $N:/etc/containerd/runsc.toml

docker exec $N systemctl restart containerd; sleep 8
kubectl apply -f - >/dev/null <<Y
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata: { name: gvisor }
handler: runsc
---
apiVersion: node.k8s.io/v1
kind: RuntimeClass
metadata: { name: kata }
handler: kata
Y
podtime() { # name runtimeClass(or "")
  local n=$1 rc=$2 s e phase
  s=$(date +%s%N)
  kubectl apply -f - >/dev/null <<Y
apiVersion: v1
kind: Pod
metadata: { name: $n }
spec:
  restartPolicy: Never
  ${rc:+runtimeClassName: $rc}
  containers: [ { name: c, image: alpine:3, imagePullPolicy: IfNotPresent, command: [sh, -c, "echo hi"] } ]
Y
  for i in $(seq 1 160); do phase=$(kubectl get pod $n -o jsonpath='{.status.phase}' 2>/dev/null); [ "$phase" = Succeeded -o "$phase" = Failed ] && break; sleep 0.25; done
  e=$(date +%s%N); echo "$n ($rc): phase=$phase $(( (e-s)/1000000 )) ms"; kubectl delete pod $n --now >/dev/null 2>&1
}
docker exec $N ctr -n k8s.io images pull docker.io/library/alpine:3 >/dev/null 2>&1 || docker exec $N crictl pull alpine:3 >/dev/null 2>&1
echo "--- pod create -> Succeeded (image cached) ---"
for i in 1 2 3; do podtime p-runc-$i ""; done
for i in 1 2 3; do podtime p-gvisor-$i gvisor; done
echo "--- agent-sandbox $AS ---"
s=$(date +%s); kubectl apply -f https://github.com/kubernetes-sigs/agent-sandbox/releases/download/$AS/sandbox-with-extensions.yaml 2>&1 | tail -3
kubectl get crd 2>/dev/null | grep -i x-k8s.io
kubectl -n agent-sandbox-system rollout status deploy --timeout=180s 2>&1 | tail -2; echo "install+rollout: $(( $(date +%s)-s )) s"
kubectl get pods -A | grep -i sandbox
