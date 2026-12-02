const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "client", "index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "client", "style.css"), "utf8");

function fn(name) {
  const start = app.indexOf("\nfunction " + name + "(");
  assert.ok(start >= 0, "missing " + name);
  return app.slice(start, app.indexOf("\n}\n", start) + 3);
}

function load(stored, throws) {
  const attrs = {};
  const items = ["narrow", "medium", "wide"].map(function(w) {
    const a = {};
    return { dataset: { width: w }, a, setAttribute: function(k, v) { a[k] = v; } };
  });
  const ctx = {
    localStorage: { getItem: function() { if (throws) throw new Error("blocked"); return stored; } },
    document: {
      documentElement: { setAttribute: function(k, v) { attrs[k] = v; } },
      querySelectorAll: function() { return items; },
    },
  };
  vm.createContext(ctx);
  vm.runInContext("var STUDY_WIDTHS = [\"narrow\", \"medium\", \"wide\"];" + fn("studyWidth") + fn("applyStudyWidth"), ctx);
  return { ctx, attrs, items };
}

test("the width is Medium unless another was chosen", function() {
  assert.equal(load(null).ctx.studyWidth(), "medium");
  assert.equal(load("narrow").ctx.studyWidth(), "narrow");
  assert.equal(load("wide").ctx.studyWidth(), "wide");
  assert.equal(load("huge").ctx.studyWidth(), "medium");
  assert.equal(load(null, true).ctx.studyWidth(), "medium");
});

test("applying the width tags the screen and checks one menu row", function() {
  const n = load("narrow");
  n.ctx.applyStudyWidth();
  assert.equal(n.attrs["data-study-width"], "narrow");
  assert.deepEqual(n.items.map(function(i) { return i.a["aria-checked"]; }), ["true", "false", "false"]);
});

test("both study menus offer three widths in both languages and the CSS sizes each", function() {
  for (const w of ["narrow", "medium", "wide"]) {
    const rows = html.match(new RegExp('class="dropdown-item study-width-item" data-width="' + w + '"', "g")) || [];
    assert.equal(rows.length, 2, "quiz and flashcard menus both offer " + w);
  }
  for (const k of ["quiz.width", "quiz.widthNarrow", "quiz.widthMedium", "quiz.widthWide"]) {
    assert.equal((app.match(new RegExp('"' + k.replace(".", "\\.") + '":', "g")) || []).length, 2, k);
  }
  assert.match(css, /html\[data-study-width="medium"\] \{ --study-col: 960px; \}/);
  assert.match(css, /html\[data-study-width="narrow"\] \{ --study-col: 720px; \}/);
  // Wide has no --study-col, so the columns keep the old max-width: none.
  assert.match(css, /html\[data-study-width\] :is\([^)]*\.quiz-container[^)]*\.fc-scene|html\[data-study-width\] :is\(\.fc-scene[^)]*\.quiz-container[^)]*\) \{ max-width: var\(--study-col, none\)/);
  assert.match(css, /html\[data-study-width\] \.memstrip \{ width: 100%; box-sizing: border-box; \}/);
  assert.match(css, /html\[data-study-width="narrow"\] \.quiz-options\.grid-mode:not\(\.tf-mode\) \{ grid-auto-flow: row; grid-template-columns: 1fr 1fr; \}/);
  assert.match(app, /applyStudyWidth\(\);\n\ndocument\.getElementById\("btn-quiz-voice"\)/);
});

// The CSS checks above passed while the memory strip shrank to its dots in a real browser:
// these measure what the learner sees.
const express = require("express");
const { chromium } = require("playwright");

const MCQ = [{ id: "q", lesson_id: "l", format: "mcq", data: { question: "Which idea explains the setup?", correct: "Workload identity and least privilege", distractors: ["Infrastructure as code", "Managed identities and RBAC", "CI/CD workflow scope"] } }];
const CARD = [{ id: "f", lesson_id: "l", format: "term-def", data: { term: "least privilege", def: "Grant only the access a job needs." } }];

async function measure(base, browser, viewport, width) {
  const page = await browser.newPage({ viewport: { width: viewport, height: 900 } });
  const errors = []; page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "/");
  await page.waitForFunction(() => typeof window.startQuiz === "function");
  const r = await page.evaluate(({ width, mcq, card }) => {
    const width_ = (sel) => document.querySelector(sel).getBoundingClientRect().width;
    localStorage.setItem("fc-quiz-layout", "grid");
    localStorage.setItem("fc-study-width", width);
    applyStudyWidth(); applyQuizLayout();
    state.currentLesson = { id: "l", title: "Quiz", format: "mcq" }; state.quizCards = mcq; startQuiz();
    document.getElementById("quiz-memstrip").classList.remove("hidden");
    const quiz = { col: width_(".quiz-container"), strip: width_("#quiz-memstrip"),
                   row: getComputedStyle(document.querySelector("#quiz-options")).gridTemplateColumns.split(" ").length };
    state.studyCards = card; state.studyIndex = 0; startFlashcards();
    document.getElementById("fc-memstrip").classList.remove("hidden");
    return { quiz, card: width_(".fc-scene"), fcStrip: width_("#fc-memstrip") };
  }, { width, mcq: MCQ, card: CARD });
  await page.close();
  assert.deepEqual(errors, []);
  return r;
}

test("each width sizes the quiz, the flashcard and both memory strips in a real browser", async function() {
  const app = express(); app.use(express.static(path.join(root, "client")));
  const listener = await new Promise((ok) => { const l = app.listen(0, "127.0.0.1", () => ok(l)); });
  const base = "http://127.0.0.1:" + listener.address().port;
  const browser = await chromium.launch({ headless: true });
  try {
    // At 1440px the column is the chosen width; Wide is the window less the 16px gutters.
    for (const [width, px, tiles] of [["narrow", 720, 2], ["medium", 960, 4], ["wide", 1408, 4]]) {
      const r = await measure(base, browser, 1440, width);
      assert.equal(r.quiz.col, px, width + " quiz column");
      assert.equal(r.quiz.strip, px, width + " quiz memory strip");
      assert.equal(r.quiz.row, tiles, width + " answer tiles per row");
      assert.equal(r.card, px, width + " flashcard");
      assert.equal(r.fcStrip, px, width + " flashcard memory strip");
    }
    // Below 1024px the choice does nothing: the strip spans the screen as before.
    const narrow = await measure(base, browser, 900, "narrow");
    assert.equal(narrow.quiz.strip, 868);
  } finally {
    await browser.close(); listener.close();
  }
});
