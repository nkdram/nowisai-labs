// Browser side of the split. Everything in this file runs on the visitor's device.
// The AI SDK is used here too: transcribe() and embed() with the transformers.js provider,
// and generateText() with Chrome's built-in model when the Prompt API is available.
import { transcribe, embed, embedMany, cosineSimilarity, generateText, Output } from "ai";
import { transformersJS } from "@browser-ai/transformers-js";
import { browserAI } from "@browser-ai/core";
import { z } from "zod";
import { mask, unmask, residualRisk } from "./mask.js";
import { EXEMPLARS, EVAL } from "./intents.js";

const qs = new URLSearchParams(location.search);
const DEVICE = qs.get("device") || ("gpu" in navigator ? "webgpu" : "wasm");
const BASELINE = qs.get("baseline") === "1";
const WITH_LLM = qs.get("llm") === "1";
const R = { device: DEVICE, stages: [], env: {}, notes: [] };
window.__results = R;

const $ = (s) => document.querySelector(s);
const now = () => performance.now();
function stage(name, ms, detail = "", where = "browser") {
  R.stages.push({ name, ms: Math.round(ms), where, detail });
  const tr = document.createElement("tr");
  tr.innerHTML = `<td>${name}</td><td class="${where}">${where}</td><td class="num">${Math.round(ms)} ms</td><td>${detail}</td>`;
  $("#timeline tbody").appendChild(tr);
}
const show = (id, v) => { $(id).textContent = typeof v === "string" ? v : JSON.stringify(v, null, 2); };

async function envInfo() {
  R.env.userAgent = navigator.userAgent;
  R.env.webgpu = "gpu" in navigator;
  if (navigator.gpu) {
    const a = await navigator.gpu.requestAdapter().catch(() => null);
    R.env.adapter = a ? (a.info ? `${a.info.vendor} ${a.info.architecture} ${a.info.description || ""}`.trim() : "adapter") : "none";
  }
  R.env.promptApi = typeof LanguageModel !== "undefined" ? await LanguageModel.availability().catch((e) => `error: ${e.message}`) : "LanguageModel not defined";
  show("#env", R.env);
}

async function speechToText(bytes) {
  const model = transformersJS.transcription("onnx-community/whisper-tiny.en", { device: DEVICE, maxNewTokens: 128 });
  let t = now();
  const cold = await transcribe({ model, audio: bytes });
  stage("Whisper tiny.en: load + first transcript", now() - t, `${(bytes.length / 32000).toFixed(1)} s of audio`);
  t = now();
  const warm = await transcribe({ model, audio: bytes });
  stage("Whisper tiny.en: warm transcript", now() - t);
  R.transcript = warm.text.trim();
  return R.transcript;
}

async function buildRouter() {
  const model = transformersJS.embedding("Xenova/all-MiniLM-L6-v2", { device: DEVICE });
  const labels = Object.entries(EXEMPLARS).flatMap(([intent, xs]) => xs.map((x) => ({ intent, x })));
  let t = now();
  const { embeddings } = await embedMany({ model, values: labels.map((l) => l.x) });
  stage("MiniLM: load + embed 18 exemplars", now() - t);
  const route = async (text) => {
    const { embedding } = await embed({ model, value: text });
    let best = { score: -1 };
    labels.forEach((l, i) => {
      const score = cosineSimilarity(embedding, embeddings[i]);
      if (score > best.score) best = { intent: l.intent, score };
    });
    return best;
  };
  // Score the router on a held-out set and time each query.
  const times = [];
  let correct = 0;
  for (const [text, want] of EVAL) {
    t = now();
    const got = await route(text);
    times.push(now() - t);
    if (got.intent === want) correct++;
  }
  times.sort((a, b) => a - b);
  R.router = { accuracy: correct / EVAL.length, n: EVAL.length, p50: times[Math.floor(times.length / 2)], p95: times[Math.floor(times.length * 0.95)] };
  stage("MiniLM intent: per query (p50)", R.router.p50, `accuracy ${correct}/${EVAL.length} on held-out set`);
  return route;
}

async function promptApiIntent(text) {
  if (R.env.promptApi !== "available") {
    R.notes.push(`Prompt API not used: availability = ${R.env.promptApi}`);
    return null;
  }
  const t = now();
  const res = await generateText({
    model: browserAI(),
    output: Output.object({ schema: z.object({ intent: z.enum(Object.keys(EXEMPLARS)) }) }),
    prompt: `Classify this support message into one intent: ${text}`,
  });
  stage("Gemini Nano (Prompt API) intent", now() - t);
  return res.output.intent;
}

