"use strict";
// Skim the chapter first: before a flashcard session with three or more new term cards, their
// terms in book order under a heading per lesson, with Start, Skip and a per-class off switch.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "client", "index.html"), "utf8");
function fn(name) {
  const start = app.indexOf("\nfunction " + name + "(");
  assert.ok(start >= 0, name);
  return app.slice(start, app.indexOf("\n}\n", start) + 3);
}
function load(stored) {
  const store = { "fc-skim-off": stored };
  const ctx = {
    state: { studyScope: { lessons: [{ id: "l1", class_id: "k9", title: "Optimization — Momentum" }, { id: "l2", class_id: "k9", title: "Optimization — Adaptive rates" }] } },
    t: (k, v) => k + (v ? "|" + Object.keys(v).map((x) => x + "=" + v[x]).join(",") : ""),
    escHtml: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"),
    localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } },
    store
  };
  vm.createContext(ctx);
  vm.runInContext("var SKIM_MIN = 3, SKIM_SHOW = 40, SKIM_DEF_WORDS = 12, SKIM_OFF_KEY = 'fc-skim-off'; var LESSON_CHAPTER_SEP = ' — ';" +
    ["skimCards", "skimClassKey", "skimOff", "setSkimOff", "skimHalfLine", "skimHtml", "splitLessonTitle"].map(fn).join(""), ctx);
  return ctx;
}
const card = (id, lesson, term, def, seen) => ({ id, lesson_id: lesson, format: "term-def", data: { term, def }, last_studied_at: seen ? 1 : null });
const cards = [
  card("a", "l1", "Momentum", "An average of past gradients that keeps the update moving in a steady direction across many steps."),
  card("b", "l1", "Nesterov momentum", "Momentum with the gradient taken after the step."),
  card("r", "l1", "Seen before", "x", true),
  card("c", "l2", "AdaGrad", "Scales each step by the sum of past squared gradients.")
];

test("only new term cards, and only three or more", () => {
  const c = load();
  assert.equal(c.skimCards(cards).map((x) => x.id).join(), "a,b,c");
  assert.equal(c.skimCards(cards.slice(0, 3)).length, 0, "two new cards: no skim");
  assert.equal(c.skimClassKey(c.skimCards(cards)), "k9");
  const graded = cards.map((x) => Object.assign({}, x, x.id === "a" ? { fsrs_last_review_at: 5 } : {}));
  assert.equal(c.skimCards(graded).length, 0, "graded in this page (a retry): not new any more");
});

test("a heading per lesson, numbered; each term with half a line of its definition", () => {
  const c = load();
  const out = c.skimHtml(c.skimCards(cards), c.state.studyScope.lessons);
  assert.deepEqual([...out.matchAll(/<span class="skim-sec-n">(\d)<\/span>([^<]+)<\/h3>/g)].map((m) => m[1] + " " + m[2]), ["1 Momentum", "2 Adaptive rates"]);
  assert.match(out, /<li><b>Momentum<\/b><span>An average of past gradients that keeps the update moving in a…<\/span><\/li>/);
  assert.match(out, /<li><b>AdaGrad<\/b><span>Scales each step by the sum of past squared gradients\.<\/span>/);
});

test("the off switch is per class and survives a reload", () => {
  const c = load();
  assert.equal(c.skimOff("k9"), false);
  c.setSkimOff("k9", true);
  c.setSkimOff("k2", true);
  c.setSkimOff("k2", false);
  assert.equal(c.store["fc-skim-off"], '["k9"]');
  assert.equal(load('["k9"]').skimOff("k9"), true);
  assert.equal(load("not json").skimOff("k9"), false, "a broken value reads as on");
});

test("wired: flashcard sessions (not cram) go through the skim; Start and Skip both begin", () => {
  assert.match(fn("launchStudy"), /var skim = state\.cram \? \[\] : skimCards\(filtered\);\n    if \(skim\.length && !skimOff\(skimClassKey\(skim\)\)\) showSkim\(skim\); else startFlashcards\(\);/);
  assert.match(app, /\["btn-skim-start", "btn-skim-skip"\]\.forEach\(function\(id\) \{\n  document\.getElementById\(id\)\.addEventListener\("click", function\(\) \{ startFlashcards\(\); \}\);/);
  assert.match(html, /<div id="screen-skim" class="screen">[\s\S]*?id="btn-skim-start"[\s\S]*?id="btn-skim-skip"[\s\S]*?id="skim-off"/);
  for (const k of ["skim.title", "skim.lead", "skim.start", "skim.skip", "skim.off", "skim.more"]) assert.equal(app.split('"' + k + '":').length - 1, 2, k);
});

test("fits a phone: no sideways scroll, buttons are touch targets", async () => {
  const c = load();
  const long = cards.concat([card("d", "l2", "Supercalifragilisticexpialidociousoptimizer", "w ".repeat(40))]);
  const body = html.slice(html.indexOf('<div id="screen-skim"'), html.indexOf("<!-- ===== SCREEN: Quiz Results"));
  const browser = await chromium.launch({ headless: true });
  try {
    const p = await browser.newPage({ viewport: { width: 360, height: 700 } });
    await p.setContent("<!doctype html><body>" + body.replace('<div class="skim-list" id="skim-list"></div>', '<div class="skim-list" id="skim-list">' + c.skimHtml(c.skimCards(long), c.state.studyScope.lessons) + "</div>") + "</body>");
    await p.addStyleTag({ path: path.join(root, "client", "style.css") });
    await p.addStyleTag({ content: "#screen-skim { display: block !important; }" });
    const r = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth,
      h: Math.min(...[...document.querySelectorAll(".skim-actions .btn")].map((b) => b.getBoundingClientRect().height)) }));
    await p.close();
    assert.equal(r.wide, false);
    assert.ok(r.h >= 44);
  } finally { await browser.close(); }
});
