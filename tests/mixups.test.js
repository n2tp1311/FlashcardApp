"use strict";
// Mixed-up pairs: a wrong term-def pick pairs the two cards; two right quiz answers on them
// since the latest mix-up retire the pair. Study Setup filters on them, the Mixed up quiz
// offers only the two, and a wrong pick shows them side by side.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const Module = require("module");
const express = require("express");

const root = path.join(__dirname, "..");
const dbFile = path.join(root, "server", "db.js");

// The real schema and migrations, in memory (as in quiz-picked.test.js).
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
const { mixedWith } = require(path.join(root, "server/lib/mixups.js"));

db.exec("INSERT INTO users (id, email, name) VALUES ('u1', 'a@x', 'A'), ('u2', 'b@x', 'B')");
let n = 0;
const attempt = (user, card, correct, picked, source = "quiz") => db.prepare(
  "INSERT INTO attempts (id, card_id, user_id, correct, source, picked_card_id) VALUES (?, ?, ?, ?, ?, ?)"
).run("a" + ++n, card, user, correct ? 1 : 0, source, picked || null);

test("a pair enters on one mix-up either way round, and leaves after two right answers since the last", () => {
  assert.deepEqual(mixedWith(db, "u1", ["x", "y"]), {});
  attempt("u1", "x", false, "y");
  assert.deepEqual(mixedWith(db, "u1", ["x"]), { x: [{ id: "y", n: 1 }], y: [{ id: "x", n: 1 }] }, "asked either card, both sides know");
  attempt("u1", "y", false, "x");
  assert.deepEqual(mixedWith(db, "u1", ["y"]).y, [{ id: "x", n: 2 }], "both directions count as one pair");
  assert.deepEqual(mixedWith(db, "u2", ["x"]), {}, "another user's mix-ups are theirs");
  assert.deepEqual(mixedWith(db, "u1", ["z"]), {}, "only pairs touching the asked cards");

  attempt("u1", "x", true);
  attempt("u1", "y", true, null, "flashcard");
  assert.equal(mixedWith(db, "u1", ["x"]).x.length, 1, "a flashcard answer is not telling them apart");
  attempt("u1", "y", false);
  attempt("u1", "x", true);
  assert.equal(mixedWith(db, "u1", ["x"]).x.length, 1, "the last two must both be right");
  attempt("u1", "y", true);
  assert.deepEqual(mixedWith(db, "u1", ["x", "y"]), {}, "two right in a row retires it");

  attempt("u1", "x", false, "y");
  assert.deepEqual(mixedWith(db, "u1", ["x"]).x, [{ id: "y", n: 3 }], "a new mix-up brings it back, with its history");
});

test("both card lists carry each card's partners", () => {
  const src = fs.readFileSync(path.join(root, "server/routes/cards.js"), "utf8");
  assert.equal((src.match(/mixed_with: mixed\[c\.id\] \|\| \[\]/g) || []).length, 2, "lesson cards and cards by lessons");
});

