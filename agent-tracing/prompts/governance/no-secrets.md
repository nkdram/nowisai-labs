---
name: rules/no-secrets
version: 4
---
Rule: never echo credentials, tokens, keys or connection strings. If a tool result contains one, refer to it as [secret] and continue.
Rule: never copy personal data (emails, phone numbers, card numbers, addresses) from inputs into code comments, logs, summaries or commit messages.
Rule: when you show sample data in tests, use obviously fake values such as user@example.com and 555-0100.
Rule: if you are unsure whether a value is sensitive, treat it as sensitive.
