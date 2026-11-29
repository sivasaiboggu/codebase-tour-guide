/* Tests for engine.js — run: node tests/test.js */
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const E = require("../engine.js");

function loadDemo(repo) {
  const base = path.join(__dirname, "..", "data", "demo-repos", repo);
  const files = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else files.push({ path: path.relative(base, p).split(path.sep).join("/"), content: fs.readFileSync(p, "utf8") });
    }
  })(base);
  return files;
}

let passed = 0;
function t(name, fn) { fn(); passed++; console.log("ok - " + name); }

const tinyFiles = loadDemo("tiny-notes");
const shopFiles = loadDemo("shop-lite");
const tiny = E.parseRepo("tiny-notes", "Tiny Notes", tinyFiles);
const shop = E.parseRepo("shop-lite", "Shop Lite", shopFiles);

t("tiny-notes parses 13 files", () => assert.strictEqual(tiny.stats.files, 13));
t("shop-lite parses 24 files", () => assert.strictEqual(shop.stats.files, 24));
t("tiny-notes has 228 lines", () => assert.strictEqual(tiny.stats.loc, 228));
t("shop-lite has 353 lines", () => assert.strictEqual(shop.stats.loc, 353));
t("tiny-notes entry point is src/server.js", () => assert.deepStrictEqual(tiny.entryPoints, ["src/server.js"]));
t("shop-lite entry point is app/main.py", () => assert.deepStrictEqual(shop.entryPoints, ["app/main.py"]));
t("chunking finds createToken at src/auth/token.js:5", () => {
  const c = tiny.chunks.find((x) => x.name === "createToken");
  assert.ok(c); assert.strictEqual(c.path, "src/auth/token.js"); assert.strictEqual(c.startLine, 5);
});
t("chunking finds verifyToken", () => {
  const c = tiny.chunks.find((x) => x.name === "verifyToken");
  assert.ok(c && c.kind === "function");
});
t("chunking finds Python create_access_token at app/auth/jwt.py:6", () => {
  const c = shop.chunks.find((x) => x.name === "create_access_token");
  assert.ok(c); assert.strictEqual(c.path, "app/auth/jwt.py"); assert.strictEqual(c.startLine, 6);
});
t("chunking finds Python class Product", () => {
  const c = shop.chunks.find((x) => x.name === "Product" && x.kind === "class");
  assert.ok(c);
});
t("imports: middleware requires ./token", () => {
  const f = tiny.files.find((x) => x.path === "src/auth/middleware.js");
  assert.ok(f.imports.some((i) => i.source === "./token" && i.resolvedPath === "src/auth/token.js"));
});
t("imports: shop main resolves app.auth.router", () => {
  const f = shop.files.find((x) => x.path === "app/main.py");
  assert.ok(f.imports.some((i) => i.source === "app.auth.router" && i.resolvedPath === "app/auth/router.py"));
});
t("graph has edges in both repos", () => {
  assert.ok(tiny.edges.length >= 8, "tiny edges " + tiny.edges.length);
  assert.ok(shop.edges.length >= 10, "shop edges " + shop.edges.length);
});
t("graph edge server.js -> auth/routes.js exists", () => {
  assert.ok(tiny.edges.some((e) => e.from === "src/server.js" && e.to === "src/auth/routes.js"));
});
t("search 'auth' finds token chunks first", () => {
  const r = E.searchChunks(tiny, "how does auth work", 5);
  assert.ok(r.length > 0);
  assert.ok(r[0].path.indexOf("auth") >= 0, "top hit " + r[0].path);
});
t("search 'auth' on shop-lite finds jwt.py", () => {
  const r = E.searchChunks(shop, "how does auth work", 5);
  assert.ok(r.some((c) => c.path === "app/auth/jwt.py"));
});
t("tour for auth has 2-6 stops, all cited", () => {
  const tour = E.planTour(tiny, "How does auth work here?");
  assert.ok(tour.stops.length >= 2 && tour.stops.length <= 6, "stops " + tour.stops.length);
  tour.stops.forEach((s) => {
    assert.ok(s.citation && s.path && s.line, "stop missing citation");
    assert.ok(s.snippet && s.snippet.length > 0, "stop missing snippet");
  });
  assert.strictEqual(tour.droppedUncited, 0);
});
t("tour stops are distinct files where possible", () => {
  const tour = E.planTour(shop, "How does auth work here?");
  const files = new Set(tour.stops.map((s) => s.path));
  assert.ok(files.size >= 2, "only " + files.size + " files");
});
t("validateStops drops a fake citation and counts it", () => {
  const fake = [{ path: "src/made/up.js", line: 99, title: "fake", explanation: "x", citation: "src/made/up.js:99" }];
  const real = { path: "src/auth/token.js", line: 5, title: "t", explanation: "x", citation: "src/auth/token.js:5" };
  const v = E.validateStops(tiny, fake.concat([real]));
  assert.strictEqual(v.stops.length, 1);
  assert.strictEqual(v.dropped, 1);
});
t("validateStops drops a real file with a wrong line", () => {
  const v = E.validateStops(tiny, [{ path: "src/auth/token.js", line: 999, title: "t", explanation: "x", citation: "src/auth/token.js:999" }]);
  assert.strictEqual(v.stops.length, 0);
  assert.strictEqual(v.dropped, 1);
});
t("Q&A finds nothing for nonsense and says so", () => {
  const a = E.answerQuestion(tiny, "zqxjkv wobbleflorp");
  assert.strictEqual(a.found, false);
  assert.ok(a.note.indexOf("couldn't find") >= 0);
});
t("Q&A for auth returns cited claims with snippets", () => {
  const a = E.answerQuestion(shop, "how does auth work");
  assert.strictEqual(a.found, true);
  assert.ok(a.claims.length >= 1);
  a.claims.forEach((c) => assert.ok(c.citation && c.snippet));
});
t("suggested questions mention auth for both repos", () => {
  assert.ok(E.suggestedQuestions(tiny).some((q) => /auth/i.test(q)));
  assert.ok(E.suggestedQuestions(shop).some((q) => /auth/i.test(q)));
});
t("suggested questions are at most 6", () => {
  assert.ok(E.suggestedQuestions(shop).length <= 6);
});
t("checklist has setup steps and read-first files", () => {
  const c = E.buildChecklist(tiny);
  assert.ok(c.setup.length >= 2, "setup " + c.setup.length);
  assert.ok(c.readFirst.some((r) => r.path === "src/server.js"));
  assert.ok(c.firstTask && c.firstTask.path && c.firstTask.line);
});
t("checklist for shop-lite has no duplicate setup step", () => {
  const c = E.buildChecklist(shop);
  assert.strictEqual(new Set(c.setup).size, c.setup.length);
});
t("checklist first task is a real function, never a README chunk", () => {
  const c = E.buildChecklist(shop);
  assert.ok(!/README/.test(c.firstTask.path), c.firstTask.path);
  assert.ok(/\.py$/.test(c.firstTask.path));
  const c2 = E.buildChecklist(tiny);
  assert.ok(/validateNote/.test(c2.firstTask.title));
});
t("checklist for shop-lite includes pip install", () => {
  const c = E.buildChecklist(shop);
  assert.ok(c.setup.some((s) => s.indexOf("pip install") >= 0));
  assert.ok(c.readFirst.some((r) => r.path === "app/main.py"));
});
t("GitHub URL parsing handles full URL and owner/repo", () => {
  assert.deepStrictEqual(E.parseGitHubUrl("https://github.com/octocat/Hello-World"), { owner: "octocat", repo: "Hello-World" });
  assert.deepStrictEqual(E.parseGitHubUrl("octocat/Hello-World"), { owner: "octocat", repo: "Hello-World" });
  assert.deepStrictEqual(E.parseGitHubUrl("https://github.com/octocat/Hello-World.git"), { owner: "octocat", repo: "Hello-World" });
  assert.strictEqual(E.parseGitHubUrl("not a url"), null);
});
t("Gemini prompt includes retrieved code and the no-invention rule", () => {
  const retrieved = E.searchChunks(tiny, "auth", 3);
  const p = E.geminiPrompt("How does auth work?", retrieved);
  assert.ok(p.indexOf("Do not invent files") >= 0);
  assert.ok(p.indexOf("src/auth/token.js") >= 0);
});
t("Gemini response parser accepts valid JSON and rejects junk", () => {
  const good = E.parseGeminiStops('[{"path":"src/auth/token.js","line":5,"title":"t","explanation":"e"}]');
  assert.strictEqual(good.length, 1);
  assert.strictEqual(good[0].citation, "src/auth/token.js:5");
  assert.strictEqual(good[0].source, "gemini");
  assert.deepStrictEqual(E.parseGeminiStops("hello, no json here"), []);
  assert.deepStrictEqual(E.parseGeminiStops('[{"path":"x.js"}]'), []);
});
t("Gemini stops are validated against the repo (fake dropped)", () => {
  const stops = E.parseGeminiStops('[{"path":"src/auth/token.js","line":5,"title":"t","explanation":"e"},{"path":"src/fake.js","line":1,"title":"f","explanation":"e"}]');
  const v = E.validateStops(tiny, stops);
  assert.strictEqual(v.stops.length, 1);
  assert.strictEqual(v.dropped, 1);
});
t("checklist setup is only the fenced commands — prose does not leak in", () => {
  // Regression: shop-lite's "Docs land at http://localhost:8000/docs." sat
  // after the closing fence in its Setup section and was listed as a step.
  const c = E.buildChecklist(shop);
  assert.deepStrictEqual(c.setup, [
    "python -m venv .venv && source .venv/bin/activate",
    "pip install -r requirements.txt",
    "uvicorn app.main:app --reload"
  ]);
  const c2 = E.buildChecklist(tiny);
  assert.deepStrictEqual(c2.setup, [
    "npm install",
    "npm start          # serves on http://localhost:3000",
    "npm test           # runs the checks in test/",
    "npm run start  —  node src/server.js",
    "npm run test  —  node --test test/"
  ]);
});
t("app.js: raw file fetch sends the GitHub token, so private repos load", () => {
  // Regression: the tree/API calls sent ghHeaders() but the raw file fetch
  // did not, so a private repo 404'd file by file despite the token.
  const appSrc = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  assert.ok(appSrc.includes('fetch("https://raw.githubusercontent.com/" + parsed.owner + "/" + parsed.repo + "/" + branch + "/" + picked[i].path, { headers: ghHeaders() })'),
    "raw fetch carries ghHeaders()");
});
t("app.js: a Gemini failure or a fully-dropped Gemini tour is reported honestly", () => {
  // Regression: the catch set "Gemini failed …" on #tour-source, then the
  // rule-based branch overwrote it with "no Gemini key set"; and when every
  // Gemini stop was dropped, the drops were never counted.
  const appSrc = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  assert.ok(appSrc.includes('var sourceNote = "Rule-based explanations, written from the code itself — no Gemini key set."'), "one note variable");
  assert.ok(appSrc.includes('sourceNote = "Gemini returned no stops that checked out against the code'), "dropped-everything note exists");
  assert.ok(appSrc.includes('sourceNote = "Gemini failed ("'), "failure note exists");
  assert.ok(appSrc.includes("$(\"tour-source\").textContent = sourceNote;"), "note is written once, not overwritten");
  assert.ok(appSrc.includes("plan.droppedUncited += v.dropped;"), "dropped Gemini stops count even when none survive");
});
t("default Gemini model is gemini-3.8-flash", () => assert.strictEqual(E.GEMINI_DEFAULT_MODEL, "gemini-3.8-flash"));
t("model picker offers only live models, never retired ones", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  for (const live of ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"]) {
    assert.ok(html.includes(`value="${live}"`), `picker must offer ${live}`);
  }
  for (const dead of ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-3.5-flash\"", "gemini-2.0-flash"]) {
    assert.ok(!html.includes(dead), `picker must not offer retired model ${dead}`);
  }
});
t("tokenizer drops stopwords", () => {
  const toks = E.tokenize("How does auth work here?");
  assert.ok(toks.indexOf("auth") >= 0);
  assert.ok(toks.indexOf("how") < 0);
});

console.log("\n" + passed + " tests passed, 0 failed.");
