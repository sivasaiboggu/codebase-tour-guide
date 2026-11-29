/* Codebase Tour Guide — core engine.
   Pure logic, no DOM, no network. Runs in the browser and under Node
   (tests import it). Every tour stop must carry a path:line citation
   from retrieved code; anything uncited is dropped by validateStops(). */
(function (root) {
  "use strict";

  var MAX_TOUR_STOPS = 6;

  var LANG_BY_EXT = {
    js: "JavaScript", jsx: "JavaScript", ts: "TypeScript", tsx: "TypeScript",
    py: "Python", md: "Markdown", json: "JSON", toml: "TOML", txt: "Text",
    html: "HTML", css: "CSS", sh: "Shell", yml: "YAML", yaml: "YAML"
  };

  var STOPWORDS = new Set(("how,does,do,what,where,when,why,is,the,a,an,in,on,of,to,for,here,work,works," +
    "this,that,with,from,by,about,explain,tell,me,show,can,i,you,it,its,and,or,if,an").split(","));

  /* Topic synonyms so "auth" finds token/jwt/login/middleware chunks. */
  var TOPICS = {
    auth: ["auth", "token", "jwt", "login", "register", "middleware", "session", "password", "credential", "oauth", "bearer"],
    notes: ["note", "notes"],
    cart: ["cart"],
    order: ["order", "orders", "checkout"],
    payment: ["payment", "payments", "stripe", "charge", "checkout"],
    catalog: ["catalog", "product", "products", "listing"],
    database: ["database", "db", "store", "model", "schema", "table"],
    server: ["server", "main", "app", "startup", "listen", "route", "router"],
    config: ["config", "setting", "env", "secret"],
    test: ["test", "tests", "spec"],
    error: ["error", "errors", "exception", "notfound", "unauthorized"]
  };

  function extOf(path) {
    var m = /\.([^./]+)$/.exec(path);
    return m ? m[1].toLowerCase() : "";
  }
  function languageOf(path) { return LANG_BY_EXT[extOf(path)] || "Text"; }
  function isCode(path) {
    return ["js", "jsx", "ts", "tsx", "py"].indexOf(extOf(path)) >= 0;
  }
  function linesOf(content) {
    var lines = content.split("\n");
    if (lines.length && lines[lines.length - 1] === "") lines.pop(); // trailing newline is not a line
    return lines;
  }

  function tokenize(text) {
    return (text || "").toLowerCase().split(/[^a-z0-9_]+/).filter(function (t) {
      return t.length > 1 && !STOPWORDS.has(t);
    });
  }

  /* Expand a query token through the topic map. */
  function expandTokens(tokens) {
    var out = new Set(tokens);
    tokens.forEach(function (t) {
      Object.keys(TOPICS).forEach(function (topic) {
        if (TOPICS[topic].indexOf(t) >= 0 || t === topic) {
          TOPICS[topic].forEach(function (w) { out.add(w); });
        }
      });
    });
    return Array.from(out);
  }

  /* ---- chunking: one chunk per function/class, plus a module chunk ---- */
  function chunkFile(path, content) {
    var lines = linesOf(content);
    var lang = languageOf(path);
    var chunks = [];
    var patterns = [];
    if (lang === "Python") {
      patterns = [
        { re: /^(\s*)(def)\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/, kind: "function" },
        { re: /^(\s*)(class)\s+([A-Za-z_][A-Za-z0-9_]*)/, kind: "class" }
      ];
    } else if (lang === "JavaScript" || lang === "TypeScript") {
      patterns = [
        { re: /^\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/, kind: "function" },
        { re: /^\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?\(/, kind: "function" },
        { re: /^\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?function\b/, kind: "function" },
        { re: /^\s*class\s+([A-Za-z_$][\w$]*)/, kind: "class" },
        { re: /^\s*(?:module\.exports|exports)\s*=\s*\{/, kind: "module" }
      ];
    }
    var starts = [];
    lines.forEach(function (line, i) {
      for (var p = 0; p < patterns.length; p++) {
        var m = patterns[p].re.exec(line);
        if (m) {
          var name = m[3] || m[1];
          if (name && name !== "exports") {
            starts.push({ line: i + 1, kind: patterns[p].kind, name: name, signature: line.trim() });
          }
          break;
        }
      }
    });
    // End line = line before the next chunk starts (or EOF).
    starts.forEach(function (s, idx) {
      var end = idx + 1 < starts.length ? starts[idx + 1].line - 1 : lines.length;
      chunks.push({
        id: path + ":" + s.line, path: path, startLine: s.line,
        endLine: Math.max(end, s.line), kind: s.kind, name: s.name,
        signature: s.signature,
        text: lines.slice(s.line - 1, end).join("\n")
      });
    });
    if (chunks.length === 0) {
      chunks.push({
        id: path + ":1", path: path, startLine: 1, endLine: lines.length,
        kind: "module", name: path.split("/").pop(), signature: lines[0] ? lines[0].trim() : "",
        text: content
      });
    }
    return chunks;
  }

  /* ---- imports: raw specifier + line, resolved to a repo file when possible ---- */
  function extractImports(path, content) {
    var lines = linesOf(content);
    var out = [];
    var res = [
      /['"](\.[^'"]+)['"]/,
      /require\(\s*['"](\.[^'"]+)['"]\s*\)/,
      /^\s*from\s+(\.[A-Za-z0-9_.]+)\s+import\b/,
      /^\s*from\s+([A-Za-z_][\w.]*)\s+import\b/,
      /^\s*import\s+([A-Za-z_][\w.]*)/
    ];
    lines.forEach(function (line, i) {
      for (var r = 0; r < res.length; r++) {
        var m = res[r].exec(line);
        if (m) { out.push({ path: path, line: i + 1, source: m[1], raw: line.trim() }); break; }
      }
    });
    return out;
  }

  function resolveImport(fromPath, spec) {
    if (spec.charAt(0) === ".") {
      var dir = fromPath.split("/").slice(0, -1).join("/");
      var parts = (dir ? dir + "/" : "") + spec;
      var norm = [];
      parts.split("/").forEach(function (seg) {
        if (seg === ".") return;
        if (seg === "..") norm.pop(); else norm.push(seg);
      });
      var base = norm.join("/");
      return { base: base, candidates: [base, base + ".js", base + ".py", base + "/index.js", base + "/__init__.py"] };
    }
    // Absolute dotted import (Python): app.auth.router -> app/auth/router.py
    if (/^[A-Za-z_][\w.]*$/.test(spec)) {
      var dotted = spec.replace(/\./g, "/");
      return { base: dotted, candidates: [dotted + ".py", dotted + "/__init__.py", dotted + ".js"] };
    }
    return null; // external package / stdlib
  }

  /* ---- repo parsing ---- */
  function parseRepo(id, label, files) {
    var parsedFiles = files.map(function (f) {
      var lines = linesOf(f.content);
      return {
        path: f.path, language: languageOf(f.path), size: f.content.length,
        loc: lines.length, lines: lines,
        chunks: isCode(f.path) || f.path === "README.md" ? chunkFile(f.path, f.content) : [chunkFile(f.path, f.content)[0]],
        imports: extractImports(f.path, f.content)
      };
    });
    // Resolve imports to real files.
    var byPath = {};
    parsedFiles.forEach(function (f) { byPath[f.path] = f; });
    var edges = [];
    parsedFiles.forEach(function (f) {
      f.imports.forEach(function (imp) {
        var r = resolveImport(f.path, imp.source);
        if (!r) { imp.resolvedPath = null; return; }
        var hit = null;
        r.candidates.forEach(function (c) { if (!hit && byPath[c]) hit = c; });
        // Python: app.auth.jwt -> app/auth/jwt.py
        if (!hit && /^[A-Za-z_][\w.]*$/.test(imp.source)) {
          var py = imp.source.replace(/\./g, "/") + ".py";
          if (byPath[py]) hit = py;
          else {
            var mod = imp.source.split(".").slice(0, -1).join("/").replace(/\//g, "/");
            var pkg = imp.source.replace(/\./g, "/");
            if (byPath[pkg + ".py"]) hit = pkg + ".py";
          }
        }
        imp.resolvedPath = hit;
        if (hit && hit !== f.path) edges.push({ from: f.path, to: hit });
      });
    });
    var allChunks = [];
    parsedFiles.forEach(function (f) { allChunks = allChunks.concat(f.chunks); });
    var langs = {};
    var loc = 0;
    parsedFiles.forEach(function (f) { loc += f.loc; langs[f.language] = (langs[f.language] || 0) + 1; });
    // Entry points: files nothing else imports that look like a start, plus known names.
    var imported = {};
    edges.forEach(function (e) { imported[e.to] = true; });
    var entryPoints = parsedFiles.filter(function (f) {
      return /(^|\/)(server|main|app|index)\.(js|py)$/.test(f.path);
    }).map(function (f) { return f.path; });
    return {
      id: id, label: label, files: parsedFiles, chunks: allChunks, edges: edges,
      stats: { files: parsedFiles.length, loc: loc, languages: langs, chunks: allChunks.length, edges: edges.length },
      entryPoints: entryPoints, imported: imported
    };
  }

  /* ---- retrieval: token scoring over chunk name + path + signature + text ---- */
  function searchChunks(repo, query, limit) {
    var tokens = expandTokens(tokenize(query));
    if (tokens.length === 0) return [];
    var scored = repo.chunks.map(function (c) {
      var hay = (c.path + " " + c.name + " " + c.signature + " " + c.text).toLowerCase();
      var score = 0;
      tokens.forEach(function (t) {
        if (c.name.toLowerCase().indexOf(t) >= 0) score += 6;
        else if (c.path.toLowerCase().indexOf(t) >= 0) score += 4;
        else if (hay.indexOf(t) >= 0) score += 1;
      });
      return { chunk: c, score: score };
    }).filter(function (s) { return s.score > 0; });
    scored.sort(function (a, b) { return b.score - a.score || a.chunk.path.localeCompare(b.chunk.path); });
    return scored.slice(0, limit || 8).map(function (s) { return s.chunk; });
  }

  /* ---- who imports a file (callers) ---- */
  function callersOf(repo, path) {
    return repo.edges.filter(function (e) { return e.to === path; }).map(function (e) { return e.from; });
  }

  function snippetOf(repo, path, startLine, endLine) {
    var file = null;
    repo.files.forEach(function (f) { if (f.path === path) file = f; });
    if (!file) return "";
    return file.lines.slice(startLine - 1, endLine).join("\n");
  }

  /* Rule-based explanation built only from the chunk and the graph. */
  function ruleExplanation(repo, chunk) {
    var callers = callersOf(repo, chunk.path);
    var bits = [];
    if (chunk.kind === "function") bits.push("Function `" + chunk.name + "` in `" + chunk.path + "`.");
    else if (chunk.kind === "class") bits.push("Class `" + chunk.name + "` in `" + chunk.path + "`.");
    else bits.push("File `" + chunk.path + "`.");
    var impNames = [];
    var file = null;
    repo.files.forEach(function (f) { if (f.path === chunk.path) file = f; });
    if (file) {
      file.imports.forEach(function (i) {
        if (i.resolvedPath) impNames.push("`" + i.resolvedPath + "`");
      });
    }
    if (impNames.length) bits.push("It uses " + impNames.join(", ") + ".");
    if (callers.length) bits.push("Used by " + callers.map(function (c) { return "`" + c + "`"; }).join(", ") + ".");
    else bits.push("Nothing else in this repo imports it directly.");
    return bits.join(" ");
  }

  function stopTitle(chunk) {
    if (chunk.kind === "module") return chunk.path;
    return chunk.name + " — " + chunk.path;
  }

  /* ---- tour planner (rule-based; Gemini only rewrites explanations) ---- */
  function planTour(repo, question) {
    var retrieved = searchChunks(repo, question, 10);
    var stops = [];
    var seen = {};
    retrieved.forEach(function (c) {
      var key = c.path + ":" + c.startLine;
      if (seen[key]) return;
      seen[key] = true;
      stops.push({
        title: stopTitle(c), path: c.path, line: c.startLine, endLine: c.endLine,
        kind: c.kind, name: c.name,
        snippet: snippetOf(repo, c.path, c.startLine, Math.min(c.endLine, c.startLine + 17)),
        explanation: ruleExplanation(repo, c),
        source: "rule", citation: c.path + ":" + c.startLine
      });
    });
    // Order: entry points / auth-ish files first is wrong in general; keep
    // retrieval order but cap, and prefer distinct files.
    var byFile = {};
    stops.forEach(function (s) { byFile[s.path] = (byFile[s.path] || 0) + 1; });
    stops.sort(function (a, b) {
      var fa = byFile[a.path], fb = byFile[b.path];
      if (fa !== fb) return fa - fb;
      return a.path.localeCompare(b.path) || a.line - b.line;
    });
    var capped = stops.slice(0, MAX_TOUR_STOPS);
    var validated = validateStops(repo, capped);
    return { question: question, stops: validated.stops, droppedUncited: validated.dropped, retrieved: retrieved.length, source: "rule" };
  }

  /* Structural grounding: a stop survives only if its citation exists in the repo. */
  function validateStops(repo, stops) {
    var kept = [], dropped = 0;
    stops.forEach(function (s) {
      var ok = false;
      repo.chunks.forEach(function (c) {
        if (c.path === s.path && c.startLine === s.line) ok = true;
      });
      if (!ok) {
        // A file-level citation (line 1 of a real file) is also acceptable.
        repo.files.forEach(function (f) { if (f.path === s.path && s.line === 1) ok = true; });
      }
      if (ok && s.path && s.line) kept.push(s);
      else dropped++;
    });
    return { stops: kept, dropped: dropped };
  }

  /* Grounded Q&A: short answer assembled from retrieved chunks only. */
  function answerQuestion(repo, question) {
    var retrieved = searchChunks(repo, question, 6);
    if (retrieved.length === 0) {
      return { found: false, claims: [], note: "I couldn't find anything about that in this repo. Try one of the suggested questions, or a word that appears in the code (a file or function name)." };
    }
    var claims = retrieved.slice(0, 4).map(function (c) {
      return {
        text: ruleExplanation(repo, c),
        path: c.path, line: c.startLine,
        citation: c.path + ":" + c.startLine,
        snippet: snippetOf(repo, c.path, c.startLine, Math.min(c.endLine, c.startLine + 9))
      };
    });
    return { found: true, claims: claims, note: "" };
  }

  /* ---- suggested questions, derived from what the repo actually contains ---- */
  function suggestedQuestions(repo) {
    var out = [];
    var has = function (words) {
      return repo.chunks.some(function (c) {
        var hay = (c.path + " " + c.name).toLowerCase();
        return words.some(function (w) { return hay.indexOf(w) >= 0; });
      });
    };
    if (has(["auth", "token", "jwt", "login"])) out.push("How does auth work here?");
    if (has(["note"])) out.push("How are notes created and stored?");
    if (has(["cart", "order"])) out.push("How does an order get created?");
    if (has(["payment", "stripe", "checkout"])) out.push("How does checkout work?");
    if (has(["product", "catalog"])) out.push("How is the catalogue listed?");
    out.push("Where does the app start?");
    out.push("What do I change to add a new route?");
    return out.slice(0, 6);
  }

  /* ---- new-dev checklist from real files ---- */
  function buildChecklist(repo) {
    var setup = [];
    var readme = null, pkg = null, req = null;
    repo.files.forEach(function (f) {
      if (f.path === "README.md") readme = f;
      if (f.path === "package.json") pkg = f;
      if (f.path === "requirements.txt") req = f;
    });
    if (readme) {
      var inSetup = false, inFence = false;
      readme.lines.forEach(function (line) {
        var t = line.trim();
        if (/^##\s+setup/i.test(line)) { inSetup = true; return; }
        if (/^##\s/.test(line)) { inSetup = false; inFence = false; return; }
        if (!inSetup || !t) return;
        if (t.indexOf("```") === 0) { inFence = !inFence; return; }
        // Inside a fenced block every line is a command. Outside one, only
        // lines that start like a command count — prose ("Docs land at …")
        // is not a setup step.
        if (inFence || /^(npm|npx|pip3?|python3?|node|yarn|pnpm|bun|docker|git|cd|make|uvicorn|cargo|go|bundle|gem|brew|apt|chmod|export|source|\.\/)\b/.test(t)) setup.push(t);
      });
    }
    if (pkg) {
      try {
        var scripts = JSON.parse(pkg.lines.join("\n")).scripts || {};
        Object.keys(scripts).forEach(function (k) { setup.push("npm run " + k + "  —  " + scripts[k]); });
      } catch (e) { /* ignore */ }
    }
    if (req) setup.push("pip install -r requirements.txt");
    // De-dupe: the README often repeats the manifest command.
    setup = setup.filter(function (s, i) { return setup.indexOf(s) === i; });
    var readFirst = [];
    repo.entryPoints.forEach(function (p) { readFirst.push({ path: p, why: "Entry point — the app starts here." }); });
    var authFile = repo.files.filter(function (f) { return /auth/.test(f.path); })[0];
    if (authFile) readFirst.push({ path: authFile.path, why: "Auth lives here — read it before touching any guarded route." });
    var dbFile = repo.files.filter(function (f) { return /database/.test(f.path); })[0] ||
      repo.files.filter(function (f) { return /models/.test(f.path); })[0];
    if (dbFile && readFirst.every(function (r) { return r.path !== dbFile.path; })) {
      readFirst.push({ path: dbFile.path, why: "Data layer — how things are stored." });
    }
    // First task: the smallest validation function in the repo.
    var firstTask = null;
    repo.chunks.forEach(function (c) {
      if (/valid/.test(c.name) && !firstTask) {
        firstTask = { title: "Add a length limit to " + c.name, path: c.path, line: c.startLine,
          detail: "Extend `" + c.name + "` so over-long input is rejected with a clear error, and add one test for it." };
      }
    });
    if (!firstTask) {
      // Fallback: the first real function/class chunk — never a README or
      // other non-code module chunk.
      var c0 = null;
      repo.chunks.forEach(function (c) {
        if (!c0 && (c.kind === "function" || c.kind === "class")) c0 = c;
      });
      if (!c0) c0 = repo.chunks[0];
      firstTask = { title: "Add a test for " + (c0 ? c0.name : "the entry point"), path: c0 ? c0.path : repo.files[0].path, line: c0 ? c0.startLine : 1,
        detail: "Pick the smallest function, write one test that covers its happy path, and run the suite." };
    }
    return { setup: setup, readFirst: readFirst.slice(0, 4), firstTask: firstTask };
  }

  /* ---- GitHub URL parsing ---- */
  function parseGitHubUrl(input) {
    var s = (input || "").trim().replace(/\/$/, "");
    var m = s.match(/github\.com\/([\w.-]+)\/([\w.-]+)/);
    if (m) return { owner: m[1], repo: m[2].replace(/\.git$/, "") };
    m = s.match(/^([\w.-]+)\/([\w.-]+)$/);
    if (m) return { owner: m[1], repo: m[2] };
    return null;
  }

  /* ---- Gemini prompt + response validation ---- */
  var GEMINI_DEFAULT_MODEL = "gemini-3.8-flash";
  function geminiPrompt(question, retrieved) {
    var context = retrieved.map(function (c) {
      return "--- " + c.path + ":" + c.startLine + " (" + c.kind + " " + c.name + ")\n" + c.text.slice(0, 1500);
    }).join("\n\n");
    return "You are explaining a codebase to a new developer. Answer ONLY from the code below. " +
      "Reply with a JSON array and nothing else. Each item: {\"path\": string, \"line\": number, " +
      "\"title\": string, \"explanation\": string (2-3 plain sentences)}. " +
      "Every item MUST cite a path:line that appears in the code below. Do not invent files, " +
      "functions, or line numbers. If the code does not answer the question, return [].\n\n" +
      "Question: " + question + "\n\nCode:\n" + context;
  }
  function parseGeminiStops(text) {
    try {
      var m = text.match(/\[[\s\S]*\]/);
      if (!m) return [];
      var arr = JSON.parse(m[0]);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (s) {
        return s && typeof s.path === "string" && typeof s.line === "number" && typeof s.explanation === "string";
      }).map(function (s) {
        return { title: s.title || (s.path + ":" + s.line), path: s.path, line: s.line,
          explanation: s.explanation, source: "gemini", citation: s.path + ":" + s.line };
      });
    } catch (e) { return []; }
  }

  var api = {
    parseRepo: parseRepo, chunkFile: chunkFile, extractImports: extractImports,
    searchChunks: searchChunks, planTour: planTour, validateStops: validateStops,
    answerQuestion: answerQuestion, suggestedQuestions: suggestedQuestions,
    buildChecklist: buildChecklist, parseGitHubUrl: parseGitHubUrl,
    geminiPrompt: geminiPrompt, parseGeminiStops: parseGeminiStops,
    snippetOf: snippetOf, ruleExplanation: ruleExplanation,
    GEMINI_DEFAULT_MODEL: GEMINI_DEFAULT_MODEL, MAX_TOUR_STOPS: MAX_TOUR_STOPS,
    tokenize: tokenize, expandTokens: expandTokens
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.TourGuideEngine = api;
})(typeof window !== "undefined" ? window : globalThis);
