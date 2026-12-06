# site-context

Crawl a documentation site politely, turn it into clean Markdown, cut it into heading-aware chunks, embed them locally, and store everything in one SQLite file. Then search it (vector + keyword) and ask it questions with cited answers and a citation check.

Companion code for the NowIsAI posts "Turn a Whole Site into Context: Which AI Crawler Fits?" and "Ask the Site".

It is TypeScript end to end. The one place Python is the usual choice is trafilatura for cleaning; I used cheerio and turndown instead to keep one language.

## Licence of the demo content

The demo site is the FastAPI documentation. The FastAPI repository is MIT licensed and the docs live in it. Keep the source URL and a licence tag on every chunk (the code does) and show attribution when you display answers. **The crawled pages and the database are not in this repository** (`data/` is git-ignored). Crawl them yourself. `sample/` holds one cleaned page and its chunks so you can see the format.

## What you need

- Node 24 (uses the built-in `node:sqlite`) and npm
- About 1 GB of disk: ~30 MB of cached HTML, the database, and the embedding model (downloaded on first use)
- No GPU, no Docker
- For the answer step only: set `OPENROUTER_API_KEY` in the environment of the command that needs it. Search and indexing need no key.

## Run it

```bash
npm install
npm run crawl      # robots.txt -> sitemap -> data/raw/*.html (about 3 minutes for 157 pages)
npm run clean      # data/raw -> data/pages/*.md
npm run chunk      # data/pages -> data/chunks.jsonl
npm run index      # embed locally, write data/site.db (slow on CPU: about 27 minutes here)
npm run search -- "how do I enable CORS"
OPENROUTER_API_KEY=... npm run ask -- "how do I enable CORS"
OPENROUTER_API_KEY=... npm run eval -- --answers     # 30 questions + injection test; writes eval/results.json
npx tsx src/viewer.ts && PLAYWRIGHT=/path/to/playwright/index.mjs node src/shots.mjs   # screenshots
```

Settings (site, delay, user agent, models) are in `config.json`.

## Politeness

- Reads `robots.txt` first and logs it. Obeys Disallow and Crawl-delay if present.
- One connection, at least 1.1 s between requests, `Retry-After` honoured on 429 and 503, conditional requests (ETag) when the site sends one. FastAPI's docs send neither ETag nor Last-Modified, so a re-crawl re-fetches everything; the per-chunk content hash is what you diff.
- Generic user agent `nowisai-lab-crawler/0.1`. No personal details.
- No proxies, no CAPTCHA handling, no bypassing anything. If a site blocks you, stop.

## Layout

- `src/crawl.ts` sitemap, polite fetch, raw HTML cache
- `src/clean.ts` main article to Markdown, headings and code kept
- `src/chunk.ts` split on headings, then size; code blocks stay whole; every chunk gets a header (page title > heading path), a content hash, retrieved-at, licence and crawler name
- `src/embed.ts`, `src/index-build.ts` local embeddings; SQLite with sqlite-vec and FTS5
- `src/search.ts` hybrid search (reciprocal rank fusion)
- `src/ask.ts` answer from retrieved chunks only, `[n]` citations, citation check, "not found" path
- `src/eval.ts`, `eval/questions.json` 30 questions (5 cannot be answered from the site) plus the prompt-injection test
- `results.md` the measured numbers and what went wrong

## Licence

MIT for the code. The crawled documentation belongs to its authors under its own licence.
