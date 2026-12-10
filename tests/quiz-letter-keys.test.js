const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "client", "index.html"), "utf8");

// Runs the quiz branch's first lines (key → option number) on a key event.
function optionFor(ev) {
  const start = app.indexOf('else if (screen === "quiz") {');
  const body = app.slice(app.indexOf("\n", start) + 1, app.indexOf("    var quizNextBtn", start));
  const ctx = { e: Object.assign({ ctrlKey: false, metaKey: false, altKey: false }, ev) };
  vm.createContext(ctx);
  vm.runInContext(app.match(/var QUIZ_LETTER_KEYS = .*;/)[0] + body + "; this.num = num;", ctx);
  return ctx.num;
}

test("Q W A S pick options 1-4, either case; numbers still work", function() {
  assert.deepEqual(["q", "w", "a", "s", "Q", "S"].map(k => optionFor({ key: k })), [1, 2, 3, 4, 1, 4]);
  assert.equal(optionFor({ key: "3" }), 3);
  assert.ok(Number.isNaN(optionFor({ key: "x" })));
});

test("Cmd+W, Ctrl+Q and Alt+A are not answers", function() {
  assert.ok(Number.isNaN(optionFor({ key: "w", metaKey: true })));
  assert.ok(Number.isNaN(optionFor({ key: "q", ctrlKey: true })));
  assert.ok(Number.isNaN(optionFor({ key: "a", altKey: true })));
});

test("the keyboard map lists Q W A S", function() {
  assert.match(html, /<kbd class="kbd">Q<\/kbd> <kbd class="kbd">W<\/kbd> <kbd class="kbd">A<\/kbd> <kbd class="kbd">S<\/kbd>/);
});
