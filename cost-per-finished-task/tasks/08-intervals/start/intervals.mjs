export function mergeIntervals(list) {
  const out = [];
  for (const iv of list) {
    const last = out[out.length - 1];
    if (last && iv[0] < last[1]) {
      last[1] = iv[1];
    } else {
      out.push(iv);
    }
  }
  return out;
}

export function totalCovered(list) {
  return mergeIntervals(list).reduce((sum, [a, b]) => sum + (b - a), 0);
}

export function gaps(list, lo, hi) {
  const merged = mergeIntervals(list);
  const out = [];
  let cursor = lo;
  for (const [a, b] of merged) {
    if (a > cursor) out.push([cursor, a]);
    cursor = b;
  }
  if (cursor < hi) out.push([cursor, hi]);
  return out;
}
