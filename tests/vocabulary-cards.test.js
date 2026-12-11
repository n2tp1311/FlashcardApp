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

test("Fetch now: hidden without a worker; waiting, running, done and failed each say so; a phone keeps it on screen", async () => {
  const page = await open(360);
  try {
    const now = Math.floor(Date.now() / 1000);
    const out = await page.evaluate((now) => {
      const btn = document.getElementById("btn-vocabulary-fetch"), box = document.getElementById("vocabulary-fetch-status");
      const look = () => ({ btn: btn.classList.contains("hidden") ? null : btn.textContent, disabled: btn.disabled,
        box: box.classList.contains("hidden") ? null : box.textContent, cls: box.className });
      const at = (job) => { state.vocabularyFetch = { on: true, job }; renderVocabularyFetch(); return look(); };
      state.vocabularyFetch = { on: false }; renderVocabularyFetch();
      const off = look();
      const ready = at(null);
      const queued = at({ status: "queued", created_at: now - 10, now, workerUp: true });
      const offline = at({ status: "queued", created_at: now - 75, now, workerUp: false });
      const still = at({ status: "queued", created_at: now - 300 });
      const running = at({ status: "running", created_at: now - 20, done_units: 3, total_units: 8 });
      const done = at({ status: "done", finished_at: now - 30, nextAt: now + 570, done_units: 8, total_units: 8 });
      const partial = at({ status: "done", finished_at: now - 30, nextAt: now + 570, done_units: 6, total_units: 8 });
      const failed = at({ status: "failed", finished_at: now - 30, error: "The model did not answer." });
      const old = at({ status: "done", finished_at: now - 4000, nextAt: null, done_units: 8, total_units: 8 });
      const r = btn.getBoundingClientRect();
      return { off, ready, queued, offline, still, running, done, partial, failed, old,
        fits: r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth };
    }, now);
    assert.equal(out.off.btn, null);
    assert.deepEqual([out.ready.btn, out.ready.disabled, out.ready.box], ["Fetch now", false, null]);
    assert.match(out.queued.box, /^Waiting for KnowledgeApp…Queued 10 s ago\. KnowledgeApp picks it up within 30 seconds\.Cancel$/);
    assert.match(out.offline.box, /^KnowledgeApp is offlineQueued 1 min ago\. It starts when/);
    assert.equal(out.queued.disabled, true);
    assert.match(out.still.box, /^Still waiting for KnowledgeApp/);
    assert.match(out.running.box, /Adding words… 3 of 8/);
    assert.match(out.done.box, /^8 words added/);
    assert.match(out.done.cls, /\bok\b/);
    assert.deepEqual([out.done.btn, out.done.disabled], ["Fetch again in 10 min", true]);
    assert.match(out.partial.box, /6 words added2 could not be defined/);
    assert.match(out.failed.box, /Couldn't fetch the wordsThe model did not answer\. Your words are still here\./);
    assert.equal(out.failed.disabled, false, "a failed fetch can be pressed again at once");
    assert.deepEqual([out.old.box, out.old.btn], [null, "Fetch now"]);
    assert.ok(out.fits);
  } finally { await page.close(); }
});

test("pressing Fetch now starts it, Cancel stops it, and the words reload once it ends", async () => {
  const page = await open(1280);
  try {
    const out = await page.evaluate(async () => {
      const calls = [];
      let job = null;
      store.getVocabularyFetch = () => { calls.push("get"); return Promise.resolve({ job }); };
      store.startVocabularyFetch = () => { calls.push("post"); job = { status: "queued", created_at: Date.now() / 1000 }; return Promise.resolve({ job }); };
      store.cancelVocabularyFetch = () => { calls.push("delete"); job = Object.assign({}, job, { status: "cancelled" }); return Promise.resolve({ job }); };
      let reloads = 0;
      const get = store.getVocabularyRequests;
      store.getVocabularyRequests = () => { reloads++; return get(); };
      await loadVocabularyFetch();
      document.getElementById("btn-vocabulary-fetch").click();
      await new Promise((r) => setTimeout(r, 0));
      const waiting = document.getElementById("vocabulary-fetch-status").textContent;
      document.querySelector("#vocabulary-fetch-status .btn").click();
      await new Promise((r) => setTimeout(r, 0));
      const cancelled = document.getElementById("vocabulary-fetch-status").classList.contains("hidden");
      job = { status: "running", created_at: 1 };
      await loadVocabularyFetch();
      job = { status: "done", finished_at: Date.now() / 1000, done_units: 3, total_units: 3 };
      await loadVocabularyFetch();
      return { calls, waiting, cancelled, reloads };
    });
    assert.deepEqual(out.calls, ["get", "post", "delete", "get", "get"]);
    assert.match(out.waiting, /^Waiting for KnowledgeApp/);
    assert.ok(out.cancelled);
    assert.equal(out.reloads, 1, "the list reloads when a fetch it watched ends");
  } finally { await page.close(); }
});
