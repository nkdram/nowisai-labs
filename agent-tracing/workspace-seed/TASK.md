# Task
Add `maskEmail(text)` to `src/mask.js` (named export).
It replaces the local part of every email address in `text` with its first character followed by `***`, and keeps the domain.
Example: "write to jane.doe@example.com" -> "write to j***@example.com".
Add tests in `src/mask.test.js` (node:test). `data/support-tickets.sample.txt` shows realistic input.
