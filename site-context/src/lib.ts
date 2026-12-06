import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, "..");
export const DATA = path.join(ROOT, "data");
export const RAW = path.join(DATA, "raw");
export const PAGES = path.join(DATA, "pages");
export const DB_PATH = path.join(DATA, "site.db");
export const config = JSON.parse(fs.readFileSync(path.join(ROOT, "config.json"), "utf8")) as {
  site: string; sitemap: string; userAgent: string; minDelayMs: number; excludePrefixes: string[];
  licence: string; embedModel: string; answerModel: string;
};
export const slugOf = (url: string) => (new URL(url).pathname.replace(/^\/|\/$/g, "") || "index").replace(/\//g, "__");
export const urlOfSlug = (slug: string) => config.site + "/" + (slug === "index" ? "" : slug.replace(/__/g, "/") + "/");
export const mkdir = (d: string) => fs.mkdirSync(d, { recursive: true });
