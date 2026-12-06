---
name: skills/write-tests
version: 2
---
Skill: every change ships with a test file next to the code, run with node:test and node:assert/strict.
Skill: cover the happy path, one empty input, and one tricky input (unicode, mixed case, punctuation runs, or repeated separators).
Skill: tests must be deterministic: no network, no clock, no randomness.
Skill: keep test names as plain sentences that say what should happen.
Skill: a test file imports the module under test with a relative path and the .js extension.
