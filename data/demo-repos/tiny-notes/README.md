# Tiny Notes

A small notes API. No framework magic: plain Node `http`, a JSON file
for storage, and a hand-rolled token for auth.

## Setup

```sh
npm install
npm start          # serves on http://localhost:3000
npm test           # runs the checks in test/
```

## API

- `POST /auth/login` — body `{"user": "ada"}` returns `{"token": "..."}`
- `GET /notes` — list your notes (needs `Authorization: Bearer <token>`)
- `POST /notes` — body `{"title": "...", "body": "..."}` creates a note
- `DELETE /notes/:id` — deletes a note

Tokens last 60 minutes. There is no database; notes live in `data/notes.json`.
