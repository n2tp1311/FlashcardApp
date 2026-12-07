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
  { id: "kj_q", filename: "AWS.pdf", name: "AWS", language: "Vietnamese", notes: "Skip code.", status: "queued", created_at: now },
  // 47 minutes in, step 2 began after 7, merge 1,000 of 1,449: 7 + 8 + 41 x 0.69 = 43% of the run.
  { id: "kj_r", filename: "PMP Prep.epub", status: "running", step: "2/5 P2 · merge", done_units: 1000, total_units: 1449,
    pages: 240, pages_status: "reserved", created_at: now - 2900, started_at: now - 47 * 60,
    step_started: JSON.stringify([now - 47 * 60, now - 40 * 60]) },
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
  for (const k of keys) if (!/\.$/.test(k)) assert.equal(app.split(k + ":").length - 1, 2, k);
});

for (const lang of ["en", "vi"]) {
  test("My books shows each book's state, its step in plain words and the right action (" + lang + ")", async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    try {
      await page.goto(base + "/");
      await page.waitForFunction(() => typeof window.renderBooks === "function");
      const out = await page.evaluate(async ({ lang, jobs }) => {
        applyLanguage(lang);
        showScreen("books");
        renderBooksPages({ limit: 500, used: 320, remaining: 180, resetsAt: 1 });
        renderBooks(jobs);
        const rows = [...document.querySelectorAll(".book-row")];
        // Every number sits above the line that joins it to the next step.
        const covered = [...document.querySelectorAll(".book-step-dot")].filter((d) => {
          const r = d.getBoundingClientRect();
          return r.width && !d.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
        }).length;
        return {
          covered,
          rows: rows.map((r) => ({
            name: r.querySelector(".book-name").textContent, pill: r.querySelector(".book-pill").textContent,
            meta: (r.querySelector(".book-meta") || {}).textContent || "",
            steps: [...r.querySelectorAll(".book-step")].map((s) => [s.className.replace("book-step", "").trim(),
              s.querySelector(".book-step-state").textContent]),
            subs: [...r.querySelectorAll(".book-sub")].map((s) => s.textContent),
            totals: (r.querySelector(".book-totals") || {}).textContent || "",
            buttons: [...r.querySelectorAll("button")].map((b) => b.textContent),
            chips: [...r.querySelectorAll(".book-chip")].map((c) => c.textContent),
            error: (r.querySelector(".book-error") || {}).textContent || "",
          })),
          confirm: await (async () => {
            let sent = null;
            store.uploadBook = (file, choice) => { sent = choice; return Promise.resolve({}); };
            store.getBookJobs = () => Promise.resolve(jobs);
            uploadBookFile(new File([new Uint8Array(2.5 * 1048576)], "Designing_Data (z-lib.org).epub"));
            const form = document.getElementById("books-confirm");
            const out = { drop: document.getElementById("books-drop").classList.contains("hidden"),
              form: form.classList.contains("hidden"), name: document.getElementById("books-name").value,
              language: document.getElementById("books-language").value, notes: document.getElementById("books-notes").value,
              file: document.getElementById("books-confirm-file").textContent,
              options: document.getElementById("books-language").options.length };
            if (sent) throw new Error("sent before Make cards");
            document.getElementById("books-name").value = "My DDIA";
            document.getElementById("books-language").value = "English";
            sendBookFile();
            await new Promise((r) => setTimeout(r, 50));
            out.sent = sent;
            out.after = [document.getElementById("books-drop").classList.contains("hidden"), form.classList.contains("hidden")];
            return out;
          })(),
          injected: !!document.querySelector(".book-name b"),
          badge: document.getElementById("sidebar-books-badge").textContent,
          left: document.getElementById("books-left-num").textContent,
          bar: document.getElementById("books-bar-fill").style.width,
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          link: document.getElementById("sidebar-books-link").classList.contains("hidden"),
          menu: document.getElementById("btn-book-to-cards").classList.contains("hidden"),
          progress: ["1/5 P1 · inventory", "sending cards to FlashcardApp", "starting", "4/5 lessons · grouping chapters",
            "3/5 clean · translating", "3/5 clean · grounding check"].map((s) => {
            const p = bookProgress({ step: s, done_units: 0, total_units: 10 });
            return [p.step, p.subs.map((x) => x.join(":")).join(","), Math.round(p.pct)];
          }),
        };
      }, { lang, jobs });
      const en = lang === "en";
      assert.equal(out.covered, 0, "a step line drawn over a step number");
      assert.deepEqual(out.rows.map((r) => r.pill), en ? ["Waiting", "Making cards", "Done", "Failed", "Failed"] : ["Đang chờ", "Đang tạo thẻ", "Xong", "Lỗi", "Lỗi"]);
      assert.deepEqual(out.rows[0].buttons, [en ? "Cancel" : "Huỷ"]);
      assert.equal(out.rows[0].name, "AWS", "the chosen name, not the file's");
      assert.deepEqual(out.rows[0].chips, en ? ["Vietnamese", "Notes"] : ["Tiếng Việt", "Có ghi chú"]);
      assert.deepEqual(out.rows[2].chips, [], "no chips for a book with neither");
      assert.deepEqual(out.confirm, {
        drop: true, form: false, name: "Designing Data", language: "Vietnamese", notes: "Skip code.",
        file: en ? "Designing_Data (z-lib.org).epub · 2.5 MB" : "Designing_Data (z-lib.org).epub · 2,5 MB",
        options: 9, sent: { name: "My DDIA", language: "English", notes: "Skip code." }, after: [false, true],
      }, "the last book's language and notes come back; nothing is sent until Make cards");
      assert.deepEqual(out.rows[1].steps, en
        ? [["is-done", "7 min"], ["is-current", "running · 40 min"], ["", "~36 min"], ["", "~10 min"], ["", "~2 min"]]
        : [["is-done", "7 phút"], ["is-current", "đang chạy · 40 phút"], ["", "~36 phút"], ["", "~10 phút"], ["", "~2 phút"]]);
      assert.deepEqual(out.rows[1].subs, en ? ["Write definitions ✓", "Merge duplicates 1,000/1,449"] : ["Viết định nghĩa ✓", "Gộp thẻ trùng 1.000/1.449"]);
      assert.equal(out.rows[1].totals, en ? "43% overallabout 1 h 2 min left · running 47 min · 240 pages"
        : "43% toàn bộcòn khoảng 1 giờ 2 phút · đã chạy 47 phút · 240 trang");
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
      assert.deepEqual(out.progress, [
        [0, "concepts:cur", 0],
        [4, "order:done,send:cur", 99],
        [0, "concepts:", 0],
        [3, "group:cur", 89],
        [2, "trim:done,translate:cur,ground:", 57],
        [2, "trim:done,ground:cur", 57]], "an optional part shows only while it runs; the sync is step 5's last part");
      assert.ok(out.link && out.menu, "server-only entries stay hidden in local mode");
      assert.deepEqual(errors, []);
    } finally {
      await page.close();
    }
  });
}

