# Results: agent experience (2026-12-05/06)

## Setup
- Windows 11 laptop, 32 GB RAM. Chrome 157 via Playwright `channel: "chrome"`, headless. Node 24.13.
- `ai` 7.1.1 (`ToolLoopAgent`, `Output.object`), `@openrouter/ai-sdk-provider` 3.1.0, transformers.js 4.3.2 from a CDN import map (MiniLM `Xenova/all-MiniLM-L6-v2`, q8, WASM).
- Site: fictional "Larkpad" (`site.mjs`). Facts: Team $12/seat/month annual ($15 monthly), refund window 21 days, SAML SSO only on Business.

## 1. Agent A/B/C test (`agent-trials.mjs`)
Task: "What does the Team plan cost per seat per month when billed annually, how many days is the refund window, and which is the cheapest plan that includes SAML SSO?" Success = all three exact. One tool (`fetchPage`, keeps JSON-LD, strips scripts/styles/tags, 20k-char cap), 10-step budget, start at `/`.

- **A**: typical site. Annual prices only behind a client-side toggle (`data-annual` attribute); refund window in section 9 of a long terms page; SSO described as "our most advanced plan" on /security. No llms.txt, no Markdown.
- **B**: A plus agent experience: `/` returns Markdown to agents, `/llms.txt`, `/pricing.md`, `/policies.md`, `Link` header and `rel=alternate`.
- **C**: A's site, but /pricing also states every price, the SSO plan and the refund window in plain sentences. No agent files.

| Model | Variant | n | Success | Median input tokens | Median fetches | Median time | Cost (all n) |
|---|---|---:|---:|---:|---:|---:|---:|
| google/gemini-3.1-flash-lite | A | 8 | 0/8 | 47,342 | 10 | 8.3 s | $0.0367 |
| | B | 8 | 8/8 | 1,602 | 3 | 3.2 s | $0.0043 |
| | C | 8 | 8/8 | 2,424 | 2 | 2.3 s | $0.0104 |
| anthropic/claude-haiku-5.5 | A | 5 | 0/5 | 14,240 | 5 | 6.2 s | $0.0098 |
| | B | 5 | 5/5 | 6,275 | 4 | 3.2 s | $0.0039 |
| | C | 5 | 5/5 | 4,013 | 2 | 3.0 s | $0.0024 |

Failure modes on A: Gemini re-fetched `/pricing` until the step budget ran out (no structured output). Haiku answered refund (21) and SSO (Business) correctly and reported the annual price as "not stated / behind a toggle". Neither computed 20% off $15. One C run on Gemini (C#5) wandered through 8 pages but still succeeded.
Raw: `results/agent-trials-*.json`, `results/trials-*.txt`.

## 2. People from chat: personalization latency (`sim-humans.mjs`, `stats.mjs`)
Variant B views only, both rounds:

| Path | n | p50 | p95 | min–max |
|---|---:|---:|---:|---:|
| Keyword rule applied | 49 | 126 ms | 574 ms | 49–1,029 ms |
| Hint present, MiniLM ran, no confident intent | 10 | 6,425 ms | 17,517 ms | 5,789–17,517 ms |
| No hint | 28 | 113 ms | 457 ms | 90–496 ms |

Keyword matching itself: 0.6–6.3 ms. MiniLM never cleared the 0.35 cosine bar for "can IT control who gets access" (so the default page stayed, which is the intended failure).

## 3. Learning loop (synthetic traffic)
**Synthetic.** Invented click rates: chat visitors click 20% when the hero matches their intent, 8% otherwise; direct visitors 10% regardless of variant. This proves the plumbing only.

| After | Segment | A clicks/views | B clicks/views | P(B better) | Next B weight |
|---|---|---|---|---:|---:|
| Round 1 (80) | from chat | 2/34 | 2/28 | 0.59 | 0.59 |
| | direct | 0/11 | 1/7 | 0.85 | 0.85 |
| Round 2 (160 total) | from chat | 5/58 | 8/65 | 0.74 | 0.74 |
| | direct | 0/15 | 4/22 | 0.94 | 0.90 (cap) |

Round 2 allocation followed the round-1 weights: chat 24 A / 37 B, direct 4 A / 15 B.
The direct segment has no real difference by construction, yet the learner moved to the 90% cap: small samples make bandits chase noise. Floors (10%/90%) and real volume matter.

## 4. Platform checks
- Text fragment (`check-fragment.mjs`): `location.hash` = "" and `location.href` has no fragment in Chrome 157, but `performance.getEntriesByType("navigation")[0].name` still contains `#:~:text=…`.
- Prompt API: `LanguageModel.availability()` = `unavailable` (headless, this laptop). The guarded hero rewrite never ran.
- WebMCP: `document.modelContext` / `navigator.modelContext` not exposed in Chrome 157 without the testing flag; the `get_plan_prices` registration is untested.

## Spend
Agent trials reported above: $0.0674. Including a 1-trial smoke run and one aborted run before variant C was added: about $0.11 total. Synthetic human runs make no model calls.

## Not tested
- Real agents in the wild (ChatGPT-User etc.) hitting a public deployment; Web Bot Auth signature verification.
- Real human traffic; the uplift numbers above are synthetic.
- WebMCP and Gemini Nano (not available here).
