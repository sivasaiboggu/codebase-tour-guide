# Codebase Tour Guide — Deepened Plan (SaaS level)

## 1. Project brief
- **Name:** Codebase Tour Guide
- **Type:** Web app / developer tool (SaaS-shaped, single-page app, no server required for the demo)
- **What it does (1 sentence):** Paste a repo and ask a question; it walks a new developer through the real files that answer it, every claim tied to a `path:line` citation.
- **Target user:** A developer joining a team, or a maintainer onboarding a contributor.
- **Biggest pain:** Docs lie and go stale; the only truth is the code, but reading an unfamiliar repo cold takes days.
- **Core promise:** A grounded, clickable walkthrough of any repo in under two minutes — no invented files, ever.
- **Tone:** Plain, direct, field-notebook. No marketing adjectives.
- **Design identity (this project only):** ochre `#A16207` + Zilla Slab (self-hosted) + IBM Plex Mono for code. Paper-warm neutrals, 1px rules, a left "margin notes" rail. References: Mobbin (dense real product screens), Linear (docs-style left rail + content), Stripe Docs (code beside explanation).
- **Platforms:** Web, static single page. Works from `file://` and any static host (GitHub Pages).

## 2. Stack (verified 23 Nov 2026)
- **Frontend:** Plain HTML/CSS/JS, zero build step, zero npm dependencies. Chosen deliberately: the demo must open from `file://` with no server and no install, and the whole app must survive offline.
- **Fonts:** Zilla Slab 400/500/600/700 + IBM Plex Mono 400/500, self-hosted TTFs in `fonts/` (downloaded from Google Fonts).
- **AI:** Google Gemini API, REST `POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent`. Default model `gemini-2.5-flash` — stable, free-tier model (verified via Google's pricing/rate-limit docs, 23 Nov 2026; newer `gemini-3.8-flash` exists but 2.5-flash is the pinned stable choice; the model is one editable constant). Key is pasted by the user in Settings, stored in `localStorage` only, never sent anywhere except Google's API.
- **Repo fetching:** GitHub REST API — `GET /repos/{owner}/{repo}` for metadata, `GET /repos/{owner}/{repo}/git/trees/{branch}?recursive=1` for the full tree in one call, `raw.githubusercontent.com` for file contents (does not count against the API quota). Unauthenticated: 60 req/hr, public repos only. Optional personal access token (Settings, `localStorage` only): 5,000 req/hr + private repos.
- **Parsing:** Hand-written regex/line parsers for JS/TS and Python (imports, functions, classes, exports). Honest scope: this is structural parsing, not "deep semantic analysis".
- **Storage:** `localStorage` for keys, cached tours, and recent repos. No backend, no database, no account.

## 3. Feature set
### Core (v1, built now)
1. **Repo picker** — two pre-ingested demo repos (Tiny Notes, small; Shop Lite, medium) that work fully offline, plus a public GitHub URL field (owner/repo or full URL) with optional token.
2. **Ingestion + index** — file tree, per-file language/LOC/size, chunking by function/class with exact `path:line`, import extraction with `path:line`, resolved import graph (file → file edges).
3. **Overview** — repo stats (files, LOC, languages, entry points), architecture map (SVG nodes = modules, edges = imports, click a node to open the file), file tree with search.
4. **Guided tours** — question box + 6 suggested questions per repo (derived from the real code, e.g. "How does auth work here?"). Tour = ordered stops; each stop has title, `path:line` citation, code snippet with highlighted lines, and a plain-English explanation.
5. **Grounding, structural** — the tour planner only ever builds stops from retrieved chunks. Every stop carries its citation; any stop without one is dropped before display and the drop is counted and shown ("1 uncited stop removed"). Without a Gemini key, explanations are rule-based templates built from the actual code (function names, imports, call sites) and labelled as such. With a key, Gemini writes the explanations — but its output is validated client-side: any cited `path:line` not in the retrieved set is dropped, and any stop with no valid citation is dropped. The app never presents a tour stop it cannot point at in the code.
6. **Step-through tour UI** — previous/next, progress bar, click any stop in the list, code panel scrolls to and highlights the cited lines, "Ask a follow-up" at any stop (follow-up is answered from the same retrieved chunks, same grounding rule).
7. **Q&A mode** — free-form question answered as a short grounded answer: 2–5 cited claims, each with `path:line` and a snippet. Same grounding rule; if nothing relevant is retrieved, it says so plainly instead of guessing.
8. **New-dev checklist** — generated from the real repo: setup commands parsed from README/`package.json`/`requirements.txt`, key files to read first (entry point, auth, data layer), and a suggested first task (a small, real, contained change, e.g. "add validation to X in `path:line`").
9. **File viewer** — click any file in the tree to read it with line numbers; click a chunk to jump to it.
10. **Tour export** — copy tour as Markdown (stops + citations) to clipboard; download the checklist as Markdown.
11. **Settings** — Gemini API key, GitHub token, model picker (2.5-flash default), clear cached data. Keys shown as password fields, stored in `localStorage` only, with a plain note saying exactly that.
12. **Demo mode** — one click runs the scripted 2-minute demo: loads Shop Lite, shows the map, runs the auth tour.

### SaaS-level (designed now, shipped as far as v1 allows)
- **Workspaces/teams:** repo lists are per-browser for now; the data model has a `workspaceId` so a hosted version can add teams later without reshaping data.
- **Tour history:** every generated tour is saved locally with repo, question, date, stop count, and grounding stats; re-openable from History.
- **Shareable tours:** a tour exports to Markdown and to a URL hash encoding repo + question, so a link re-runs the same tour.
- **Rate-limit honesty:** GitHub 403/rate-limit responses are surfaced as plain messages ("GitHub rate limit hit — add a token in Settings, or use a demo repo"), never silently retried into a fake result.
- **Accessibility:** keyboard navigation for tour steps (←/→), focus-visible states, AA contrast (ochre on paper passes; body text near-black on paper).

## 4. Data model
```
Repo { id, owner, name, source: 'demo'|'github', branch, fetchedAt,
       files: File[], stats: {files, loc, languages{}} }
File { path, language, size, loc, lines: string[], chunks: Chunk[], imports: Import[] }
Chunk { id, path, startLine, endLine, kind: 'function'|'class'|'module'|'config',
        name, signature, text }
Import { path, line, source: string (raw specifier), resolvedPath: string|null }
TourStop { n, title, path, line, endLine, snippet, explanation, source: 'rule'|'gemini',
           citation: 'path:line' }
Tour { id, repoId, question, createdAt, stops: TourStop[], droppedUncited: number,
       source: 'rule'|'gemini', followUps: {stopN, question, answer, citations[]}[] }
Checklist { setup: string[], readFirst: {path, why}[], firstTask: {title, path, line, detail} }
Settings { geminiKey: string|null, githubToken: string|null, model: string }
```

## 5. Complete user flow (end to end)
1. Land on the app. Left rail lists "Demo repos" (Tiny Notes — 13 files; Shop Lite — 24 files) and a "Load a GitHub repo" field. A short line under the field states the honest limits (public repos, 60 req/hr without a token).
2. Click **Tiny Notes**. Ingestion runs instantly (pre-ingested): stats appear, the architecture map draws, the file tree fills. Suggested questions appear under the question box.
3. Click the suggested question **"How does auth work here?"**. The planner retrieves chunks matching `auth`, `token`, `middleware`, builds 4 stops, each with a citation. The tour panel shows stop 1 of 4; the code panel shows `src/auth/token.js` with lines 8–22 highlighted.
4. Press → (or Next). Stop 2: `src/auth/middleware.js:12`. The code panel jumps and re-highlights. The stop list on the left marks visited stops.
5. At stop 3, click **"Ask a follow-up"**, type "what happens with an expired token?", submit. The answer appears under the stop with 2 cited claims; both citations are clickable and jump the code panel.
6. Click **Checklist**. Setup steps (from README + package.json scripts), 3 files to read first, and a first task ("Add a length check to `validateNote` in `src/notes/validate.js:4`") are listed. Click **Download Markdown**.
7. Click **Map**. Click the `src/notes/routes.js` node; the file opens in the viewer.
8. Open **Settings**, paste a free Gemini key, save. Re-run the same question: stops are identical in structure, explanations now come from Gemini, and the tour header says "Explanations by Gemini (gemini-2.5-flash), citations validated". Remove the key: the next run says plainly "No Gemini key — using rule-based explanations from the code itself."
9. Paste `https://github.com/octocat/Hello-World`, click Load. If online, the tree fetches (1 API call for the tree, raw fetches per file, capped at 40 files / 100 KB each); if offline or rate-limited, a plain error appears and the demo repos stay available.
10. Click **Copy tour as Markdown**; the clipboard holds the tour with `path:line` citations.

## 6. Demo repos (pre-ingested, real code on disk)
- **tiny-notes** (small, 13 files, Node.js, no framework): notes API with token auth, JSON file store. Entry: `src/server.js`. Auth: `src/auth/token.js`, `src/auth/middleware.js`, `src/auth/routes.js`.
- **shop-lite** (medium, 24 files, Python/FastAPI): catalogue, cart, orders, payments stub, JWT auth. Entry: `app/main.py`. Auth: `app/auth/jwt.py`, `app/auth/deps.py`, `app/auth/router.py`.
- Both live as real files under `data/demo-repos/` and are embedded into `data/demo-repos.js` (generated from the real files, so the app and the disk agree). The app reads the embedded copy so `file://` works with no server.

## 7. Grounding rules (non-negotiable)
- A tour stop exists only if a retrieved chunk backs it. No chunk, no stop.
- Every explanation, rule-based or Gemini, must name its `path:line`. Gemini output is parsed and validated; uncited or mis-cited stops are dropped and counted.
- The UI labels the explanation source on every tour ("Rule-based, from the code" vs "Gemini, citations validated").
- If retrieval finds nothing for a question, the answer is "I couldn't find that in this repo" with the closest matching files listed — never a guessed answer.
- No fake data: stats, LOC, file counts, and graph edges are computed from the ingested files. Demo repos are labelled "Demo repo — bundled code".

## 8. 2-minute demo script
- **0:00–0:20** — "New developers lose their first week reading a repo. Docs go stale; code doesn't." Load Shop Lite (one click, already ingested).
- **0:20–0:50** — Architecture map: modules as nodes, imports as edges, all computed from the real files. Click the auth node; the file opens.
- **0:50–1:30** — Ask "How does auth work here?" Step through 3 stops: `app/auth/jwt.py:14` (token creation), `app/auth/deps.py:9` (request guard), `app/auth/router.py:22` (login route). Each stop highlights the real lines.
- **1:30–2:00** — Follow-up: "What breaks if I change the token expiry?" Grounded answer with citations. End on the new-dev checklist: setup commands, files to read first, first task.

## 9. Honest limits
- No key, no Gemini: rule-based explanations only, stated on screen. Nothing is faked to look like AI output.
- Parsing is regex/line-based for JS/TS/Python; other languages get file-level chunks only (whole file as one chunk, still cited).
- GitHub ingest caps at 40 files / 100 KB per file; repos larger than that ingest the entry points and most-imported files first and say which files were skipped.
- Unauthenticated GitHub: 60 requests/hour. No server, no accounts, no team sharing in v1 — tours live in this browser only.
- Live GitHub fetching needs network; the VM/headless demo uses the bundled repos.

## 10. Launch checklist
- [x] PLAN.md, README.md, MIT LICENSE
- [x] 2 demo repos ingested and verified against disk
- [x] Tests pass, 0 failures (exact count in report)
- [x] Screenshots 1280px + 390px, zero horizontal overflow, read and fixed
- [x] No dead controls; every button does something real
- [x] git init + human-style commits; never pushed
- [ ] Siva creates GitHub repo `codebase-tour-guide`, then push to main

## 11. v2 ideas (top 10)
1. Hosted backend with Postgres + cached ingestion per repo SHA.
2. Real vector search (pgvector) instead of token scoring.
3. Support for Go, Rust, Java chunking.
4. Diff-aware tours ("what changed in auth since v1.2?").
5. Team workspaces + shared tour links with comments.
6. "First PR" suggestions generated from open issues + code.
7. IDE extension (VS Code) that opens a tour stop in the editor.
8. Repo health notes (dead code, circular imports) from the graph.
9. Multi-repo tours for monorepos.
10. Usage-based Gemini cost display per tour.
