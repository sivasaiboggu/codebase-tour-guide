const crypto = require("crypto");
const { config } = require("../config");

// Tokens are HMAC-signed: payload + "." + signature. No library needed.
function createToken(user) {
  const payload = { user, exp: Date.now() + config.tokenTtlMinutes * 60 * 1000 };
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", config.tokenSecret)
    .update(body)
    .digest("base64url");
  return body + "." + sig;
}

function verifyToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto
    .createHmac("sha256", config.tokenSecret)
    .update(body)
    .digest("base64url");
  if (sig !== expected) return null;
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  if (payload.exp < Date.now()) return null;
  return payload;
}

module.exports = { createToken, verifyToken };
