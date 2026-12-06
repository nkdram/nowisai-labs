// Redaction at capture: everything that becomes a span attribute passes through here first,
// so every backend (OTLP file, Phoenix, Langfuse) receives the same clean data.
const luhn = (digits: string) => {
  let sum = 0, alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (alt) { d *= 2; if (d > 9) d -= 9; }
    sum += d; alt = !alt;
  }
  return sum % 10 === 0;
};

const RULES: Array<[string, RegExp, ((m: string) => boolean)?]> = [
  ["secret", /\b(?:sk-[A-Za-z0-9_-]{16,}|sk-or-v1-[A-Za-z0-9]{20,}|gh[pousr]_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|xox[abpr]-[A-Za-z0-9-]{10,})\b/g],
  ["email", /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g],
  ["card", /\b(?:\d[ -]?){13,19}\b/g, (m) => luhn(m.replace(/\D/g, ""))],
  ["phone", /(?<![\w-])\+?\d{1,3}[ .-]?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}(?![\w-])/g],
];

export type RedactStats = Record<string, number>;
export const totals: RedactStats = {};

export function redactText(s: string, stats: RedactStats = totals): string {
  let out = s;
  for (const [kind, re, check] of RULES) {
    out = out.replace(re, (m) => {
      if (check && !check(m)) return m;
      stats[kind] = (stats[kind] ?? 0) + 1;
      return `[${kind}]`;
    });
  }
  return out;
}

export function redact<T>(v: T, stats: RedactStats = totals): T {
  if (typeof v === "string") return redactText(v, stats) as T;
  if (Array.isArray(v)) return v.map((x) => redact(x, stats)) as T;
  if (v && typeof v === "object") {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = redact(x, stats);
    return o as T;
  }
  return v;
}
