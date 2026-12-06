import { readFile, readdir, mkdir, writeFile } from "node:fs/promises";
import { tool } from "ai";
import { z } from "zod";

const NOTES = new URL("../data/release-notes/", import.meta.url);
const OUT = new URL("../out/", import.meta.url);

/** The flaky tool: throws once for the flagged version, then works. Reset per run. */
export function makeTools(opts: { flakyVersion?: string }) {
  let armed = Boolean(opts.flakyVersion);
  return {
    fetch_release_notes: tool({
      description: "Return the cached release notes for one ky version, for example v2.1.0.",
      inputSchema: z.object({ version: z.string() }),
      execute: async ({ version }) => {
        if (armed && version === opts.flakyVersion) {
          armed = false;
          throw new Error(`upstream timeout while fetching notes for ${version} (simulated)`);
        }
        return await readFile(new URL(`${version}.md`, NOTES), "utf8");
      },
    }),
    search_notes: tool({
      description: "Search every cached release note for a word. Returns matching lines with the file name.",
      inputSchema: z.object({ query: z.string() }),
      execute: async ({ query }) => {
        const hits: string[] = [];
        for (const f of await readdir(NOTES)) {
          const text = await readFile(new URL(f, NOTES), "utf8");
          for (const line of text.split("\n")) if (line.toLowerCase().includes(query.toLowerCase())) hits.push(`${f}: ${line.trim()}`);
        }
        return hits.slice(0, 15).join("\n") || "no matches";
      },
    }),
    calc_semver_gap: tool({
      description: "Compare two semver strings and say whether the gap is major, minor or patch. No model involved.",
      inputSchema: z.object({ from: z.string(), to: z.string() }),
      execute: async ({ from, to }) => {
        const p = (v: string) => v.replace(/^v/, "").split(".").map(Number);
        const [a, b] = [p(from), p(to)];
        return { gap: b[0] !== a[0] ? "major" : b[1] !== a[1] ? "minor" : "patch" };
      },
    }),
    write_file: tool({
      description: "Write the finished guide to out/<name>.md.",
      inputSchema: z.object({ name: z.string().regex(/^[a-z0-9-]+$/), text: z.string() }),
      execute: async ({ name, text }) => {
        await mkdir(OUT, { recursive: true });
        await writeFile(new URL(`${name}.md`, OUT), text);
        return { written: `out/${name}.md`, bytes: text.length };
      },
    }),
  };
}
