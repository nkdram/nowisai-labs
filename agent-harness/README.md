# agent-harness

The same two-tool agent task built in five harnesses plus a hand-written baseline, all through OpenRouter, measured at a local metering proxy so every harness is judged on what it actually sends.

Built for the NowIsAI post "agent-harness".

## The task

Two tools, one checkable answer:

- `get_order(order_id)` returns a total and a currency (A-1001 = 120.50 EUR, A-1002 = 89.99 GBP).
- `convert_currency(amount, from, to)` uses fixed rates (EUR 1.08, GBP 1.27 to USD).
- Prompt: "What is the combined total of orders A-1001 and A-1002 in USD? … reply with just the USD amount." Correct answer: **244.43**.

## Harnesses

| Folder file | Harness | Version (npm, date) |
|---|---|---|
| `src/h-raw.ts` | Hand-written loop, no harness (baseline) | n/a |
| `src/h-aisdk.ts` | Vercel AI SDK `ToolLoopAgent` + `@openrouter/ai-sdk-provider` | ai 7.1.1 (2026-12-04), provider 3.1.0 |
| `src/h-openai-agents.ts` | OpenAI Agents SDK (JS) with `OpenAIChatCompletionsModel` pointed at OpenRouter | @openai/agents 0.23.1 (2026-12-01) |
| `src/h-pi.ts` | pi: `@earendil-works/pi-agent-core` + `pi-ai` (the repo formerly called pi-mono) | 1.8.0 (2026-12-03) |
| `src/h-claude-agent-sdk.ts` | Claude Agent SDK, custom tools as an in-process MCP server, via OpenRouter's Anthropic-compatible endpoint | 0.3.337 (2026-12-04) |
| `opencode/work` | OpenCode CLI, file-based variant of the task with its built-in tools | @opencode/cli 2.4.5 (2026-12-04) |

## How it is measured

`src/meter.ts` is a small HTTP proxy on `127.0.0.1:8787`. Each harness gets the proxy as its base URL and a placeholder key; the proxy adds the real OpenRouter key, asks for usage, forwards the call, streams the answer back and records request size, number of tools sent, system prompt size and the token usage it finds in the JSON or SSE response. Tools run locally and log their calls, so a run only passes if both tools were really used and the answer contains 244.43.

## Run it

Needs Node 24 and an OpenRouter key (env `OPENROUTER_API_KEY`, or a dotenv file named by `NIA_KEYFILE`).

```bash
npm install
N=3 node src/bench.ts                                  # all harnesses with anthropic/claude-haiku-5.5
HARNESS_MODEL=deepseek/deepseek-v4.1-flash N=2 node src/bench.ts raw-loop ai-sdk openai-agents pi claude-agent-sdk
node src/report.ts                                     # out/summary.json + out/report.html
```

OpenCode (optional):

```bash
cd opencode && npm install @opencode/cli@2.4.5
node ../src/meter-serve.ts 150 ../out/opencode-calls.json &   # from agent-harness/
cd work && ../node_modules/.bin/opencode run --auto --format json -m openrouter/anthropic/claude-haiku-5.5 "Read orders.json and rates.json. ..."
```

`opencode/work/opencode.json` points OpenCode's OpenRouter provider at the meter.

Results and method: [results.md](results.md). Total spend for the whole spike: under $0.02.

MIT licensed.
