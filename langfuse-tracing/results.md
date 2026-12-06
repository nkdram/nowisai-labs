# Results

Measured on one Windows laptop, 6 and 7 December 2026, Langfuse 4.94.0 (OSS, Docker Compose), Node 24.13.1, `ai` 7.1.1, `@langfuse/*` 6.2.0, `@opentelemetry/sdk-node` 0.223.2, OpenCode 2.4.5, Playwright 1.65. Models through OpenRouter: `openai/gpt-4.1-nano` (planner, reviewer) and `openai/gpt-4.1-mini` (researchers, writer, browser decisions, OpenCode). One run per row unless stated. These are single runs, not benchmarks.

## The stack

| What | Number |
|---|---|
| Containers | 7 (web, worker, ai-gateway, postgres, clickhouse, redis, minio) |
| Images on disk | 4.3 GB (`docker system df`) |
| RAM, all 7 containers | 2.4 GB after about 30 traces; 2.5 GB after 672 observations (`docker stats`) |
| Postgres volume etc. | 251 MB of volumes after about 25 traces |
| MinIO raw events | 4.1 MB for 672 observations |
| MinIO media | 300 KB, 8 distinct screenshots, after 6 browser runs (identical screenshots are stored once) |
| First start | image pull plus about 5 minutes of web migrations before `/api/public/health` answered; slow link and busy laptop |

## Part 2: the crew (`bash scripts/run-all-scenarios.sh`)

Langfuse numbers come from the v2 observations API (`scripts/summarise.ts`). "OpenRouter" is the cost OpenRouter reported per call (`usage.include`), summed per run.

| Run | Observations | Generations | Tool calls | Error spans | Tokens | Langfuse USD | OpenRouter USD | Seconds | Reviewer score |
|---|---|---|---|---|---|---|---|---|---|
| A clean | 37 | 10 | 4 | 0 | 11,204 | 0.006321 | 0.006321 | 23.9 | 9 |
| B tool failure + retry | 43 | 12 | 5 | 4 | 10,945 | 0.006087 | 0.006087 | 21.5 | 10 |
| C reviewer loop (writer v2) | 48 | 13 | 5 | 0 | 17,706 | 0.009013 | 0.009256 | 43.7 | 10 |
| cmp writer v1 #1 | 37 | 10 | 4 | 0 | 11,537 | 0.007448 | 0.007448 | 32.2 | 10 |
| cmp writer v2 #1 | 37 | 10 | 4 | 0 | 9,757 | 0.005770 | 0.005770 | 23.6 | 10 |
| cmp writer v1 #2 | 37 | 10 | 4 | 0 | 10,098 | 0.005567 | 0.005567 | 21.5 | 10 |
| cmp writer v2 #2 | 37 | 10 | 4 | 0 | 11,292 | 0.007183 | 0.007183 | 35.6 | 9 |

Sum of the seven OpenRouter figures: $0.047632.

- Langfuse and OpenRouter agree to six decimals in six of seven runs. Run C is 2.6% lower in Langfuse ($0.009013 vs $0.009256). It is the only run where a generation read cached input tokens (2,432); the custom model prices I registered have no cache price. Likely cause, not tested.
- Prompt versions, mean of two runs: v1 10,818 tokens, $0.00651, 26.9 s, score 10.0; v2 10,525 tokens, $0.00648, 29.6 s, score 9.5. Within run-to-run noise.
- An early run, before the custom models were registered (`fa5e8910...`), has 9,795 tokens and no cost in Langfuse.
- A later "timing run" of scenario A (`7233639f...`) happened to get a real reviewer rejection: 2 reviewer rounds, 45.7 s, $0.010358 (OpenRouter), 13 model calls.
- Exit flush (`langfuse.flush()` plus `forceFlush()` plus shutdown): 9.9 s in the timing run and 10.6 s in a browser run with six screenshots. It is about the same with and without media. I could not separate tracing overhead on the model path from model latency noise, which is seconds.
- Side check with `@ai-sdk/otel`: 6 observations (agent, 2 steps, 2 generations, 1 tool), 182 tokens, $0.000033, no prompt link.
- Secret scan (`scripts/check-no-secret-in-trace.ts`): 672 observations, 2.7 MB of JSON, 0 problems.

## Part 3: OpenCode

| Run | Observations | Generations | Tool spans | Errors | Tokens | Langfuse USD | OpenCode's own `step_finish` sum | Seconds |
|---|---|---|---|---|---|---|---|---|
| Turn 1 (official plugin, first run) | 26 | 12 | 12 | 3 (all `edit`) | 7,535 | 0.009234 | 0.009234 | 190.6 |
| Turn 2 (inside the parent run) | 20 | 9 | 9 | 0 | 6,287 | 0.006749 | 0.006749 | 74.2 |

- Official plugin `@langfuse/opencode-observability-plugin` 0.7.0 on OpenCode 2.4.5: works. Root `opencode.turn`, event `opencode.message.user`, `opencode.generation` with model, tokens and cost, tool spans named `edit`, `read`, `grep`, `shell` nested under the generation that asked for them. Session id is OpenCode's session id; no user id; environment `development`.
- It ignored `LANGFUSE_TRACE_ID` and `LANGFUSE_PARENT_OBSERVATION_ID` (two runs checked): the turn was always its own trace.
- Community plugin `@pdbr/opencode-plugin-langfuse` (documents those variables): failed to load on OpenCode 2.4.5 with `Export named 'SeverityNumber' not found in module ... @opentelemetry/api`. I used the `plugins` key; its README uses OpenCode 1's `plugin`.
- Linking instead: the parent passed its trace id to the plugin's `tags` option (`parent-trace:<id>`), and recorded OpenCode's session id on its `run_coding_agent` span.

## Part 3: browser agent (`node browser/run.ts`, `https://demo.playwright.dev/todomvc/`)

| Run | Loop steps | Observations | Errors | Tokens | Langfuse USD | Seconds |
|---|---|---|---|---|---|---|
| First version (checkbox by accessible name) | 10 (limit) | 63 | 7 | 4,204 | 0.001853 | 16.2 |
| Fixed (checkbox inside the list item with the text) | 5 | 32 | 0 | 1,995 | 0.000910 | 9.7 |

- The first version failed seven times with a Playwright strict mode violation (all three checkboxes are named "Toggle Todo"). The failed spans carry the screenshot.
- Screenshots over plain OpenTelemetry: stored and rendered. A 1000x640 screenshot of this page is about 31 KB. The media id is content-based, so identical page states share one stored image, also across runs.
- In the UI a media preview opened after clicking the PNG badge on the failed span; the thumbnail card under "Media" did not load by itself there.
- Parent run (`parent/parent.ts`): the browser agent nested under the parent span in one trace (35 observations, 126.7 s for the third run, of which OpenCode took most).
- Not done: scores on browser runs, Stagehand or browser-use, a logged-in page, OpenCode compaction or multi-turn sessions, the event-stream wrapper for OpenCode.
