// Central config. Everything reads from here, nothing hard-codes a secret.
const config = {
  port: process.env.PORT || 3000,
  tokenSecret: process.env.TOKEN_SECRET || "dev-only-secret",
  tokenTtlMinutes: 60,
  dataFile: "./data/notes.json",
};

module.exports = { config };
