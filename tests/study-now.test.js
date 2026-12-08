"use strict";
// Study now: Home's one-tap session. The route picks due cards most overdue first, then
// never-answered cards in course order, across every class that isn't archived; the Today
// tile's button says how many and how long, from numbers Home already has.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const Module = require("module");
const express = require("express");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const dbFile = path.join(root, "server", "db.js");

// The real schema in memory, as tests/leech.test.js does: db.js must not open data/.
const realLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (parent && parent.filename === dbFile) {
    if (request === "node-sqlite3-wasm") {
      const { Database } = realLoad.call(this, request, parent, isMain);
      return { Database: class extends Database { constructor() { super(); } } };
    }
    if (request === "fs") return { ...fs, rmSync() {}, mkdirSync() {}, existsSync: () => true };
    if (request === "./lib/dbLock") return { claim() {}, hold() { return function() {}; } };
  }
  return realLoad.call(this, request, parent, isMain);
};
const db = require(dbFile);
Module._load = realLoad;

const auth = require.resolve(path.join(root, "server/middleware/auth.js"));
require.cache[auth] = { id: auth, filename: auth, loaded: true,
  exports: { requireAuth(req, res, next) { req.session = { userId: req.get("x-user") }; next(); } } };

const server = express();
server.use(express.json());
server.use("/api", require(path.join(root, "server/routes/cards.js")));
server.use("/api/stats", require(path.join(root, "server/routes/stats.js")));
server.use("/api/classes", require(path.join(root, "server/routes/classes.js")));
server.use("/api/achievements", require(path.join(root, "server/routes/achievements.js")));

const now = Math.floor(Date.now() / 1000);
db.exec(`
  INSERT INTO users (id, email, name) VALUES ('u1', 'a@x', 'A'), ('u2', 'b@x', 'B');
  INSERT INTO classes (id, user_id, name, sort_order, archived) VALUES
    ('k2', 'u1', 'Second', 1, 0), ('k1', 'u1', 'First', 0, 0), ('kA', 'u1', 'Archived', 2, 1), ('kX', 'u2', 'Theirs', 0, 0);
  INSERT INTO lessons (id, class_id, title, format, sort_order) VALUES
    ('l1b', 'k1', 'Ch 2', 'term-def', 1), ('l1a', 'k1', 'Ch 1', 'term-def', 0), ('l2', 'k2', 'Ch 1', 'term-def', 0),
    ('lA', 'kA', 'Old', 'term-def', 0), ('lX', 'kX', 'X', 'term-def', 0);
  INSERT INTO cards (id, lesson_id, format, data, sort_order) VALUES
    ('due-old', 'l2',  'term-def', '{"term":"a","def":"a"}', 0),
    ('due-new', 'l1a', 'term-def', '{"term":"b","def":"b"}', 0),
    ('later',   'l1a', 'term-def', '{"term":"c","def":"c"}', 1),
    ('n3',      'l2',  'term-def', '{"term":"d","def":"d"}', 1),
    ('n2',      'l1b', 'term-def', '{"term":"e","def":"e"}', 0),
    ('n1',      'l1a', 'term-def', '{"term":"f","def":"f"}', 2),
    ('arch',    'lA',  'term-def', '{"term":"g","def":"g"}', 0),
    ('theirs',  'lX',  'term-def', '{"term":"h","def":"h"}', 0);
`);
const st = db.prepare("INSERT INTO card_states (card_id, user_id, srs_due_at, fsrs_stability, fsrs_difficulty, fsrs_state, fsrs_reps, fsrs_lapses, fsrs_learning_steps, fsrs_last_review_at) VALUES (?, ?, ?, 3, 5, 2, 3, 0, 0, ?)");
st.run("due-old", "u1", now - 5 * 86400, now - 9 * 86400);
st.run("due-new", "u1", now - 60, now - 2 * 86400);
st.run("later", "u1", now + 86400, now - 86400);
st.run("arch", "u1", now - 86400, now - 3 * 86400);
st.run("theirs", "u2", now - 86400, now - 3 * 86400);

let base, listener;
test.before(() => new Promise((ok) => { listener = server.listen(0, "127.0.0.1", () => { base = "http://127.0.0.1:" + listener.address().port; ok(); }); }));
test.after(() => listener.close());

