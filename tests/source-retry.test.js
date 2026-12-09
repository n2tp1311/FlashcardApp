"use strict";
// Book passages on KnowledgeApp cards (cards.source), and retrying the cards missed in a
// session. The endpoint's UPDATE is read from the route and run against an in-memory database.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("node:vm");
const { Database } = require("node-sqlite3-wasm");

const root = path.join(__dirname, "..");
const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "client", "index.html"), "utf8");
const integrations = fs.readFileSync(path.join(root, "server", "routes", "integrations.js"), "utf8");

function extract(name) {
  const start = app.indexOf("\nfunction " + name + "(");
  assert.ok(start >= 0, "missing " + name);
  return app.slice(start, app.indexOf("\n}\n", start) + 3);
}

function fakeEl(tag) {
  const classes = new Set();
  return { tag, children: [], id: "", innerHTML: "", listeners: {}, attrs: {},
    get className() { return [...classes].join(" "); },
    set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
    get textContent() { return this.children.map((c) => c.textContent).join("") + (this._text || ""); },
    set textContent(v) { this.children = []; this._text = v; },
    classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c), contains: (c) => classes.has(c),
      toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)) },
    setAttribute(k, v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; },
    addEventListener(type, fn) { this.listeners[type] = fn; },
    appendChild(c) { this.children.push(c); } };
}

const ctx = {
  t: (k) => k,
  escHtml: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"),
  document: { createElement: fakeEl, createTextNode: (text) => ({ textContent: text }) },
  setTimeout: (fn) => fn(),
  calls: [],
  store: null
};
vm.createContext(ctx);
vm.runInContext("var ICON_BOOK = '<svg/>'; var SOURCE_STOP = []; var SOURCE_SENTENCE_MIN = 2; var SOURCE_DEF_STOP = ['which'];" + ["sourcePanel", "sourceFeedback", "sourceTabs", "sourceRelated", "fillSource", "sourceTermPattern", "sourceDefPattern", "markSourceWords", "markSourceSentence", "sourceBestSentence", "missedFlashcards", "missedQuizCards"].map(extract).join(""), ctx);

test("a card with a passage gets a collapsed panel holding it as plain text", () => {
  const el = ctx.sourcePanel({ source: "Costs rose to $5 and <b>then</b> fell." }, "quiz-source");
  assert.equal(el.tag, "details");
  assert.equal(el.id, "quiz-source");
  assert.equal(el.open, undefined);
  const body = el.children[1];
  assert.equal(body.textContent, "Costs rose to $5 and <b>then</b> fell.");
  assert.equal(body.innerHTML, "");
});

test("no passage, no panel", () => {
  assert.equal(ctx.sourcePanel({}), null);
  assert.equal(ctx.sourcePanel({ source: "   " }), null);
  assert.equal(ctx.sourcePanel(null), null);
});

test("the panel follows the explanation on the flashcard back and after a quiz answer, and is cleared per question", () => {
  assert.match(extract("renderFlashcard"), /var fcWhy = whyPanel\(card\);\s*if \(fcWhy\) expContainer\.appendChild\(fcWhy\);/);
  assert.match(extract("renderQuizCard"), /var prevSource = document\.getElementById\("quiz-source"\);\s*if \(prevSource\) prevSource\.remove\(\);/);
  assert.match(extract("renderQuizCard"), /priorResult && sourcePanel\(card, "quiz-source"\)/);
  assert.match(extract("answerQuiz"), /sourcePanel\(card, "quiz-source"\)/);
});

test("missed means Learning in flashcards and wrong in a quiz", () => {
  const cards = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
  const log = { a: "learning", b: "hard", c: "known" };
  assert.deepEqual(ctx.missedFlashcards(cards, log).map((c) => c.id), ["a"]);
  const results = [{ card: { id: "a" }, correct: false }, { card: { id: "b" }, correct: true }];
  assert.deepEqual(ctx.missedQuizCards(results).map((c) => c.id), ["a"]);
  assert.deepEqual(ctx.missedQuizCards([]), []);
});

