// Personal-data detectors: patterns, checked by checksums and context words.
// Two modes so we can measure the difference: 'naive' (patterns only) and 'checked'.
import { createHmac } from 'node:crypto';

export const luhnValid = (digits) => { const d = digits.replace(/\D/g, ''); if (d.length < 13 || d.length > 19) return false;
  let sum = 0; for (let i = 0; i < d.length; i++) { let x = +d[d.length - 1 - i]; if (i % 2) { x *= 2; if (x > 9) x -= 9; } sum += x; } return sum % 10 === 0; };
export const ibanValid = (s) => { const v = s.replace(/\s/g, '').toUpperCase(); if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(v)) return false;
  const r = (v.slice(4) + v.slice(0, 4)).replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55)); let rem = 0; for (const ch of r) rem = (rem * 10 + +ch) % 97; return rem === 1; };

const near = (text, idx, words, span = 30) => words.test(text.slice(Math.max(0, idx - span), idx).toLowerCase());

const RULES = [
  { type: 'EMAIL', re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g },
  { type: 'IBAN', re: /\b[A-Z]{2}\d{2}(?:\s?[A-Z0-9]{4}){2,7}\s?[A-Z0-9]{1,4}\b/g, check: (m) => ibanValid(m) },
  { type: 'CARD', re: /\b(?:\d[ -]?){12,18}\d\b/g, check: (m) => luhnValid(m) },
  { type: 'PHONE', re: /(?:\+\d{1,3}\s?)?(?:\(\d{3}\)\s?|\d{3,4}[\s-]?)\d{3}[\s-]?\d{3,4}\b|\+44\s?7\d{3}\s?\d{6}/g,
    context: /(call|phone|tel|mobile|reach|text|whatsapp)\W/ },
  { type: 'DOB', re: /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g, context: /(birth|born|dob|birthday)/ },
  { type: 'PERSON', re: /\b[A-Z][a-z]+(?:[ '-][A-Z][a-z]+){1,2}\b/g, context: /(thanks,|regards,|my name is|name:|i am|i'm|this is|cheers,|hi|hello|dear)\s*$/, ctxSpan: 14 },
];

/** Returns [{type,start,end,value}] for one text. */
export function detect(text, mode = 'checked') {
  const found = [];
  for (const r of RULES) {
    for (const m of text.matchAll(r.re)) {
      const value = m[0].trim(); const start = m.index, end = m.index + m[0].length;
      if (mode === 'checked') {
        if (r.check && !r.check(value)) continue;
        if (r.context && !near(text, start, r.context, r.ctxSpan ?? 30)) continue;
      } else if (r.type === 'PERSON') continue; // naive mode has no way to find names without context
      if (found.some((f) => start < f.end && end > f.start)) continue; // earlier rules win overlaps
      found.push({ type: r.type, start, end, value });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

/** Replace each finding with a stable pseudonym token; values go to the vault, never downstream. */
export function pseudonymize(text, findings, vault, salt) {
  let out = '', last = 0;
  for (const f of findings) {
    const token = `<${f.type}_${createHmac('sha256', salt).update(f.type + ':' + f.value.replace(/\s/g, '').toLowerCase()).digest('hex').slice(0, 6)}>`;
    vault.set(token, f.value);
    out += text.slice(last, f.start) + token; last = f.end;
  }
  return out + text.slice(last);
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A regex that matches `value` only as a whole word (not inside a longer word, email or number). */
export const wholeWord = (value, flags = '') => new RegExp(`(?<![\\w@.])${esc(value)}(?![\\w@])`, flags);