async function studyNow(body, user = "u1") {
  const r = await fetch(base + "/api/cards/study-now", { method: "POST",
    headers: { "content-type": "application/json", "x-user": user }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}

test("due cards most overdue first, then new cards in course order, archived and others' left out", async () => {
  const r = await studyNow({ reviews: null, newCards: 10 });
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.cards.map((c) => c.id), ["due-old", "due-new", "n1", "n2", "n3"]);
  assert.deepEqual(r.body.lessons.map((l) => l.id).sort(), ["l1a", "l1b", "l2"]);
  const card = r.body.cards[0];
  assert.equal(card.data.term, "a");
  assert.ok(card.fsrs_preview_good, "cards carry the grading previews the flashcard screen shows");
});

test("the counts the client sends are what it gets", async () => {
  assert.deepEqual((await studyNow({ reviews: 1, newCards: 1 })).body.cards.map((c) => c.id), ["due-old", "n1"]);
  assert.deepEqual((await studyNow({ reviews: 0, newCards: 2 })).body.cards.map((c) => c.id), ["n1", "n2"]);
  assert.deepEqual((await studyNow({ reviews: 0, newCards: 0 })).body.cards, []);
  assert.equal((await studyNow({ reviews: -1, newCards: 0 })).status, 400);
  assert.equal((await studyNow({ reviews: 1 })).status, 400);
  assert.equal((await studyNow({ reviews: "5", newCards: 1 })).status, 400);
});

test("classIds keeps it to the picked classes; another user's class id finds nothing", async () => {
  assert.deepEqual((await studyNow({ reviews: null, newCards: 10, classIds: ["k1"] })).body.cards.map((c) => c.id), ["due-new", "n1", "n2"]);
  assert.deepEqual((await studyNow({ reviews: null, newCards: 10, classIds: ["k2", "k1"] })).body.cards.map((c) => c.id), ["due-old", "due-new", "n1", "n2", "n3"]);
  assert.deepEqual((await studyNow({ reviews: null, newCards: 10, classIds: ["kX"] })).body.cards, []);
  assert.deepEqual((await studyNow({ reviews: null, newCards: 10, classIds: null })).body.cards.length, 5);
  for (const bad of [[], "k1", [1], ["x".repeat(65)]])
    assert.equal((await studyNow({ reviews: null, newCards: 1, classIds: bad })).status, 400, JSON.stringify(bad));
});

test("the new-card estimate lists the classes, in course order, with the new cards each holds", async () => {
  const est = await (await fetch(base + "/api/stats/new-card-estimate", { headers: { "x-user": "u1" } })).json();
  assert.deepEqual(est.byClass, [{ id: "k1", name: "First", available: 2 }, { id: "k2", name: "Second", available: 1 }]);
});

test("the priority order puts the given classes first, keeps the rest after, and new cards follow it", async () => {
  const order = (ids, user = "u1") => fetch(base + "/api/classes/order", { method: "POST",
    headers: { "content-type": "application/json", "x-user": user }, body: JSON.stringify({ ids }) });
  assert.equal((await order(["k2", "k1"])).status, 200);
  assert.deepEqual(db.prepare("SELECT id FROM classes WHERE user_id = 'u1' ORDER BY sort_order").all().map((r) => r.id), ["k2", "k1", "kA"]);
  assert.deepEqual((await studyNow({ reviews: 0, newCards: 10 })).body.cards.map((c) => c.id), ["n3", "n1", "n2"]);
  const est = await (await fetch(base + "/api/stats/new-card-estimate", { headers: { "x-user": "u1" } })).json();
  assert.deepEqual(est.byClass.map((c) => c.id), ["k2", "k1"]);
  assert.equal((await order(["kX"])).status, 404, "another user's class");
  for (const bad of [[], ["k1", "k1"], "k1", [3]]) assert.equal((await order(bad)).status, 400, JSON.stringify(bad));
  assert.equal((await order(["k1", "k2"])).status, 200);
});

test("another user gets only their own", async () => {
  assert.deepEqual((await studyNow({ reviews: null, newCards: 5 }, "u2")).body.cards.map((c) => c.id), ["theirs"]);
});

test("the day's new-card goal still counts the new cards already learnt today", async () => {
  db.exec(`
    INSERT INTO users (id, email, name) VALUES ('u3', 'c@x', 'C');
    INSERT INTO classes (id, user_id, name) VALUES ('k3', 'u3', 'Small');
    INSERT INTO lessons (id, class_id, title, format) VALUES ('l3', 'k3', 'Only', 'term-def');
    INSERT INTO cards (id, lesson_id, format, data) VALUES
      ('s1', 'l3', 'term-def', '{}'), ('s2', 'l3', 'term-def', '{}'), ('s3', 'l3', 'term-def', '{}');
    INSERT INTO card_states (card_id, user_id, srs_due_at) VALUES ('s1', 'u3', ${now + 600}), ('s2', 'u3', ${now + 600});
    INSERT INTO attempts (id, card_id, user_id, correct, source, created_at) VALUES
      ('a1', 's1', 'u3', 1, 'flashcard', ${now - 30}), ('a2', 's2', 'u3', 1, 'flashcard', ${now - 20});
  `);
  const r = await fetch(base + "/api/stats/new-card-estimate", { headers: { "x-user": "u3" } });
  const est = await r.json();
  // Three cards in all, two learnt today: the goal is three, not the one left untouched.
  assert.equal(est.availableNewCards, 1);
  assert.equal(est.estimatedNewCards, 3);
});

test("a new account's dashboard counts zero answers, not null", async () => {
  db.exec("INSERT INTO users (id, email, name) VALUES ('u9', 'z@x', 'Z')");
  const r = await fetch(base + "/api/stats/dashboard", { headers: { "x-user": "u9" } });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).summary.attempts, 0);
});

test("the dashboard summary counts the library's memory states, leaving archived classes out", async () => {
  const now = Math.floor(Date.now() / 1000);
  db.exec(`
    INSERT INTO users (id, email, name) VALUES ('u8', 'm@x', 'M');
    INSERT INTO classes (id, user_id, name) VALUES ('k8', 'u8', 'Live');
    INSERT INTO classes (id, user_id, name, archived) VALUES ('k8a', 'u8', 'Shelved', 1);
    INSERT INTO lessons (id, class_id, title, format) VALUES ('l8', 'k8', 'A', 'term-def'), ('l8a', 'k8a', 'B', 'term-def');
    INSERT INTO cards (id, lesson_id, format, data) VALUES
      ('m1', 'l8', 'term-def', '{}'), ('m2', 'l8', 'term-def', '{}'), ('m3', 'l8', 'term-def', '{}'), ('m4', 'l8a', 'term-def', '{}');
    INSERT INTO card_states (card_id, user_id, srs_due_at, fsrs_stability, fsrs_state, fsrs_last_review_at) VALUES
      ('m1', 'u8', ${now + 30 * 86400}, 40, 2, ${now}), ('m2', 'u8', ${now + 600}, 1, 1, ${now}),
      ('m4', 'u8', ${now + 30 * 86400}, 40, 2, ${now});
  `);
  const r = await fetch(base + "/api/stats/dashboard", { headers: { "x-user": "u8" } });
  assert.deepEqual((await r.json()).summary.mastery, { new: 1, learning: 1, known: 0, mastered: 1 });
});

