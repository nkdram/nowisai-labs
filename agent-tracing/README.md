# agent-tracing

A small multi-agent run (planner → builder with tools and a tester sub-agent → open_pr → validate → reviewer) traced in detail with the OpenTelemetry GenAI semantic conventions and the Langfuse TypeScript SDK. Spans carry a deliberate metadata schema: correlation ids, redaction status, prompt and governance versions, latency, provider routing, cost and cache tokens.

Built for the NowIsAI post "agent-tracing".

## What it shows

- One OTel tracer provider feeding up to three backends at once:
  - an OTLP/JSON file in `out/trace.otlp.json` (always);
  - Arize Phoenix on `http://localhost:6006` (if it runs);
  - Langfuse Cloud (only when `LANGFUSE_PUBLIC_KEY` and `LANGFUSE_SECRET_KEY` are set).
- Every span written in three dialects: `gen_ai.*` (OTel GenAI), Langfuse observation fields, and OpenInference (`openinference.span.kind`, `llm.*`, `input.value`) for Phoenix.
- Redaction at capture (`src/redact.ts`): emails, Luhn-valid card numbers, phone numbers and API-key shapes are replaced before any span attribute is set.
- Versioned prompts in `prompts/` linked to each generation (`langfuse.observation.prompt.name/version`), plus the governance rules active for the run.
- A local viewer (`viewer/`) with Tree, Timeline and an aggregated Graph view, a metadata panel, Preview, Scores and a raw attribute "Log view".

## Run it

Needs Node 24 and an OpenRouter key.

```bash
npm install
# key: env OPENROUTER_API_KEY, or a dotenv file named by NIA_KEYFILE
node src/run.ts            # runs the crew, writes out/trace.otlp.json, out/scores.json, out/run-*.json
node viewer/build.ts       # writes viewer/index.html (self-contained)
PLAYWRIGHT_PATH=<path to a playwright package> node scripts/screenshots.mjs
```

Optional backends:

```bash
# Phoenix (no Docker): any Python 3.10-3.13 venv
uv venv --python 3.12 .phoenix/venv && uv pip install --python .phoenix/venv arize-phoenix
.phoenix/venv/Scripts/phoenix serve        # then rerun node src/run.ts

# Langfuse Cloud: create a free project, then
export LANGFUSE_PUBLIC_KEY=pk-lf-... LANGFUSE_SECRET_KEY=sk-lf-... LANGFUSE_HOST=https://cloud.langfuse.com
node src/run.ts            # also registers the prompts in Langfuse so generations link to real versions
```

Content capture follows the GenAI convention switch: `OTEL_INSTRUMENTATION_GENAI_CAPTURE_CONTENT=NO_CONTENT` turns off message capture; this demo defaults to `SPAN_ONLY` (redacted).

The builder's `run_check` tool runs `node --test` under Node's permission model (`--permission --allow-fs-read=<workspace>`), so model-written tests cannot write files or spawn processes.

## Files

- `src/run.ts` – the crew and the stages, root span, scores.
- `src/telemetry.ts` – span helper and the metadata schema.
- `src/llm.ts` – one OpenRouter chat call as a GenAI inference span and Langfuse generation.
- `src/tools.ts` – workspace tools as `execute_tool` spans.
- `src/otel.ts` – provider, file exporter, Phoenix exporter, Langfuse processor.
- `src/redact.ts` – redaction at capture.
- `viewer/` – the local trace viewer.

Results and method: [results.md](results.md).

## Versions used (2026-12-06)

`@langfuse/tracing`, `@langfuse/otel`, `@langfuse/client` 6.2.0 · `@opentelemetry/sdk-trace-node` 2.12.1 · `@opentelemetry/exporter-trace-otlp-proto` 0.223.2 · `@opentelemetry/api` 1.9.0 · Node 24.13 · arize-phoenix 22.1.0.

Gotcha: OpenTelemetry JS 3.x (`@opentelemetry/core` 3.0.0, 2026-10-20) is out, but Langfuse 6.2.0 declares peers on the 2.x line (`@opentelemetry/core ^2`, exporters `<0.300`). Install the 2.x line together, as pinned here.

MIT licensed.
