# Part 3: Niche

- `wasm/`: `npm install && node index.mjs`. Agent-written JavaScript in QuickJS compiled to WebAssembly, with a host-enforced CPU deadline and memory cap.
- `bwrap-nsjail/`: `./run.sh` (needs Docker). Installs bubblewrap, builds nsjail from source in a privileged Ubuntu container, then checks start-up cost, host file visibility, network and memory caps.
- `agent-layer/`: `npm install && node agent.ts`. Vercel AI SDK `ToolLoopAgent` through OpenRouter with `read_skill` and `sandbox_exec` tools; the second runs `docker run` with no network, read-only root, dropped capabilities, pid and memory caps, and `/data` and `/context` mounted read-only. `./escape-tests.sh` runs the same container flags with no model. Needs your own `OPENROUTER_API_KEY` (env) or `NIA_KEYFILE` pointing at a dotenv file.
