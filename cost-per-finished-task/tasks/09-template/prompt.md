Implement `render(template, data)` in `template.mjs` (named export). A tiny mustache-style template engine.

- `{{path}}` is replaced by the value found at `path` in `data`, HTML-escaped (& < > " ' become &amp; &lt; &gt; &quot; &#39;).
- `{{{path}}}` (three braces) inserts the value without escaping.
- A path is dot-separated: `user.name`, and array positions work too (`items.0.title`).
- Spaces inside the braces are ignored (`{{ user.name }}`).
- A missing path, null and undefined render as an empty string. 0 renders "0", false renders "false", and numbers and booleans are converted with String().
- Text outside the braces is copied unchanged, including single braces.
- `\{{` (a backslash before the opening braces) outputs a literal `{{` and the tag is not processed: the text after it is copied as is, up to and including the closing braces.
- A tag that is never closed ("Hello {{name") is copied as plain text.
- Do not evaluate code or read anything from the prototype chain: `{{constructor.name}}` and `{{__proto__}}` render as an empty string.