test("both session-end screens have the retry-missed button, bound to M", () => {
  assert.match(html, /id="btn-results-missed"/);
  assert.match(html, /id="btn-summary-missed"/);
  assert.match(app, /e\.key === "m" \|\| e\.key === "M"\) document\.getElementById\("btn-results-missed"\)\.click\(\)/);
  assert.match(app, /e\.key === "m" \|\| e\.key === "M"\) document\.getElementById\("btn-summary-missed"\)\.click\(\)/);
  assert.equal(app.split('"results.retryMissed":').length - 1, 2);
});

test("a quiz retry of missed cards still draws wrong answers from the whole session", () => {
  assert.match(extract("quizBookPool"), /state\.quizCards\.concat\(state\.quizPool \|\| \[\], state\.currentLessonCards \|\| \[\]\)/);
  assert.match(app, /state\.quizPool = \(state\.quizPool \|\| \[\]\)\.concat\(state\.quizCards\);\s*state\.quizCards = shuffle\(missed\);/);
  assert.match(extract("launchStudy"), /state\.quizPool\s+= state\.studyNowRun \? state\.studyNowPool : null;/);
});

test("the sources endpoint sets the passage only on this user's linked cards", () => {
  const route = integrations.slice(integrations.indexOf('router.post("/sources"'));
  const handler = route.slice(0, route.indexOf("\n});") + 4);
  const sql = [...handler.matchAll(/db\.prepare\(\s*((?:"[^"]*"\s*\+?\s*)+)\)/g)]
    .map((m) => m[1].split(/"\s*\+\s*"/).join("").replace(/^"|"\s*$/g, ""));
  assert.equal(sql.length, 2);

  const db = new Database();
  db.exec(`CREATE TABLE classes (id TEXT PRIMARY KEY, user_id TEXT);
    CREATE TABLE lessons (id TEXT PRIMARY KEY, class_id TEXT);
    CREATE TABLE cards (id TEXT PRIMARY KEY, lesson_id TEXT, external_id TEXT, source TEXT, source_verdict TEXT, source_rejected TEXT, source_note TEXT, source_before TEXT, source_after TEXT, source_related TEXT);
    INSERT INTO classes VALUES ('C1','u1'), ('C2','u2');
    INSERT INTO lessons VALUES ('L1','C1'), ('L2','C2');
    INSERT INTO cards (id, lesson_id, external_id, source) VALUES ('a','L1','s:1',NULL), ('b','L2','s:1',NULL), ('c','L1','s:2',NULL);`);
  const n = db.prepare(sql[0]).run(["The passage.", "The passage.", null, null, null, "s:1", "The passage.", "u1"]).changes;
  assert.equal(n, 1);
  assert.deepEqual(db.all("SELECT id, source FROM cards ORDER BY id"),
    [{ id: "a", source: "The passage." }, { id: "b", source: null }, { id: "c", source: null }]);
  db.close();
  assert.match(fs.readFileSync(path.join(root, "server", "db.js"), "utf8"), /ALTER TABLE cards ADD COLUMN source TEXT/);
});

test("a passage sent by card_id lands only on this user's card that has no unit", () => {
  const route = integrations.slice(integrations.indexOf('router.post("/sources"'));
  const handler = route.slice(0, route.indexOf("\n});") + 4);
  const sql = [...handler.matchAll(/db\.prepare\(\s*((?:"[^"]*"\s*\+?\s*)+)\)/g)]
    .map((m) => m[1].split(/"\s*\+\s*"/).join("").replace(/^"|"\s*$/g, ""));
  const byCard = sql.find((q) => /WHERE id = \?/.test(q));
  assert.ok(byCard);

  const db = new Database();
  db.exec(`CREATE TABLE classes (id TEXT PRIMARY KEY, user_id TEXT);
    CREATE TABLE lessons (id TEXT PRIMARY KEY, class_id TEXT);
    CREATE TABLE cards (id TEXT PRIMARY KEY, lesson_id TEXT, external_id TEXT, source TEXT, source_verdict TEXT, source_rejected TEXT, source_note TEXT, source_before TEXT, source_after TEXT, source_related TEXT);
    INSERT INTO classes VALUES ('C1','u1'), ('C2','u2');
    INSERT INTO lessons VALUES ('L1','C1'), ('L2','C2');
    INSERT INTO cards (id, lesson_id, external_id, source) VALUES ('old','L1',NULL,NULL), ('linked','L1','s:1','Its unit passage.'),
      ('theirs','L2',NULL,NULL);`);
  for (const id of ["old", "linked", "theirs"]) db.prepare(byCard).run(["Found by words.", "Found by words.", null, null, null, id, "Found by words.", "u1"]);
  assert.deepEqual(db.all("SELECT id, source FROM cards ORDER BY id"), [
    { id: "linked", source: "Its unit passage." },
    { id: "old", source: "Found by words." },
    { id: "theirs", source: null }]);
  db.close();
  assert.match(handler, /isId\(s\.external_id\) === isId\(s\.card_id\)/);
});

test("Read more shows the book either side of the passage, and the card's words are marked", () => {
  const card = { id: "k", data: { term: "Bootstrap sample" }, source: "The bootstrap is a general tool.",
    source_before: "Cross-validation behaved.", source_after: "Draw a sample with replacement." };
  const body = fakeEl("blockquote");
  ctx.fillSource(body, card);
  const [pre, core, post, more] = body.children;
  assert.equal(core.textContent, card.source);
  assert.ok(pre.classList.contains("hidden") && post.classList.contains("hidden"));
  assert.equal(more.textContent, "study.sourceMore");
  more.listeners.click();
  assert.ok(!pre.classList.contains("hidden") && !post.classList.contains("hidden"));
  assert.equal(more.textContent, "study.sourceLess");
  assert.deepEqual(core.children.filter((c) => c.tag === "mark").map((c) => c.textContent), ["bootstrap"]);
  assert.deepEqual(post.children.filter((c) => c.tag === "mark").map((c) => c.textContent), ["sample"]);

  const plain = fakeEl("blockquote");
  ctx.fillSource(plain, { source: "No context, no button.", data: {} });
  assert.equal(plain.children.length, 1);
  assert.equal(plain.textContent, "No context, no button.");
  // a word only starts a match: "strap" inside "bootstrap" is not the term "strap"
  const re = ctx.sourceTermPattern({ data: { term: "Strap" } });
  assert.equal("bootstrap strapping".match(re).join(","), "strapping");
});

test("the answer's words are marked lighter in the passage; the term's keep the filled mark", () => {
  const el = fakeEl("span");
  const card = { data: { term: "SGD", def: "Updates the parameters with a noisy but unbiased estimate of the gradient, which is $\\hat g$." } };
  ctx.markSourceWords(el, "SGD gives an unbiased estimator of the gradient; updating parameters is cheap.",
    ctx.sourceTermPattern(card), ctx.sourceDefPattern(card));
  const marks = el.children.filter((c) => c.tag === "mark").map((c) => c.className + ":" + c.textContent);
  assert.deepEqual(marks, ["source-mark:SGD", "source-key:unbiased", "source-key:estimator",
    "source-key:gradient", "source-key:updating", "source-key:parameters"]);
  assert.equal(ctx.sourceDefPattern({ data: { term: "X", def: "which $a+b$" } }), null);
});

test("the sentence holding most of the card's words is set apart; one sentence or a weak match is not", () => {
  const card = { data: { term: "SGD", def: "Updates the parameters with a noisy but unbiased estimate of the gradient." } };
  const re = ctx.sourceTermPattern(card), keys = ctx.sourceDefPattern(card);
  const text = "Training is slow on big data. SGD gives an unbiased estimator of the gradient. It is cheap per step.";
  const el = fakeEl("span");
  ctx.markSourceSentence(el, text, re, keys);
  const sent = el.children.find((c) => c.className === "source-sentence");
  assert.equal(sent.textContent, "SGD gives an unbiased estimator of the gradient.");
  assert.equal(el.textContent, text, "the passage stays whole");
  assert.equal(ctx.sourceBestSentence("SGD gives an unbiased estimator of the gradient.", re, keys), null, "one sentence: nothing to set apart");
  assert.equal(ctx.sourceBestSentence("Training is slow. It is cheap.", re, keys), null, "no sentence has two of the card's words");
  assert.match(app, /markSourceSentence\(core, card\.source, re, keys\);/);
});
