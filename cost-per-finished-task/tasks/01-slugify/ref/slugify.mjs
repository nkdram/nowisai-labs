export function slugify(input, opts = {}) {
  if (typeof input !== "string") throw new TypeError("string expected");
  let s = input.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (opts.maxLength) s = s.slice(0, opts.maxLength).replace(/-+$/g, "");
  return s;
}
