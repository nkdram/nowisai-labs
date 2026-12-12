const config = require("./config");

function connectionString() {
  return `postgres://${config.host}:${config.port}/${config.name}`;
}

module.exports = { connectionString };