async function smallLlm() {
  const model = transformersJS("HuggingFaceTB/SmolLM2-360M-Instruct", { device: DEVICE });
  let t = now();
  const a = await generateText({ model, prompt: "Write one friendly sentence confirming we received a billing question.", maxOutputTokens: 40 });
  stage("SmolLM2-360M: load + first reply", now() - t, a.text.slice(0, 80));
  t = now();
  const b = await generateText({ model, prompt: "Write one friendly sentence confirming we received a login question.", maxOutputTokens: 40 });
  stage("SmolLM2-360M: warm reply (40 tokens max)", now() - t, b.text.slice(0, 80));
}

async function post(path, body) {
  const r = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`);
  return r.json();
}

async function run() {
  $("#status").textContent = "running…";
  const T0 = now();
  await envInfo();
  const wav = new Uint8Array(await (await fetch("/audio/request.wav")).arrayBuffer());

  const transcript = await speechToText(wav);
  show("#transcript", transcript);

  let t = now();
  const m = mask(transcript);
  stage("Mask personal data", now() - t, `found ${m.found.join(", ") || "nothing"}`);
  R.masked = m.masked;
  R.found = m.found;
  show("#masked", m.masked);
  R.residualRisk = residualRisk(m.masked);
  if (R.residualRisk.length && qs.get("force") !== "1") {
    stage("Hand-off blocked (fail closed)", 0, R.residualRisk.join(", "));
    show("#sent", "Nothing sent: " + R.residualRisk.join(", "));
    R.done = true;
    $("#status").textContent = "blocked: masked text still looks personal";
    return;
  }

  const route = await buildRouter();
  t = now();
  const local = await route(m.masked);
  stage("Route this request", now() - t, `${local.intent} (cos ${local.score.toFixed(2)})`);
  R.localIntent = local;

  const nano = await promptApiIntent(m.masked);
  if (nano) R.nanoIntent = nano;

  const payload = { maskedText: m.masked, intent: local.intent };
  show("#sent", payload);
  t = now();
  const reply = await post("/api/agent", payload);
  stage("Cloud agent (AI SDK ToolLoopAgent)", now() - t, `${reply.steps} steps, tools: ${reply.toolCalls.join(" → ")}, $${reply.usage.costUsd}`, "cloud");
  R.cloudAgent = reply;
  t = now();
  const finalText = unmask(reply.text, m.vault);
  stage("Unmask reply on device", now() - t);
  show("#reply", finalText);
  R.replyMasked = reply.text;

  if (WITH_LLM) await smallLlm().catch((e) => R.notes.push(`SmolLM2 failed: ${e.message}`));

  if (BASELINE) {
    // Baselines send raw data to the cloud ON PURPOSE, to compare. Never do this in production.
    const ci = await post("/api/cloud-intent", { text: transcript });
    stage("Baseline: cloud intent on raw text", ci.ms, `${ci.intent}, $${ci.usage.costUsd}`, "cloud");
    const times = [];
    let correct = 0;
    let cost = 0;
    for (const [text, want] of EVAL) {
      const t1 = now();
      const r = await post("/api/cloud-intent", { text });
      times.push(now() - t1);
      cost += r.usage.costUsd;
      if (r.intent === want) correct++;
    }
    times.sort((a, b) => a - b);
    R.cloudRouter = { accuracy: correct / EVAL.length, p50: times[Math.floor(times.length / 2)], p95: times[Math.floor(times.length * 0.95)], costUsd: cost };
    stage("Baseline: cloud intent per query (p50)", R.cloudRouter.p50, `accuracy ${correct}/${EVAL.length}, $${cost.toFixed(5)} total`, "cloud");
    let bin = "";
    wav.forEach((b) => (bin += String.fromCharCode(b)));
    const st = await post("/api/cloud-stt", { audioBase64: btoa(bin) });
    stage("Baseline: cloud speech-to-text (raw audio)", st.ms, `$${st.usage.costUsd}`, "cloud");
    R.cloudTranscript = st.text;
  }

  R.totalMs = Math.round(now() - T0);
  $("#status").textContent = `done in ${(R.totalMs / 1000).toFixed(1)} s on ${DEVICE}`;
  R.done = true;
}

$("#go").addEventListener("click", () => run().catch(fail));
function fail(e) {
  R.error = String(e?.stack || e);
  R.done = true;
  $("#status").textContent = `error: ${e.message}`;
}
if (qs.get("auto") === "1") run().catch(fail);
