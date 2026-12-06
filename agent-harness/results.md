# Results: agent-harness

Date: 2026-12-06. Windows 11, Node 24.13.1. Model through OpenRouter. Small sample (3 runs per harness for Claude Haiku, 2 for DeepSeek, 1 for OpenCode): treat differences under ~10% as noise.

## Same task, `anthropic/claude-haiku-5.5` (3 runs each)

| Harness | Correct | Wire format sent | Tools sent | System chars | 1st call input tokens | Input / run | Cache read / run | Output / run | Cost / run (OpenRouter) | Wall (median) |
|---|---|---|---|---|---|---|---|---|---|---|
| raw loop (baseline) | 3/3 | Chat Completions | 2 | 87 | 632 | 2,622 | 0 | 391 | $0.000458 | 3.5 s |
| Vercel AI SDK 7.1.1 | 3/3 | Chat Completions | 2 | 114 | 680 | 2,766 | 0 | 384 | $0.000469 | 3.3 s |
| OpenAI Agents SDK 0.23.1 | 3/3 | Chat Completions | 2 | 87 | 666 | 2,724 | 0 | 380 | $0.000463 | 3.8 s |
| pi 1.8.0 | 3/3 | Anthropic Messages | 2 | 87 | 631 | 2,653 | 2,541 | 331 | $0.000205 | 3.2 s |
| Claude Agent SDK 0.3.337 (custom system prompt) | 3/3 | Anthropic Messages | 3 | 230 | 1,339 | 4,899 | 4,893 | 428 | $0.000263 | 18.9 s |
| Claude Agent SDK, `claude_code` preset prompt | 3/3 | Anthropic Messages | 3 | 9,700 | 4,472 | 14,298 | 12,598 | 377 | $0.000527 | 15.0 s |

Every harness took exactly 3 model calls (call, call, answer) and 4 tool calls (2 lookups, 2 conversions). pi had one network error (ECONNRESET) in the first batch; the rerun of 3 is reported here.

What stands out:

- **Wire format decides caching.** On OpenRouter, Claude models cache only with explicit `cache_control` markers. The three Chat Completions harnesses sent none, so 0 cache reads. pi-ai routes Claude models to the Anthropic Messages API and adds cache markers itself; the Claude Agent SDK does the same. pi was the cheapest run at $0.000205, about 55% below the Chat Completions harnesses, with the same tokens.
- **Harness overhead.** The library harnesses add 0–144 input tokens per run over the hand-written loop (AI SDK +144, OpenAI Agents +102, pi +31). The Claude Agent SDK adds about 2,300 even with a one-line system prompt (a `DeferredToolPlaceholder` tool for tool search, the MCP tool schemas and its own framing), and about 11,700 with Claude Code's preset system prompt (9,700 characters).
- **Cold versus warm cache with the preset.** First preset run: 5,081 cache-write tokens, $0.000911. The next two: $0.000345 and $0.000325.
- **Wall time.** The Claude Agent SDK spawns the Claude Code binary per `query()`; 13.5–33.4 s per run, against medians of 3.2–3.8 s for the in-process libraries (one pi run took 11.2 s, a slow network moment). Model calls inside those runs took only 2.9–3.5 s in total (measured at the meter), so the rest is process start and session setup.
- **Reported turns vs calls.** The Claude Agent SDK's result said `num_turns: 5` for 3 model calls; count your own calls if you bill by them.

## Model swapped: `deepseek/deepseek-v4.1-flash` (2 runs each, no code changes)

| Harness | Correct | Wire | 1st call input | Input / run | Cache read / run | Output / run | Cost / run | Wall (median) |
|---|---|---|---|---|---|---|---|---|
| raw loop | 2/2 | Chat Completions | 472 | 1,899 | 960 | 257 | $0.000641 | 2.7 s |
| Vercel AI SDK | 2/2 | Chat Completions | 485 | 1,965 | 1,344 | 263 | $0.000232 | 3.2 s |
| OpenAI Agents SDK | 2/2 | Chat Completions | 507 | 2,006 | 1,568 | 267 | $0.000181 | 4.4 s |
| pi | 2/2 | Chat Completions | 457 | 1,840 | 1,280 | 227 | $0.000187 | 2.4 s |
| Claude Agent SDK | 2/2 | Anthropic Messages (OpenRouter translates) | 918 | 3,266 | 2,205 | 275 | $0.000331 | 16.1 s |

