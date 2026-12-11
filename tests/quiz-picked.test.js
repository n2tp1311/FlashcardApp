"use strict";
// A wrong term-def quiz answer is another card's definition. That card counts as forgotten
// too (Again), the answer records which card was picked, and undo takes both back.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("node:vm");
const Module = require("module");
const express = require("express");

const root = path.join(__dirname, "..");
const dbFile = path.join(root, "server", "db.js");

// The real schema and migrations, in memory (as in leech.test.js).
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

const authFile = require.resolve(path.join(root, "server/middleware/auth.js"));
require.cache[authFile] = { id: authFile, filename: authFile, loaded: true,
  exports: { requireAuth(req, res, next) { req.session = { userId: req.get("x-user") }; next(); } } };

const server = express();
server.use(express.json());
server.use("/api/attempts", require(path.join(root, "server/routes/attempts.js")));

const DAY = 86400;
const now = () => Math.floor(Date.now() / 1000);
db.exec(`
  INSERT INTO users (id, email, name) VALUES ('u1', 'a@x', 'A'), ('u2', 'b@x', 'B');
  INSERT INTO classes (id, user_id, name) VALUES ('k1', 'u1', 'Stats'), ('k2', 'u2', 'Other');
  INSERT INTO lessons (id, class_id, title, format) VALUES ('l1', 'k1', 'Ch 1', 'term-def'), ('l2', 'k2', 'X', 'term-def');
  INSERT INTO cards (id, lesson_id, format, data) VALUES
    ('asked', 'l1', 'term-def', '{"term":"Policy evaluation baselines","def":"all-control, best arm, business rule"}'),
    ('picked', 'l1', 'term-def', '{"term":"Concentration","def":"attention to the ball''s sound"}'),
    ('fresh', 'l1', 'term-def', '{"term":"Never seen","def":"unseen def"}'),
    ('theirs', 'l2', 'term-def', '{"term":"t","def":"d"}');
`);

function known(cardId, dueIn) {
  db.prepare("DELETE FROM card_states WHERE card_id = ? AND user_id = 'u1'").run(cardId);
  db.prepare(
    "INSERT INTO card_states (card_id, user_id, srs_due_at, fsrs_stability, fsrs_difficulty, fsrs_state, fsrs_reps, " +
    "fsrs_lapses, fsrs_learning_steps, fsrs_last_review_at) VALUES (?, 'u1', ?, 30, 5, 2, 6, 0, 0, ?)"
  ).run(cardId, now() + dueIn, now() - 20 * DAY);
}
const stateOf = (cardId) => db.prepare("SELECT srs_due_at, fsrs_state, fsrs_lapses, fsrs_stability FROM card_states WHERE card_id = ? AND user_id = 'u1'").get(cardId);

