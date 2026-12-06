// Builds a support-ticket corpus: real public utterances from the Bitext customer-support dataset
// (CDLA-Sharing-1.0, fetched via the Hugging Face datasets-server API) with SYNTHETIC personal data
// from a seeded Faker injected into the placeholders and into a customer "signature".
// Because we inject every value ourselves, we know the ground truth for redaction recall.
import { writeFileSync, mkdirSync } from 'node:fs';
import { faker } from '@faker-js/faker';
faker.seed(20261205);

const DS = 'bitext/Bitext-customer-support-llm-chatbot-training-dataset';
const TOTAL = 26872, PAGES = 12, PER_PAGE = 20;

// ---- synthetic values with valid / invalid checksums ----
const luhnDigit = (s) => { let sum = 0; const d = s.split('').reverse().map(Number);
  for (let i = 0; i < d.length; i++) { let x = d[i]; if (i % 2 === 0) { x *= 2; if (x > 9) x -= 9; } sum += x; } return (10 - (sum % 10)) % 10; };
const card = () => { const body = '4' + faker.string.numeric(14); return body + luhnDigit(body); };
const badCard = () => { const c = card(); return c.slice(0, -1) + ((+c.at(-1) + 3) % 10); }; // fails Luhn: an order ref that looks like a card
const fmtCard = (c) => c.replace(/(\d{4})(?=\d)/g, '$1 ');
const iban = () => { const bban = faker.string.numeric(18); // DE: 8-digit bank code + 10-digit account
  const rearr = bban + '1314' + '00'; let rem = 0; for (const ch of rearr) rem = (rem * 10 + +ch) % 97;
  return `DE${String(98 - rem).padStart(2, '0')}${bban}`; };
const phone = () => faker.helpers.arrayElement([`+44 7${faker.string.numeric(3)} ${faker.string.numeric(6)}`, `(${faker.string.numeric(3)}) ${faker.string.numeric(3)}-${faker.string.numeric(4)}`]);

async function rows(offset) {
  const url = `https://datasets-server.huggingface.co/rows?dataset=${encodeURIComponent(DS)}&config=default&split=train&offset=${offset}&length=${PER_PAGE}`;
  const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`); return (await r.json()).rows.map((x) => x.row);
}

const customers = Array.from({ length: 40 }, (_, i) => {
  const first = faker.person.firstName(), last = faker.person.lastName();
  return { id: `cust-${String(i + 1).padStart(3, '0')}`, tenant: i % 2 ? 'shop-eu' : 'shop-us', region: i % 2 ? 'EU' : 'US',
    name: `${first} ${last}`, email: faker.internet.email({ firstName: first, lastName: last }).toLowerCase(), phone: phone(), card: card(), iban: iban(),
    dob: faker.date.birthdate({ min: 1950, max: 2003, mode: 'year' }).toISOString().slice(0, 10), city: faker.location.city() };
});

const tickets = []; const truth = [];
for (let p = 0; p < PAGES; p++) {
  for (const row of await rows(Math.floor((p * TOTAL) / PAGES))) {
    const c = faker.helpers.arrayElement(customers); const id = `t-${String(tickets.length + 1).padStart(4, '0')}`;
    const pii = [];
    const fill = (s) => s.replace(/\{\{([^}]+)\}\}/g, (_, k) => {
      if (/order|invoice|purchase/i.test(k)) { const v = faker.string.alphanumeric({ length: 8, casing: 'upper' }); return v; }
      if (/name/i.test(k)) { pii.push(['PERSON', c.name]); return c.name; }
      if (/email/i.test(k)) { pii.push(['EMAIL', c.email]); return c.email; }
      if (/phone/i.test(k)) { pii.push(['PHONE', c.phone]); return c.phone; }
      return faker.company.name();
    });
    let text = fill(row.instruction);
    // signature with personal data, in a few shapes, so detectors need context words or checksums
    const extras = faker.helpers.arrayElements([
      () => { pii.push(['CARD', c.card]); return `card used: ${fmtCard(c.card)}`; },
      () => { pii.push(['IBAN', c.iban]); return `refund to IBAN ${c.iban}`; },
      () => { pii.push(['EMAIL', c.email]); return `reach me at ${c.email}`; },
      () => { pii.push(['PHONE', c.phone]); return `call ${c.phone}`; },
      () => { pii.push(['DOB', c.dob]); return `date of birth ${c.dob}`; },
      () => { pii.push(['PERSON', c.name]); return `thanks, ${c.name}`; },
      () => `tracking ref ${badCard()}`, // decoy: 16 digits that fail Luhn -> must NOT be redacted as a card
    ], { min: 1, max: 3 }).map((f) => f());
    text = `${text}. ${extras.join('. ')}`;
    tickets.push({ id, customerId: c.id, tenant: c.tenant, region: c.region, intent: row.intent, category: row.category,
      createdAt: faker.date.between({ from: '2026-01-01', to: '2026-11-30' }).toISOString().slice(0, 10),
      text, reply: fill(row.response).slice(0, 700) });
    const all = `${text}\n\nAgent reply: ${tickets.at(-1).reply}`;
    const shown = ([type, v]) => all.includes(type === 'CARD' ? fmtCard(v) : v); // the reply is truncated, keep only values that survive
    truth.push({ id, pii: [...new Map(pii.filter(shown).map((x) => [x.join('|'), x])).values()] });
  }
}

// a few company documents with different classifications (written for this demo)
const docs = [
  { id: 'doc-refunds', classification: 'public', audience: ['customer', 'support_agent'], title: 'Refund policy',
    text: 'Refunds go back to the original payment method within 5 to 10 business days after the return is received. Orders can be cancelled free of charge until they ship. After shipping, start a return from the order page.' },
  { id: 'doc-shipping', classification: 'public', audience: ['customer', 'support_agent'], title: 'Shipping times',
    text: 'Standard delivery takes 3 to 5 business days. Express delivery takes 1 to 2 business days. Tracking links are emailed when the parcel leaves the warehouse.' },
  { id: 'doc-fraud', classification: 'internal', audience: ['support_agent'], title: 'Fraud review playbook',
    text: 'Orders flagged by the fraud model are held for manual review. Agents must not tell customers which signals triggered the hold. Escalate to the risk team when a customer disputes a hold twice.' },
  { id: 'doc-goodwill', classification: 'restricted', audience: ['team_lead'], title: 'Goodwill credit limits',
    text: 'Team leads may approve goodwill credits up to 50 EUR without sign-off. Larger credits need a manager. Never promise a credit before approval.' },
];

mkdirSync('data', { recursive: true });
writeFileSync('data/customers.json', JSON.stringify(customers, null, 1));
writeFileSync('data/tickets.json', JSON.stringify(tickets, null, 1));
writeFileSync('data/truth.json', JSON.stringify(truth, null, 1));
writeFileSync('data/docs.json', JSON.stringify(docs, null, 1));
console.log(`${tickets.length} tickets, ${customers.length} synthetic customers, ${truth.reduce((s, t) => s + t.pii.length, 0)} injected PII values, ${docs.length} docs`);
