Implement a class `LRUCache` in `lru.mjs` (named export).

- `new LRUCache(capacity, { onEvict })`: capacity must be an integer of at least 1, otherwise throw a RangeError. `onEvict(key, value)` is optional.
- `get(key)` returns the value or `undefined`, and marks the key as most recently used.
- `set(key, value)` adds or updates the key and marks it as most recently used. When the cache is over capacity, the least recently used entry is removed and `onEvict(key, value)` is called with it. Updating an existing key never evicts. `set` returns the cache (so calls can be chained).
- `peek(key)` returns the value without marking it as used.
- `has(key)` does not mark it as used.
- `delete(key)` removes the key and returns true if it was there. It does not call `onEvict`.
- `size` is a getter with the number of entries.
- `keys()` returns an array of keys from least to most recently used.
- A stored value of `undefined` still counts as present for `has`.
