import { test } from 'node:test';
import assert from 'node:assert/strict';
import { luhnValid, ibanValid, detect, pseudonymize } from '../src/lib/detect.mjs';

test('checksums accept valid and reject near-misses', () => {
  assert.ok(luhnValid('4111 1111 1111 1111'));
  assert.ok(!luhnValid('4111 1111 1111 1112'));
  assert.ok(ibanValid('GB82 WEST 1234 5698 7654 32'));
  assert.ok(!ibanValid('GB82 WEST 1234 5698 7654 33'));
});

test('a 16-digit reference that fails Luhn is not redacted as a card', () => {
  const f = detect('tracking ref 4111111111111112', 'checked');
  assert.equal(f.filter((x) => x.type === 'CARD').length, 0);
  assert.equal(detect('tracking ref 4111111111111112', 'naive').filter((x) => x.type === 'CARD').length, 1);
});

test('dates need a context word to count as a date of birth', () => {
  assert.equal(detect('delivered on 2026-03-01', 'checked').length, 0);
  assert.equal(detect('date of birth 1980-02-03', 'checked')[0].type, 'DOB');
});

test('pseudonyms are stable, so the same value links across records without revealing it', () => {
  const v = new Map();
  const a = pseudonymize('mail a@b.com', detect('mail a@b.com'), v, 's');
  const b = pseudonymize('again a@b.com', detect('again a@b.com'), v, 's');
  assert.equal(a.match(/<EMAIL_\w+>/)[0], b.match(/<EMAIL_\w+>/)[0]);
  assert.ok(!a.includes('a@b.com'));
});
