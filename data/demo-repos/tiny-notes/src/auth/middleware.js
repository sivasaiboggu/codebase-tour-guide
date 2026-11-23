const { verifyToken } = require("./token");
const { unauthorized } = require("../utils/errors");

// Guards a route: reads the Bearer token, verifies it, and attaches
// the user to the request. Rejects with 401 when anything is off.
function requireAuth(req, res) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  const payload = verifyToken(token);
  if (!payload) {
    unauthorized(res, "missing or invalid token");
    return null;
  }
  req.user = payload.user;
  return payload.user;
}

module.exports = { requireAuth };
