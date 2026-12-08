# kubernetes-sigs/agent-sandbox

**Run for real on 2026-12-08** with kind inside a WSL2 Ubuntu distro: see `../wsl-kvm/` (`agent-sandbox.sh`, `as-run.sh`) and `../../results.md` section 0b.

The two YAML files here are the earlier sketches, written before the run. They use the Sandbox shape from the README (`agents.x-k8s.io/v1beta1`); the real template, warm pool and claim schemas are in `../wsl-kvm/as-explain.log` and used in `../wsl-kvm/as-run.sh`. minikube 1.39.0 on the Windows host refused the docker driver (`DRV_UNSUPPORTED_OS`), which is why kind in WSL was used.
