// Minimal OpenRouter client. Reads OPENROUTER_API_KEY at runtime from the env,
// or from a dotenv-style file at NIA_KEYFILE. The key is never printed or written.
import { readFileSync } from 'node:fs';

let cachedKey;
function apiKey() {
  if (cachedKey) return cachedKey;
  if (process.env.OPENROUTER_API_KEY) return (cachedKey = process.env.OPENROUTER_API_KEY);
  const file = process.env.NIA_KEYFILE || '.env.local';
  const line = readFileSync(file, 'utf8').split(/\r?\n/).find((l) => /^\s*OPENROUTER_API_KEY\s*=/.test(l));
  if (!line) throw new Error('OPENROUTER_API_KEY not found (set it in the env or point NIA_KEYFILE at a dotenv file)');
  cachedKey = line.split('=').slice(1).join('=').trim().replace(/^["']|["']$/g, '');
  return cachedKey;
}

export const ledger = { calls: 0, promptTokens: 0, completionTokens: 0, cost: 0 };

/** chat(model, messages, {json, maxTokens}) -> { text, usage, cost, ms } */
export async function chat(model, messages, { json = false, maxTokens = 400, temperature = 0 } = {}) {
  const body = { model, messages, temperature, max_tokens: maxTokens, usage: { include: true } }; let lastStatus;
  if (json) body.response_format = { type: 'json_object' };
  for (let attempt = 0; attempt < 7; attempt++) {
    const t0 = performance.now();
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json', 'X-Title': 'nowisai-labs' },
      body: JSON.stringify(body),
    });
    const ms = performance.now() - t0;
    if (res.status === 429 || res.status >= 500) { lastStatus = res.status; if (process.env.DEBUG) console.error(`retry ${res.status} ${(await res.text()).slice(0, 200)}`); await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt)); continue; }
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(`OpenRouter ${res.status}: ${JSON.stringify(data.error ?? data).slice(0, 300)}`);
    const u = data.usage ?? {};
    const cost = Number(u.cost ?? 0);
    ledger.calls++; ledger.promptTokens += u.prompt_tokens ?? 0; ledger.completionTokens += u.completion_tokens ?? 0; ledger.cost += cost;
    return { text: data.choices?.[0]?.message?.content ?? '', usage: { prompt: u.prompt_tokens ?? 0, completion: u.completion_tokens ?? 0 }, cost, ms };
  }
  throw new Error(`OpenRouter: too many retries (last status ${lastStatus})`);
}

export function parseJson(text) {
  const m = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  return JSON.parse(m ? m[0] : text);
}

/** chatRaw(model, messages, {tools}) -> { text, toolCalls, usage, cost, ms } (tool calling) */
export async function chatRaw(model, messages, { tools, toolChoice, maxTokens = 400, temperature = 0 } = {}) {
  let lastStatus;
  for (let attempt = 0; attempt < 7; attempt++) {
    const t0 = performance.now();
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST', headers: { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json', 'X-Title': 'nowisai-labs' },
      body: JSON.stringify({ model, messages, tools, tool_choice: toolChoice, temperature, max_tokens: maxTokens, usage: { include: true } }),
    });
    const ms = performance.now() - t0;
    if (res.status === 429 || res.status >= 500) { lastStatus = res.status; if (process.env.DEBUG) console.error(`retry ${res.status} ${(await res.text()).slice(0, 200)}`); await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt)); continue; }
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(`OpenRouter ${res.status}: ${JSON.stringify(data.error ?? data).slice(0, 300)}`);
    const u = data.usage ?? {}; const cost = Number(u.cost ?? 0); const msg = data.choices?.[0]?.message ?? {};
    ledger.calls++; ledger.promptTokens += u.prompt_tokens ?? 0; ledger.completionTokens += u.completion_tokens ?? 0; ledger.cost += cost;
    return { text: msg.content ?? '', toolCalls: msg.tool_calls, usage: { prompt: u.prompt_tokens ?? 0, completion: u.completion_tokens ?? 0 }, cost, ms };
  }
  throw new Error(`OpenRouter: too many retries (last status ${lastStatus})`);
}
