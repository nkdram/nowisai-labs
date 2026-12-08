export KUBECONFIG=/etc/kubernetes/admin.conf
for r in sandboxtemplates sandboxwarmpools sandboxclaims; do echo "=== $r.spec (top level)"; kubectl explain $r.spec 2>&1 | sed -n '/FIELDS:/,$p' | head -30; echo "=== $r.status"; kubectl explain $r.status 2>&1 | sed -n '/FIELDS:/,$p' | head -14; done
echo "=== sandboxtemplates.spec.podTemplate top"; kubectl explain sandboxtemplates.spec.podTemplate 2>&1 | sed -n '/FIELDS:/,$p' | head -8
echo "=== sandboxes.status"; kubectl explain sandboxes.status 2>&1 | sed -n '/FIELDS:/,$p' | head -20
