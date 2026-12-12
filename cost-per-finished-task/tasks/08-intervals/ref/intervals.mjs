export function mergeIntervals(list) {
  for (const [a, b] of list) if (a > b) throw new RangeError("bad interval");
  const s = list.map((iv) => [...iv]).sort((x, y) => x[0] - y[0]);
  const out = [];
  for (const iv of s) {
    const last = out[out.length - 1];
    if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]); else out.push(iv);
  }
  return out;
}
export function totalCovered(list) { return mergeIntervals(list).reduce((t, [a, b]) => t + (b - a), 0); }
export function gaps(list, lo, hi) {
  const out = []; let cur = lo;
  for (const [a, b] of mergeIntervals(list)) {
    if (b <= cur) continue;
    if (a > cur) out.push([cur, Math.min(a, hi)]);
    cur = Math.max(cur, b);
    if (cur >= hi) break;
  }
  if (cur < hi) out.push([cur, hi]);
  return out.filter(([a, b]) => b > a);
}
