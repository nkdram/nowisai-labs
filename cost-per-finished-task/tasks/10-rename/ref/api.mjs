import { lookup } from "./db.mjs";

// loadUser: returns the user record or null.
export function loadUser(id, { retries = 0 } = {}) {
  let u = lookup(id);
  for (let i = 0; i < retries && u === null; i++) u = lookup(id);
  return u;
}
