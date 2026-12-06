// Local, in-process embeddings and reranking with transformers.js (ONNX on CPU).
// Same models are used by every approach, so retrieval differences come from the method, not the model.
import { pipeline, AutoTokenizer, AutoModelForSequenceClassification, env } from '@huggingface/transformers';

env.allowLocalModels = false;
export const EMBED_MODEL = 'Xenova/all-MiniLM-L6-v2';
export const RERANK_MODEL = 'Xenova/ms-marco-MiniLM-L-6-v2';

let extractor;
export async function embed(texts) {
  extractor ??= await pipeline('feature-extraction', EMBED_MODEL, { dtype: 'q8' });
  const out = [];
  for (let i = 0; i < texts.length; i += 32) {
    const t = await extractor(texts.slice(i, i + 32), { pooling: 'mean', normalize: true });
    out.push(...t.tolist());
  }
  return out.map((v) => Float32Array.from(v));
}

export function cosine(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }

export function topK(queryVec, items, k, vecOf = (x) => x.vec) {
  return items.map((it) => ({ it, score: cosine(queryVec, vecOf(it)) })).sort((a, b) => b.score - a.score).slice(0, k);
}

let tok, model;
/** Cross-encoder rerank: returns docs sorted by relevance to the query. */
export async function rerank(query, docs, textOf = (d) => d.text) {
  tok ??= await AutoTokenizer.from_pretrained(RERANK_MODEL);
  model ??= await AutoModelForSequenceClassification.from_pretrained(RERANK_MODEL, { dtype: 'q8' });
  const inputs = tok(new Array(docs.length).fill(query), { text_pair: docs.map(textOf), padding: true, truncation: true });
  const { logits } = await model(inputs);
  const scores = logits.tolist().map((r) => r[0]);
  return docs.map((d, i) => ({ d, score: scores[i] })).sort((a, b) => b.score - a.score);
}
