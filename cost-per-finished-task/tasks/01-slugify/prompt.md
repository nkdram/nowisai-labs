Implement `slugify(input, opts)` in `slugify.mjs` (named export).

- Lower-case the text and remove accents (so "Crème Brûlée" becomes "creme-brulee").
- Every run of characters that are not a-z or 0-9 becomes a single hyphen.
- No leading or trailing hyphens.
- `opts.maxLength` (optional, a positive integer): cut the result to at most that many characters, then remove any hyphen the cut left at the end.
- An input with nothing usable returns "".
- A non-string input throws a TypeError.