let base, listener;
test.before(() => new Promise((ok) => { listener = server.listen(0, "127.0.0.1", () => { base = "http://127.0.0.1:" + listener.address().port; ok(); }); }));
test.after(() => listener.close());
let n = 0;
const cid = () => "c" + String(++n).padStart(20, "0");
async function call(method, url, body) {
  const r = await fetch(base + url, { method, headers: { "content-type": "application/json", "x-user": "u1" }, body: body && JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
}
const answer = (fields) => call("POST", "/api/attempts", Object.assign({ source: "quiz", correct: false, clientId: cid() }, fields));

test("the picked card is counted as forgotten, and the answer says which card it was", async () => {
  known("asked", -60); known("picked", 40 * DAY);
  const id = "c" + "p".repeat(20);
  const r = await answer({ cardId: "asked", pickedCardId: "picked", clientId: id });
  assert.equal(r.status, 201);
  const s = stateOf("picked");
  assert.equal(s.fsrs_lapses, 1, "a lapse on the picked card");
  assert.equal(s.fsrs_state, 3, "relearning");
  assert.ok(s.srs_due_at < now() + DAY, "back within the day, not in 40 days");
  assert.deepEqual(r.body.picked, { cardId: "picked", srs_due_at: s.srs_due_at });
  const row = db.prepare("SELECT picked_card_id, picked_prev_state FROM attempts WHERE id = ?").get(id);
  assert.equal(row.picked_card_id, "picked");
  assert.ok(row.picked_prev_state);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM attempts WHERE card_id = 'picked'").get().n, 0,
    "no answer of its own: one question is one answer in every count");
});

test("undo takes back both, unless the picked card has been answered since", async () => {
  known("asked", -60); known("picked", 40 * DAY);
  const before = stateOf("picked");
  const id = cid();
  await answer({ cardId: "asked", pickedCardId: "picked", clientId: id });
  assert.equal((await call("DELETE", "/api/attempts/" + id)).status, 200);
  assert.deepEqual(stateOf("picked"), before);

  known("asked", -60);
  const id2 = cid();
  await answer({ cardId: "asked", pickedCardId: "picked", clientId: id2 });
  await answer({ cardId: "picked", correct: true });
  const after = stateOf("picked");
  assert.equal((await call("DELETE", "/api/attempts/" + id2)).status, 200);
  assert.deepEqual(stateOf("picked"), after, "its own later answer stands");
});

test("nothing changes for a cram answer, a card never studied, a right answer, or another user's card", async () => {
  known("asked", 5 * DAY); known("picked", 40 * DAY);
  const before = stateOf("picked");
  const cram = await answer({ cardId: "asked", pickedCardId: "picked" });
  assert.equal(cram.body.notDue, true);
  assert.deepEqual(stateOf("picked"), before, "the asked card was not due: cramming stays harmless");

  known("asked", -60);
  const unseen = await answer({ cardId: "asked", pickedCardId: "fresh" });
  assert.equal(unseen.body.picked, null);
  assert.equal(stateOf("fresh"), null, "picking an unseen card's definition is not forgetting it");
  assert.equal(db.prepare("SELECT picked_card_id FROM attempts ORDER BY rowid DESC LIMIT 1").get().picked_card_id, "fresh", "still recorded");

  known("asked", -60);
  await answer({ cardId: "asked", pickedCardId: "picked", correct: true });
  known("asked", -60);
  await answer({ cardId: "asked", pickedCardId: "theirs" });
  known("asked", -60);
  await answer({ cardId: "asked", pickedCardId: "asked" });
  assert.deepEqual(stateOf("picked"), before);
  assert.deepEqual(db.prepare("SELECT picked_card_id FROM attempts ORDER BY rowid DESC LIMIT 3").all().map((r) => r.picked_card_id), [null, null, null]);
});

// The quiz's side: which card a wrong option came from.
const appJs = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
function extract(name) {
  const start = appJs.indexOf("\nfunction " + name + "(");
  assert.ok(start >= 0, "missing " + name);
  return appJs.slice(start, appJs.indexOf("\n}\n", start) + 3);
}
test("the quiz names the card a wrong definition came from, and sends it", () => {
  const ctx = { state: {} };
  vm.createContext(ctx);
  vm.runInContext(extract("quizBookPool") + extract("quizPickedCardId"), ctx);
  const c = (id, def, format = "term-def") => ({ id, format, data: { def } });
  ctx.state = { quizCards: [c("a", "A"), c("b", "B")], quizPool: [c("i", "B", "image-def"), c("b2", "B")], currentLessonCards: [c("d", "D")] };
  assert.equal(ctx.quizPickedCardId(ctx.state.quizCards[0], "B"), "b", "the first in the pool's order, of the same format");
  assert.equal(ctx.quizPickedCardId(ctx.state.quizCards[0], "D"), "d");
  assert.equal(ctx.quizPickedCardId(ctx.state.quizCards[0], "A"), null, "never the asked card");
  assert.equal(ctx.quizPickedCardId({ id: "m", format: "mcq", data: {} }, "B"), null, "an MCQ's wrong options are not cards");
  assert.match(extract("answerQuiz"), /var pickedId = !isCorrect && !dontKnow && quizPickedCardId\(card, selectedVal, reversed \? "term" : "def"\);\n  if \(pickedId\) \{\n    quizAttemptFields\.pickedCardId = pickedId;/);
  assert.match(appJs, /if \(f\.pickedCardId\) body\.pickedCardId = f\.pickedCardId;/);
});

test("wrong answers come only from the asked card's book", () => {
  const ctx = { state: {}, QUIZ_DISTRACTOR_JITTER: 0 };
  vm.createContext(ctx);
  vm.runInContext(extract("quizBookPool") + extract("quizDistractors") + extract("quizDistractorScore") +
    extract("quizSameConcept") + extract("quizTooClose") + "var QUIZ_TOO_CLOSE = 0.6;", ctx);
  const c = (id, lesson_id) => ({ id, lesson_id, format: "term-def", data: { def: id } });
  ctx.state = { studyScope: { lessons: [{ id: "l1", class_id: "a" }, { id: "l2", class_id: "a" }, { id: "x", class_id: "b" }] },
    quizCards: [c("asked", "l1"), c("other book", "x")], quizPool: [c("same lesson", "l1"), c("same book", "l2")],
    currentLessonCards: [c("left open", "unknown")] };
  assert.deepEqual([...ctx.quizDistractors(ctx.state.quizCards[0], "def")].sort(), ["same book", "same lesson"]);
});

// The note under a wrong answer, in the real page.
test("a wrong pick names the card it came from, and says it was marked once the server has", async () => {
  const { chromium } = require("playwright");
  const app = express();
  app.use(express.static(path.join(root, "client")));
  const l = await new Promise((ok) => { const s = app.listen(0, "127.0.0.1", () => ok(s)); });
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto("http://127.0.0.1:" + l.address().port + "/");
    await page.waitForFunction(() => typeof window.showQuizPickedNote === "function");
    const read = () => page.evaluate(() => {
      const el = document.getElementById("quiz-picked-note");
      return el && { text: el.textContent, bold: el.querySelector("b").textContent, afterOptions: el.previousElementSibling.id };
    });
    await page.evaluate(() => showQuizPickedNote({ term: "<i>patience</i>", marked: false }));
    assert.deepEqual(await read(), { text: "You picked the definition of <i>patience</i>.", bold: "<i>patience</i>", afterOptions: "quiz-options" },
      "the term is text, never markup");
    await page.evaluate(() => showQuizPickedNote({ term: "patience", marked: true }));
    assert.equal((await read()).text, "You picked the definition of patience. That card is back in today's reviews too.");
    assert.equal(await page.evaluate(() => document.querySelectorAll("#quiz-picked-note").length), 1);
    await page.evaluate(() => showQuizPickedNote({ term: undefined, marked: true }));
    assert.equal(await read(), null, "an image card has no term to name");
  } finally { await browser.close(); l.close(); }
  const answer = extract("answerQuiz");
  assert.match(answer, /resultEntry\.picked\.marked = true;/, "marked only on the server's word");
  assert.match(answer, /if \(resultEntry\.picked\) showQuizPickedNote\(resultEntry\.picked\);/);
  assert.match(extract("renderQuizCard"), /showQuizPickedNote\(null\);[\s\S]*if \(priorResult\) showQuizPickedNote\(priorResult\.picked\);/,
    "cleared on the next question, shown again on a replay");
});

// Either card in Tell them apart can be edited, reported or deleted from its own ⋯ menu.
test("the other card in Tell them apart can be deleted from its own menu", async () => {
  const { chromium } = require("playwright");
  const app = express();
  app.use(express.static(path.join(root, "client")));
  const l = await new Promise((ok) => { const s = app.listen(0, "127.0.0.1", () => ok(s)); });
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.goto("http://127.0.0.1:" + l.address().port + "/");
    await page.waitForFunction(() => typeof window.showQuizPickedNote === "function");
    const out = await page.evaluate(async () => {
      const asked = { id: "a", lesson_id: "l", format: "term-def", data: { term: "Relevant broad focus", def: "keeps what is relevant" } };
      const other = { id: "b", lesson_id: "l", format: "term-def", data: { term: "Broad and narrow focus", def: "takes in as much as possible" } };
      state.quizCards = [asked, other]; state.quizIndex = 0; state.quizResults = []; state.quizPool = [other];
      const deleted = [];
      store.deleteCard = (id) => { deleted.push(id); return Promise.resolve(); };
      showQuizPickedNote({ term: other.data.term, compare: { own: asked.data, other: other.data, n: 1, cards: [asked, other] } });
      const cols = document.querySelectorAll("#quiz-picked-note .quiz-compare-col");
      const btns = [...cols].map((c) => c.querySelector(".quiz-compare-menu > button"));
      const labels = btns.map((b) => b.getAttribute("aria-label"));
      btns[1].click();
      const menu = cols[1].querySelector(".dropdown-menu");
      const items = [...menu.querySelectorAll(".dropdown-item:not(.hidden)")].map((b) => b.textContent.trim());
      const ids = document.querySelectorAll("#quiz-picked-note [id]").length;
      menu.querySelector(".dropdown-item.danger").click();
      document.getElementById("btn-confirm-delete").click();
      await new Promise((r) => setTimeout(r, 0));
      return { labels, items, ids, deleted, gone: cols[1].classList.contains("is-deleted"), menuLeft: !!cols[1].querySelector(".quiz-compare-menu"),
        quiz: state.quizCards.map((c) => c.id), pool: state.quizPool.map((c) => c.id), stillAsked: state.quizCards[state.quizIndex].id };
    });
    assert.deepEqual(out.labels, ["Card actions: Relevant broad focus", "Card actions: Broad and narrow focus"]);
    assert.deepEqual(out.items, ["Edit card", "Delete card"], "Report needs a KnowledgeApp card on the server");
    assert.equal(out.ids, 0, "copied items carry no duplicate ids");
    assert.deepEqual(out.deleted, ["b"]);
    assert.equal(out.gone, true);
    assert.equal(out.menuLeft, false);
    assert.deepEqual(out.quiz, ["a"]);
    assert.deepEqual(out.pool, [], "no longer offered as a wrong answer");
    assert.equal(out.stillAsked, "a", "the question on screen stays");
    assert.equal(await page.evaluate(() => { showQuizPickedNote({ term: "x", compare: { own: { term: "x", def: "1" }, other: { term: "y", def: "2" }, n: 1 } });
      return document.querySelectorAll(".quiz-compare-menu").length; }), 0, "the leech sheet's panel has no cards, so no menu");
  } finally { await browser.close(); l.close(); }
});

