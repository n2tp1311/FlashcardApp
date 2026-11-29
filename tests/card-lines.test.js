const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

test("a card back written on several lines keeps them", () => {
  const css = fs.readFileSync(path.join(__dirname, "../client/style.css"), "utf8");
  assert.match(css, /#fc-back-content \{ white-space: pre-line; \}/);
});
