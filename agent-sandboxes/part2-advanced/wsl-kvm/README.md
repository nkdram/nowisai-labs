# Part 2 with KVM (WSL2 Ubuntu 24.04)

Scripts run **inside an Ubuntu-24.04 WSL2 distro** as root, with `/dev/kvm` present. On the test machine `/dev/kvm` only appeared after `modprobe kvm_intel` inside the distro (owner-approved; no Windows, `.wslconfig`, Hyper-V or Docker Desktop settings were changed). The WSL2 kernel is shared with Docker Desktop's VM. Undo: `rmmod kvm_intel kvm` inside the distro.
Run from Windows (Git Bash): `MSYS_NO_PATHCONV=1 wsl -d Ubuntu-24.04 -u root bash /mnt/<drive>/<path>/wsl-kvm/<script>`.
Gotchas: WSL does not forward environment variables unless you wrap them in `bash -c 'VAR=x bash script'`; the distro's Docker engine stops when the last `wsl` session ends, so do multi-step work in one session; every `wsl` call printed "Failed to start the systemd user session", harmlessly.

| Script | What | Output |
|---|---|---|
| `firecracker.sh`, `fc_run.py` | Firecracker v1.18.0 boot and snapshot restore | `firecracker-out.txt` |
| `runtimes.sh` | runc / gVisor / Kata with containerd + nerdctl (gVisor failed silently here; kept as a record) | `rt-run.log` was overwritten by the next script |
| `docker-runtimes.sh` | runc / gVisor / Kata under the distro's Docker engine | `rt-run.log` |
| `kata-variants.sh` | Kata with QEMU, Cloud Hypervisor, Dragonball; env `VARIANTS`, `RECONNECT_MS` (pass with `bash -c`) | `kata-run*.log` |
| `kind-setup.sh` | kind v0.33.0 cluster `nia`, runsc mounted; `KIND_KATA=1` also mounts Kata and `/dev/kvm` (that variant failed, not diagnosed) | `kind-setup.log` |
| `kind-test.sh`, `kind-pods.sh` | registers runsc in the node, RuntimeClasses, pod timing (host-side kubectl was too slow to time) | `kind-test*.log`, `kind-pods*.log` |
| `agent-sandbox.sh` + `agent-sandbox-inner.sh`, `as-explain.sh`, `as-run.sh` | install agent-sandbox v1.0.2, read the CRD fields, time Sandbox / WarmPool / Claim for runc and gVisor, all through one `docker exec` | `agent-sandbox-install.log`, `as-explain.log`, `as-run.log` |

Numbers and caveats: `../../results.md`. Downloads are official GitHub release binaries and Firecracker's public CI artifacts; nothing needs credentials.
