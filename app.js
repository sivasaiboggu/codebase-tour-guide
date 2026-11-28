/* Codebase Tour Guide — app shell. Engine lives in engine.js (TourGuideEngine). */
(function () {
  "use strict";
  var E = window.TourGuideEngine;
  var $ = function (id) { return document.getElementById(id); };

  var state = {
    repo: null, repoId: null, repoLabel: "", source: "",
    tour: null, tourIdx: 0, currentFile: null, currentLines: null
  };

  /* ---------- settings ---------- */
  function settings() {
    try { return JSON.parse(localStorage.getItem("ctg-settings") || "{}"); } catch (e) { return {}; }
  }
  function saveSettings(s) { localStorage.setItem("ctg-settings", JSON.stringify(s)); }
  function history() {
    try { return JSON.parse(localStorage.getItem("ctg-history") || "[]"); } catch (e) { return []; }
  }
  function pushHistory(entry) {
    var h = history();
    h.unshift(entry);
    localStorage.setItem("ctg-history", JSON.stringify(h.slice(0, 20)));
  }

  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  /* ---------- tabs ---------- */
  function showTab(name) {
    ["overview", "tour", "files", "checklist", "settings"].forEach(function (t) {
      $("tab-" + t).hidden = t !== name;
    });
    document.querySelectorAll("#tabs button").forEach(function (b) {
      b.classList.toggle("active", b.dataset.tab === name);
    });
  }
  document.querySelectorAll("#tabs button").forEach(function (b) {
    b.addEventListener("click", function () { showTab(b.dataset.tab); });
  });
  $("btn-settings").addEventListener("click", function () { showTab("settings"); renderHistory(); });

  /* ---------- repo list ---------- */
  function renderRepoList() {
    var wrap = $("repo-list");
    wrap.innerHTML = "";
    Object.keys(window.DEMO_REPOS || {}).forEach(function (id) {
      var d = window.DEMO_REPOS[id];
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "repo-card" + (state.repoId === id ? " active" : "");
      btn.innerHTML = "<b>" + esc(d.label) + "</b><span>" + esc(d.desc) + "</span>" +
        '<span class="meta">' + d.files.length + " files · demo repo, bundled</span>";
      btn.addEventListener("click", function () { loadDemo(id); });
      wrap.appendChild(btn);
    });
  }

  function setStatus(msg, kind) {
    var el = $("gh-status");
    el.textContent = msg;
    el.className = "status" + (kind ? " " + kind : "");
  }

  function loadDemo(id) {
    var d = window.DEMO_REPOS[id];
    if (!d) return;
    state.repo = E.parseRepo(id, d.label, d.files);
    state.repoId = id; state.repoLabel = d.label; state.source = "demo";
    state.tour = null; state.currentFile = null;
    setStatus("Loaded " + d.label + " (" + state.repo.stats.files + " files, " + state.repo.stats.loc + " lines).", "ok");
    afterRepoLoad();
  }

  /* ---------- GitHub loading ---------- */
  var SKIP_DIRS = ["node_modules", ".git", "dist", "build", "vendor", "__pycache__"];
  var SKIP_EXT = ["lock", "min.js", "min.css", "map", "png", "jpg", "jpeg", "gif", "svg", "ico", "woff", "woff2", "ttf", "pdf", "zip"];
  var MAX_FILES = 40, MAX_BYTES = 100 * 1024;

  function ghHeaders() {
    var h = { "Accept": "application/vnd.github+json" };
    var s = settings();
    if (s.githubToken) h.Authorization = "Bearer " + s.githubToken;
    return h;
  }

  async function loadGitHub(input) {
    var parsed = E.parseGitHubUrl(input);
    if (!parsed) { setStatus("That doesn't look like a repo. Try owner/name, e.g. octocat/Hello-World.", "err"); return; }
    setStatus("Fetching " + parsed.owner + "/" + parsed.repo + "…");
    try {
      var metaRes = await fetch("https://api.github.com/repos/" + parsed.owner + "/" + parsed.repo, { headers: ghHeaders() });
      if (metaRes.status === 404) { setStatus("Repo not found, or it is private and no token is set.", "err"); return; }
      if (metaRes.status === 403) { setStatus("GitHub rate limit hit (60/hour without a token). Add a token in Settings, or use a demo repo.", "err"); return; }
      if (!metaRes.ok) { setStatus("GitHub returned " + metaRes.status + ". Try again, or use a demo repo.", "err"); return; }
      var meta = await metaRes.json();
      var branch = meta.default_branch || "main";
      var treeRes = await fetch("https://api.github.com/repos/" + parsed.owner + "/" + parsed.repo + "/git/trees/" + branch + "?recursive=1", { headers: ghHeaders() });
      if (!treeRes.ok) { setStatus("Could not read the file tree (status " + treeRes.status + ").", "err"); return; }
      var tree = await treeRes.json();
      var blobs = (tree.tree || []).filter(function (e) { return e.type === "blob"; });
      var picked = [], skipped = 0;
      blobs.forEach(function (e) {
        var parts = e.path.split("/");
        var ext = (e.path.split(".").pop() || "").toLowerCase();
        if (parts.some(function (p) { return SKIP_DIRS.indexOf(p) >= 0; })) { skipped++; return; }
        if (SKIP_EXT.indexOf(ext) >= 0 || (e.size || 0) > MAX_BYTES) { skipped++; return; }
        if (picked.length < MAX_FILES) picked.push(e); else skipped++;
      });
      setStatus("Tree has " + blobs.length + " files; fetching " + picked.length + " (skipped " + skipped + ")…");
      var files = [];
      for (var i = 0; i < picked.length; i++) {
        // Same headers as the API calls: without the token, private repos
        // 404 here even though the tree call above succeeded.
        var raw = await fetch("https://raw.githubusercontent.com/" + parsed.owner + "/" + parsed.repo + "/" + branch + "/" + picked[i].path, { headers: ghHeaders() });
        if (raw.ok) files.push({ path: picked[i].path, content: await raw.text() });
      }
      if (!files.length) { setStatus("No readable files fetched. The repo may be empty or binary-only.", "err"); return; }
      state.repo = E.parseRepo(parsed.owner + "/" + parsed.repo, parsed.owner + "/" + parsed.repo, files);
      state.repoId = parsed.owner + "/" + parsed.repo;
      state.repoLabel = parsed.owner + "/" + parsed.repo;
      state.source = "github";
      state.tour = null; state.currentFile = null;
      setStatus("Loaded " + state.repoLabel + ": " + files.length + " files" + (skipped ? " (" + skipped + " skipped — cap is " + MAX_FILES + " files, 100 KB each)" : "") + ".", "ok");
      afterRepoLoad();
    } catch (err) {
      setStatus("Could not reach GitHub (" + err.message + "). Check the network, or use a demo repo.", "err");
    }
  }
  $("gh-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    loadGitHub($("gh-input").value);
  });

  /* ---------- after a repo loads ---------- */
  function afterRepoLoad() {
    renderRepoList();
    renderOverview();
    renderTree();
    renderChecklist();
    $("overview-empty").hidden = true;
    $("overview-body").hidden = false;
    $("files-empty").hidden = true;
    $("files-body").hidden = false;
    $("checklist-empty").hidden = true;
    $("checklist-body").hidden = false;
    showTab("overview");
  }

  function renderOverview() {
    var r = state.repo;
    $("overview-lede").innerHTML = "<b>" + esc(state.repoLabel) + "</b> — " + esc(r.stats.files) +
      " files, " + esc(r.stats.loc) + " lines of code and docs, " + esc(r.stats.chunks) +
      " functions and classes indexed, " + esc(r.stats.edges) + " import links between files." +
      (state.source === "demo" ? " This is a bundled demo repo, so it works with no network." : " Loaded live from GitHub.");
    var langCount = Object.keys(r.stats.languages).length;
    var topLang = Object.keys(r.stats.languages).sort(function (a, b) { return r.stats.languages[b] - r.stats.languages[a]; })[0];
    $("stat-row").innerHTML =
      stat(r.stats.files, "files") + stat(r.stats.loc, "lines") +
      stat(r.stats.chunks, "functions / classes") + stat(r.stats.edges, "import links") +
      '<div class="stat"><b style="font-size:19px;line-height:1.4;padding-top:5px">' + esc(topLang) + '</b><span>' + langCount + ' languages · ' + esc(topLang) + ' × ' + r.stats.languages[topLang] + '</span></div>';
    function stat(n, label) { return '<div class="stat"><b>' + n + '</b><span>' + label + '</span></div>'; }
    var chips = $("q-chips");
    chips.innerHTML = "";
    E.suggestedQuestions(r).forEach(function (q) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "q-chip"; b.textContent = q;
      b.addEventListener("click", function () { $("q-input").value = q; runTour(q); });
      chips.appendChild(b);
    });
    renderMap();
  }

  /* ---------- architecture map ----------
     Grid layout: files ordered by directory, 4 columns, so the map fits
     without horizontal scrolling. Edges are the real import links. */
  function renderMap() {
    var r = state.repo;
    var ordered = r.files.slice().sort(function (a, b) { return a.path.localeCompare(b.path); });
    var cols = 4, colW = 190, rowH = 34, nodeW = 172, nodeH = 26;
    var rows = Math.ceil(ordered.length / cols);
    var W = cols * colW + 20, H = rows * rowH + 20;
    var pos = {};
    ordered.forEach(function (f, i) {
      pos[f.path] = { x: 10 + (i % cols) * colW, y: 10 + Math.floor(i / cols) * rowH };
    });
    var svg = '<svg width="' + W + '" height="' + H + '" role="img" aria-label="Architecture map: files as boxes, imports as lines">';
    r.edges.forEach(function (e) {
      var a = pos[e.from], b = pos[e.to];
      if (!a || !b) return;
      svg += '<line class="map-edge" x1="' + (a.x + nodeW) + '" y1="' + (a.y + nodeH / 2) + '" x2="' + b.x + '" y2="' + (b.y + nodeH / 2) + '"/>';
    });
    r.files.forEach(function (f) {
      var p = pos[f.path];
      var isEntry = r.entryPoints.indexOf(f.path) >= 0;
      var label = f.path.length > 26 ? "…" + f.path.slice(-25) : f.path;
      svg += '<g class="map-node' + (isEntry ? " entry" : "") + '" data-path="' + esc(f.path) + '">' +
        '<rect x="' + p.x + '" y="' + p.y + '" width="' + nodeW + '" height="' + nodeH + '" rx="4"/>' +
        '<text x="' + (p.x + 8) + '" y="' + (p.y + 17) + '">' + esc(label) + '</text>' +
        '<title>' + esc(f.path) + (isEntry ? " — entry point" : "") + '</title></g>';
    });
    svg += "</svg>";
    $("map-wrap").innerHTML = svg;
    $("map-legend").textContent = r.stats.edges + " import links across " + r.stats.files + " files. Shaded boxes are entry points (" + (r.entryPoints.join(", ") || "none found") + ").";
    $("map-wrap").querySelectorAll(".map-node").forEach(function (g) {
      g.addEventListener("click", function () { openFile(g.dataset.path); });
    });
  }

  /* ---------- file tree + viewer ---------- */
  function renderTree() {
    var r = state.repo;
    var wrap = $("file-tree");
    wrap.innerHTML = "";
    var dirs = {};
    r.files.forEach(function (f) {
      var parts = f.path.split("/");
      var dir = parts.length > 1 ? parts.slice(0, -1).join("/") : "(root)";
      (dirs[dir] = dirs[dir] || []).push(f);
    });
    Object.keys(dirs).sort().forEach(function (dir) {
      var d = document.createElement("div");
      d.className = "dir";
      d.textContent = dir + "/";
      wrap.appendChild(d);
      var ind = document.createElement("div");
      ind.className = "indent";
      dirs[dir].forEach(function (f) {
        var b = document.createElement("button");
        b.type = "button"; b.className = "file" + (state.currentFile === f.path ? " active" : "");
        b.textContent = f.path.split("/").pop() + "  ·  " + f.loc + " lines";
        b.title = f.path;
        b.addEventListener("click", function () { openFile(f.path); });
        ind.appendChild(b);
      });
      wrap.appendChild(ind);
    });
    $("tree-section").hidden = false;
  }

  function codeTable(file, hlStart, hlEnd) {
    var rows = file.lines.map(function (line, i) {
      var n = i + 1;
      var hl = hlStart && n >= hlStart && n <= (hlEnd || hlStart);
      return '<tr class="' + (hl ? "hl" : "") + '"><td class="ln">' + n + '</td><td class="code">' + (esc(line) || " ") + '</td></tr>';
    }).join("");
    return '<div class="code-body"><table>' + rows + "</table></div>";
  }

  function openFile(path, hlStart, hlEnd) {
    var r = state.repo;
    if (!r) return;
    var file = null;
    r.files.forEach(function (f) { if (f.path === path) file = f; });
    if (!file) return;
    state.currentFile = path;
    state.currentLines = hlStart ? [hlStart, hlEnd || hlStart] : null;
    $("files-title").textContent = path + " — " + file.language + ", " + file.loc + " lines";
    $("file-viewer").innerHTML =
      '<div class="code-head"><span>' + esc(path) + '</span><span class="spacer"></span><span>' + file.loc + ' lines</span></div>' +
      codeTable(file, hlStart, hlEnd);
    renderTree();
    showTab("files");
    var hl = $("file-viewer").querySelector("tr.hl");
    if (hl) hl.scrollIntoView({ block: "center" });
  }

  /* ---------- tours ---------- */
  $("q-form").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var q = $("q-input").value.trim();
    if (q) runTour(q);
  });

  async function callGemini(question, retrieved) {
    var s = settings();
    if (!s.geminiKey) return null;
    var model = s.model || E.GEMINI_DEFAULT_MODEL;
    var res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + encodeURIComponent(s.geminiKey), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts: [{ text: E.geminiPrompt(question, retrieved) }] }] })
    });
    if (!res.ok) throw new Error("Gemini returned " + res.status);
    var data = await res.json();
    var text = "";
    try { text = data.candidates[0].content.parts.map(function (p) { return p.text || ""; }).join(""); } catch (e) { text = ""; }
    return text;
  }

  async function runTour(question) {
    if (!state.repo) return;
    showTab("tour");
    $("tour-empty").hidden = true;
    $("tour-body").hidden = false;
    $("tour-question").textContent = question;
    $("tour-source").textContent = "Building the tour from the code…";
    $("tour-dropped").hidden = true;
    var plan = E.planTour(state.repo, question);
    var retrieved = E.searchChunks(state.repo, question, 10);
    var source = "rule";
    // One note for the rule-based case, so a Gemini failure or a batch of
    // dropped Gemini stops is reported as what happened — not overwritten
    // below with "no Gemini key set".
    var sourceNote = "Rule-based explanations, written from the code itself — no Gemini key set.";
    if (settings().geminiKey && plan.stops.length) {
      try {
        var text = await callGemini(question, retrieved);
        var geminiStops = E.parseGeminiStops(text || "");
        // Attach snippets from the real files, then validate.
        geminiStops.forEach(function (s) {
          var chunk = null;
          state.repo.chunks.forEach(function (c) { if (c.path === s.path && c.startLine === s.line) chunk = c; });
          if (chunk) s.endLine = chunk.endLine;
          s.snippet = E.snippetOf(state.repo, s.path, s.line, Math.min(s.endLine || s.line + 17, s.line + 17));
          s.kind = chunk ? chunk.kind : "function";
          s.name = chunk ? chunk.name : s.path;
        });
        var v = E.validateStops(state.repo, geminiStops);
        if (v.stops.length) {
          plan.stops = v.stops;
          plan.droppedUncited = v.dropped + plan.droppedUncited;
          source = "gemini";
        } else {
          // No Gemini stop survived validation: the drops still count, and
          // the note says so instead of claiming no key was set.
          plan.droppedUncited += v.dropped;
          sourceNote = "Gemini returned no stops that checked out against the code — using rule-based explanations instead.";
        }
      } catch (err) {
        sourceNote = "Gemini failed (" + err.message + ") — using rule-based explanations from the code instead.";
      }
    }
    state.tour = { question: question, stops: plan.stops, droppedUncited: plan.droppedUncited, source: source };
    state.tourIdx = 0;
    if (source === "rule") {
      $("tour-source").textContent = sourceNote;
      $("tour-source").className = "source-note";
    } else {
      $("tour-source").textContent = "Explanations by Gemini (" + (settings().model || E.GEMINI_DEFAULT_MODEL) + ") — every citation checked against the retrieved code.";
      $("tour-source").className = "source-note gemini";
    }
    if (plan.droppedUncited > 0) {
      $("tour-dropped").hidden = false;
      $("tour-dropped").textContent = plan.droppedUncited + " uncited stop" + (plan.droppedUncited > 1 ? "s" : "") + " removed before display.";
    }
    pushHistory({ repo: state.repoLabel, question: question, stops: plan.stops.length, source: source, at: new Date().toISOString() });
    renderTour();
    $("tour-rail-section").hidden = false;
    renderStopList();
  }

  function renderStopList() {
    var ol = $("stop-list");
    ol.innerHTML = "";
    if (!state.tour) return;
    state.tour.stops.forEach(function (s, i) {
      var li = document.createElement("li");
      var b = document.createElement("button");
      b.type = "button";
      b.className = (i === state.tourIdx ? "current" : i < state.tourIdx ? "done" : "");
      b.innerHTML = esc(s.title) + '<span class="cite">' + esc(s.citation) + "</span>";
      b.addEventListener("click", function () { state.tourIdx = i; renderTour(); renderStopList(); });
      li.appendChild(b);
      ol.appendChild(li);
    });
  }

  function renderTour() {
    var t = state.tour;
    if (!t || !t.stops.length) {
      $("tour-body").hidden = false;
      $("stop-card").innerHTML = "<h3>Nothing to show for that question</h3><p>I couldn't find matching code in this repo. Try a word that appears in the code — a file or function name — or one of the suggested questions.</p>";
      $("code-panel").innerHTML = "";
      $("tour-count").textContent = "";
      $("tour-progress").style.width = "0%";
      return;
    }
    var s = t.stops[state.tourIdx];
    $("tour-count").textContent = "Stop " + (state.tourIdx + 1) + " of " + t.stops.length;
    $("tour-progress").style.width = ((state.tourIdx + 1) / t.stops.length * 100) + "%";
    $("btn-prev").disabled = state.tourIdx === 0;
    $("btn-next").disabled = state.tourIdx === t.stops.length - 1;
    $("stop-card").innerHTML =
      "<h3>" + esc(s.title) + "</h3>" +
      '<p class="cite-line">' + esc(s.citation) + (s.endLine && s.endLine !== s.line ? "–" + s.endLine : "") + "</p>" +
      "<p>" + esc(s.explanation) + "</p>" +
      '<div class="followup"><b>Ask a follow-up about this stop</b>' +
      '<form id="fu-form"><input id="fu-input" type="text" placeholder="e.g. What breaks if this changes?" aria-label="Follow-up question" autocomplete="off"><button class="btn small" type="submit">Ask</button></form>' +
      '<div id="fu-answer"></div></div>';
    var file = null;
    state.repo.files.forEach(function (f) { if (f.path === s.path) file = f; });
    if (file) {
      $("code-panel").innerHTML =
        '<div class="code-head"><span>' + esc(s.path) + '</span><span class="spacer"></span><span>lines ' + s.line + "–" + (s.endLine || s.line) + "</span></div>" +
        codeTable(file, s.line, Math.min(s.endLine || s.line, s.line + 17));
      var hl = $("code-panel").querySelector("tr.hl");
      if (hl) hl.scrollIntoView({ block: "center" });
    }
    $("fu-form").addEventListener("submit", function (ev) {
      ev.preventDefault();
      askFollowUp($("fu-input").value.trim(), s);
    });
  }

  async function askFollowUp(question, stop) {
    if (!question) return;
    var box = $("fu-answer");
    box.innerHTML = "<p>Looking at the code…</p>";
    var ans = E.answerQuestion(state.repo, question + " " + stop.name + " " + stop.path);
    if (!ans.found) { box.innerHTML = "<p>" + esc(ans.note) + "</p>"; return; }
    var html = "";
    ans.claims.forEach(function (c) {
      html += '<div class="claim">' + esc(c.text) +
        ' <button class="linklike" type="button" data-path="' + esc(c.path) + '" data-line="' + c.line + '">' + esc(c.citation) + "</button></div>";
    });
    box.innerHTML = html;
    box.querySelectorAll(".linklike").forEach(function (b) {
      b.addEventListener("click", function () { openFile(b.dataset.path, +b.dataset.line, +b.dataset.line + 9); });
    });
  }

  $("btn-prev").addEventListener("click", function () {
    if (state.tourIdx > 0) { state.tourIdx--; renderTour(); renderStopList(); }
  });
  $("btn-next").addEventListener("click", function () {
    if (state.tour && state.tourIdx < state.tour.stops.length - 1) { state.tourIdx++; renderTour(); renderStopList(); }
  });
  document.addEventListener("keydown", function (ev) {
    if ($("tab-tour").hidden || !state.tour) return;
    if (ev.target && (ev.target.tagName === "INPUT" || ev.target.tagName === "TEXTAREA")) return;
    if (ev.key === "ArrowRight") $("btn-next").click();
    if (ev.key === "ArrowLeft") $("btn-prev").click();
  });

  $("btn-copy-tour").addEventListener("click", function () {
    if (!state.tour) return;
    var md = "# Tour: " + state.tour.question + "\nRepo: " + state.repoLabel + " (" + state.tour.source + " explanations)\n\n";
    state.tour.stops.forEach(function (s, i) {
      md += (i + 1) + ". **" + s.title + "** — `" + s.citation + "`\n   " + s.explanation + "\n\n";
    });
    navigator.clipboard.writeText(md).then(function () {
      $("copy-status").textContent = "Copied.";
    }, function () {
      $("copy-status").textContent = "Copy failed — clipboard blocked in this browser.";
    });
  });

  /* ---------- checklist ---------- */
  function renderChecklist() {
    var c = E.buildChecklist(state.repo);
    $("cl-setup").innerHTML = c.setup.length
      ? c.setup.map(function (s) { return "<li><code>" + esc(s) + "</code></li>"; }).join("")
      : "<li>No setup steps found in the README. Read the repo root files first.</li>";
    $("cl-read").innerHTML = c.readFirst.map(function (r) {
      return '<li><code>' + esc(r.path) + '</code><span class="why">' + esc(r.why) + "</span></li>";
    }).join("");
    $("cl-task").innerHTML = "<li><b>" + esc(c.firstTask.title) + "</b> — <code>" + esc(c.firstTask.path) + ":" + c.firstTask.line + "</code>" +
      '<span class="why">' + esc(c.firstTask.detail) + "</span></li>";
  }
  $("btn-cl-download").addEventListener("click", function () {
    if (!state.repo) return;
    var c = E.buildChecklist(state.repo);
    var md = "# New-dev checklist — " + state.repoLabel + "\n\n## Set it up\n" +
      c.setup.map(function (s) { return "- `" + s + "`"; }).join("\n") +
      "\n\n## Read these first\n" +
      c.readFirst.map(function (r) { return "- `" + r.path + "` — " + r.why; }).join("\n") +
      "\n\n## A good first task\n- **" + c.firstTask.title + "** (`" + c.firstTask.path + ":" + c.firstTask.line + "`) — " + c.firstTask.detail + "\n";
    var a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([md], { type: "text/markdown" }));
    a.download = "new-dev-checklist.md";
    a.click();
    URL.revokeObjectURL(a.href);
  });

  /* ---------- settings + history ---------- */
  function renderSettings() {
    var s = settings();
    $("set-gemini").value = s.geminiKey || "";
    $("set-github").value = s.githubToken || "";
    $("set-model").value = s.model || E.GEMINI_DEFAULT_MODEL;
  }
  $("btn-save-settings").addEventListener("click", function () {
    var s = settings();
    s.geminiKey = $("set-gemini").value.trim() || null;
    s.githubToken = $("set-github").value.trim() || null;
    s.model = $("set-model").value;
    saveSettings(s);
    $("settings-status").textContent = "Saved in this browser only.";
  });
  $("btn-clear-settings").addEventListener("click", function () {
    saveSettings({});
    renderSettings();
    $("settings-status").textContent = "Keys cleared.";
  });
  function renderHistory() {
    var h = history();
    var ul = $("history-list");
    ul.innerHTML = h.length ? "" : "<li>No tours yet in this browser.</li>";
    h.forEach(function (entry) {
      var li = document.createElement("li");
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = entry.question;
      b.addEventListener("click", function () {
        if (state.repo && state.repoLabel === entry.repo) runTour(entry.question);
        else setStatus("That tour was for " + entry.repo + " — load that repo first.", "err");
      });
      li.appendChild(b);
      var meta = document.createElement("span");
      meta.className = "meta";
      meta.textContent = entry.repo + " · " + entry.stops + " stops · " + entry.source + " · " + new Date(entry.at).toLocaleString();
      li.appendChild(meta);
      ul.appendChild(li);
    });
  }
  $("btn-clear-history").addEventListener("click", function () {
    localStorage.removeItem("ctg-history");
    renderHistory();
  });

  /* ---------- demo mode ---------- */
  $("btn-demo").addEventListener("click", function () {
    loadDemo("shop-lite");
    setTimeout(function () { runTour("How does auth work here?"); }, 150);
  });

  renderRepoList();
  renderSettings();
  renderHistory();
  // Shareable link: #repo=shop-lite&q=How%20does%20auth%20work%20here%3F
  (function () {
    var hash = new URLSearchParams((location.hash || "").slice(1));
    var repo = hash.get("repo"), q = hash.get("q");
    if (repo && window.DEMO_REPOS[repo]) {
      loadDemo(repo);
      if (q) setTimeout(function () { runTour(q); }, 150);
    }
  })();
})();
