# Agent experience (AX): A/B testing for agents and people who arrive from chat

**Goal.** One landing page for a fictional product ("Larkpad") that:
1. tells agents, people arriving from a chat assistant, and everyone else apart;
2. runs A/B tests per segment with sticky, weighted assignment;
3. gives agents a version built for them (Markdown on `/`, `llms.txt`, Markdown alternates) and measures **task success** with a real LLM agent;
4. continues the chat intent for people (hint → keywords or MiniLM in the browser → reviewed rules → layout);
5. logs outcomes and re-weights traffic with Thompson sampling, so the page shifts towards what works.

**Post:** "agent-experience" on NowIsAI (draft).

## Files

| File | What it does |
|---|---|
| `site.mjs` | The fictional site's facts, rendered as HTML, Markdown, `llms.txt` and JSON-LD. Also the graded agent task. |
| `server.mjs` | No-dependency Node server: classifies requests, assigns variants, serves the right experience, logs events to `results/events.jsonl`. |
| `public/ax.js` | Runs in the browser: reads the hint, keywords then MiniLM (transformers.js, WASM), applies `public/rules.json`, optional Prompt API polish, WebMCP tool registration when the browser exposes it, outcome events. |
| `agent-trials.mjs` | The agent A/B test: an AI SDK `ToolLoopAgent` with a `fetchPage` tool, three site variants, exact grading. |
| `sim-humans.mjs` | **Synthetic** visitors in headless Chrome to exercise the loop. Click rates are invented. |
| `learn.mjs` | Conversion by segment and variant, Thompson sampling, writes `results/weights.json`. |
| `check-fragment.mjs` | Can a page read the `#:~:text=` fragment a link carries? |

## Run it

```bash
npm install
export OPENROUTER_API_KEY=sk-or-...        # or NIA_KEYFILE=/path/to/dotenv/file
npm start                                  # http://127.0.0.1:5182/?utm_source=chatgpt.com&q=does%20it%20have%20SSO
TRIALS=8 node agent-trials.mjs             # agent A/B/C test (about $0.05 with gemini-3.1-flash-lite)
TRIALS=5 AGENT_MODEL=anthropic/claude-haiku-5.5 node agent-trials.mjs
VISITORS=80 node sim-humans.mjs && node learn.mjs   # synthetic people, then learn
```

Try the agent view yourself: `curl -A "NowIsAI-LabAgent/1.0" -H "x-lab-variant: B" http://127.0.0.1:5182/` (the variant header is honored only for the lab agent; real agents get a hashed, sticky variant).

## Results

See [results.md](results.md). Short version:

- Agents, same task, 10-step budget: typical site (A) **0/8** and **0/5** successes; agent pages (B) **8/8** and **5/5**; plain HTML that states every fact in text (C) **8/8** and **5/5**. A used 14k–49k input tokens per attempt, B and C 1.6k–6.4k.
- The win came from facts being in the text, not from Markdown itself. Markdown saved tokens on one model; clean HTML was as good or better on the other.
- People from chat: keywords picked the intent in under 7 ms and the page was ready in a median 126 ms. When keywords missed, MiniLM took 5.8–17.5 s even with cached model files and never cleared the confidence bar for a vague question. Too slow for a hero.
- The text fragment (`#:~:text=`) is stripped from `location.hash` in Chrome 157, but it still appears in the navigation timing entry.
- Prompt API: `unavailable` on this machine. WebMCP: not exposed without the flag.
- Learning on synthetic traffic: with 80–160 visitors the bandit moved the direct segment to the 90% cap although, by construction, there was no difference to find.

## What surprised me

- One model looped until it ran out of steps; the other said plainly that the annual price was behind a toggle it could not read. Neither guessed.
- "Agent experience" is mostly "write the facts down". The `llms.txt` arm and the clean HTML arm tied on success.

MIT licensed. No secrets here; the key is read at runtime only.
