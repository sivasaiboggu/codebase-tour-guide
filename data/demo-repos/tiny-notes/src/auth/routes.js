const { createToken } = require("./token");
const { sendJson, badRequest } = require("../utils/errors");

function handleAuth(req, res) {
  if (req.method === "POST" && req.url === "/auth/login") {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      const parsed = JSON.parse(body || "{}");
      if (!parsed.user) return badRequest(res, "user is required");
      return sendJson(res, 200, { token: createToken(parsed.user) });
    });
    return;
  }
  return sendJson(res, 404, { error: "unknown auth route" });
}

module.exports = { handleAuth };
