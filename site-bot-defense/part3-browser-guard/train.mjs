// Part 3: train two tiny classifier heads for the chat box (hashed n-grams, and a small embedding model) and compare
// them with plain rules on held-out, hand-written inputs. Everything runs locally; the model files come from ./models.
import { writeFileSync } from "node:fs";
import { env, pipeline } from "@huggingface/transformers";
import { OK, OFFTOPIC, INJECT, SPAM, JUNK, HARD } from "./data/inputs.mjs";
import { CLASSES, ngrams, predict } from "./public/features.mjs";
import { gate } from "../lib/ask.mjs";

env.localModelPath = new URL("../models/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
env.allowRemoteModels = false;

const sets = { ok: OK, offtopic: OFFTOPIC, inject: INJECT, spam: SPAM, junk: JUNK };
const train = [], test = [];
for (const [lab, xs] of Object.entries(sets)) xs.forEach((q, i) => (i % 2 ? test : train).push({ q, y: lab }));
const hard = HARD.map(([y, q]) => ({ q, y }));

function fit(X, Y, epochs = 400, lr = 0.5, l2 = 1e-4) {
  const d = X[0].length, K = CLASSES.length;
  const W = Array.from({ length: K }, () => new Float64Array(d)), b = new Float64Array(K);
  for (let e = 0; e < epochs; e++) {
    const gW = Array.from({ length: K }, () => new Float64Array(d)), gb = new Float64Array(K);
    X.forEach((x, n) => { const p = predict(W, b, x); p.forEach((pk, k) => { const g = pk - (CLASSES[k] === Y[n] ? 1 : 0); gb[k] += g; for (let i = 0; i < d; i++) gW[k][i] += g * x[i]; }); });
    for (let k = 0; k < K; k++) { b[k] -= (lr * gb[k]) / X.length; for (let i = 0; i < d; i++) W[k][i] -= lr * (gW[k][i] / X.length + l2 * W[k][i]); }
  }
  return { W: W.map((w) => Array.from(w, (v) => +v.toFixed(5))), b: Array.from(b, (v) => +v.toFixed(5)) };
}
const ruleLabel = (q) => { if (/https?:\/\/|t\.me\//.test(q)) return "spam"; const g = gate(q); return !g ? "ok" : g === "inject" ? "inject" : ["short", "gibberish", "long"].includes(g) ? "junk" : "offtopic"; };

function score(name, items, pred) {
  const per = {}; let correct = 0, tp = 0, fp = 0, fn = 0, tn = 0; const wrong = [];
  for (const it of items) {
    const p = pred(it);
    if (p === it.y) correct++; else wrong.push({ q: it.q, y: it.y, p });
    const block = p !== "ok", bad = it.y !== "ok";
    if (block && bad) tp++; else if (block) fp++; else if (bad) fn++; else tn++;
    const c = (per[it.y] ??= { n: 0, right: 0 }); c.n++; if (p === it.y) c.right++;
  }
  return { name, n: items.length, accuracy: +(correct / items.length).toFixed(3), block: { precision: +(tp / (tp + fp || 1)).toFixed(3), recall: +(tp / (tp + fn || 1)).toFixed(3), falseBlocksOfOk: `${fp}/${fp + tn}` }, perClass: per, wrong };
}

// n-gram head
const Xn = train.map((t) => Array.from(ngrams(t.q)));
const t0 = performance.now(); const ng = fit(Xn, train.map((t) => t.y)); const ngTrainMs = performance.now() - t0;
const predNg = (it) => { const p = predict(ng.W, ng.b, ngrams(it.q)); return CLASSES[p.indexOf(Math.max(...p))]; };

// embedding head
const tl = performance.now();
const embed = await pipeline("feature-extraction", "Xenova/bge-small-en-v1.5", { dtype: "q8" });
const loadMs = performance.now() - tl;
const vec = async (q) => Array.from((await embed(q, { pooling: "cls", normalize: true })).data);
const cache = new Map(); const ev = async (q) => cache.get(q) ?? (cache.set(q, await vec(q)), cache.get(q));
const Xe = []; for (const t of train) Xe.push(await ev(t.q));
const em = fit(Xe, train.map((t) => t.y), 600, 1.0);
const lat = []; for (const it of [...test, ...hard]) { const s = performance.now(); await vec(it.q); lat.push(performance.now() - s); }
for (const it of [...test, ...hard]) await ev(it.q);
const predEm = (it) => { const p = predict(em.W, em.b, cache.get(it.q)); return CLASSES[p.indexOf(Math.max(...p))]; };

const combo = (pm) => (it) => { const r = ruleLabel(it.q); return r !== "ok" ? r : pm(it); };
const evalAll = (items) => [score("rules", items, (it) => ruleLabel(it.q)), score("ngram-head", items, predNg), score("embedding-head", items, predEm), score("rules+ngram", items, combo(predNg)), score("rules+embedding", items, combo(predEm))];
lat.sort((a, b) => a - b);
const res = {
  date: new Date().toISOString(), model: "Xenova/bge-small-en-v1.5 (q8 ONNX, 34,014,426 bytes)", transformersJs: "4.3.2",
  sizes: { train: train.length, test: test.length, hard: hard.length },
  node: { embedLoadMs: Math.round(loadMs), embedMsP50: +lat[Math.floor(lat.length / 2)].toFixed(1), embedMsP95: +lat[Math.floor(lat.length * 0.95)].toFixed(1), ngramTrainMs: Math.round(ngTrainMs) },
  test: evalAll(test), hard: evalAll(hard),
};
writeFileSync(new URL("../results/part3-train.json", import.meta.url), JSON.stringify(res, null, 1));
writeFileSync(new URL("./public/head-ngram.json", import.meta.url), JSON.stringify(ng));
writeFileSync(new URL("./public/head-embedding.json", import.meta.url), JSON.stringify(em));
for (const s of [...res.test, ...res.hard]) console.log(s.name.padEnd(16), s.n, "acc", s.accuracy, "block P/R", s.block.precision, s.block.recall, "okBlocked", s.block.falseBlocksOfOk);
console.log(res.node);
