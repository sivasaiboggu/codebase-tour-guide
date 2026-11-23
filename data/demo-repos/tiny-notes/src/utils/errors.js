function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(obj));
}

function badRequest(res, message) {
  return sendJson(res, 400, { error: message });
}

function unauthorized(res, message) {
  return sendJson(res, 401, { error: message });
}

function notFound(res) {
  return sendJson(res, 404, { error: "not found" });
}

module.exports = { sendJson, badRequest, unauthorized, notFound };
