const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
function get(data, path) {
  let cur = data;
  for (const k of path.split(".")) {
    if (cur === null || cur === undefined) return "";
    if (!Object.prototype.hasOwnProperty.call(Object(cur), k)) { if (typeof cur === "string" && k === "length") { cur = cur.length; continue; } return ""; }
    cur = cur[k];
  }
  return cur === null || cur === undefined ? "" : String(cur);
}
export function render(template, data) {
  let out = "", i = 0;
  while (i < template.length) {
    if (template.startsWith("\\{{", i)) {
      const end = template.indexOf("}}", i + 3);
      if (end === -1) { out += "{{" + template.slice(i + 3); break; }
      out += "{{" + template.slice(i + 3, end + 2); i = end + 2; continue;
    }
    if (template.startsWith("{{{", i)) {
      const end = template.indexOf("}}}", i + 3);
      if (end !== -1) { out += get(data, template.slice(i + 3, end).trim()); i = end + 3; continue; }
    }
    if (template.startsWith("{{", i)) {
      const end = template.indexOf("}}", i + 2);
      if (end === -1) { out += template.slice(i); break; }
      out += get(data, template.slice(i + 2, end).trim()).replace(/[&<>"']/g, (c) => ESC[c]); i = end + 2; continue;
    }
    out += template[i++];
  }
  return out;
}
