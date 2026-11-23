const { readAll, writeAll } = require("../db");

function listNotes(user) {
  return readAll().filter((note) => note.owner === user);
}

function addNote(user, title, body) {
  const notes = readAll();
  const note = { id: String(Date.now()), owner: user, title, body };
  notes.push(note);
  writeAll(notes);
  return note;
}

function deleteNote(user, id) {
  const notes = readAll().filter((n) => !(n.id === id && n.owner === user));
  writeAll(notes);
}

module.exports = { listNotes, addNote, deleteNote };
