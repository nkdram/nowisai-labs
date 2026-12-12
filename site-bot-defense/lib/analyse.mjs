// Turn a request log into what each kind of visitor cost, and classify clients from the log alone (no ground truth).
const TOOL_UA = /\b(curl|wget|python-requests|go-http-client|scrapy|node-fetch|axios)\b/i;

export function costByTruth(rows) {
  const t = {};
  for (const r of rows) {
    if (r.p === "/stats") continue;
    const x = (t[r.truth] ??= { requests: 0, blocked: 0, kb: 0, cpuMs: 0, accounts: 0, comments: 0, modelCalls: 0, usd: 0, peers: new Set() });
    x.requests++; if (r.block) x.blocked++;
    x.kb += r.bytes / 1024; x.cpuMs += (r.cpuUs ?? 0) / 1000; x.peers.add(r.peer);
    if (r.write === "account") x.accounts++;
    if (r.write === "comment") x.comments++;
    if (r.usd) { x.modelCalls++; x.usd += r.usd; }
  }
  const total = Object.values(t).reduce((n, x) => n + x.requests, 0);
  return Object.fromEntries(Object.entries(t).map(([k, x]) => [k, { ...x, peers: x.peers.size, share: +(x.requests / total).toFixed(3), kb: Math.round(x.kb), cpuMs: Math.round(x.cpuMs), usd: +x.usd.toFixed(4) }]));
}

/** Features per client key (the peer address), then plain rules. Returns per-peer verdicts. */
export function classify(rows) {
  const by = new Map();
  for (const r of rows) {
    if (r.p === "/stats") continue;
    const f = by.get(r.peer) ?? { peer: r.peer, n: 0, t0: r.ts, t1: r.ts, uas: new Set(), robots: 0, trap: 0, beacon: 0, pages: 0, loginFail: 0, login: 0, signup: 0, links: 0, ask: 0, askUsd: 0, posts: 0, truth: {} };
    f.n++; f.t0 = Math.min(f.t0, r.ts); f.t1 = Math.max(f.t1, r.ts); f.uas.add(r.ua);
    f.truth[r.truth] = (f.truth[r.truth] ?? 0) + 1;
    if (r.p === "/robots.txt") f.robots++;
    if (r.p.startsWith("/drafts/")) f.trap++;
    if (r.p === "/beacon") f.beacon++;
    if (r.m === "GET" && (r.p === "/" || r.p.startsWith("/posts/"))) f.pages++;
    if (r.p === "/login" && r.m === "POST") { f.login++; if (r.status === 401) f.loginFail++; }
    if (r.p === "/signup" && r.m === "POST") f.signup++;
    if (r.p === "/api/ask") { f.ask++; f.askUsd += r.usd; }
    by.set(r.peer, f);
  }
  const out = [];
  for (const f of by.values()) {
    const ua = [...f.uas][0] ?? "";
    const secs = Math.max(1, (f.t1 - f.t0) / 1000);
    const rps = f.n / secs;
    let verdict = "looks-human", why = "nothing unusual";
    if (/bot\/|\+https?:/i.test(ua)) { verdict = "declared-bot"; why = "says it is a bot"; }
    else if (TOOL_UA.test(ua)) { verdict = "script"; why = "HTTP library user agent"; }
    else if (f.trap) { verdict = "ignores-robots"; why = "fetched a Disallow path no page links to"; }
    else if (f.loginFail >= 3 && f.loginFail / f.login > 0.8) { verdict = "stuffing"; why = "mostly failed sign-ins"; }
    else if (f.login >= 1 && f.loginFail === f.login && f.pages <= f.login + 1 && f.beacon === 0) { verdict = "stuffing"; why = "only failed sign-ins, no reading"; }
    else if (f.ask > 10) { verdict = "ai-heavy"; why = "more than 10 AI questions"; }
    else if (f.n > 200 && rps > 3) { verdict = "flood"; why = `${rps.toFixed(0)} requests a second`; }
    else if (f.signup > 3) { verdict = "signup-burst"; why = "many sign-ups from one address"; }
    else if (f.pages >= 3 && f.beacon === 0) { verdict = "no-js-reader"; why = "reads pages, never runs JavaScript"; }
    const truth = Object.entries(f.truth).sort((a, b) => b[1] - a[1])[0][0];
    out.push({ peer: f.peer, truth, verdict, why, n: f.n, rps: +rps.toFixed(2), beacon: f.beacon, ask: f.ask });
  }
  return out;
}

export function confusion(verdicts) {
  // bot = anything but looks-human; count per peer and per request
  let tp = 0, fp = 0, fn = 0, tn = 0, rtp = 0, rfp = 0, rfn = 0, rtn = 0;
  const missed = {}, flaggedHumans = [];
  for (const v of verdicts) {
    const bot = v.truth !== "human", said = v.verdict !== "looks-human";
    if (bot && said) { tp++; rtp += v.n; } else if (!bot && said) { fp++; rfp += v.n; flaggedHumans.push(v); } else if (bot) { fn++; rfn += v.n; missed[v.truth] = (missed[v.truth] ?? 0) + 1; } else { tn++; rtn += v.n; }
  }
  return { peers: { tp, fp, fn, tn, precision: +(tp / (tp + fp)).toFixed(3), recall: +(tp / (tp + fn)).toFixed(3) }, requests: { tp: rtp, fp: rfp, fn: rfn, tn: rtn, recall: +(rtp / (rtp + rfn)).toFixed(3) }, missedByTruth: missed, flaggedHumans };
}