test("a wrong option is never a side of the same idea, nor an answer worded nearly the same", () => {
  const ctx = { state: {}, QUIZ_DISTRACTOR_JITTER: 0 };
  vm.createContext(ctx);
  vm.runInContext(extract("quizBookPool") + extract("quizDistractors") + extract("quizDistractorScore") +
    extract("quizSameConcept") + extract("quizTooClose") + extract("quizMixRival") + extract("quizIsReversed") +
    extract("drawReversed") + "var QUIZ_TOO_CLOSE = 0.6; function quizDirection() { return 'forward'; }", ctx);
  const c = (id, term, def, more) => Object.assign({ id, lesson_id: "l1", format: "term-def", data: { term, def } }, more);
  const asked = c("m", "Early Stopping — mechanism",
    "A regularization method that halts training whenever overfitting begins to occur, rather than at a local minimum.",
    { mixed_with: [{ id: "d", n: 3 }, { id: "w", n: 1 }] });
  ctx.state = { quizCards: [asked], quizPool: [
    c("d", "Early Stopping — definition", "A regularization method that halts training when overfitting begins, retaining the parameters with the lowest validation error."),
    c("n", "Dropout — definition", "A regularization method that halts training whenever overfitting begins to occur, rather than at its minimum."),
    c("w", "Weight Decay", "Adds a penalty on the size of the weights to the loss."),
    c("f", "Flat regions", "Parameters in flat regions remain closer to their initial values.")] };
  assert.deepEqual([...ctx.quizDistractors(asked, "def")].sort(),
    ["Adds a penalty on the size of the weights to the loss.", "Parameters in flat regions remain closer to their initial values."]);
  assert.equal(ctx.quizMixRival(asked).card.id, "w", "the mixed-up card of the same idea is passed over for the next one");
  assert.equal(ctx.quizSameConcept(c("a", "Bias"), c("b", "Bias")), false, "a term without a side is its own idea");
});
