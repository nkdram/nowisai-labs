const need = (xs) => { if (!xs.length) throw new RangeError("empty"); };
const sorted = (xs) => [...xs].sort((a, b) => a - b);
export function mean(xs) { need(xs); return xs.reduce((a, b) => a + b, 0) / xs.length; }
export function median(xs) { need(xs); const s = sorted(xs), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
export function percentile(xs, p) {
  need(xs); if (!(p >= 0 && p <= 100)) throw new RangeError("p");
  const s = sorted(xs); const r = Math.min(s.length, Math.max(1, Math.ceil((p / 100) * s.length))); return s[r - 1];
}
