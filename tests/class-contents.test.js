"use strict";
// The class screen as a book's contents page: a sentence saying where the reader is (the first
// lesson in book order with cards due or unlearned), a Continue the book button, that lesson's
// row outlined, and every row filled with ink by its mastered share.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
function fn(name) {
  const start = app.indexOf("\nfunction " + name + "(");
  assert.ok(start >= 0, name);
  return app.slice(start, app.indexOf("\n}\n", start) + 3);
}
function load() {
  const ctx = {
    state: {},
    t: (k, v) => k + (v ? "|" + Object.keys(v).map((x) => x + "=" + v[x]).join(",") : ""),
    escHtml: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;")
  };
  vm.createContext(ctx);
  vm.runInContext("var ETA_FALLBACK_MS = { flashcard: 10000, quiz: 15000 }; var LESSON_CHAPTER_SEP = ' — ';" +
    ["sortLessons", "splitLessonTitle", "classContinueLesson", "classHeadHtml", "inStudyTotal"].map(fn).join(""), ctx);
  return ctx;
}
const prog = (mastered, known, learning, fresh) => ({ total: mastered + known + learning + fresh, known: mastered + known, mastery: { mastered, known, learning, new: fresh } });
// Listed out of book order on purpose: sort_order decides.
const lessons = [
  { id: 3, title: "Optimization — Momentum", sort_order: 3 },
  { id: 1, title: "Linear Algebra — Norms", sort_order: 1 },
  { id: 2, title: "Probability — Bayes", sort_order: 2 }
];

test("the current lesson is the first in book order with due, new or learning cards", () => {
  const c = load();
  const progress = { 1: prog(10, 0, 0, 0), 2: prog(4, 2, 0, 3), 3: prog(0, 0, 0, 9) };
  const cur = c.classContinueLesson(lessons, { dueCounts: { 3: 5 } }, progress);
  assert.equal(cur.lesson.id, 2);
  assert.deepEqual([cur.idx, cur.of, cur.due, cur.fresh], [1, 3, 0, 3]);
  assert.equal(c.classContinueLesson(lessons, { dueCounts: {} }, { 1: prog(5, 0, 0, 0), 2: prog(5, 0, 0, 0), 3: prog(5, 0, 0, 0) }), null);
});

test("the sentence names the lesson's topic, says due before new, and the button carries the time", () => {
  const c = load();
  const progress = { 1: prog(10, 0, 0, 0), 2: prog(4, 2, 0, 3), 3: prog(0, 0, 0, 9) };
  const out = c.classHeadHtml(c.classContinueLesson(lessons, { dueCounts: { 2: 18 } }, progress));
  assert.match(out, /class-head-where">classHead\.where\|n=2,total=3</);
  assert.match(out, /<h3 class="class-head-line">classHead\.due\|lesson=Bayes,n=18<\/h3>/);
  // 18 cards at the 10 s fallback.
  assert.match(out, /data-continue-lesson="2">.*classHead\.continue.*studyNow\.minutes\|n=3/);
  const fresh = c.classHeadHtml(c.classContinueLesson(lessons, {}, progress));
  assert.match(fresh, /classHead\.new\|lesson=Bayes,n=3/);
  assert.match(c.classHeadHtml(null), /class-head is-done.*classHead\.done/);
  assert.doesNotMatch(c.classHeadHtml(null), /button/);
});

test("both languages have every head string", () => {
  for (const k of ["classHead.where", "classHead.due", "classHead.new", "classHead.learning", "classHead.done", "classHead.continue"]) {
    assert.equal(app.split('"' + k + '":').length - 1, 2, k);
  }
});

test("rows fill with ink by mastered share; the current one is outlined; the head fits a phone", async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    for (const width of [1100, 360]) {
      const p = await browser.newPage({ viewport: { width, height: 800 } });
      const c = load();
      const head = c.classHeadHtml({ lesson: { id: 7, title: "Numerical Computation — Overflow and Underflow in Long Names" }, idx: 5, of: 20, due: 118, fresh: 0, learning: 0 });
      await p.setContent("<!doctype html><body style='margin:0;padding:12px'><div id='class-head'>" + head + "</div>" +
        "<div class='lesson-list'><div class='lesson-item' style='--ink:40%'><div class='lesson-info'>A</div></div>" +
        "<div class='lesson-item is-current'><div class='lesson-info'>B</div></div></div></body>");
      await p.addStyleTag({ path: path.join(root, "client", "style.css") });
      const r = await p.evaluate(() => {
        const [a, b] = document.querySelectorAll(".lesson-item");
        return { inkA: getComputedStyle(a).backgroundImage, inkB: getComputedStyle(b).backgroundImage, outline: getComputedStyle(b).boxShadow,
          goH: document.querySelector(".class-head-go").getBoundingClientRect().height,
          overflow: [...document.querySelectorAll("*")].filter((el) => el.getBoundingClientRect().right > innerWidth + 0.5).map((el) => el.className).join(", ") };
      });
      await p.close();
      assert.match(r.inkA, /linear-gradient.* 40%/, "ink stops at the mastered share");
      assert.match(r.inkB, /linear-gradient.* 0%/, "no --ink, no ink");
      assert.match(r.outline, /inset/);
      assert.ok(r.goH >= 44, "Continue is a full touch target");
      assert.equal(r.overflow, "", width + "px: nothing overflows");
    }
  } finally { await browser.close(); }
});
