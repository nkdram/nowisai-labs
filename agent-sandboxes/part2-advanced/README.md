# Part 2: Advanced (self-hosted isolation)

## gVisor vs runc (`run.sh`, `gvisor/`)
Needs Docker. `./run.sh` exports an Alpine root filesystem, starts a privileged Ubuntu container, installs `runc` and the current gVisor release (checksum verified), then runs the **same OCI bundle** under both runtimes: start-up, a file-heavy loop, a CPU-bound loop, and what the guest reports as its kernel. `N=10 PLATFORM=systrap ./run.sh` to tune. Output: `gvisor/out.txt`.
It runs gVisor *inside* Docker Desktop's VM (nested), so absolute numbers are inflated; compare the two columns, not the absolutes.

## Kubernetes (`k8s-agent-sandbox/`)
Run in `wsl-kvm/`; see that folder and `../results.md`.

## Needs KVM
Kata, Firecracker, kind and agent-sandbox: see `wsl-kvm/` (needs `/dev/kvm`; here it required `modprobe kvm_intel` inside a WSL2 Ubuntu distro).
