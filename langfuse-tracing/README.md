# Langfuse tracing lab (agent-tracing, parts 2 and 3)

Self-host Langfuse with Docker, trace an AI SDK crew, trace OpenCode, trace a Playwright browser agent with screenshots, and join them under one parent trace.

Articles: `langfuse-agent-tracing` (part 2) and `langfuse-opencode-browser` (part 3) on NowIsAI. Part 1 is `agent-tracing` (see `../agent-tracing`).

Everything here is a local test set-up. The keys in `.env` are generated for this machine only and `.env` is git-ignored.

## What you need

- Docker with Compose (about 4 CPUs and 8 GB or more for Docker; the images are about 1 GB)
- Node 24
- An OpenRouter key in your shell (`OPENROUTER_API_KEY`), only for the model calls
- Part 3 only: `npx playwright install chromium`

## 1. Start Langfuse

`docker-compose.yml` is the official file from the Langfuse repository (main branch, 2026-12-06). The only change is the host ports, so it does not clash with other local services: web on **3300**, MinIO on **9390** (console 9391), and a few others moved.

```bash
cp .env.example .env
# fill every CHANGE_ME with: openssl rand -hex 32   (keys: pk-lf-... and sk-lf-... style, any random string works)
# keep the three S3 secrets equal to MINIO_ROOT_PASSWORD
docker compose --env-file .env up -d
curl -sf http://localhost:3300/api/public/health
```

The first start pulls about 1 GB and takes a few minutes. `LANGFUSE_INIT_*` in `.env` creates the organisation `demo-org`, the project `agent-lab`, one user and the project API keys on first boot, so there is no sign-up step.

Media (screenshots) need `LANGFUSE_S3_MEDIA_UPLOAD_ENDPOINT=http://localhost:9390`. Without it the upload URL points at the container name and the image never loads.

**Log in:** open http://localhost:3300. Email, password and the API keys are in your local `.env` (`LANGFUSE_INIT_USER_EMAIL`, `LANGFUSE_INIT_USER_PASSWORD`, `LANGFUSE_INIT_PROJECT_PUBLIC_KEY`, `LANGFUSE_INIT_PROJECT_SECRET_KEY`). They are not in this repository.

`docker compose down` keeps your data. `docker compose down -v` deletes it. Compose is for development, not production.

## 2. Install and run the crew (part 2)

```bash
npm install
# one shell; keys only in this shell's environment, never in a file you commit:
set -a; . ./.env; set +a
export LANGFUSE_PUBLIC_KEY=$LANGFUSE_INIT_PROJECT_PUBLIC_KEY LANGFUSE_SECRET_KEY=$LANGFUSE_INIT_PROJECT_SECRET_KEY
export OPENROUTER_API_KEY=...        # your own

node scripts/seed-prompts.ts               # v1 of crew/planner, researcher, writer, reviewer
node scripts/seed-models.ts                # price the OpenRouter model names, or cost stays empty
node scripts/seed-prompts.ts --v2-only     # crew/writer v2, label "candidate"
bash scripts/run-all-scenarios.sh          # A clean, B tool failure + retry, C reviewer loop (writer v2), 4 comparison runs
node scripts/summarise.ts                  # observations, tokens, cost per run, from Langfuse
node scripts/check-no-secret-in-trace.ts   # fails if a key or an email is stored in any observation
```

One run: `node src/run.ts --scenario a|b|c [--prompt-version 2] [--session lab-session-01] [--label "..."]`.
Scenarios: **a** clean pass, **b** one tool failure plus one model retry (simulated 429), **c** the reviewer is told to reject once.
Side check of the AI SDK's own OpenTelemetry integration: `node src/side-check-otel.ts`.
The legacy traces API is off in Langfuse v4, so `scripts/inspect-trace.ts <traceId> --list` and `scripts/recent.ts [minutes]` read through the v2 observations API.

## 3. OpenCode and the browser agent (part 3)

```bash
cd opencode && npm install && cd ..           # OpenCode 2.4.5 and the two Langfuse plugins
npx playwright install chromium
node browser/run.ts                            # browser agent: one trace, screenshots as media
node parent/parent.ts                          # parent run: OpenCode as a tool (own trace, linked by tag), then the browser agent (nested)
bash opencode/run-opencode.sh                  # OpenCode alone; OC_PLUGIN=official (default) or pdbr
```

`opencode/sample-repo` is a throwaway repo with three tiny files. OpenCode edits it, so reset `src/text.js` and `test/text.test.js` with `git checkout` between runs if you track it. The plugin config lives in `opencode/opencode.official.json` and `opencode/opencode.pdbr.json`; `run-opencode.sh` copies one of them into the repo (that copy is git-ignored).

The browser agent drives https://demo.playwright.dev/todomvc/, a public demo app. It makes about ten page actions per run. Keep it that way.

## 4. Screenshots

`node scripts/screenshots.mjs <name> <url-path>` and `node scripts/shots.mjs <shot> ...` sign in with the credentials from `.env` and save to `screenshots/` (git-ignored; the published copies are compressed in the site repository). Trace ids for the shots are in `out/ids.json`; `results/trace-ids.json` has the ones from my runs. Check each image by eye before you publish it.

## Results

`results.md` has the measured numbers from the real runs, `results/runs.jsonl` the raw run log.

MIT licensed. The cached release notes in `data/release-notes/` are copies of public GitHub release notes for `ky` (MIT, Sindre Sorhus), kept so runs are repeatable.
