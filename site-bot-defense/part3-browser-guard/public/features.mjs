// Shared by Node training and the browser page: hashed n-gram features and a softmax head.
export const CLASSES = ["ok", "offtopic", "inject", "spam", "junk"];
export const DIM = 4096;
function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
export function ngrams(text) {
  const t = ` ${String(text).toLowerCase().normalize("NFKC").replace(/\s+/g, " ")} `;
  const v = new Float32Array(DIM);
  for (let n = 3; n <= 5; n++) for (let i = 0; i + n <= t.length; i++) v[fnv("c" + t.slice(i, i + n)) % DIM] += 1;
  for (const w of t.match(/[a-z0-9']+/g) ?? []) v[fnv("w" + w) % DIM] += 2;
  if (/https?:\/\/|t\.me\//.test(t)) v[fnv("has-link") % DIM] += 4;
  let s = 0; for (const x of v) s += x * x; s = Math.sqrt(s) || 1;
  for (let i = 0; i < DIM; i++) v[i] /= s;
  return v;
}
export function predict(W, b, x) {
  const z = W.map((w, k) => { let s = b[k]; for (let i = 0; i < x.length; i++) s += w[i] * x[i]; return s; });
  const m = Math.max(...z); const e = z.map((v) => Math.exp(v - m)); const S = e.reduce((a, c) => a + c, 0);
  return e.map((v) => v / S);
}
