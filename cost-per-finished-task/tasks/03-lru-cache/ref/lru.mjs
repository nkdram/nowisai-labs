export class LRUCache {
  #cap; #m = new Map(); #onEvict;
  constructor(capacity, opts = {}) {
    if (!Number.isInteger(capacity) || capacity < 1) throw new RangeError("capacity");
    this.#cap = capacity; this.#onEvict = opts.onEvict;
  }
  get size() { return this.#m.size; }
  get(k) { if (!this.#m.has(k)) return undefined; const v = this.#m.get(k); this.#m.delete(k); this.#m.set(k, v); return v; }
  peek(k) { return this.#m.get(k); }
  has(k) { return this.#m.has(k); }
  set(k, v) {
    if (this.#m.has(k)) this.#m.delete(k);
    this.#m.set(k, v);
    if (this.#m.size > this.#cap) { const [ok, ov] = this.#m.entries().next().value; this.#m.delete(ok); this.#onEvict?.(ok, ov); }
    return this;
  }
  delete(k) { return this.#m.delete(k); }
  keys() { return [...this.#m.keys()]; }
}
