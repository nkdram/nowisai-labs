# Results: agent-tracing

Date: 2026-12-06. Machine: Windows 11, Node 24.13.1, one run per configuration (not a benchmark).

## The run used in the post (run `51832c27`)

| Metric | Value |
|---|---|
| Wall time | 38.2 s |
| Spans | 37 (1 workflow, 4 agents incl. 1 sub-agent, 14 generations, 16 tools, 1 guardrail, 1 evaluator) |
| Model calls | 14 |
| Tokens | 18,926 in (7,488 of them cache reads, 39.6%) · 4,236 out (2,324 reasoning) |
| Cost (OpenRouter-reported, summed per call) | $0.00493 |
| Scores | check_passed = 1, review_score = 0.6, review_verdict = request_changes |
| Redactions at capture | 194 emails, 14 card numbers, 14 phone numbers |
| Sinks | OTLP JSON file + Arize Phoenix 22.1.0 (Langfuse keys not set yet) |

### Cost and cache attribution by agent

| Agent (role) | Model | Upstream served by | Calls | Input | Cache read | Output | Cost |
|---|---|---|---|---|---|---|---|
| planner (planner) | deepseek/deepseek-v4.1-flash | Wafer | 1 | 210 | 192 | 525 | $0.000256 |
| builder (engineer) | openai/gpt-5.4-nano | OpenAI | 8 | 12,601 | 4,608 | 1,125 | $0.003097 |
| tester sub-agent (engineer) | deepseek/deepseek-v4.1-flash | Wafer, DeepInfra | 4 | 5,173 | 2,688 | 1,102 | $0.000741 |
| reviewer (reviewer) | anthropic/claude-haiku-5.5 | Claude Platform on AWS | 1 | 942 | 0 | 1,484 | $0.000836 |

The builder is 63% of the cost. Its first five calls had no cache hits; cache reads appear once the prompt prefix passes about 1,024 tokens and has been seen before (calls 6–8 read 1,536 cached tokens each). One OpenRouter model slug was served by two different upstream providers inside the same run (tester: Wafer, then DeepInfra), which is why `upstream_provider` is its own metadata key.

### Where the trace bytes go

The OTLP JSON file is 610 KB for 37 spans. Of 385 KB of attribute payload:

| Attribute | Share |
|---|---|
| `input.value` (OpenInference) | 22.4% |
| `langfuse.observation.input` | 22.4% |
| `gen_ai.input.messages` (OTel GenAI) | 19.9% |
| `metadata` JSON (OpenInference) | 4.9% |
| outputs (three dialects) | ~10% |
| `gen_ai.tool.definitions` | 3.6% |

Lesson: writing the same content in three dialects roughly triples the payload, and capturing full history on every chat call grows quadratically with turns. Pick one content dialect per backend in production, or move content to external storage with the `_ref` attributes the GenAI conventions define.

### Earlier runs (same code, before small fixes)

| Run | Wall | Calls | Tokens in / cache / out | Cost | Note |
|---|---|---|---|---|---|
| 3535a5b0 | 32.0 s | 11 | 14,429 / 1,536 / 3,588 | $0.00583 | builder wrote tests itself, no sub-agent; session/tags missing (gotcha 2) |
| b8bdbc0d | 36.9 s | 16 | 23,848 / 8,704 / 4,498 | $0.00593 | sub-agent used; Phoenix not ready yet, so only the file sink got spans |
| 51832c27 | 38.2 s | 14 | 18,926 / 7,488 / 4,236 | $0.00493 | final: file + Phoenix |

Total model spend for this spike including debug runs: about $0.02.

## Gotchas found

1. **OTel JS 3.x vs Langfuse 6.2.0 peers.** `npm install` fails with ERESOLVE if you mix `@opentelemetry/*` 3.x/0.30x with `@langfuse/otel` 6.2.0. Pin the 2.x line (`sdk-trace-* 2.12.1`, exporters `0.223.2`, `api 1.9.0`).
2. **`propagateAttributes()` needs the Langfuse span processor.** It stores session, user, tags and trace metadata in the OTel context; the Langfuse span processor copies them onto spans in `onStart`. Without Langfuse keys (so without that processor) the file and Phoenix exports had no `session.id`, `user.id` or tags. Fix: a 5-line span processor that calls `getPropagatedAttributesFromContext()` from `@langfuse/core` (`src/otel.ts`).
3. **Mask hooks are per-exporter.** Langfuse's `mask` option only cleans what goes to Langfuse. Redacting before setting attributes (`src/redact.ts`) is the only way all three backends get clean data.
4. **Redaction regexes miss partially masked values.** The task text `j***@example.com` passes the email rule (the `*` characters are not in the local-part class). That is fine here, but a real redactor needs tests for half-masked and obfuscated forms.
5. **Phoenix on this machine.** `uvx arize-phoenix serve` with Python 3.14 is not supported; a Python 3.12 venv via `uv` works. First start took several minutes (migrations, cold imports); one start hung with a locked SQLite file and needed a fresh `.phoenix/phoenix.db`.
6. **Phoenix route.** `/projects/<id>/traces/<traceId>` is not a valid deep link in 22.1.0 ("Invariant failed"); open the trace from the project's span list instead.

## What was not run

- **Langfuse Cloud.** No keys yet. The code path is in place (`LangfuseSpanProcessor`, prompt registration, trace scores) and untested against the live service. The Langfuse Graph, prompt-link badge and Scores tabs must be screenshotted once `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` and `LANGFUSE_HOST` are set: `node src/run.ts`, then open the trace and switch to Graph.
- LangSmith, Braintrust, Helicone and OpenLLMetry were compared from their docs only.

## Method

- `node src/run.ts` with the key read at runtime from a dotenv file (never printed).
- Usage and cost come from OpenRouter's `usage` object (`usage: {include: true}`) on each response: `prompt_tokens`, `prompt_tokens_details.cached_tokens`, `completion_tokens_details.reasoning_tokens`, `cost`.
- Span counts and byte shares computed from `out/trace.otlp.json`.
- Screenshots with Playwright 1.65 driving installed Chrome (`scripts/screenshots.mjs`, `scripts/phoenix-shots.mjs`).
