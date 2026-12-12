Implement `parseCsv(text)` and `parseCsvObjects(text)` in `csv.mjs` (named exports).

`parseCsv` returns an array of rows, each row an array of strings.
- Fields are separated by commas; rows end with "\n" or "\r\n".
- A field may be wrapped in double quotes. Inside quotes, commas and line breaks are part of the field, and "" is one literal double quote.
- Empty fields are "" ("a,,b" has three fields).
- A blank line is a row with one empty field: "a\n\nb" gives [["a"], [""], ["b"]]. Only a single line break at the very end of the text is ignored, so "a\n" gives [["a"]] and "a\n\n" gives [["a"], [""]]. An empty text (zero characters) returns [].
- A text that is just an empty quoted field, `""`, gives [[""]].
- A quote that is never closed throws a SyntaxError.

`parseCsvObjects` uses the first row as header names and returns an array of objects. A row with fewer fields than the header fills the missing ones with ""; a row with more fields throws a RangeError. Rows that are completely empty (a blank line) are skipped.
