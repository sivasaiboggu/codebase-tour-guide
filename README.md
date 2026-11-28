# Codebase Tour Guide

Walk a new developer through the real code. Paste a repo, ask a question,
and get a guided tour of the actual files — every stop cited with a
`path:line` reference. No invented files, ever.

## What it does

- **Two demo repos bundled** (work with no network): **Tiny Notes** (13 files,
  Node, token auth) and **Shop Lite** (24 files, Python/FastAPI, JWT auth).
- **Load any public GitHub repo** — tree via the GitHub REST API, file contents
  via `raw.githubusercontent.com`. No token needed (60 requests/hour);
  a token in Settings raises that to 5,000/hour and opens private repos.
- **Architecture map** — modules as boxes, imports as lines, computed from
  the real code. Click a box to open the file.
- **Guided tours** — ask "How does auth work here?" and step through the real
  files, each with the cited lines highlighted in the code panel.
- **Follow-ups at any stop** — answered from the same retrieved code, with
  clickable citations.
- **New-dev checklist** — setup commands parsed from the README and manifests,
  files to read first, and a suggested first task, all from the real repo.
- **Copy tour / download checklist** as Markdown, with citations included.

## Grounding (the point of the app)

The tour planner only builds stops from code it retrieved. Every stop must
carry a `path:line` citation from that code, or it is dropped before display —
and the drop is counted on screen.

- **Without a Gemini key:** explanations are rule-based templates built from
  the actual code (function names, imports, callers) and labelled as such.
  Nothing is faked to look like AI output.
- **With your own free Gemini key** (Settings, stored in `localStorage` only):
  Gemini writes the explanations — but its output is parsed and validated
  client-side. Any stop whose `path:line` is not in the retrieved code is
  dropped. Default model `gemini-2.5-flash` (free tier, verified 23 Nov 2026).

If retrieval finds nothing for a question, the app says so plainly instead of
guessing.

## Run it

No build step, no server, no install. Open `index.html` in a browser, or serve
the folder with any static host (`python3 -m http.server`, GitHub Pages).

## Tests

```
node tests/test.js
```

37 tests, 0 failures. They cover parsing, chunking (`path:line` accuracy),
import resolution and the graph, tour planning, grounding validation
(fake citations dropped and counted), Q&A, checklists (including setup-step
purity — no prose leaking in), GitHub URL parsing, the raw-fetch auth header,
the Gemini-failure note, and Gemini response parsing.

## Design

Ochre `#A16207` + Zilla Slab (self-hosted in `fonts/`) + IBM Plex Mono for
code, on a paper-warm background. References: Mobbin (dense product screens),
Linear (docs-style left rail), Stripe Docs (code beside explanation).
No gradients, no glows, no sparkle, no cliché copy.

## Honest limits

- Parsing is regex/line-based for JS/TS and Python. Other languages get
  file-level chunks only (the whole file as one chunk, still cited).
- GitHub ingest caps at 40 files / 100 KB per file; skipped files are counted
  on screen. Unauthenticated GitHub: 60 requests/hour.
- Live GitHub loading and Gemini explanations need network. The bundled demo
  repos work fully offline.
- No server, no accounts, no team sharing in v1 — tours and history live in
  this browser only.
- Gemini's free-tier rate limits apply to your own key; if a call fails, the
  tour falls back to rule-based explanations and says so.

## Files

| File | What it is |
| --- | --- |
| `index.html` | The whole UI |
| `styles.css` | Design system (ochre + Zilla Slab) |
| `app.js` | App shell: loading, map, tours, settings |
| `engine.js` | Pure logic: parsing, retrieval, grounding, tours (also imported by the tests) |
| `data/demo-repos/` | The two demo repos as real files |
| `data/demo-repos.js` | The same repos embedded, so `file://` works with no server |
| `tests/test.js` | 37 tests |
| `PLAN.md` | Deepened SaaS-level plan |
| `fonts/` | Self-hosted Zilla Slab + IBM Plex Mono |

## License

MIT — see `LICENSE`.
