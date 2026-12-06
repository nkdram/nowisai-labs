// The shared two-tool task. Same data, same question, same model for every harness.
export const MODEL = process.env.HARNESS_MODEL ?? "anthropic/claude-haiku-5.5";
export const SYSTEM = "You are a precise order assistant. Use the tools for every number. Reply with one line.";
export const PROMPT = "What is the combined total of orders A-1001 and A-1002 in USD? Look up both orders, convert each total to USD with the converter, add them, and reply with just the USD amount rounded to 2 decimals.";
export const EXPECTED = "244.43";

const ORDERS: Record<string, { order_id: string; total: number; currency: string; items: number }> = {
  "A-1001": { order_id: "A-1001", total: 120.5, currency: "EUR", items: 3 },
  "A-1002": { order_id: "A-1002", total: 89.99, currency: "GBP", items: 1 },
};
const TO_USD: Record<string, number> = { EUR: 1.08, GBP: 1.27, USD: 1 };

export const toolLog: string[] = [];
export function getOrder({ order_id }: { order_id: string }) {
  toolLog.push(`get_order(${order_id})`);
  return ORDERS[order_id] ?? { error: `no order ${order_id}` };
}
export function convertCurrency({ amount, from, to }: { amount: number; from: string; to: string }) {
  toolLog.push(`convert_currency(${amount},${from},${to})`);
  if (!(from in TO_USD) || !(to in TO_USD)) return { error: "unknown currency" };
  return { amount: Math.round((amount * TO_USD[from]) / TO_USD[to] * 10000) / 10000, currency: to };
}
export const TOOL_TEXT = {
  get_order: "Look up an order by id. Returns total, currency and item count.",
  convert_currency: "Convert an amount between currencies (EUR, GBP, USD) using today's fixed rates.",
};
// JSON Schemas for harnesses that take raw schemas.
export const SCHEMAS = {
  get_order: { type: "object", properties: { order_id: { type: "string", description: "Order id such as A-1001" } }, required: ["order_id"], additionalProperties: false },
  convert_currency: { type: "object", properties: { amount: { type: "number" }, from: { type: "string" }, to: { type: "string" } }, required: ["amount", "from", "to"], additionalProperties: false },
};
