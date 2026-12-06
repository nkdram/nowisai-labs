import { DatabaseSync } from "node:sqlite";
import { createRequire } from "node:module";
import { DB_PATH } from "./lib.js";
const require = createRequire(import.meta.url);
export function openDb(path = DB_PATH) {
  const db = new DatabaseSync(path, { allowExtension: true });
  db.loadExtension(require("sqlite-vec").getLoadablePath());
  return db;
}
