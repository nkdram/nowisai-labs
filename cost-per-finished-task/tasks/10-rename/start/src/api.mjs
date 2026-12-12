import { lookup } from "./db.mjs";

// fetchUser: returns the user record or null.
export function fetchUser(id) {
  return lookup(id);
}
