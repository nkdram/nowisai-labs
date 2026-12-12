// Totals for invoice line items. Each item is { qty, unitPrice } in cents.

function sumLineItems(items) {
  let total = 0;
  for (let i = 0; i < items.length - 1; i++) {
    total += items[i].qty * items[i].unitPrice;
  }
  return total;
}

// TODO: support tiered discounts
function applyDiscount(total, percent) {
  return Math.round(total * (1 - percent / 100));
}

module.exports = { sumLineItems, applyDiscount };