test("a YouTube book shows its source, the auto-caption warning in the reader's language, and a link opens the form unnamed", async () => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.goto(base + "/");
    await page.waitForFunction(() => typeof window.renderBooks === "function");
    const out = await page.evaluate(() => {
      applyLanguage("vi");
      showScreen("books");
      renderBooks([
        { id: "kj_v", filename: "https://youtu.be/a", name: "KL", source_url: "https://youtu.be/a", status: "done",
          notice: JSON.stringify({ auto: ["KL"], skipped: [], playlist: false }), created_at: 1, finished_at: 2 },
        { id: "kj_p", filename: "https://www.youtube.com/playlist?list=PL1", name: "Course", status: "done",
          source_url: "https://www.youtube.com/playlist?list=PL1", created_at: 1, finished_at: 2,
          notice: JSON.stringify({ auto: ["<img src=x onerror=alert(1)>"], skipped: ["Silent"], playlist: true }) },
        { id: "kj_b", filename: "https://youtu.be/b", name: "Broken", source_url: "https://youtu.be/b", status: "done",
          notice: "{not json", created_at: 1, finished_at: 2 },
      ]);
      const rows = [...document.querySelectorAll(".book-row")];
      const chips = (r) => [...r.querySelectorAll(".book-chip")].map((c) => c.textContent);
      const notes = (r) => [...r.querySelectorAll(".book-notice")].map((c) => c.textContent);
      const res = { chips: rows.map(chips), notes: rows.map(notes), img: !!document.querySelector(".book-row img") };
      uploadBookLink("https://youtu.be/yIYKR4sgzI8");
      const name = document.getElementById("books-name");
      res.form = [document.getElementById("books-confirm-file").textContent, name.value, name.required, name.placeholder,
        document.getElementById("books-confirm").classList.contains("hidden")];
      showBookConfirm(false);
      res.cleared = bookLink;
      res.match = ["https://www.youtube.com/watch?v=x", "https://youtu.be/x", "https://vimeo.com/1", "https://youtube.com.evil.test/x"]
        .map((u) => YOUTUBE_LINK.test(u));
      return res;
    });
    assert.deepEqual(out.chips, [["YouTube", "Phụ đề tự động"], ["Playlist YouTube", "Phụ đề tự động"], ["YouTube"]]);
    assert.match(out.notes[0][0], /^Tạo từ phụ đề tự động/);
    assert.match(out.notes[1][0], /^1 video .*<img src=x/, "a title is text, never markup");
    assert.match(out.notes[1][1], /Silent/);
    assert.deepEqual(out.notes[2], [], "an unreadable notice says nothing rather than breaking the list");
    assert.equal(out.img, false);
    assert.deepEqual(out.form, ["YouTube · https://youtu.be/yIYKR4sgzI8", "", false, "Tên video", false]);
    assert.equal(out.cleared, null);
    assert.deepEqual(out.match, [true, true, false, false]);
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});

