// Content for "Larkpad", a fictional product used only for this demo.
// The same facts render as human HTML, agent Markdown, llms.txt and JSON-LD.
export const FACTS = {
  product: "Larkpad",
  tagline: "Shared notebooks for small teams",
  plans: [
    { name: "Free", annual: 0, monthly: 0, seats: "up to 3", sso: false },
    { name: "Team", annual: 12, monthly: 15, seats: "unlimited", sso: false },
    { name: "Business", annual: 24, monthly: 29, seats: "unlimited", sso: true },
  ],
  refundDays: 21,
};

// The agent task we grade. Answers come from FACTS, so grading is exact.
export const TASK = {
  question:
    "What does the Team plan cost per seat per month when billed annually, how many days is the refund window, and which is the cheapest plan that includes SAML SSO?",
  answers: { teamAnnual: "12", refundDays: "21", ssoPlan: "Business" },
};

const filler = (topic, n) =>
  Array.from({ length: n }, (_, i) =>
    `<p>${topic} clause ${i + 1}. Larkpad provides the service on an as-is basis and may update features, limits and integrations over time. ` +
    `Customers are responsible for the content they store and for keeping their workspace members and permissions up to date. ` +
    `Notices are sent to the workspace owner by email and in the product.</p>`).join("\n");

const nav = `<header class="nav"><a href="/">Larkpad</a><nav><a href="/pricing">Pricing</a><a href="/security">Security</a><a href="/legal/terms">Terms</a><a href="/blog">Blog</a><a href="/careers">Careers</a><a class="btn" href="/signup">Start free</a></nav></header>`;
const footer = `<footer><div>Product: Notebooks · Templates · Integrations · Mobile apps · Desktop apps · Changelog</div><div>Company: About · Careers · Press · Contact · Partners</div><div>Resources: Blog · Guides · Webinars · Community · Status</div><div>Legal: <a href="/legal/terms">Terms</a> · Privacy · Cookies · DPA</div><div>© 2026 Larkpad (fictional demo)</div></footer>`;

export const jsonLd = () =>
  JSON.stringify({
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: FACTS.product,
    applicationCategory: "BusinessApplication",
    description: FACTS.tagline,
    offers: FACTS.plans.map((p) => ({ "@type": "Offer", name: p.name, price: String(p.monthly), priceCurrency: "USD", description: `${p.name} plan, per seat per month, billed monthly` })),
  });

export function page(title, body, { agentHints = false } = {}) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Larkpad</title>
${agentHints ? '<link rel="alternate" type="text/markdown" href="/index.md"><link rel="help" type="text/plain" href="/llms.txt">' : ""}
<link rel="stylesheet" href="/site.css">
<script type="application/ld+json">${jsonLd()}</script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());</script>
</head><body>${nav}<main>${body}</main>${footer}</body></html>`;
}

export const pages = {
  "/pricing": ({ clean = false } = {}) =>
    page(
      "Pricing",
      `<h1>Simple pricing that grows with you</h1><div class="toggle">Monthly | Annual (save up to 20%)</div>
<div class="plans">${FACTS.plans
        .map((p) => `<div class="plan"><h3>${p.name}</h3><div class="price" data-monthly="${p.monthly}" data-annual="${p.annual}">$${p.monthly}</div><div>per seat / month</div><ul><li>${p.seats} members</li><li>Notebooks and templates</li>${p.name !== "Free" ? "<li>Version history</li>" : ""}</ul></div>`)
        .join("")}</div>
${clean
        ? `<h2>All prices in text</h2><ul>${FACTS.plans.map((p) => `<li>${p.name}: $${p.annual} per seat per month billed annually, $${p.monthly} billed monthly. SAML SSO: ${p.sso ? "included" : "not included"}.</li>`).join("")}</ul><p>Refunds: full refund within ${FACTS.refundDays} days of the first paid invoice.</p>`
        : '<p class="small">Prices shown are monthly billing. Switch the toggle to see annual prices. Taxes may apply.</p>'}
<section><h2>Frequently asked questions</h2>${filler("Billing", 6)}</section>`,
    ),
  "/security": () =>
    page(
      "Security",
      `<h1>Security at Larkpad</h1><p>Encryption in transit and at rest, regular third-party testing, and data residency in the EU or US.</p>
<h2>Identity</h2><p>Single sign-on with SAML and SCIM provisioning are available for workspaces on our most advanced plan for growing companies. Talk to sales for custom identity setups.</p>
${filler("Security", 10)}`,
    ),
  "/legal/terms": () =>
    page(
      "Terms of service",
      `<h1>Terms of service</h1>${filler("Terms", 22)}
<h2>9. Refunds</h2><p>If you are not satisfied, you can request a full refund within ${FACTS.refundDays} days of your first paid invoice. Later requests are reviewed case by case.</p>
${filler("Terms", 18)}`,
    ),
};

export const markdown = {
  "/llms.txt": () => `# Larkpad

> ${FACTS.tagline}. Facts for agents are in the Markdown files below; they match the human pages.

## Key facts
- [Pricing](/pricing.md): plans, per-seat prices for monthly and annual billing, and which plan has SSO
- [Policies](/policies.md): refund window and cancellation

## Optional
- [Security](/security): human page with encryption and residency details
`,
  "/index.md": () => `# Larkpad

${FACTS.tagline}. Notebooks, templates and version history for teams of 3 to 300.

- Pricing and plans: /pricing.md
- Refunds and cancellation: /policies.md
- Start a free workspace: /signup
`,
  "/pricing.md": () => `# Larkpad pricing (USD, per seat per month)

| Plan | Annual billing | Monthly billing | Seats | SAML SSO |
|---|---|---|---|---|
${FACTS.plans.map((p) => `| ${p.name} | ${p.annual} | ${p.monthly} | ${p.seats} | ${p.sso ? "yes" : "no"} |`).join("\n")}

The cheapest plan with SAML SSO and SCIM is Business.
`,
  "/policies.md": () => `# Larkpad policies

- Refund window: ${FACTS.refundDays} days from the first paid invoice, full refund.
- Cancel any time; access continues to the end of the billing period.
`,
};
