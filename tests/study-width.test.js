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
