// Langfuse does not know OpenRouter slugs like "openai/gpt-4.1-nano", so cost comes back empty.
// This registers them as custom models (prices per token, list prices at the time of writing).
const base = process.env.LANGFUSE_BASE_URL!;
const auth = "Basic " + Buffer.from(`${process.env.LANGFUSE_PUBLIC_KEY}:${process.env.LANGFUSE_SECRET_KEY}`).toString("base64");
const models = [
  { modelName: "openai/gpt-4.1-nano", matchPattern: "(?i)^openai/gpt-4\.1-nano$", inputPrice: 0.1 / 1e6, outputPrice: 0.4 / 1e6 },
  { modelName: "openai/gpt-4.1-mini", matchPattern: "(?i)^openai/gpt-4\.1-mini$", inputPrice: 0.4 / 1e6, outputPrice: 1.6 / 1e6 },
];
for (const m of models) {
  const r = await fetch(`${base}/api/public/models`, { method: "POST", headers: { Authorization: auth, "Content-Type": "application/json" }, body: JSON.stringify({ ...m, unit: "TOKENS", tokenizerId: "openai" }) });
  console.log(m.modelName, r.status);
}
