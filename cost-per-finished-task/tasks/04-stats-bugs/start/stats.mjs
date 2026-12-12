export function mean(xs) {
  return xs.reduce((a, b) => a + b) / xs.length;
}

export function median(xs) {
  xs.sort();
  const m = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[m] : (xs[m] + xs[m + 1]) / 2;
}

export function percentile(xs, p) {
  const s = xs.sort((a, b) => a - b);
  return s[Math.floor((p / 100) * s.length)];
}
