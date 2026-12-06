// On-device masking. Runs before anything leaves the browser.
// Deliberately simple and readable: spoken-form normalisation, regexes, a Luhn check
// for card numbers and a cue-word rule for names. It is a demo, not a complete PII engine.

const NUM = { zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9" };

// Speech-to-text writes "jane dot porter at example dot com" and "four two four two".
export function normaliseSpoken(text) {
  let t = text;
  t = t.replace(/\b([a-z0-9._-]+(?:\s+dot\s+[a-z0-9_-]+)*)\s+at\s+([a-z0-9-]+(?:\s+dot\s+[a-z]{2,})+)\b/gi, (m, user, domain) => {
    const u = user.replace(/\s+dot\s+/gi, ".");
    const d = domain.replace(/\s+dot\s+/gi, ".");
    return `${u}@${d}`.toLowerCase();
  });
  t = t.replace(/\b((?:zero|oh|one|two|three|four|five|six|seven|eight|nine)(?:[\s,-]+(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)){2,})\b/gi, (m) =>
    m.split(/[\s,-]+/).map((w) => NUM[w.toLowerCase()]).join(""),
  );
  // Whisper sometimes writes spoken digits as "4.2.4.2". Collapse single digits split by dots or spaces.
  t = t.replace(/\b\d(?:[.\s-]\d\b){3,}/g, (m) => m.replace(/\D/g, ""));
  return t;
}

// Fail closed: after masking, anything that still looks like contact data or a long number blocks the hand-off.
// Speech-to-text mishears ("jane.porteredexample.com"), so a second, looser check catches what the strict ones missed.
const RESIDUAL = [
  { why: "domain-like token", re: /\b[\w.-]+\.(?:com|net|org|io|dev|co|uk|de|fr|in)\b/i },
  { why: "@ sign", re: /@/ },
  { why: "4+ digit number", re: /\d{4,}/ },
];
export function residualRisk(masked) {
  return RESIDUAL.filter((r) => r.re.test(masked.replace(/\{\{[A-Z_0-9]+\}\}/g, ""))).map((r) => r.why);
}

function luhn(digits) {
  let sum = 0;
  let dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = Number(digits[i]);
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 === 0;
}

const DETECTORS = [
  { kind: "EMAIL", re: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi },
  { kind: "CARD", re: /\b(?:\d[ -]?){13,19}\b/g, ok: (m) => luhn(m.replace(/\D/g, "")) },
  { kind: "CARD_LAST4", re: /(?<=\b(?:card|visa|mastercard|amex)\b[^.]{0,20}?\b(?:ends?|ending)\s+(?:in|with)\s+)\d{4}\b/gi },
  // Cue-word rule: whatever follows "my email is" is treated as an email, even if speech-to-text garbled it.
  { kind: "EMAIL", re: /(?<=\bemail(?: address)? is\s+)[^\s,;]+?(?=[.,;]?(?:\s|$))/gi },
  { kind: "PHONE", re: /\+?\d[\d\s().-]{8,}\d/g },
  { kind: "NAME", re: /(?<=\b(?:this is|my name is|i am|i'm)\s+)[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?/g },
];

export function mask(rawText) {
  const text = normaliseSpoken(rawText);
  const vault = new Map(); // placeholder -> real value; never leaves the page
  const counters = {};
  const spans = [];
  for (const d of DETECTORS) {
    for (const m of text.matchAll(d.re)) {
      if (d.ok && !d.ok(m[0])) continue;
      const start = m.index;
      const end = start + m[0].length;
      if (spans.some((s) => start < s.end && end > s.start)) continue; // first detector wins
      spans.push({ start, end, kind: d.kind, value: m[0] });
    }
  }
  spans.sort((a, b) => a.start - b.start);
  let out = "";
  let at = 0;
  for (const s of spans) {
    counters[s.kind] = (counters[s.kind] || 0) + 1;
    const ph = `{{${s.kind}_${counters[s.kind]}}}`;
    vault.set(ph, s.value);
    out += text.slice(at, s.start) + ph;
    at = s.end;
  }
  out += text.slice(at);
  return { normalised: text, masked: out, vault, found: spans.map((s) => s.kind) };
}

export function unmask(text, vault) {
  return text.replace(/\{\{[A-Z_0-9]+\}\}/g, (ph) => vault.get(ph) ?? ph);
}
