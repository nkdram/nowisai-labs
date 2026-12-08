# Part 1: Connected (hosted sandboxes you call over an API)

Every file here is **not run: needs an account**. Nothing was executed and no output is claimed.
Code follows each vendor's own docs as checked on 2026-12-07 (see the research brief for URLs).
Credentials come from environment variables only. Install with `npm install`, then run one file with `node <file>`.

## Real measurement (Vercel only)
`vercel-measure.mjs` runs the lifecycle for real and writes `vercel-results.json` (create, first command, file round trip, CPU loop, snapshot, create from snapshot, stop). Setup, in this folder: `npm install`, `vercel link`, `vercel env pull .env.local`. The token stays in `.env.local` (git-ignored) and is never printed. Costs are list-price estimates; read real usage from the Vercel dashboard.
