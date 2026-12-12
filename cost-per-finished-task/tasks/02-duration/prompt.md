Implement `parseDuration(text)` in `duration.mjs` (named export). It returns a number of milliseconds.

- Units: `w` (7 days), `d`, `h`, `m`, `s`, `ms`. Example: "1h 30m" is 5400000, "2d 3h" is 183600000, "250ms" is 250.
- Parts can be in any order, separated by optional spaces ("1h30m" works), and a repeated unit adds up ("1m 30s 1m" is 150000).
- Numbers may have decimals ("1.5h" is 5400000).
- Anything else throws a TypeError: an empty or blank string, an unknown unit ("5 minutes", "1x"), a number without a unit ("90"), a unit without a number, a negative number, or a non-string input.
