const U = { w: 604800000, d: 86400000, h: 3600000, m: 60000, s: 1000, ms: 1 };
export function parseDuration(text) {
  if (typeof text !== "string" || !text.trim()) throw new TypeError("bad duration");
  const re = /^\s*(?:(\d+(?:\.\d+)?)\s*(ms|w|d|h|m|s)\s*)+$/;
  if (!re.test(text)) throw new TypeError("bad duration");
  let total = 0;
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*(ms|w|d|h|m|s)/g)) total += parseFloat(m[1]) * U[m[2]];
  return Math.round(total);
}
