Rename the function `fetchUser` to `loadUser` everywhere in this project: the definition, every import and call, the comments and the README. After the rename, no file may contain the word `fetchUser` any more (the test file already uses the new name).

Also give `loadUser` an optional second argument `{ retries = 0 }`: when the lookup returns null and retries is above zero, it tries again, up to `retries` more times, and returns the first non-null result (or null at the end). Everything that used `fetchUser` must keep working and `test.mjs` must pass.
