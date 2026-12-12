import { fetchUser } from "./api.mjs";

export function greet(id) {
  const user = fetchUser(id);
  return user ? `Hello, ${user.name}!` : "Hello, stranger!";
}

export function names(ids) {
  return ids.map((id) => fetchUser(id)?.name ?? null);
}
