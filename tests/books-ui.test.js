"use strict";
// My books: the job list rendered from sample server answers in a real browser. The page here
// is the static client (local mode), so the server-only link and menu item stay hidden.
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

const now = Math.floor(Date.now() / 1000);
const jobs = [
  { id: "kj_q", filename: "AWS.pdf", status: "queued", created_at: now },
  { id: "kj_r", filename: "PMP Prep.epub", status: "running", step: "2/5 P2 · writing", done_units: 30, total_units: 120,
    pages: 240, pages_status: "reserved", created_at: now - 60 },
  { id: "kj_d", filename: "Notes.md", status: "done", class_id: "cls9", pages: 12, pages_status: "committed",
    created_at: now - 3600, finished_at: now - 1800 },
  { id: "kj_f", filename: "<b>Bad</b>.pdf", status: "failed", error: "The gateway is down", pages: 80,
    pages_status: "refunded", created_at: now - 7200, finished_at: now - 7000, retryable: true },
  { id: "kj_o", filename: "Old.pdf", status: "failed", error: "x", created_at: now - 9000, finished_at: now - 9000, retryable: false },
];

test("every books string exists in both languages", () => {
  const app = require("fs").readFileSync(path.join(root, "client", "app.js"), "utf8");
  const keys = new Set(app.match(/"books\.[A-Za-z0-9.]*[A-Za-z0-9]"/g));
  assert.ok(keys.size > 20);
  for (const k of keys) if (!/stage\.$|status\.$/.test(k)) assert.equal(app.split(k + ":").length - 1, 2, k);
});

for (const lang of ["en", "vi"]) {
  test("My books shows each book's state, its step in plain words and the right action (" + lang + ")", async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    try {
      await page.goto(base + "/");
      await page.waitForFunction(() => typeof window.renderBooks === "function");
      const out = await page.evaluate(({ lang, jobs }) => {
        applyLanguage(lang);
        showScreen("books");
        renderBooksPages({ limit: 500, used: 320, remaining: 180, resetsAt: 1 });
        renderBooks(jobs);
        const rows = [...document.querySelectorAll(".book-row")];
        return {
          rows: rows.map((r) => ({
            name: r.querySelector(".book-name").textContent, pill: r.querySelector(".book-pill").textContent,
            meta: (r.querySelector(".book-meta") || {}).textContent || "",
            buttons: [...r.querySelectorAll("button")].map((b) => b.textContent),
            error: (r.querySelector(".book-error") || {}).textContent || "",
          })),
          injected: !!document.querySelector(".book-name b"),
          badge: document.getElementById("sidebar-books-badge").textContent,
          left: document.getElementById("books-left-num").textContent,
          bar: document.getElementById("books-bar-fill").style.width,
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          link: document.getElementById("sidebar-books-link").classList.contains("hidden"),
          menu: document.getElementById("btn-book-to-cards").classList.contains("hidden"),
          stages: ["1/5 P1 · inventory", "sending cards to FlashcardApp", "", "4/5 lessons · lessons", "2/5 P2 · merge"].map((s) => bookStage(s)),
        };
      }, { lang, jobs });
      const en = lang === "en";
      assert.deepEqual(out.rows.map((r) => r.pill), en ? ["Waiting", "Making cards", "Done", "Failed", "Failed"] : ["Đang chờ", "Đang tạo thẻ", "Xong", "Lỗi", "Lỗi"]);
      assert.deepEqual(out.rows[0].buttons, [en ? "Cancel" : "Huỷ"]);
      assert.match(out.rows[1].meta, en ? /^Step 2\/5 · writing definitions · 30\/120 · 240 pages$/ : /^Bước 2\/5 · viết định nghĩa · 30\/120 · 240 trang$/);
      assert.deepEqual(out.rows[1].buttons, [en ? "Stop" : "Dừng"]);
      assert.deepEqual(out.rows[2].buttons, en ? ["Open class", "Delete"] : ["Mở lớp", "Xoá"]);
      assert.deepEqual(out.rows[3].buttons, en ? ["Try again", "Delete"] : ["Thử lại", "Xoá"]);
      assert.deepEqual(out.rows[4].buttons, [en ? "Delete" : "Xoá"], "a book no longer stored cannot be retried");
      assert.match(out.rows[3].meta, en ? /80 pages returned/ : /Đã hoàn 80 trang/);
      assert.equal(out.rows[3].error, "The gateway is down");
      assert.equal(out.rows[3].name, "<b>Bad</b>.pdf");
      assert.equal(out.injected, false, "a file name is text, never markup");
      assert.equal(out.badge, "2", "the badge counts waiting and running books");
      assert.equal(out.left, "180");
      assert.equal(out.bar, "64%");
      assert.equal(out.overflow, false);
      assert.deepEqual(out.stages.map((s) => [s.n, s.key]), [[1, "read"], [5, "send"], [1, "start"], [4, "lessons"], [2, "merge"]]);
      assert.ok(out.link && out.menu, "server-only entries stay hidden in local mode");
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  });
}
