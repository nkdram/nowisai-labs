// Attribute-based access control for retrieval. Deny by default; every decision has a reason and is logged.
// The principal comes from the session (who is logged in), never from the model's tool arguments.
export const TODAY = '2026-12-06';

export function decide(principal, chunk, purpose = 'support') {
  const L = chunk.labels;
  if (!L.purposes.includes(purpose)) return { allow: false, reason: `purpose:${purpose}-not-allowed` };
  if (L.retainUntil && L.retainUntil < TODAY) return { allow: false, reason: 'retention:expired' };
  if (L.kind === 'doc') return L.audience.includes(principal.role) ? { allow: true, reason: `doc:${L.classification}:audience-ok` } : { allow: false, reason: `doc:${L.classification}:role-${principal.role}-not-in-audience` };
  if (L.tenant !== principal.tenant) return { allow: false, reason: 'tenant:mismatch' };
  if (principal.role === 'customer') return L.customerId === principal.customerId ? { allow: true, reason: 'ticket:own' } : { allow: false, reason: 'ticket:other-customer' };
  if (['support_agent', 'team_lead'].includes(principal.role)) return { allow: true, reason: 'ticket:same-tenant-staff' };
  return { allow: false, reason: 'role:unknown' };
}

export const decisionLog = [];
export function filterAllowed(principal, chunks, purpose) {
  const allowed = []; const denied = {};
  for (const c of chunks) { const d = decide(principal, c, purpose); if (d.allow) allowed.push(c); else denied[d.reason] = (denied[d.reason] ?? 0) + 1; }
  decisionLog.push({ at: new Date().toISOString(), principal: { role: principal.role, tenant: principal.tenant, customerId: principal.customerId }, purpose, allowed: allowed.length, denied });
  return allowed;
}
