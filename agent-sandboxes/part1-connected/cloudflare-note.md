# Cloudflare (not run)
Cloudflare Containers run on Durable Objects; each deployed instance is a microVM. The docs' minimal example starts
`cloudflare/debian-trixie` with `enableInternet: false` and calls `container.exec([...])` from a Durable Object.
It needs a Workers Paid plan and Wrangler 4.141.0 or later, so it is described, not run. See the brief for citations.
