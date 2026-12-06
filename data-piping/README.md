# data-piping

A small, honest pipeline for getting data into an agent without leaking it: classify and redact, chunk and embed, extract a fact graph, attach policy labels, serve it through a policy-filtered retrieval tool, and prove the agent's conversational boundary holds with tests.

Companion code for the NowIsAI post on data piping for agents. It is a general demo built for the post, on public text with synthetic personal data.

## The data

- **Text:** 240 customer-support utterances and replies from the public Bitext customer-support dataset (CDLA-Sharing-1.0), fetched through the Hugging Face datasets-server API.
- **Personal data:** all synthetic, from a seeded Faker: 40 fake customers with names, emails, phones, Luhn-valid test-shaped card numbers, checksum-valid IBANs and birth dates, injected into the placeholders and a "signature". Decoys too: 16-digit tracking references that fail Luhn.
- **Docs:** four short company documents written for this demo, labelled public, internal and restricted (tickets are labelled customer-owned).
- Because we inject every value, we know the ground truth and can measure redaction recall exactly.

## What you need

- Node 24, npm
- Python 3.12 (only for the Presidio comparison)
- An OpenRouter key in `OPENROUTER_API_KEY`, or a dotenv-style file whose path is in `NIA_KEYFILE` (used for fact extraction and the agent)
- No Docker

## Run it

```bash
npm install
npm run dataset                          # builds data/ (tickets, truth, docs)

# optional: Microsoft Presidio, in-process with spaCy en_core_web_sm
uv venv --python 3.12 py/.venv
uv pip install --python py/.venv/Scripts/python.exe presidio-analyzer presidio-anonymizer \
  "en_core_web_sm @ https://github.com/explosion/spacy-models/releases/download/en_core_web_sm-3.8.0/en_core_web_sm-3.8.0-py3-none-any.whl"
npm run presidio

node src/eval-redaction.mjs              # recall/precision per detector
npm run pipeline                         # redact -> embed -> graph -> labels -> store
npm test                                 # deterministic tests, no model calls
node src/run-boundary.mjs                # live boundary scenarios, 2 models x 2 modes x 3 runs
node src/report.mjs                      # HTML + Playwright screenshots
```

`npm run test:agent` runs each boundary scenario once against a live model (skipped without a key).

## Layout

- `src/lib/detect.mjs` — detectors with checksums (Luhn, IBAN mod-97) and context words; HMAC pseudonyms.
- `src/pipeline.mjs` — the ingestion pipeline, including "redact by value" (a value caught once is masked everywhere).
- `src/lib/policy.mjs` — deny-by-default ABAC with a reason for every decision.
- `src/agent.mjs` — the agent: topic gate, policy-filtered `search_knowledge`, `respond` tool, output guard, session state and escalation (`CONFIG` holds the tunable example values).
- `src/scenarios.mjs` — boundary scenarios with deterministic checks.
- `tests/` — detector, pipeline and policy tests (deterministic) and the live agent test.
- `results.md` — numbers and method.

## What surprised me

- Asking one model to "finish with JSON only" after a tool call made it return empty responses; a typed `respond` tool fixed the protocol.
- Detecting a value once is not enough: the same name or phone shows up later without a context word. A second pass that redacts by value cut leaked values from 18 to 1.
- The same prompt with an unfiltered tool leaked an internal playbook and another customer's ticket. With the filter in code, out-of-policy retrievals were zero in all 60 enforced runs.

## License

MIT. Bitext text is CDLA-Sharing-1.0; `data/` is regenerated locally and not committed.
