"use strict";
// Session end: the three cards that fought back (missed most, then slowest), under the
// before/now strip; an undone grade takes its miss back; the next half's button carries a time.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "client", "index.html"), "utf8");
function fn(name) {
  const start = app.indexOf("\nfunction " + name + "(");
  assert.ok(start >= 0, name);
  return app.slice(start, app.indexOf("\n}\n", start) + 3);
}
function load() {
  const ctx = {
    state: { sessionCards: {} },
    t: (k, v) => k + (v ? "|" + Object.keys(v).map((x) => x + "=" + v[x]).join(",") : ""),
    escHtml: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;")
  };
  vm.createContext(ctx);
  vm.runInContext("var SESSION_CARD_MAX_MS = 300000; var SESSION_HARD_MAX = 3, SESSION_SLOW_MIN_MS = 20000;" +
    ["noteSessionCard", "sessionHardest", "sessionHardHtml", "needTerm"].map(fn).join(""), ctx);
  return ctx;
}
const card = (id, term) => ({ id, data: { term } });

test("missed most first, then slow; a calm session shows none", () => {
  const c = load();
  const a = card(1, "Momentum"), b = card(2, "Batch norm"), s = card(3, "Saddle point"), ok = card(4, "Fine");
  c.noteSessionCard(a, true, 8000); c.noteSessionCard(a, true, 9000);
  c.noteSessionCard(b, true, 7000);
  c.noteSessionCard(s, false, 41000);
  c.noteSessionCard(ok, false, 9000);
  const durs = [8000, 9000, 7000, 41000, 9000];
  const out = c.sessionHardHtml(c.sessionHardest(c.state.sessionCards, durs));
  assert.deepEqual([...out.matchAll(/<b title="([^"]+)">\1<\/b><span>([^<]+)</g)].map((m) => [m[1], m[2]]),
    [["Momentum", "hard.missed|n=2"], ["Batch norm", "hard.missedOnce"], ["Saddle point", "hard.slow|n=41"]]);
  const calm = load();
  calm.noteSessionCard(ok, false, 9000);
  assert.equal(calm.sessionHardHtml(calm.sessionHardest(calm.state.sessionCards, [9000])), "");
});

test("at most three, and a card with no name is left out", () => {
  const c = load();
  for (let i = 1; i <= 5; i++) c.noteSessionCard(card(i, "T" + i), true, 1000 * i);
  c.noteSessionCard({ id: 9, data: { text: "{{c1::x}}" } }, true, 1000);
  c.noteSessionCard({ id: 9, data: { text: "{{c1::x}}" } }, true, 1000);
  const list = c.sessionHardest(c.state.sessionCards, []);
  assert.equal(JSON.stringify(list.map((e) => e.card.id)), "[5,4,3]");
});

test("both answer paths tally; an undone grade restores the tally; both screens have the box", () => {
  assert.match(fn("markCard"), /undo\.tally = \{ before: noteSessionCard\(card, !known, attemptFields\.durationMs\)/);
  assert.match(fn("restoreGradedCard"), /if \(undo\.tally\.before\) state\.sessionCards\[id\] = undo\.tally\.before; else delete state\.sessionCards\[id\];/);
  assert.match(app, /noteSessionCard\(card, !isCorrect, quizAttemptFields\.durationMs\);/);
  assert.match(fn("beginStudySession"), /state\.sessionCards = \{\};/);
  assert.match(html, /id="results-memend">[\s\S]*?<\/div>\s*<div class="session-hard hidden" id="results-hard"><\/div>/);
  assert.match(html, /id="summary-memend">[\s\S]*?<\/div>\s*<div class="session-hard hidden" id="summary-hard"><\/div>/);
  assert.match(fn("showQuizResults"), /renderSessionHard\("results-hard"\)/);
  assert.match(fn("showFlashcardSummary"), /renderSessionHard\("summary-hard"\)/);
  assert.match(fn("setLearnNewButton"), /studyNow\.minutes/);
  for (const k of ["hard.title", "hard.missed", "hard.missedOnce", "hard.slow"]) assert.equal(app.split('"' + k + '":').length - 1, 2, k);
});
