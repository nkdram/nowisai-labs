function parse(v) {
  const m = typeof v === "string" && /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(v);
  if (!m) throw new TypeError("invalid version " + v);
  return { n: [+m[1], +m[2], +m[3]], pre: m[4] ? m[4].split(".") : [] };
}
export function compare(a, b) {
  const x = parse(a), y = parse(b);
  for (let i = 0; i < 3; i++) if (x.n[i] !== y.n[i]) return x.n[i] < y.n[i] ? -1 : 1;
  if (!x.pre.length && !y.pre.length) return 0;
  if (!x.pre.length) return 1;
  if (!y.pre.length) return -1;
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i], q = y.pre[i];
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    const pn = /^\d+$/.test(p), qn = /^\d+$/.test(q);
    if (pn && qn) { if (+p !== +q) return +p < +q ? -1 : 1; }
    else if (pn) return -1; else if (qn) return 1;
    else if (p !== q) return p < q ? -1 : 1;
  }
  return 0;
}
export function sortVersions(list) { return [...list].sort(compare); }
export function maxSatisfying(list, range) {
  const m = /^\^(\d+\.\d+\.\d+)$/.exec(range);
  if (!m) throw new TypeError("caret range expected");
  const lo = m[1], [a, b, c] = lo.split(".").map(Number);
  const ok = (v) => {
    const p = parse(v); if (p.pre.length) return false;
    if (compare(v, lo) < 0) return false;
    if (a > 0) return p.n[0] === a;
    if (b > 0) return p.n[0] === 0 && p.n[1] === b;
    return p.n[0] === 0 && p.n[1] === 0 && p.n[2] === c;
  };
  const hits = list.filter(ok).sort(compare);
  return hits.length ? hits[hits.length - 1] : null;
}
