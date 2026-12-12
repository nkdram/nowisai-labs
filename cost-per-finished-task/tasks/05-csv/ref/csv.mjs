export function parseCsv(text) {
  const rows = []; let row = [], f = "", q = false, i = 0, any = false;
  while (i < text.length) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { f += '"'; i += 2; continue; } q = false; i++; continue; }
      f += c; i++; continue;
    }
    if (c === '"') { q = true; i++; any = true; continue; }
    if (c === ",") { row.push(f); f = ""; i++; any = true; continue; }
    if (c === "\r" && text[i + 1] === "\n") i++;
    if (c === "\n" || c === "\r") { row.push(f); rows.push(row); row = []; f = ""; any = false; i++; continue; }
    f += c; i++; any = true;
  }
  if (q) throw new SyntaxError("unclosed quote");
  if (any || f !== "" || row.length) { row.push(f); rows.push(row); }
  return rows;
}
export function parseCsvObjects(text) {
  const rows = parseCsv(text); if (!rows.length) return [];
  const [h, ...rest] = rows;
  return rest.filter((r) => !(r.length === 1 && r[0] === "")).map((r) => {
    if (r.length > h.length) throw new RangeError("too many fields");
    return Object.fromEntries(h.map((k, i) => [k, r[i] ?? ""]));
  });
}
