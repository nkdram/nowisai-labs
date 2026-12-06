/**
 * Collapse runs of whitespace into single spaces.
 * @example normalizeWhitespace("a   b") // "a b"
 */
export function normalizeWhitespace(text) {
  if (typeof text !== "string") throw new TypeError("text must be a string");
  return text.replace(/\s+/g, " ").trim();
}
