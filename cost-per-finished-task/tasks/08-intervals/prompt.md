The functions in `intervals.mjs` are buggy and `test.mjs` fails. Fix `intervals.mjs` (do not edit the tests). Intended behaviour, for intervals written as `[start, end]` pairs of numbers with start <= end:

- `mergeIntervals(list)` returns a new array of merged intervals sorted by start. Intervals that overlap OR touch (the end of one equals the start of the next) are merged. An interval fully inside another disappears into it. It must not change the input list or the interval arrays inside it. An interval with start > end throws a RangeError.
- `totalCovered(list)` returns the total length covered by the union of the intervals (touching ones are not counted twice).
- `gaps(list, lo, hi)` returns the uncovered parts of [lo, hi] as `[start, end]` pairs, sorted, with zero-length gaps left out.
