The functions in `stats.mjs` are buggy and `test.mjs` fails. Fix `stats.mjs` (do not edit the tests). The intended behaviour:

- `mean(xs)`: arithmetic mean.
- `median(xs)`: numeric median; for an even count it is the mean of the two middle values.
- `percentile(xs, p)`: nearest-rank percentile, rank = ceil(p / 100 * n), clamped to 1..n, so p = 0 gives the minimum and p = 100 the maximum. `p` outside 0..100 throws a RangeError.
- None of the functions may change the array they are given. All of them sort numerically, not as strings.
- An empty array throws a RangeError in all three functions.
