# Runs INSIDE the kind node (one docker exec, because each docker call from the WSL distro cost 30-60 s here).
export KUBECONFIG=/etc/kubernetes/admin.conf; AS=v1.0.2
s=$(date +%s)
curl -fsSL https://github.com/kubernetes-sigs/agent-sandbox/releases/download/$AS/sandbox-with-extensions.yaml -o /tmp/as.yaml && echo "manifest bytes: $(wc -c < /tmp/as.yaml)"
kubectl apply -f /tmp/as.yaml 2>&1 | tail -6
echo "--- CRDs"; kubectl get crd 2>&1 | grep -i x-k8s.io
echo "--- rollout"; kubectl -n agent-sandbox-system rollout status deploy --timeout=240s 2>&1 | tail -3
echo "install+rollout: $(( $(date +%s)-s )) s"
kubectl get pods -A 2>&1 | grep -i sandbox
for c in sandboxes sandboxtemplates sandboxwarmpools sandboxclaims; do echo "--- explain $c"; kubectl explain $c.spec --recursive 2>&1 | head -40; done
