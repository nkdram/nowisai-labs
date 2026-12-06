import { langfuse } from "../src/prompts.ts";
// A human review score, stored through the API (the UI "Annotate" button writes the same kind of score).
const traceId = process.argv[2];
langfuse.score.create({ traceId, name: "manual_review", value: "good", dataType: "CATEGORICAL", comment: "Read the guide, looks right", id: `${traceId}-manual` });
await langfuse.flush();
console.log("ok");
