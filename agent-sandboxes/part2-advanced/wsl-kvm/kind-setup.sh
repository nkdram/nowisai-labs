#!/usr/bin/env bash
# kind cluster (Docker engine inside WSL2 Ubuntu) with RuntimeClasses for gVisor (runsc) and Kata, then kubernetes-sigs/agent-sandbox.
# Needs /dev/kvm for the Kata class. Stages print timings. Versions pinned below.
set -uo pipefail
KIND=v0.33.0; AS=v1.0.2; W=/root/work/kind; mkdir -p $W; cd $W
service docker start >/dev/null 2>&1; for i in $(seq 1 30); do docker info >/dev/null 2>&1 && break; sleep 1; done
[ -x /usr/local/bin/kind ] || { curl -fsSL -o /usr/local/bin/kind https://github.com/kubernetes-sigs/kind/releases/download/$KIND/kind-linux-amd64 && chmod +x /usr/local/bin/kind; }
if [ ! -x /usr/local/bin/kubectl ]; then v=$(curl -fsSL https://dl.k8s.io/release/stable.txt); curl -fsSL -o /usr/local/bin/kubectl https://dl.k8s.io/release/$v/bin/linux/amd64/kubectl && chmod +x /usr/local/bin/kubectl; fi
cp -f /opt/kata/share/defaults/kata-containers/runtime-rs/${KATA_CFG:-configuration-qemu-runtime-rs.toml} $W/kata-config.toml
cat > kind.yaml <<Y
kind: Cluster
apiVersion: kind.x-k8s.io/v1alpha4
nodes:
- role: control-plane
  extraMounts:
  - { hostPath: /usr/local/bin/runsc, containerPath: /usr/local/bin/runsc }
  - { hostPath: /usr/local/bin/containerd-shim-runsc-v1, containerPath: /usr/local/bin/containerd-shim-runsc-v1 }
Y
if [ -n "${KIND_KATA:-}" ]; then cat >> kind.yaml <<Y
  - { hostPath: /opt/kata, containerPath: /opt/kata }
  - { hostPath: $W/kata-config.toml, containerPath: /etc/kata-containers/configuration.toml }
  - { hostPath: /dev/kvm, containerPath: /dev/kvm }
Y
fi
s=$(date +%s); kind delete cluster --name nia >/dev/null 2>&1
kind create cluster --name nia --config kind.yaml --wait 180s --retain >$W/kind-create.log 2>&1; echo "kind exit=$?"; grep -E "ERROR|error|Error" $W/kind-create.log | head -8 | cut -c1-300; echo "kind create: $(( $(date +%s)-s )) s"
kubectl version -o json 2>/dev/null | grep -m2 gitVersion
docker exec nia-control-plane containerd --version
