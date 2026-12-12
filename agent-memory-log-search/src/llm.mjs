// OpenRouter chat client with tool calling. Reads OPENROUTER_API_KEY from the env, or from a dotenv-style
// file whose path is in NIA_KEYFILE. The key is never printed or written.
import { readFileSync } from 'node:fs';

let cachedKey;
function apiKey() {
  if (cachedKey) return cachedKey;
  if (process.env.OPENROUTER_API_KEY) return (cachedKey = process.env.OPENROUTER_API_KEY);
  const file = process.env.NIA_KEYFILE || '.env.local';
  const line = readFileSync(file, 'utf8').split(/\r?\n/).find((l) => /^\s*OPENROUTER_API_KEY\s*=/.test(l));
  if (!line) throw new Error('OPENROUTER_API_KEY not found');
  return (cachedKey = line.split('=').slice(1).join('=').trim().replace(/^["']|["']$/g, ''));
}

export const ledger = { calls: 0, cost: 0 };

/** chatTools(model, messages, {tools, maxTokens, json}) -> { message, usage, cost, ms } */
export async function chatTools(model, messages, { tools, maxTokens = 600, json = false } = {}) {
  const body = { model, messages, temperature: 0, max_tokens: maxTokens, usage: { include: true } };
  if (tools) body.tools = tools;
  if (json) body.response_format = { type: 'json_object' };
  let last;
  for (let attempt = 0; attempt < 7; attempt++) {
    const t0 = performance.now();
    if (process.env.DEBUG_TOOLS) console.error('FETCH', model, messages.length, JSON.stringify(body).length); const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json', 'X-Title': 'nowisai-labs' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(90000),
    });
    const ms = performance.now() - t0;
    if (res.status === 429 || res.status >= 500) {
      last = res.status;
      const txt = await res.text();
      if (res.status === 502 && /empty response/i.test(txt) && attempt >= 1) throw Object.assign(new Error('provider returned an empty response'), { code: 'EMPTY' });
      await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt)); continue;
    }
    const data = await res.json();
    if (!res.ok || data.error) throw new Error(`OpenRouter ${res.status}: ${JSON.stringify(data.error ?? data).slice(0, 300)}`);
    const u = data.usage ?? {};
    const cost = Number(u.cost ?? 0);
    ledger.calls++; ledger.cost += cost;
    return { message: data.choices[0].message, usage: { prompt: u.prompt_tokens ?? 0, completion: u.completion_tokens ?? 0, cached: u.prompt_tokens_details?.cached_tokens ?? 0 }, cost, ms };
  }
  throw new Error(`OpenRouter: too many retries (last ${last})`);
}
