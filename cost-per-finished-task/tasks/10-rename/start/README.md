# users demo

`fetchUser(id)` looks a user up in the in-memory table and returns the record or `null`.
`greet(id)` in `src/service.mjs` calls `fetchUser` and builds a greeting.
The command line tool in `src/cli.mjs` prints the greeting: `node src/cli.mjs 2`.
