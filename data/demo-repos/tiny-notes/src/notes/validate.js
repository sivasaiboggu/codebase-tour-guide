// Keeps bad notes out of the store. Title is required; body is optional.
function validateNote(note) {
  if (!note || typeof note !== "object") return "note must be an object";
  if (!note.title || typeof note.title !== "string") {
    return "title is required";
  }
  if (note.title.trim().length === 0) return "title must not be blank";
  return null;
}

module.exports = { validateNote };
