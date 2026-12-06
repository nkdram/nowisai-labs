// Local embeddings with transformers.js (ONNX, CPU). bge-small-en-v1.5: 384 dims, CLS pooling, query prefix.
import { pipeline, env } from "@huggingface/transformers";
import { config } from "./lib.js";
env.allowLocalModels = false;
export const DIM = 384;
export const QUERY_PREFIX = "Represent this sentence for searching relevant passages: ";
let extractor: Awaited<ReturnType<typeof pipeline>> | undefined;
export async function embed(texts: string[]): Promise<Float32Array[]> {
  extractor ??= await pipeline("feature-extraction", config.embedModel, { dtype: "q8" });
  const out: Float32Array[] = [];
  for (let i = 0; i < texts.length; i += 16) {
    const t = await (extractor as any)(texts.slice(i, i + 16), { pooling: "cls", normalize: true });
    for (const v of t.tolist()) out.push(Float32Array.from(v as number[]));
  }
  return out;
}
export const embedQuery = async (q: string) => (await embed([QUERY_PREFIX + q]))[0];
