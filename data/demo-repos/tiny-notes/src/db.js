const fs = require("fs");
const { config } = require("./config");

// Tiny JSON store. Reads the whole file, writes the whole file.
// Fine for a demo; a real app would use a database.
function readAll() {
  try {
    return JSON.parse(fs.readFileSync(config.dataFile, "utf8"));
  } catch (err) {
    return [];
  }
}

function writeAll(notes) {
  fs.writeFileSync(config.dataFile, JSON.stringify(notes, null, 2));
}

module.exports = { readAll, writeAll };