test("on a phone the link field adds a YouTube link: tapping it does not open the file picker", async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let chooser = 0;
  page.on("filechooser", () => chooser++);
  // The link field's listeners are wired in server mode only; the API answers nothing useful.
  await page.addInitScript(() => { window.APP_CONFIG = { mode: "server", user: { id: "u1", email: "a@b.test" } }; });
  await page.route("**/api/**", (r) => r.fulfill({ status: 503, contentType: "application/json", body: "{}" }));
  try {
    await page.goto(base + "/", { waitUntil: "networkidle" });  // boot picks its own screen first
    // A first-run dialog may open over the page with no account data behind it.
    await page.evaluate(() => {
      while (modalStack.length) closeModal(modalStack[modalStack.length - 1].id);
      showScreen("books"); renderBooks([]);
    });
    const confirmShown = () => page.evaluate(() => !document.getElementById("books-confirm").classList.contains("hidden"));

    const row = await page.locator(".books-link").boundingBox();
    assert.ok(row.x >= 16 && row.x + row.width <= 390 - 16, "the row fits the phone");
    await page.tap("#books-link");
    await page.fill("#books-link", "https://vimeo.com/1");
    await page.tap("#books-link-add");
    assert.equal(await confirmShown(), false);
    assert.equal(await page.evaluate(() => !document.getElementById("books-error").classList.contains("hidden")), true);

    await page.fill("#books-link", "  https://youtu.be/yIYKR4sgzI8 ");
    await page.tap("#books-link-add");
    assert.equal(await confirmShown(), true);
    assert.equal(await page.evaluate(() => bookLink), "https://youtu.be/yIYKR4sgzI8");
    assert.equal(await page.inputValue("#books-link"), "", "the field empties once the link is taken");

    await page.evaluate(() => showBookConfirm(false));
    await page.fill("#books-link", "https://www.youtube.com/playlist?list=PL1");
    await page.press("#books-link", "Enter");
    assert.equal(await page.evaluate(() => bookLink), "https://www.youtube.com/playlist?list=PL1");

    assert.equal(chooser, 0, "the field sits inside the drop box's label, which must not hand it the tap");
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});