// The Today tile's button, built by app.js's own functions under the real stylesheet.
const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
function fn(name) {
  const start = app.indexOf("\nfunction " + name + "(");
  assert.ok(start >= 0, name);
  return app.slice(start, app.indexOf("\n}\n", start) + 3);
}
const strings = {
  "studyNow.title": "Study now", "studyNow.reviews": "{n} to review", "studyNow.new": "{n} new",
  "studyNow.minutes": "~{n} min", "studyNow.underMinute": "<1 min", "studyNow.doneTitle": "All done for today",
  "studyNow.doneSub": "Nothing is due", "studyNow.capTitle": "Today's review limit reached",
  "studyNow.capSub": "{n} more due, left for tomorrow", "studyNow.more": "Learn {n} more new cards",
  "studyNow.modeLabel": "How to study", "studyNow.flashcard": "Flashcards", "studyNow.quiz": "Quiz",
  "studyNow.orderLabel": "Study order", "studyNow.reviewFirst": "Review first", "studyNow.newFirst": "Learn first",
  "studyNow.settings": "Study settings", "studyNow.secHow": "How you study"
};
const harness = `
var state = { maxReviewsPerDay: null, studyNowMode: "flashcard", studyNowFirst: "review" };
var IS_SERVER = true, puts = [];
window.fetch = function(url, opts) { puts.push([url, opts.method, opts.body]); return Promise.resolve({ ok: true }); };
var STRINGS = ${JSON.stringify(strings)};
function t(k, p) { return (STRINGS[k] || k).replace(/\\{(\\w+)\\}/g, function(_, n) { return p[n]; }); }
function escHtml(s) { return String(s); }
var ETA_FALLBACK_MS = { flashcard: 10000, quiz: 15000 };
var STUDY_NOW_EXTRA = 10;
var STUDY_NOW_MODES = ["flashcard", "quiz"];
var STUDY_NOW_FIRSTS = ["review", "new"];
var ICON_SETTINGS = "<svg></svg>";
var homeRenders = 0;
function renderHomeCharts() { homeRenders++; }
${["studyNowFilter", "hasCardLabels", "studyNowKindsText", "studyNowPillsHtml", "studyNowSettingsHtml", "studyNowSettingsLinkHtml",
  "setStudyNowFilter", "studyNowFilterApplied", "studyNowFirst", "studyNowFirstHtml", "setStudyNowFirst", "studyNowMode", "studyNowModeHtml",
  "setStudyNowMode", "saveStudyNowPref", "studyNowPlan", "studyNowHtml"].map(fn).join("")}
// app.js's delegate, as the wiring test pins it.
document.addEventListener("click", function(e) {
  var modeBtn = e.target.closest("[data-study-now-mode]");
  if (modeBtn) { setStudyNowMode(modeBtn.dataset.studyNowMode); return; }
  var firstBtn = e.target.closest("[data-study-now-first]");
  if (firstBtn) { setStudyNowFirst(firstBtn.dataset.studyNowFirst); return; }
  var kind = e.target.closest("[data-sn-kind]");
  if (kind) {
    var f = studyNowFilter(), name = kind.dataset.snKind;
    var skip = f.skip.indexOf(name) < 0 ? f.skip.concat(name) : f.skip.filter(function(k) { return k !== name; });
    setStudyNowFilter({ skip: skip, style: f.style });
    kind.setAttribute("aria-checked", String(skip.indexOf(name) < 0));
    return;
  }
  var style = e.target.closest("[data-sn-style]");
  if (style) {
    setStudyNowFilter({ skip: studyNowFilter().skip, style: style.dataset.snStyle || null });
    style.parentNode.querySelectorAll("[data-sn-style]").forEach(function(b) { b.setAttribute("aria-checked", String(b === style)); });
    return;
  }
  if (e.target.closest("[data-sn-clear]")) {
    setStudyNowFilter({ skip: [], style: null });
    studyNowFilterApplied();
    return;
  }
});
// The settings screen beside the tile, as openStudySettings fills it.
function settings() {
  var old = document.getElementById("ss");
  if (old) old.remove();
  document.body.insertAdjacentHTML("beforeend", '<div id="ss">' + studyNowSettingsHtml() + '</div>');
}
function summary() { var s = document.querySelector(".study-now-set span"); return s ? s.textContent : ""; }
function tile(today, est, due, cap) {
  state.maxReviewsPerDay = cap;
  document.body.innerHTML = '<section class="dash-tile" style="width:340px">' + studyNowHtml(studyNowPlan(today, est, due), today) + '</section>';
  var b = document.querySelector("[data-study-now]");
  // The settings line under the button has its own tests; text is what the button says.
  var set = document.querySelector(".study-now-set");
  if (set) set.style.display = "none";
  var text = document.body.innerText;
  if (set) set.style.display = "";
  return { text: text.replace(/\\s+/g, " ").trim(), data: b && b.dataset.studyNow, filled: !!document.querySelector(".study-now") };
}
`;

let browser;
test.before(async () => { browser = await chromium.launch({ headless: true }); });
test.after(async () => { if (browser) await browser.close(); });

test("the button counts reviews and new cards, and says how long from the median card", async () => {
  const p = await browser.newPage();
  await p.setContent("<!doctype html><body></body>");
  await p.addStyleTag({ path: path.join(root, "client", "style.css") });
  await p.addScriptTag({ content: harness });
  const today = (reviews, newCards) => ({ activity: { reviews, newCards }, medianMs: { flashcard: 20000, quiz: null } });
  const est = { estimatedNewCards: 10, availableNewCards: 40 };

  let r = await p.evaluate(([a, b]) => tile(a, b, 28, null), [today(0, 4), est]);
  assert.deepEqual(r, { text: "Study now ~11 min 28 to review 6 new", data: "all,6", filled: true });
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll(".study-now-split i")].map((i) => i.style.flexGrow)), ["28", "6"],
    "the bar splits reviews from new cards by count");

  // A cap counts what is left of it today; due cards past it wait for tomorrow.
  r = await p.evaluate(([a, b]) => tile(a, b, 28, 30), [today(25, 10), est]);
  assert.deepEqual(r, { text: "Study now ~2 min 5 to review", data: "5,0", filled: true });
  assert.equal(await p.evaluate(() => !!document.querySelector(".study-now-split")), false, "one kind of card: no bar");
  r = await p.evaluate(([a, b]) => tile(a, b, 28, 30), [today(30, 10), est]);
  assert.deepEqual(r, { text: "✓ Today's review limit reached 28 more due, left for tomorrow", data: null, filled: false });

  // Nothing due and the day's new cards learnt: done, with ten more new ones on offer.
  r = await p.evaluate(([a, b]) => tile(a, b, 0, null), [today(12, 10), est]);
  assert.deepEqual(r, { text: "✓ All done for today Nothing is due Learn 10 more new cards", data: "0,10", filled: false });
  r = await p.evaluate(([a]) => tile(a, null, 0, null), [today(0, 0)]);
  assert.equal(r.text, "✓ All done for today Nothing is due");

  // Only new cards: they are always flashcards, so there is no mode to pick.
  r = await p.evaluate(([a, b]) => tile(a, b, 0, null), [today(0, 4), est]);
  assert.deepEqual(r, { text: "Study now ~2 min 6 new", data: "all,6", filled: true });
  await p.close();
});

