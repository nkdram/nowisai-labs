Implement `mapLimit(items, limit, fn)` in `maplimit.mjs` (named export). It maps an array through the async function `fn(item, index)` with at most `limit` calls running at the same time.

- It returns a promise of the results in the same order as `items`, no matter which call finishes first.
- Calls start in order as soon as a slot is free (do not wait for a whole batch to finish).
- If any call rejects, the returned promise rejects with that first error, and no new calls are started after it.
- `limit` must be an integer of at least 1, otherwise it throws a RangeError (as a rejected promise is fine too, but a synchronous throw is not: use an `async function`).
- An empty array resolves to [].
- `items` is read once; do not change it.
