import { seed } from "../src/prompts.ts";
// Run once. Creates v1 of the four prompts, then v2 of crew/writer (label "candidate").
await seed(process.argv.includes("--v2") || process.argv.includes("--v2-only"), process.argv.includes("--v2-only"));
console.log("prompts seeded");
