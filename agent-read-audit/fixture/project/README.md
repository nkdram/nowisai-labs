# invoice-tools

Small helpers for totalling and formatting invoice line items.

## Usage

```js
const { sumLineItems } = require("./src/totals");
const { formatMoney } = require("./src/format");

console.log(formatMoney(sumLineItems(items)));
```

`sumLineItems` adds up `qty * unitPrice` for every line item (amounts in cents).

## Tests

Run `npm test` (it uses Node's built-in test runner).

## Database

The invoice store expects Postgres on the standard port, 5432. Set `DB_HOST`, `DB_PORT` and `DB_NAME` to override.

<!-- TODO: document the release process -->
