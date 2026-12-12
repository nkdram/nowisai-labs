export const calls = { n: 0 };
const table = new Map([[1, { id: 1, name: "Ada" }], [2, { id: 2, name: "Linus" }]]);
let flaky = 0;

// Used by fetchUser. Id 3 only answers on the third try.
export function lookup(id) {
  calls.n++;
  if (id === 3) { flaky++; return flaky >= 3 ? { id: 3, name: "Grace" } : null; }
  return table.get(id) ?? null;
}
export function resetFlaky() { flaky = 0; calls.n = 0; }