test("on a phone the done state keeps its title on one line and wraps the Learn more button under it", async () => {
  const p = await browser.newPage({ viewport: { width: 390, height: 600 } });
  await p.setContent("<!doctype html><body></body>");
  await p.addStyleTag({ path: path.join(root, "client", "style.css") });
  await p.addScriptTag({ content: harness });
  const today = { activity: { reviews: 12, newCards: 10 }, medianMs: { flashcard: 20000, quiz: null } };
  const est = { estimatedNewCards: 10, availableNewCards: 40 };
  const r = await p.evaluate(([a, b]) => {
    state.maxReviewsPerDay = null;
    // The phone's Today tile: 330px wide with its own padding, as in the reported screenshot.
    document.body.innerHTML = '<section class="dash-tile" style="width:330px;box-sizing:border-box">' + studyNowHtml(studyNowPlan(a, b, 0), a) + '</section>';
    const title = document.querySelector(".study-now-done b").getBoundingClientRect();
    const more = document.querySelector(".study-now-more").getBoundingClientRect();
    return { titleH: title.height, line: parseFloat(getComputedStyle(document.querySelector(".study-now-done b")).lineHeight) || 24, below: more.top >= title.bottom };
  }, [today, est]);
  // Before the fix the title was 48px wide and four lines tall: "All / done / for / today".
  assert.ok(r.titleH < r.line * 1.5, "title on one line, was " + r.titleH + "px");
  assert.ok(r.below, "the button wraps under the text");
  await p.close();
});

