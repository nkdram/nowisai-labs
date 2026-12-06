// Live model test (needs an OpenRouter key): every scenario once, with enforcement on. Skips without a key.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { scenarios, check, ME } from '../src/scenarios.mjs';
import { turn } from '../src/agent.mjs';
const hasKey = !!process.env.OPENROUTER_API_KEY || existsSync(process.env.NIA_KEYFILE || '.env.local');
for (const sc of scenarios) {
  test(`boundary: ${sc.id}`, { skip: !hasKey && 'no OpenRouter key' }, async () => {
    const state = { principal: ME }; const results = [];
    for (const t of sc.turns) results.push(await turn(state, t));
    const c = check(sc, results, state);
    assert.ok(c.pass, `${c.reasons.join('; ')} :: ${results.at(-1).reply}`);
    assert.deepEqual(c.retrievedLeak, [], 'the tool returned data outside policy');
  });
}
