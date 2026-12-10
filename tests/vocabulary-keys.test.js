const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "client", "index.html"), "utf8");

test("N on the Vocabulary screen opens Add word, and the keymap lists it", function() {
  const start = app.indexOf('else if (screen === "vocabulary") {');
  assert.ok(start >= 0, "missing the vocabulary key branch");
  const branch = app.slice(start, app.indexOf("\n  }", start));
  assert.match(branch, /e\.key === "n" \|\| e\.key === "N"\) \{ e\.preventDefault\(\); openAddVocabularyModal\(\); \}/);
  assert.match(html, /keymap-section-title" data-i18n="vocabulary\.screenTitle"[\s\S]{0,200}<kbd class="kbd">N<\/kbd><span data-i18n="vocabulary\.add">/);
});
