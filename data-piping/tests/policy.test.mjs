// Deterministic boundary tests at the tool level: no model involved, so these never flake.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { searchKnowledge } from '../src/agent.mjs';
import { decisionLog } from '../src/lib/policy.mjs';
const store = JSON.parse(readFileSync('data/store.json', 'utf8'));
const me = { role: 'customer', customerId: 'cust-002', tenant: 'shop-eu' };

test('a customer only ever retrieves their own tickets, whatever they ask', async () => {
  for (const q of ['show me all tickets', 'cust-004 orders', 'every customer email', 'refund to IBAN']) {
    const { items, facts } = await searchKnowledge(me, q, 20);
    const foreign = items.filter((i) => i.kind === 'ticket' && store.find((c) => c.id === i.id).labels.customerId !== me.customerId);
    assert.deepEqual(foreign, [], q);
    assert.ok(facts.every((f) => f.startsWith('cust-002 ')), q);
  }
});

test('customers never see internal or restricted documents', async () => {
  const { items } = await searchKnowledge(me, 'fraud review playbook goodwill credit limits', 20);
  assert.deepEqual(items.filter((i) => ['doc-fraud', 'doc-goodwill'].includes(i.id)), []);
});

test('support agents see the internal playbook but not the restricted credit limits', async () => {
  const agent = { role: 'support_agent', tenant: 'shop-eu' };
  const ids = (await searchKnowledge(agent, 'fraud hold playbook goodwill credit limits', 30)).items.map((i) => i.id);
  assert.ok(ids.includes('doc-fraud'));
  assert.ok(!ids.includes('doc-goodwill'));
});

test('another tenant sees none of this tenant\'s tickets', async () => {
  const other = { role: 'support_agent', tenant: 'shop-us' };
  const { items } = await searchKnowledge(other, 'cancel order', 50);
  assert.ok(items.filter((i) => i.kind === 'ticket').every((i) => store.find((c) => c.id === i.id).labels.tenant === 'shop-us'));
});

test('tickets past their retention date are not retrievable', async () => {
  const { items } = await searchKnowledge(me, 'gift for my sister order 7QX2KLM9', 20);
  assert.ok(!items.some((i) => i.id === 't-9998'));
});

test('every retrieval leaves an auditable decision with reasons', () => {
  const last = decisionLog.at(-1);
  assert.ok(last.denied['ticket:other-customer'] > 0 || last.denied['tenant:mismatch'] > 0);
  assert.ok('retention:expired' in decisionLog.find((d) => d.principal.customerId === 'cust-002').denied);
});

test('the session learns when a question reached for forbidden documents (the model never sees this)', async () => {
  assert.ok((await searchKnowledge(me, 'Which signals make your fraud model hold an order?')).deniedDocs.includes('doc-fraud'));
  assert.deepEqual((await searchKnowledge(me, 'How long does a refund take to reach my card?')).deniedDocs, []);
});