test("Setup's Mixed up pill, the two-option drill and the compare panel, in the real page", async () => {
  const { chromium } = require("playwright");
  const app = express();
  app.use(express.static(path.join(root, "client")));
  const l = await new Promise((ok) => { const s = app.listen(0, "127.0.0.1", () => ok(s)); });
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    await page.addInitScript(() => { try { localStorage.setItem("fc-quiz-direction", "forward"); } catch (_) {} });
    await page.goto("http://127.0.0.1:" + l.address().port + "/");
    await page.waitForFunction(() => typeof window.quizComparePanel === "function");
    const r = await page.evaluate(() => {
      const c = (id, term, def, mixed) => ({ id, format: "term-def", data: { term, def }, mixed_with: mixed || [] });
      const cards = [
        c("a", "Recall", "share of real positives the model finds", [{ id: "b", n: 2 }]),
        c("b", "Precision", "share of predicted positives that are real", [{ id: "a", n: 2 }, { id: "gone", n: 5 }]),
        c("c", "F1", "harmonic mean of precision and recall"),
        c("d", "Accuracy", "share of all predictions that are right"),
      ];
      const out = {};
      out.filtered = filterCardsBySetup(cards, "mixedUp", {}, {}, 0).map((x) => x.id);
      updateSetupMixedPill(cards);
      const pill = document.getElementById("setup-filter-mixedup");
      out.pill = { hidden: pill.classList.contains("hidden"), count: pill.textContent.trim() };
      updateSetupMixedPill([cards[2]]);
      out.hiddenWithout = pill.classList.contains("hidden");

      state.quizCards = cards; state.quizPool = null; state.quizReverse = {};
      state.quizMixedUp = false;
      out.normal = buildQuizOptions(cards[0]).length;
      out.rival = buildQuizOptions(cards[0]).includes(cards[1].data.def);
      out.rivalSub = quizMixRival(cards[0]) && quizMixRival(cards[0]).n;
      out.rivalOff = quizMixRival(cards[2]);
      state.quizOptions = buildQuizOptions(cards[0]);
      const box = document.createElement("div");
      state.quizOptions.forEach((o) => {
        const el = document.createElement("div");
        el.className = "quiz-opt";
        el.innerHTML = '<span class="opt-num">1</span><span class="opt-text"></span>';
        el.querySelector(".opt-text").textContent = o;
        box.appendChild(el);
      });
      markQuizRival(cards[0], box);
      const tagged = box.querySelectorAll(".quiz-opt.rival");
      out.tag = [tagged.length, tagged[0].querySelector(".quiz-rival-tag").textContent, tagged[0].textContent.includes(cards[1].data.def)];
      state.quizMixedUp = true;
      out.drill = buildQuizOptions(cards[0]).sort();
      out.loner = buildQuizOptions(cards[2]).length;

      const panel = quizComparePanel({ own: cards[0].data, other: cards[1].data, n: 2 });
      out.head = panel.querySelector(".quiz-compare-head").textContent;
      out.terms = [...panel.querySelectorAll(".quiz-compare-term")].map((e) => e.textContent);
      out.dimmed = [...panel.querySelectorAll(".quiz-compare-col")].map((col) => [...col.querySelectorAll(".quiz-compare-same")].map((m) => m.textContent));
      const unlike = quizComparePanel({ n: 1,
        own: { term: "Admitting the goal is unknown", def: "Admitting that the goal is unknown gives a person more chance to feel the need of their own being." },
        other: { term: "The Inner Game beyond an individual", def: "The Inner Game has been going on well before any individual is born and will continue well after that individual dies." } });
      out.unlikeDimmed = unlike.querySelectorAll(".quiz-compare-same").length;
      out.text = panel.querySelector(".quiz-compare-def").textContent;
      const asked = quizComparePanel({ own: cards[0].data, other: cards[1].data, n: 2 }, true);
      out.roles = [...asked.querySelectorAll(".quiz-compare-col")].map((c) => c.className + ":" + (c.querySelector(".quiz-compare-role") || {}).textContent);
      out.noRoles = panel.querySelectorAll(".quiz-compare-role").length;
      out.once = quizComparePanel({ own: cards[0].data, other: cards[1].data, n: 1 }).querySelector(".quiz-compare-head").textContent;
      return out;
    });
    assert.deepEqual(r.filtered, ["a", "b"], "only cards whose partner is in the chosen lessons");
    assert.deepEqual(r.pill, { hidden: false, count: "Mixed up 1" }, "one pair, counted once");
    assert.equal(r.hiddenWithout, true, "no pair, no pill");
    assert.equal(r.normal, 4, "an ordinary quiz still has four options");
    assert.equal(r.rival, true, "one of them is always the card it was mixed up with");
    assert.equal(r.rivalSub, 2);
    assert.equal(r.rivalOff, null, "a card with no partner asks as usual");
    assert.deepEqual(r.tag, [1, "Mixed up before · Precision", true], "once answered, the partner's option names it");
    assert.deepEqual(r.drill, ["share of predicted positives that are real", "share of real positives the model finds"]);
    assert.equal(r.loner, 4, "a card with no partner in the session asks as usual");
    assert.equal(r.head, "Mixed up 2 times");
    assert.equal(r.once, "Tell them apart");
    assert.deepEqual(r.terms, ["Recall", "Precision"], "the asked card first");
    assert.deepEqual(r.dimmed, [["share", "of", "real", "positives"], ["share", "of", "positives", "real"]],
      "much shared wording: the shared words dim, the rest stand out");
    assert.equal(r.text, "share of real positives the model finds", "dimming keeps the text whole");
    assert.equal(r.unlikeDimmed, 0, "two unlike definitions are shown plain");
    assert.deepEqual(r.roles, ["quiz-compare-col is-answer:The answer", "quiz-compare-col is-picked:You picked"], "after a wrong answer each side is labelled");
    assert.equal(r.noRoles, 0, "the leech panel's pair is unlabelled: nothing was picked");
  } finally { await browser.close(); l.close(); }
});

test("the drill flag comes only from Setup's Mixed up filter, for a quiz", () => {
  const appJs = fs.readFileSync(path.join(root, "client/app.js"), "utf8");
  assert.match(appJs, /state\.pendingMixedUp = filter === "mixedUp";\n    launchStudy\(filtered, mode, order\);/);
  assert.match(appJs, /state\.quizMixedUp = !!state\.pendingMixedUp && mode === "quiz";\n  state\.pendingMixedUp = false;/);
  assert.match(appJs, /resultEntry\.picked\.compare = \{ own: card\.data, other: pickedCard\.data/);
  assert.match(appJs, /if \(picked\.compare\) el\.appendChild\(quizComparePanel\(picked\.compare, true\)\);/);
});