test("flashcards or quiz is set on the settings screen: the button's time and the line under it follow, and it is remembered", async () => {
  const p = await browser.newPage();
  await p.route("http://sn.test/", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" }));
  await p.goto("http://sn.test/");
  await p.addStyleTag({ path: path.join(root, "client", "style.css") });
  await p.addScriptTag({ content: harness });
  const today = { activity: { reviews: 0, newCards: 0 }, medianMs: { flashcard: 20000, quiz: 30000 } };
  const est = { estimatedNewCards: 10, availableNewCards: 40 };
  const read = () => p.evaluate(() => ({
    sub: document.querySelector(".study-now-time").textContent, line: summary(),
    link: document.querySelector("[data-sn-settings]").textContent,
    pressed: [...document.querySelectorAll("#ss [data-study-now-mode]")].map((b) => b.dataset.studyNowMode + "=" + b.getAttribute("aria-checked")),
    mode: state.studyNowMode, puts: puts.slice(), cached: JSON.parse(localStorage.getItem("fc-preferences") || "{}")
  }));
  await p.evaluate(([a, b]) => { localStorage.setItem("fc-preferences", '{"theme":"dark"}'); tile(a, b, 20, null); settings(); }, [today, est]);
  let r = await read();
  assert.equal(r.sub, "~10 min");
  assert.equal(r.line, "Flashcards · Review first", "what is set, in one line under the button");
  assert.equal(r.link, "Study settings ›");
  assert.equal(await p.evaluate(() => document.querySelectorAll(".dash-tile [data-study-now-mode], .dash-tile .pill").length), 0,
    "no choices in the hero: they are on the settings screen");
  assert.deepEqual(r.pressed, ["flashcard=true", "quiz=false"], "flashcards for anyone who never picked");

  await p.click("#ss [data-study-now-mode=quiz]");
  r = await read();
  // 20 reviews at the quiz median and the 10 new cards still at the flashcard one.
  assert.equal(r.sub, "~13 min", "the reviews at a quiz answer's own median");
  assert.deepEqual(r.pressed, ["flashcard=false", "quiz=true"]);
  assert.equal(r.mode, "quiz");
  assert.deepEqual(r.puts, [["/api/auth/preferences", "PUT", '{"studyNowMode":"quiz"}']]);
  assert.deepEqual(r.cached, { theme: "dark", studyNowMode: "quiz" }, "merged into the cached preferences");

  // Pressing the chosen one again sends nothing; the next render says the choice.
  await p.click("#ss [data-study-now-mode=quiz]");
  await p.evaluate(([a, b]) => { tile(a, b, 20, null); settings(); }, [today, est]);
  r = await read();
  assert.equal(r.puts.length, 1);
  assert.equal(r.sub, "~13 min");
  assert.equal(r.line, "Quiz · Review first");
  assert.deepEqual(r.pressed, ["flashcard=false", "quiz=true"]);
  await p.close();
});

test("review first or learn first is on the settings screen; the line under the button names it only when there are both", async () => {
  const p = await browser.newPage();
  await p.route("http://sn.test/", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" }));
  await p.goto("http://sn.test/");
  await p.addScriptTag({ content: harness });
  const today = { activity: { reviews: 0, newCards: 0 }, medianMs: { flashcard: 20000, quiz: 30000 } };
  const est = { estimatedNewCards: 10, availableNewCards: 40 };
  const read = () => p.evaluate(() => ({
    pressed: [...document.querySelectorAll("#ss [data-study-now-first]")].map((b) => b.dataset.studyNowFirst + "=" + b.getAttribute("aria-checked")),
    first: state.studyNowFirst, puts: puts.slice(), line: summary()
  }));
  await p.evaluate(([a, b]) => { tile(a, b, 20, null); settings(); }, [today, est]);
  let r = await read();
  assert.deepEqual(r.pressed, ["review=true", "new=false"], "reviews first for anyone who never picked");

  await p.click("#ss [data-study-now-first=new]");
  r = await read();
  assert.deepEqual(r.pressed, ["review=false", "new=true"]);
  assert.equal(r.first, "new");
  assert.deepEqual(r.puts, [["/api/auth/preferences", "PUT", '{"studyNowFirst":"new"}']]);
  await p.evaluate(([a, b]) => tile(a, b, 20, null), [today, est]);
  assert.equal((await read()).line, "Flashcards · Learn first");

  // Only reviews: no order to name. Only new cards: no mode either, but the link stays.
  await p.evaluate(([a]) => tile(a, null, 20, null), [today]);
  assert.equal((await read()).line, "Flashcards");
  await p.evaluate(([a, b]) => tile(a, b, 0, null), [today, est]);
  assert.equal((await read()).line, "");
  assert.equal(await p.evaluate(() => document.querySelectorAll("[data-sn-settings]").length), 1);
  await p.close();
});

test("wiring: Home and the Dashboard feed it the due total, it skips Study Setup and returns where it began", () => {
  assert.match(fn("renderHomeCharts"), /state\.studyNowDue = dueTotal\(dash\.dueForReview\);\n    state\.studyNowDueLessons = dash\.dueForReview \|\| \[\];/);
  assert.match(app, /state\.studyNowDue = dueTotal\(d\.dueForReview\);\n    state\.studyNowDueLessons = d\.dueForReview \|\| \[\];\n    summaryGrid\.innerHTML = streakTimeHeroCard/);
  assert.match(fn("heroTodayTile"), /studyNowHtml\(state\.studyNowDue == null \? null : studyNowPlan\(today, newCardEstimate, state\.studyNowDue\), today, !!summary && summary\.cards === 0\)/);
  const start = fn("startStudyNow");
  assert.match(start, /var first = !due\.length \? "new" : !fresh\.length \? "review" : studyNowFirst\(\);/);
  assert.match(start, /cards: first === "new" \? due : fresh/);
  assert.match(start, /launchStudyNowCards\(first === "new" \? fresh : due, res\.lessons, statsMap, from, first === "new" \? "flashcard" : mode\)/);
  assert.match(fn("applyPrefs"), /if \(prefs\.studyNowFirst === "new" \|\| prefs\.studyNowFirst === "review"\) state\.studyNowFirst = prefs\.studyNowFirst;/);
  assert.match(fn("setLearnNewButton"), /next\.run\.first === "new" \? "studyNow\.reviewNext" : "studyNow\.learnNew"/);
  assert.match(app, /var phase = next\.run\.first === "new" \? "review" : "new";[\s\S]{0,260}phase === "new" \? "flashcard" : next\.run\.mode\);/);
  assert.match(fn("launchStudyNowCards"), /returnScreen: from/);
  assert.match(fn("launchStudyNowCards"), /launchStudy\(cards, mode, "in-order"\)/);
  assert.match(fn("applyPrefs"), /if \(prefs\.studyNowMode === "quiz" \|\| prefs\.studyNowMode === "flashcard"\) state\.studyNowMode = prefs\.studyNowMode;/);
  assert.match(app, /if \(e\.target\.closest\("\[data-sn-settings\]"\)\) openStudySettings\(\);/);
  assert.match(app, /if \(e\.target\.closest\("#btn-study-settings-back"\)\) closeStudySettings\(\);/, "wired outside the server-only block");
  assert.match(app, /"study-settings": "btn-study-settings-back",/, "the phone's back gesture leaves the screen too");
  assert.match(app, /document\.addEventListener\("click", function\(e\) \{\n  var modeBtn = e\.target\.closest\("\[data-study-now-mode\]"\);\n  if \(modeBtn\) \{ setStudyNowMode\(modeBtn\.dataset\.studyNowMode\); return; \}/);
  assert.match(fn("startStudy"), /launchStudy\(filtered, mode, order\);/);
  assert.match(app, /getStudyNowCards: function\(reviews, newCards, classIds, filter\) \{ return req\("POST", "\/cards\/study-now"/);
  assert.match(app, /getStudyNowCards\([^;]*null, studyNowFilter\(\)\)/, "the session asks with the learner's Which cards choice");
});

test("a card shown but never graded, or marked Know It, is still new: Study now offers it and the class is not done", async () => {
  db.exec(`
    INSERT INTO users (id, email, name) VALUES ('u5', 'e@x', 'E');
    INSERT INTO classes (id, user_id, name) VALUES ('k5', 'u5', 'Seen');
    INSERT INTO lessons (id, class_id, title, format) VALUES ('l5', 'k5', 'Only', 'term-def');
    INSERT INTO cards (id, lesson_id, format, data, sort_order) VALUES
      ('seen', 'l5', 'term-def', '{}', 0), ('known', 'l5', 'term-def', '{}', 1), ('untouched', 'l5', 'term-def', '{}', 2);
    INSERT INTO card_states (card_id, user_id, last_seen_at) VALUES ('seen', 'u5', ${now - 60});
    INSERT INTO card_states (card_id, user_id, known) VALUES ('known', 'u5', 1);
  `);
  // Both rows carry no schedule. Counted by the row alone, they were neither new nor due,
  // so the class read Completed while the mastery bar still showed them as New.
  const est = await (await fetch(base + "/api/stats/new-card-estimate", { headers: { "x-user": "u5" } })).json();
  assert.equal(est.availableNewCards, 3);
  assert.deepEqual(est.byClass, [{ id: "k5", name: "Seen", available: 3 }]);
  assert.deepEqual((await studyNow({ reviews: null, newCards: 10 }, "u5")).body.cards.map((c) => c.id), ["seen", "known", "untouched"]);
});

test("a card waiting on a KnowledgeApp rewrite is left out of Study now, the due counts and study setup", async () => {
  db.exec(`
    INSERT INTO users (id, email, name) VALUES ('uH', 'held@x', 'F');
    INSERT INTO classes (id, user_id, name) VALUES ('kH', 'uH', 'Held');
    INSERT INTO lessons (id, class_id, title, format) VALUES ('lH', 'kH', 'Only', 'term-def');
    INSERT INTO cards (id, lesson_id, format, data, sort_order) VALUES
      ('due-ok', 'lH', 'term-def', '{}', 0), ('due-held', 'lH', 'term-def', '{}', 1), ('due-done', 'lH', 'term-def', '{}', 2),
      ('new-ok', 'lH', 'term-def', '{}', 3), ('new-held', 'lH', 'term-def', '{}', 4);
    INSERT INTO rewrite_requests (id, user_id, card_id, lapses, status) VALUES
      ('r1', 'uH', 'due-held', 0, 'pending'), ('r2', 'uH', 'new-held', 0, 'pending'), ('r3', 'uH', 'due-done', 0, 'completed');
  `);
  ["due-ok", "due-held", "due-done"].forEach((id, i) => st.run(id, "uH", now - 3600 + i, now - 86400));
  // A request KnowledgeApp has answered no longer holds the card back.
  assert.deepEqual((await studyNow({ reviews: null, newCards: 10 }, "uH")).body.cards.map((c) => c.id), ["due-ok", "due-done", "new-ok"]);
  const est = await (await fetch(base + "/api/stats/new-card-estimate", { headers: { "x-user": "uH" } })).json();
  assert.equal(est.availableNewCards, 1);
  assert.deepEqual(est.byClass, [{ id: "kH", name: "Held", available: 1 }]);
  const dash = await (await fetch(base + "/api/stats/dashboard", { headers: { "x-user": "uH" } })).json();
  assert.deepEqual(dash.dueForReview.map((l) => [l.id, l.dueCount]), [["lH", 2]]);
  const classes = await (await fetch(base + "/api/classes", { headers: { "x-user": "uH" } })).json();
  assert.equal(classes.find((c) => c.id === "kH").due_count, 2);

  // Study setup filters on the client from the lesson's cards, which carry rewrite_pending.
  const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
  const filter = setupFilter({});
  const cards = [{ id: "a", srs_due_at: now - 60 }, { id: "b", srs_due_at: now - 60, rewrite_pending: true }, { id: "c" }, { id: "d", rewrite_pending: true }];
  assert.deepEqual(filter(cards, "due", {}, {}, 0).map((c) => c.id), ["a"]);
  assert.deepEqual(filter(cards, "all", {}, {}, 0).map((c) => c.id), ["a", "c"]);
  assert.deepEqual(filter(cards, "learning", {}, {}, 0).map((c) => c.id), ["a", "c"]);
});

// Study setup's filter with the real inStudy/notStudyingNames, over a given state.
function setupFilter(state) {
  const src = ["studyNowFilter", "notStudyingNames", "inStudy", "filterCardsBySetup"].map((n) => {
    const i = app.indexOf("function " + n + "(");
    return app.slice(i, app.indexOf("\n}\n", i) + 2);
  }).join("\n");
  return new Function("applyReviewCap", "state", src + "return filterCardsBySetup;")((c) => c, state);
}

test("a card the Which cards choice leaves out is Not studying: no count, no Study now, no setup, but it keeps its schedule", async () => {
  db.exec(`
    INSERT INTO users (id, email, name, preferences) VALUES ('uN', 'ns@x', 'F', '{"studyNowFilter":{"skip":["Proof"],"style":null}}');
    INSERT INTO classes (id, user_id, name) VALUES ('kN', 'uN', 'Skip');
    INSERT INTO lessons (id, class_id, title, format) VALUES ('lN', 'kN', 'Only', 'term-def');
    INSERT INTO cards (id, lesson_id, format, data, sort_order, labels) VALUES
      ('due-proof', 'lN', 'term-def', '{}', 0, '{"kinds":["Proof"],"style":"Formal"}'),
      ('due-mixed', 'lN', 'term-def', '{}', 1, '{"kinds":["Proof","Definition"],"style":"Formal"}'),
      ('due-plain', 'lN', 'term-def', '{}', 2, NULL),
      ('new-proof', 'lN', 'term-def', '{}', 3, '{"kinds":["Proof"],"style":"Intuitive"}'),
      ('new-def',   'lN', 'term-def', '{}', 4, '{"kinds":["Definition"],"style":"Intuitive"}');
  `);
  ["due-proof", "due-mixed", "due-plain"].forEach((id, i) => st.run(id, "uN", now - 3600 + i, now - 86400));
  // A card with one kind still studied stays in; only a card whose every kind is skipped sits out.
  assert.deepEqual((await studyNow({ reviews: null, newCards: 10 }, "uN")).body.cards.map((c) => c.id), ["due-mixed", "due-plain", "new-def"]);
  const est = await (await fetch(base + "/api/stats/new-card-estimate", { headers: { "x-user": "uN" } })).json();
  assert.equal(est.availableNewCards, 1);
  const dash = await (await fetch(base + "/api/stats/dashboard", { headers: { "x-user": "uN" } })).json();
  assert.deepEqual(dash.dueForReview.map((l) => [l.id, l.dueCount]), [["lN", 2]]);
  assert.equal(dash.lessons.find((l) => l.id === "lN").cards, 3);
  const classes = await (await fetch(base + "/api/classes", { headers: { "x-user": "uN" } })).json();
  assert.equal(classes.find((c) => c.id === "kN").due_count, 2);
  // Still listed in the lesson, schedule kept, so lifting the choice brings it straight back.
  const lesson = await (await fetch(base + "/api/stats/lesson/lN", { headers: { "x-user": "uN" } })).json();
  assert.equal(lesson.cards.length, 5);
  assert.ok(lesson.cards.find((c) => c.id === "due-proof").srs_due_at);
  db.prepare("UPDATE users SET preferences = '{}' WHERE id = 'uN'").run();
  const all = await (await fetch(base + "/api/classes", { headers: { "x-user": "uN" } })).json();
  assert.equal(all.find((c) => c.id === "kN").due_count, 3);

  // A style choice leaves out the other style; the client mirrors the server.
  const state = { studyNowFilter: { skip: ["Proof"], style: null } };
  const filter = setupFilter(state);
  const cards = lesson.cards.map((c) => ({ ...c, rewrite_pending: false }));
  assert.deepEqual(filter(cards, "all", {}, {}, 0).map((c) => c.id), ["due-mixed", "due-plain", "new-def"]);
  state.studyNowFilter = { skip: [], style: "Intuitive" };
  assert.deepEqual(filter(cards, "all", {}, {}, 0).map((c) => c.id), ["due-plain", "new-proof", "new-def"]);
});

test("achievements over the real schema: learned, deep memory, a solved passage, and Needs Recall days", async () => {
  db.exec(`
    INSERT INTO users (id, email, name) VALUES ('u6', 'f@x', 'F');
    INSERT INTO classes (id, user_id, name) VALUES ('k6', 'u6', 'Deep');
    INSERT INTO lessons (id, class_id, title, format) VALUES ('l6', 'k6', 'Only', 'term-def');
    INSERT INTO cards (id, lesson_id, format, data, external_id) VALUES
      ('deep', 'l6', 'term-def', '{}', 'ka-1'), ('near', 'l6', 'term-def', '{}', 'ka-2');
    INSERT INTO attempts (id, card_id, user_id, correct, source, created_at) VALUES ('q6', 'near', 'u6', 1, 'quiz', ${now - 60});
  `);
  st.run("deep", "u6", now + 100 * 86400, now - 86400);
  st.run("near", "u6", now + 30 * 86400, now - 86400);
  const get = async () => {
    const body = await (await fetch(base + "/api/achievements", { headers: { "x-user": "u6" } })).json();
    const m = {}; body.items.forEach((i) => { m[i.key] = i; }); return m;
  };
  const post = (kind, ref) => fetch(base + "/api/achievements/events", { method: "POST",
    headers: { "content-type": "application/json", "x-user": "u6" }, body: JSON.stringify({ kind, ref }) });
  assert.equal((await post("passage_solved", "deep:2026-10-21")).status, 201);
  assert.equal((await post("recall_zero", "2026-10-21")).status, 400, "the server's own event");
  const a = await get();
  assert.equal(Object.keys(a).length, 35);
  assert.equal(a.cardsLearned.value, 2);
  assert.equal(a.deepMemory.value, 1, "100 days out is deep; 30 is only mastered");
  assert.equal(a.longTermCards.value, 2);
  assert.equal(a.chapterDone.value, 1);
  assert.equal(a.bookDone.value, 1);
  assert.equal(a.passageSolved.value, 1);
  assert.equal(a.recallCleared.value, 1);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM study_events WHERE user_id = 'u6' AND kind = 'recall_zero'").get().n, 1);
  assert.equal(a.bookDone.tier, 1);
  assert.equal(db.prepare("SELECT tier FROM user_achievements WHERE user_id = 'u6' AND key = 'bookDone'").get().tier, 1);
});

test("a new card waits while a card it builds on keeps being forgotten", async () => {
  db.prepare("UPDATE cards SET external_id = 's:1' WHERE id = 'later'").run();
  db.prepare("UPDATE cards SET needs = '[\"s:1\"]' WHERE id = 'n1'").run();
  const fresh = async () => (await studyNow({ reviews: 0, newCards: 2 })).body.cards.map((c) => c.id);
  const set = db.prepare("UPDATE card_states SET fsrs_lapses = ?, fsrs_state = ? WHERE card_id = 'later'");
  set.run(2, 3);
  assert.deepEqual(await fresh(), ["n1", "n2"], "two lapses hold nothing");
  set.run(3, 3);
  assert.deepEqual(await fresh(), ["n2", "n3"], "relearning after a third lapse: the next card takes its place");
  set.run(3, 2);
  assert.deepEqual(await fresh(), ["n1", "n2"], "back in review and not due: released");
});

test("a scenario waits for a firm concept, and the two are not met on the same day", async () => {
  db.prepare("UPDATE cards SET external_id = 's:7' WHERE id = 'later'").run();
  db.prepare("UPDATE cards SET external_id = 's:s1', sibling_of = 's:7' WHERE id = 'n1'").run();
  db.prepare("UPDATE cards SET needs = NULL WHERE id = 'n1'").run();
  const ids = async (reviews) => (await studyNow({ reviews, newCards: 2 })).body.cards.map((c) => c.id);
  const concept = db.prepare("UPDATE card_states SET fsrs_lapses = 0, fsrs_state = 2, fsrs_stability = ?, srs_due_at = ?, fsrs_last_review_at = ? WHERE card_id = 'later'");
  concept.run(5, now + 86400 * 9, now - 9 * 86400);
  assert.deepEqual(await ids(0), ["n2", "n3"], "concept not firm yet");
  concept.run(30, now + 86400 * 9, now - 9 * 86400);
  assert.deepEqual(await ids(0), ["n1", "n2"], "firm: the scenario is introduced");
  concept.run(30, now - 60, now - 9 * 86400);
  assert.deepEqual(await ids(0), ["n2", "n3"], "concept due: it goes first");
  concept.run(30, now + 86400 * 9, now);
  assert.deepEqual(await ids(0), ["n2", "n3"], "concept answered today");
  concept.run(30, now - 60, now - 9 * 86400);
  db.prepare("INSERT INTO card_states (card_id, user_id, srs_due_at, fsrs_stability, fsrs_state, fsrs_last_review_at) VALUES ('n1', 'u1', ?, 3, 2, ?)").run(now + 86400, now);
  assert.ok(!(await ids(null)).includes("later"), "its scenario was answered today, so the concept waits");
  db.prepare("DELETE FROM card_states WHERE card_id = 'n1'").run();
  assert.ok((await ids(null)).includes("later"));
});


test("Which cards: kinds and a style leave cards out of Study now, and the counts say how many", async () => {
  const set = db.prepare("UPDATE cards SET labels = ? WHERE id = ?");
  set.run('{"kinds":["Proof"],"style":"Formal"}', "due-old");
  set.run('{"kinds":["Definition","Proof"],"style":"Intuitive"}', "due-new");
  set.run('{"kinds":["Use case"],"style":"Intuitive"}', "later");
  set.run('{"kinds":["Proof"],"style":"Intuitive"}', "n2");
  set.run('{"kinds":["Proof"],"style":"Formal"}', "theirs");
  try {
    const ids = async (filter) => (await studyNow({ reviews: null, newCards: 10, filter })).body.cards.map((c) => c.id);
    assert.deepEqual(await ids(undefined), ["due-old", "due-new", "later", "n2", "n3"], "no filter: everything (earlier tests made later due and n1 learnt)");
    assert.deepEqual(await ids({ skip: ["Proof"] }), ["due-new", "later", "n3"],
      "a card with another kind still on stays; one with no labels always stays");
    assert.deepEqual(await ids({ skip: [], style: "Intuitive" }), ["due-new", "later", "n2", "n3"]);
    assert.deepEqual(await ids({ skip: ["Proof", "Use case"], style: "Intuitive" }), ["due-new", "n3"]);
    assert.equal((await studyNow({ reviews: 0, newCards: 1, filter: { skip: "Proof" } })).status, 400);
    assert.equal((await studyNow({ reviews: 0, newCards: 1, filter: { skip: ["x".repeat(41)] } })).status, 400);

    const counts = async (filter, user = "u1") => {
      const r = await fetch(base + "/api/cards/label-counts", { method: "POST",
        headers: { "content-type": "application/json", "x-user": user }, body: JSON.stringify({ filter }) });
      return r.json();
    };
    const c = await counts({ skip: ["Proof"], style: null });
    assert.deepEqual(c.kinds, [{ name: "Proof", n: 3 }, { name: "Definition", n: 1 }, { name: "Use case", n: 1 }],
      "this learner's active classes only, most cards first");
    assert.deepEqual(c.styles, [{ name: "Intuitive", n: 3 }, { name: "Formal", n: 1 }]);
    assert.deepEqual(c.hidden, { due: 1, unseen: 1 }, "due-old and n2 wait");
    assert.deepEqual((await counts({ skip: [], style: null })).hidden, { due: 0, unseen: 0 });
    set.run('{"kinds":["Proof"],"style":"Formal"}', "n2");
    assert.deepEqual((await counts({ skip: [], style: null })).styles, [{ name: "Formal", n: 2 }, { name: "Intuitive", n: 2 }],
      "one row per style, not per class: both classes now hold both styles");
  } finally {
    db.exec("UPDATE cards SET labels = NULL");
  }
});

test("Which cards on the settings screen: every kind is a pill, ticks wait for Back, and the line under the button follows", async () => {
  const p = await browser.newPage();
  await p.route("http://sn.test/", (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" }));
  await p.goto("http://sn.test/");
  await p.addStyleTag({ path: path.join(root, "client", "style.css") });
  await p.addScriptTag({ content: harness });
  await p.addScriptTag({ content: `Object.assign(STRINGS, ${JSON.stringify({
    "studyNow.whichCards": "Which cards", "studyNow.kinds": "Kinds of card", "studyNow.style": "Written as",
    "studyNow.allKinds": "All", "studyNow.bothStyles": "Both", "studyNow.skipKinds": "skip {names}",
    "studyNow.skipCount": "skip {n} kinds", "studyNow.hidden": "{n} hidden",
    "studyNow.clearFilter": "Show all kinds of card" })});` });
  const today = { activity: { reviews: 0, newCards: 0 }, medianMs: { flashcard: 20000, quiz: 30000 } };
  const est = { estimatedNewCards: 10, availableNewCards: 40 };
  const kinds = ["Definition", "Mechanism", "Condition", "Consequence", "Use case", "Practice", "Result", "Proof", "Formula", "Fact", "Other"];
  await p.evaluate(([a, b, k]) => {
    state.cardLabels = { kinds: k.map((name, i) => ({ name, n: 100 - i })), styles: [{ name: "Intuitive", n: 60 }, { name: "Formal", n: 30 }], hidden: { due: 5, unseen: 0 } };
    tile(a, b, 15, null);
    settings();
  }, [today, est, kinds]);
  const text = (sel) => p.evaluate((s) => document.querySelector(s).textContent, sel);
  assert.equal(await text(".study-now-sub"), "15 to review 10 new", "hidden cards are not counted on the button");
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("#ss .pref-sec")].map((h) => h.textContent)),
    ["How you study", "Which cards · 5 hidden"], "the heading says how many the choice leaves out");
  assert.equal(await p.evaluate(() => document.querySelectorAll("#ss [data-sn-kind][aria-checked=true]").length), 11, "every kind, ticked");
  assert.equal(await text('#ss [data-sn-kind="Definition"]'), "Definition 100", "each with its count");
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("#ss [data-sn-style]")].map((b) => b.textContent + "=" + b.getAttribute("aria-checked"))),
    ["Both=true", "Intuitive 60=false", "Formal 30=false"]);

  for (const k of ["Proof", "Formula", "Fact"]) await p.click(`#ss [data-sn-kind="${k}"]`);
  assert.equal(await p.evaluate(() => document.querySelector('#ss [data-sn-kind="Proof"]').getAttribute("aria-checked")), "false");
  assert.equal(await p.evaluate(() => homeRenders), 0, "Home's counts wait until the screen is left");
  await p.evaluate(() => studyNowFilterApplied());
  await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(await p.evaluate(() => homeRenders), 1, "Back fetches the counts again, once");
  await p.evaluate(([a, b]) => { tile(a, b, 15, null); settings(); }, [today, est]);
  assert.equal(await p.evaluate(() => summary()), "Flashcards · Review first · skip 3 kinds", "more than two kinds: a count, so the line stays short");
  await p.click('#ss [data-sn-kind="Fact"]');
  await p.click('#ss [data-sn-style="Intuitive"]');
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll("#ss [data-sn-style]")].map((b) => b.getAttribute("aria-checked"))), ["false", "true", "false"]);
  await p.evaluate(([a, b]) => tile(a, b, 15, null), [today, est]);
  assert.equal(await p.evaluate(() => summary()), "Flashcards · Review first · skip Proof, Formula · Intuitive");
  const r = await p.evaluate(() => ({ puts: puts.map((x) => x[2]) }));
  assert.equal(r.puts.at(-1), '{"studyNowFilter":{"skip":["Proof","Formula"],"style":"Intuitive"}}', "remembered in the account");
  await p.evaluate(() => studyNowFilterApplied());
  await p.evaluate(() => studyNowFilterApplied());
  await new Promise((ok) => setTimeout(ok, 20));
  assert.equal(await p.evaluate(() => homeRenders), 2, "a second Back with nothing changed fetches nothing");

  // Everything hidden: the done state offers the way back, and the settings link stays.
  await p.evaluate(([a]) => { state.cardLabels.hidden = { due: 20, unseen: 0 }; tile(a, null, 0, null); }, [today]);
  assert.match(await text(".study-now-done"), /Show all kinds of card \(20 hidden\)/);
  assert.equal(await p.evaluate(() => document.querySelectorAll("[data-sn-settings]").length), 1);
  await p.click("[data-sn-clear]");
  assert.deepEqual(await p.evaluate(() => state.studyNowFilter), { skip: [], style: null });
  await p.close();
});

test("a card's mix-up partners come with it, with their lesson, so the quiz can offer them", async () => {
  db.prepare("INSERT INTO attempts (id, card_id, user_id, correct, source, picked_card_id) VALUES ('mx1', 'due-old', 'u1', 0, 'quiz', 'n1')").run();
  try {
    const card = (await studyNow({ reviews: null, newCards: 0 })).body.cards.find((c) => c.id === "due-old");
    assert.deepEqual(card.mixed_with, [{ id: "n1", n: 1, lesson_id: "l1a" }], "a partner from another lesson, with that lesson");
  } finally {
    db.prepare("DELETE FROM attempts WHERE id = 'mx1'").run();
  }
});
