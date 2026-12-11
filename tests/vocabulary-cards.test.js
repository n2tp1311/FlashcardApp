"use strict";
// The Vocabulary screen as word cards (option B of the preview): a count bar, the saved word
// marked in its sentence, and a quiet delete that leaves at once and can be undone.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const express = require("express");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
let base, listener, browser;
test.before(async () => {
  await new Promise((ok) => {
    const server = express();
    server.use(express.static(path.join(root, "client")));
    listener = server.listen(0, "127.0.0.1", () => { base = "http://127.0.0.1:" + listener.address().port; ok(); });
  });
  browser = await chromium.launch({ headless: true });
});
test.after(async () => { if (browser) await browser.close(); listener.close(); });

const words = [
  { id: "a", selected_text: "expel", context_text: "They voted to Expel two members.", source_class_name: "English", source_lesson_title: "L3" },
  { id: "b", selected_text: "apt", context_text: "" },
  { id: "c", selected_text: "relinquish", context_text: "Nobody would give it up." },
];

async function open(width) {
  const page = await browser.newPage({ viewport: { width, height: 800 }, isMobile: false });
  await page.goto(base + "/");
  await page.waitForFunction(() => typeof window.renderVocabularyQueue === "function");
  await page.evaluate((words) => {
    applyLanguage("en");
    showScreen("vocabulary");
    window.deleted = [];
    store.deleteVocabularyRequest = (id) => { window.deleted.push(id); return Promise.resolve(); };
    store.getVocabularyRequests = () => Promise.resolve({ requests: window.serverWords });
    window.serverWords = words.slice();
    state.vocabularyRequests = words.slice();
    renderVocabularyQueue();
  }, words);
  return page;
}

test("count bar, marked word in context, and an icon delete with a name", async () => {
  const page = await open(1280);
  try {
    const out = await page.evaluate(() => ({
      count: document.getElementById("vocabulary-count").textContent,
      waiting: document.getElementById("vocabulary-waiting").textContent,
      mark: document.querySelector(".vocabulary-request mark").textContent,
      noContext: document.querySelectorAll(".vocabulary-request")[1].querySelector(".vocabulary-request-context"),
      unmarked: document.querySelectorAll(".vocabulary-request")[2].querySelector("mark"),
      label: document.querySelector(".vocabulary-request-delete").getAttribute("aria-label"),
      perRow: new Set([...document.querySelectorAll(".vocabulary-request")].map((e) => e.getBoundingClientRect().top)).size,
      addPrimary: document.getElementById("btn-vocabulary-add").classList.contains("btn-primary"),
    }));
    assert.equal(out.count, "3");
    assert.equal(out.waiting, "3 words waiting to be defined");
    assert.equal(out.mark, "Expel", "the match ignores case and keeps the sentence's own spelling");
    assert.equal(out.noContext, null);
    assert.equal(out.unmarked, null, "a sentence without the word is shown as it is");
    assert.equal(out.label, "Delete ‘expel’");
    assert.equal(out.perRow, 1, "three cards share one row on a desktop");
    assert.equal(out.addPrimary, false);
  } finally { await page.close(); }
});

test("delete leaves at once, Undo brings it back and nothing is deleted", async () => {
  const page = await open(390);
  try {
    await page.evaluate(() => { window.VOCABULARY_UNDO_MS = 1500; });
    await page.click('[aria-label="Delete ‘apt’"]');
    assert.equal(await page.locator(".vocabulary-request").count(), 2);
    assert.match(await page.locator("#toast").textContent(), /Removed ‘apt’Undo/);
    await page.click("#toast .toast-btn");
    await page.waitForFunction(() => document.querySelectorAll(".vocabulary-request").length === 3);
    await page.waitForTimeout(1700);
    assert.deepEqual(await page.evaluate(() => window.deleted), []);
  } finally { await page.close(); }
});

test("without Undo the word is deleted on the server; a phone shows one card a row inside the screen", async () => {
  const page = await open(360);
  try {
    await page.evaluate(() => { window.VOCABULARY_UNDO_MS = 50; });
    const fit = await page.evaluate(() => {
      const r = [...document.querySelectorAll(".vocabulary-request")].map((e) => e.getBoundingClientRect());
      return { oneCol: new Set(r.map((x) => x.left)).size === 1, inside: r.every((x) => x.right <= innerWidth),
               scroll: document.documentElement.scrollWidth > innerWidth,
               target: document.querySelector(".vocabulary-request-delete").getBoundingClientRect().width };
    });
    assert.ok(fit.oneCol && fit.inside && !fit.scroll, JSON.stringify(fit));
    assert.ok(fit.target >= 40);
    await page.click('[aria-label="Delete ‘expel’"]');
    await page.waitForFunction(() => window.deleted.length === 1);
    assert.deepEqual(await page.evaluate(() => window.deleted), ["a"]);
  } finally { await page.close(); }
});