- All five worked unchanged with a different model family, including the Claude Agent SDK through OpenRouter's Anthropic-compatible endpoint (OpenRouter documents this as not guaranteed for non-Anthropic models).
- DeepSeek caches automatically, so every harness got cache reads.
- The raw loop cost ~3x more per run than the others with the same tokens. The OpenRouter cost is what the upstream provider charged; the same slug is served by several providers at different prices, so per-run cost can vary by provider routing. Not investigated further.

## OpenCode 2.4.5 (file-based variant, 1 run)

OpenCode's custom tools now go through plugins (`@opencode/plugin`), so instead of porting the two tools I gave it the same data as two JSON files and let it use its built-in tools. It answered 244.43 with `glob` and two `read` calls.

| Call | Model | Tools sent | System chars | Request bytes | Input | Cache read | Output | Cost |
|---|---|---|---|---|---|---|---|---|
| 1 | openai/gpt-6-luna (side call, session title) | 0 | 1,806 | 2,409 | 482 | 0 | 9 | $0.000053 |
| 2 | anthropic/claude-haiku-5.5 | 12 | 7,263 | 21,498 | 7,366 | 1,385 | 58 | $0.000790 |
| 3 | anthropic/claude-haiku-5.5 | 12 | 7,263 | 21,897 | 7,492 | 7,362 | 147 | $0.000163 |
| 4 | anthropic/claude-haiku-5.5 | 12 | 7,263 | 22,870 | 7,881 | 7,490 | 60 | $0.000154 |

Total $0.00116. Notice call 1: a small model you did not pick, used for the session title. A coding harness ships about 7.3k tokens of instructions and 12 tool definitions on every call; with caching that is cheap after the first call, without it would dominate a small task.

## Not run

- **DeepSeek's own harness.** There is none in the sense of a published agent SDK or CLI. DeepSeek offers an OpenAI-compatible Chat Completions API with function calling (strict mode in beta), a Responses API with server tools, and an Anthropic-compatible endpoint documented for Claude Code. The DeepSeek runs above use DeepSeek models inside the other harnesses.
- **AI SDK `HarnessAgent`** (runs Claude Code, Codex, Pi, OpenCode through one API): canary and experimental, needs a sandbox package; read from docs only.
- **OpenCode with the two custom tools** (plugin API); see the file-based variant above.
- **Claude Code CLI** itself: the Agent SDK runs the same binary, so it is covered by the SDK runs.

## Method

- `src/bench.ts` runs each harness N times; `src/meter.ts` records every model call.
- Tokens: from the provider's usage object in the JSON body or the SSE stream (`prompt_tokens`/`completion_tokens`/`prompt_tokens_details.cached_tokens`, or Anthropic `input_tokens + cache_read_input_tokens + cache_creation_input_tokens`).
- Cost: OpenRouter's reported `usage.cost` per call, summed.
- Wall time: `performance.now()` around the harness call, including process start for the Claude Agent SDK.
- Spend for the full spike (smoke runs, 18 Haiku runs, 10 DeepSeek runs, OpenCode): under $0.02.

## Gotchas

1. OpenRouter base URLs differ by wire: Chat Completions at `/api/v1`, Anthropic Messages at `/api` (the client appends `/v1/messages`). pi-ai picks the wire per model, so a hard-coded `/api/v1` gave a 404 for Claude models in pi.
2. A metering proxy must read the real key once at start: pi's runner sets `OPENROUTER_API_KEY` to a placeholder in the same process, which later caused 401s for the next harness.
3. The Claude Agent SDK sends `metadata.user_id` with a device id and session id on every request; strip it at a proxy if that matters to you.
4. OpenAI Agents SDK tracing exports to OpenAI by default; `setTracingDisabled(true)` when you have no OpenAI key. Default `maxTurns` is 10.
5. AI SDK `ToolLoopAgent` stops at 20 steps by default (`isStepCount(20)`).
