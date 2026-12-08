# agent-sandboxes

Spikes behind the three-part NowIsAI series on running AI agents in sandboxes: **Connected** (hosted APIs), **Advanced** (self-hosted isolation), **Niche** (small boundaries and the agent layer).

| Folder | What | Ran here? |
|---|---|---|
| `part1-connected/` | Vercel Sandbox, E2B, Deno, Daytona, Modal lifecycle code | **Not run: needs an account** |
| `part2-advanced/` | runc vs gVisor timings; Firecracker boot and snapshot; Kata; kind + agent-sandbox | Yes (Docker Desktop and a WSL2 Ubuntu distro); see `results.md` |
| `part3-niche/wasm` | untrusted JS in QuickJS-in-WebAssembly | Yes |
| `part3-niche/bwrap-nsjail` | bubblewrap and nsjail in a Linux container | Yes |
| `part3-niche/agent-layer` | AI SDK agent whose tool is a locked-down container; context and skills mounted read-only | Yes (one real model call) |

Needed KVM: Kata, Firecracker, kind and agent-sandbox ran in a WSL2 Ubuntu distro after an owner-approved `modprobe kvm_intel` (see `part2-advanced/wsl-kvm/`). microsandbox was not run.

Requirements: Docker, Node 24 for the Node spikes. The agent spike needs your own `OPENROUTER_API_KEY` in the environment (or a dotenv file named by `NIA_KEYFILE`). Nothing secret is stored in this repo.
Numbers, method and caveats: [`results.md`](results.md).
