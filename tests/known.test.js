"use strict";
// "You already remember this": a new card whose concept another book taught (cards.known_from,
// sent by KnowledgeApp) says so on its back.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const express = require("express");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const app = express();
app.use(express.static(path.join(root, "client")));
let base, server, browser;
test.before(async () => {
  await new Promise((ok) => { server = app.listen(0, "127.0.0.1", () => { base = "http://127.0.0.1:" + server.address().port; ok(); }); });
  browser = await chromium.launch({ headless: true });
});
test.after(async () => { if (browser) await browser.close(); server.close(); });

for (const lang of ["en", "vi"]) {
  test("a new card shows what was already learnt, as text; a scheduled one does not (" + lang + ")", async () => {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    try {
      await page.goto(base + "/");
      await page.waitForFunction(() => typeof window.knownElsewherePanel === "function");
      const out = await page.evaluate((lang) => {
        applyLanguage(lang);
        const known_from = JSON.stringify({ book: "Naked Statistics", term: "Sampling Error", def: "<img src=x> spread" });
        const el = knownElsewherePanel({ known_from, srs_due_at: null });
        return { text: el.textContent, img: !!el.querySelector("img"),
          scheduled: knownElsewherePanel({ known_from, srs_due_at: 5 }),
          none: knownElsewherePanel({ known_from: null }), bad: knownElsewherePanel({ known_from: "{" }) };
      }, lang);
      assert.ok(out.text.includes(lang === "en" ? "You already remember this from Naked Statistics" : "Bạn đã nhớ ý này từ Naked Statistics"));
      assert.ok(out.text.includes("Sampling Error") && out.text.includes("<img src=x> spread"));
      assert.equal(out.img, false, "a definition is text, never markup");
      assert.deepEqual([out.scheduled, out.none, out.bad], [null, null, null]);
      assert.deepEqual(errors, []);
    } finally { await page.close(); }
  });
}

test("stored per linked card for its owner, null clears, and the panel is on the flashcard back", () => {
  const read = (...p) => fs.readFileSync(path.join(root, ...p), "utf8");
  const route = read("server", "routes", "integrations.js");
  const handler = route.slice(route.indexOf('router.post("/known"'), route.indexOf("// GET /api/integrations/knowledge/classes"));
  assert.match(handler, /k\.from === null \|\|/);
  assert.match(handler, /classes\.user_id = \?/);
  assert.match(read("server", "db.js"), /ALTER TABLE cards ADD COLUMN known_from TEXT/);
  assert.match(read("client", "app.js"), /var fcKnown = knownElsewherePanel\(card\);\n  if \(fcKnown\) expContainer\.appendChild\(fcKnown\);/);
});
