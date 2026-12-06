import { readFile } from "node:fs/promises";
import { LangfuseClient } from "@langfuse/client";

export const langfuse = new LangfuseClient();
const dir = new URL("../prompts/", import.meta.url);

export const PROMPTS = [
  { name: "crew/planner", file: "crew-planner.md" },
  { name: "crew/researcher", file: "crew-researcher.md" },
  { name: "crew/writer", file: "crew-writer.v1.md" },
  { name: "crew/reviewer", file: "crew-reviewer.md" },
];

export async function seed(includeWriterV2: boolean, v2Only = false) {
  for (const p of v2Only ? [] : PROMPTS) {
    const prompt = await readFile(new URL(p.file, dir), "utf8");
    await langfuse.prompt.create({ name: p.name, type: "text", prompt, labels: ["production"] });
  }
  if (includeWriterV2) {
    const prompt = await readFile(new URL("crew-writer.v2.md", dir), "utf8");
    await langfuse.prompt.create({ name: "crew/writer", type: "text", prompt, labels: ["candidate"] });
    // v2 stays on the "candidate" label; pass --prompt-version 2 to use it, or move the production label in the UI.
  }
}

/** Fetch a prompt by label (default production) or by an explicit version. */
export const getPrompt = (name: string, version?: number) =>
  version ? langfuse.prompt.get(name, { version, cacheTtlSeconds: 0 }) : langfuse.prompt.get(name, { label: "production", cacheTtlSeconds: 0 });
