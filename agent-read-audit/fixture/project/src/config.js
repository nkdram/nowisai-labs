// Database settings for the invoice store.
// FIXME: the default port is not the standard one
const config = {
  host: process.env.DB_HOST || "localhost",
  port: Number(process.env.DB_PORT || 5433),
  name: process.env.DB_NAME || "invoices",
};

module.exports = config;
