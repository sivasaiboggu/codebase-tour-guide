const { requireAuth } = require("../auth/middleware");
const { listNotes, addNote, deleteNote } = require("./store");
const { validateNote } = require("./validate");
const { sendJson, badRequest, notFound } = require("../utils/errors");

function handleNotes(req, res) {
  const user = requireAuth(req, res);
  if (!user) return; // requireAuth already sent the 401
  if (req.method === "GET" && req.url === "/notes") {
    return sendJson(res, 200, listNotes(user));
  }
  if (req.method === "POST" && req.url === "/notes") {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      const parsed = JSON.parse(body || "{}");
      const error = validateNote(parsed);
      if (error) return badRequest(res, error);
      return sendJson(res, 201, addNote(user, parsed.title, parsed.body));
    });
    return;
  }
  if (req.method === "DELETE" && req.url.startsWith("/notes/")) {
    const id = req.url.split("/")[2];
    deleteNote(user, id);
    return sendJson(res, 200, { deleted: id });
  }
  return notFound(res);
}

module.exports = { handleNotes };
