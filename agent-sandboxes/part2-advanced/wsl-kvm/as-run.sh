# Inside the kind node. Timings use date +%s%N; polling every 100 ms; all in one shell to avoid per-call docker latency.
export KUBECONFIG=/etc/kubernetes/admin.conf
now() { date +%s%N; }
ready() { kubectl get "$1" "$2" -o jsonpath='{.status.conditions[?(@.type=="Ready")].status}' 2>/dev/null; }
wait_ready() { local kind=$1 name=$2 s e; s=$(now); for i in $(seq 1 1200); do [ "$(ready $kind $name)" = True ] && break; sleep 0.1; done; e=$(now); echo "$kind/$name ready=$(ready $kind $name) in $(( (e-s)/1000000 )) ms"; }
tmpl() { cat <<Y
apiVersion: extensions.agents.x-k8s.io/v1beta1
kind: SandboxTemplate
metadata: { name: $1 }
spec:
  podTemplate:
    spec:
$( [ -n "$2" ] && echo "      runtimeClassName: $2" )
      containers:
      - { name: agent, image: alpine:3, imagePullPolicy: IfNotPresent, command: [sleep, infinity] }
Y
}
echo "--- direct Sandbox objects (create -> Ready) ---"
for rc in "" gvisor; do for i in 1 2 3; do
  n=direct-${rc:-runc}-$i; s=$(now)
  kubectl apply -f - >/dev/null <<Y
apiVersion: agents.x-k8s.io/v1beta1
kind: Sandbox
metadata: { name: $n }
spec:
  podTemplate:
    spec:
$( [ -n "$rc" ] && echo "      runtimeClassName: $rc" )
      containers:
      - { name: agent, image: alpine:3, imagePullPolicy: IfNotPresent, command: [sleep, infinity] }
Y
  wait_ready sandbox $n; kubectl delete sandbox $n --wait=true --timeout=60s >/dev/null 2>&1
done; done
echo "--- warm pool: 2 pre-created sandboxes, then claim ---"
for rc in "" gvisor; do
  t=tpl-${rc:-runc}; w=pool-${rc:-runc}
  tmpl $t "$rc" | kubectl apply -f - >/dev/null
  s=$(now)
  kubectl apply -f - >/dev/null <<Y
apiVersion: extensions.agents.x-k8s.io/v1beta1
kind: SandboxWarmPool
metadata: { name: $w }
spec:
  replicas: 2
  sandboxTemplateRef: { name: $t }
Y
  for i in $(seq 1 1200); do r=$(kubectl get sandboxwarmpool $w -o jsonpath='{.status.readyReplicas}' 2>/dev/null); [ "${r:-0}" -ge 2 ] && break; sleep 0.1; done
  e=$(now); echo "warmpool/$w 2 replicas ready in $(( (e-s)/1000000 )) ms (readyReplicas=${r:-0})"
  for i in 1 2; do
    c=claim-${rc:-runc}-$i; s=$(now)
    kubectl apply -f - >/dev/null <<Y
apiVersion: extensions.agents.x-k8s.io/v1beta1
kind: SandboxClaim
metadata: { name: $c }
spec:
  warmPoolRef: { name: $w }
Y
    wait_ready sandboxclaim $c
    echo "  claim status.sandbox: $(kubectl get sandboxclaim $c -o jsonpath='{.status.sandbox}' 2>/dev/null)"
  done
  kubectl get sandboxclaim,sandbox 2>&1 | head -12
  kubectl delete sandboxclaim --all >/dev/null 2>&1; kubectl delete sandboxwarmpool $w >/dev/null 2>&1
done
echo done-as-run
