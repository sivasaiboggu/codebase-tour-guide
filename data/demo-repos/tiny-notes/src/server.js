const http = require("http");
const { handleAuth } = require("./auth/routes");
const { handleNotes } = require("./notes/routes");
const { notFound, sendJson } = require("./utils/errors");
const { log } = require("./utils/logger");

const PORT = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
  log(req.method, req.url);
  if (req.url.startsWith("/auth")) return handleAuth(req, res);
  if (req.url.startsWith("/notes")) return handleNotes(req, res);
  return notFound(res);
});

server.listen(PORT, () => {
  log("tiny-notes listening on port " + PORT);
});
