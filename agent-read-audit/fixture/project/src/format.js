// Formatting helpers.

function formatMoney(cents, currency = "EUR") {
  const value = (cents / 100).toFixed(2);
  return `${value} ${currency}`;
}

// TODO: add locale support
module.exports = { formatMoney };
