"use strict";
// A year of study: GET /api/stats/year, the day model (studied, rest, before), and the grid's
// layout on a phone and a desktop.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const Module = require("module");
const express = require("express");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const dbFile = path.join(root, "server", "db.js");

// The real schema in memory, as tests/week-recap.test.js does: db.js must not open data/.
const realLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (parent && parent.filename === dbFile) {
    if (request === "node-sqlite3-wasm") {
      const { Database } = realLoad.call(this, request, parent, isMain);
      return { Database: class extends Database { constructor() { super(); } } };
    }
    if (request === "fs") return { ...fs, rmSync() {}, mkdirSync() {}, existsSync: () => true };
    if (request === "./lib/dbLock") return { claim() {}, hold() { return function() {}; } };
  }
  return realLoad.call(this, request, parent, isMain);
};
const db = require(dbFile);
Module._load = realLoad;

const auth = require.resolve(path.join(root, "server/middleware/auth.js"));
require.cache[auth] = { id: auth, filename: auth, loaded: true,
  exports: { requireAuth(req, res, next) { req.session = { userId: req.get("x-user") }; next(); } } };
const server = express();
server.use(express.json());
server.use("/api/stats", require(path.join(root, "server/routes/stats.js")));

const day = (back) => new Date(Date.now() - back * 86400000).toISOString().slice(0, 10);
const at = (d, hour) => Date.parse(d + "T00:00:00Z") / 1000 + hour * 3600;
db.exec(`
  INSERT INTO users (id, email, name) VALUES ('u1', 'a@x', 'A'), ('u2', 'b@x', 'B');
  INSERT INTO classes (id, user_id, name) VALUES ('k', 'u1', 'K');
  INSERT INTO lessons (id, class_id, title, format) VALUES ('l', 'k', 'L', 'term-def');
  INSERT INTO cards (id, lesson_id, format, data) VALUES ('c', 'l', 'term-def', '{}');
`);
const ins = db.prepare("INSERT INTO attempts (id, card_id, user_id, correct, source, created_at, duration_ms) VALUES (?, 'c', ?, 1, 'flashcard', ?, ?)");
let n = 0;
ins.run(["a" + n++, "u1", at(day(400), 9), 5000]);   // over a year ago: left out
ins.run(["a" + n++, "u1", at(day(3), 9), 60000]);
ins.run(["a" + n++, "u1", at(day(3), 10), 30000]);
ins.run(["a" + n++, "u1", at(day(0), 9), null]);
ins.run(["a" + n++, "u2", at(day(1), 9), 1000]);

let base, listener;
test.before(() => new Promise((ok) => { listener = server.listen(0, "127.0.0.1", () => { base = "http://127.0.0.1:" + listener.address().port; ok(); }); }));
test.after(() => listener.close());

test("the route gives the user's days of the last year, with study time only when timed", async () => {
  const r = await (await fetch(base + "/api/stats/year", { headers: { "x-user": "u1" } })).json();
  assert.deepEqual(r.days, [{ day: day(3), cnt: 2, ms: 90000 }, { day: day(0), cnt: 1, ms: null }]);
});

const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
function fn(name) {
  const start = app.indexOf("\nfunction " + name + "(");
  assert.ok(start >= 0, name);
  return app.slice(start, app.indexOf("\n}\n", start) + 3);
}
function load() {
  const ctx = {
    t: (k, v) => (k === "dashboard.monthAbbrevs" ? "J,F,M,A,M,J,J,A,S,O,N,D" : k === "dashboard.dayAbbrevs" ? "Su,Mo,Tu,We,Th,Fr,Sa" : k + (v ? "|" + Object.keys(v).map((x) => x + "=" + v[x]).join(",") : "")),
    escHtml: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"),
    formatStudyDuration: (ms) => Math.round(ms / 60000) + " min"
  };
  vm.createContext(ctx);
  vm.runInContext("var YEAR_DAYS = 365;" + fn("yearOfStudy") + fn("yearOfStudyHtml"), ctx);
  return ctx;
}

test("studied days darken by minutes; gaps after the first studied day are rest days; today is not", () => {
  const c = load();
  const y = c.yearOfStudy([
    { day: "2026-12-01", cnt: 10, ms: 40 * 60000 },
    { day: "2026-12-02", cnt: 4, ms: 10 * 60000 },
    { day: "2026-12-03", cnt: 2, ms: null },
    { day: "2026-12-06", cnt: 8, ms: 20 * 60000 }
  ], "2026-12-09");
  assert.equal(y.days.length, 365);
  const by = (k) => y.days.find((d) => d.key === k);
  assert.equal(JSON.stringify([by("2026-12-01").level, by("2026-12-02").level, by("2026-12-03").level, by("2026-12-06").level]), "[4,1,1,2]");
  assert.equal(by("2026-11-30").before, true, "before the first studied day: blank, not rest");
  assert.equal(by("2026-12-04").rest, true);
  assert.equal(by("2026-12-09").rest, false, "today is not a rest day yet");
  assert.equal(JSON.stringify(y.sum), JSON.stringify({ studied: 4, rest: 4, longest: 3 }));
  const html = c.yearOfStudyHtml(y);
  assert.match(html, /<p class="year-sum">year\.studied\|n=4 · year\.longest\|n=3 · year\.restDays\|n=4<\/p>/);
  assert.equal((html.match(/class="year-cell lv-0 is-rest"/g) || []).length, 4 + 1, "four rest days and the key's");
  // 365 days back from 2026-12-09 starts on 2025-12-10, a Wednesday: three pads before it.
  assert.equal((html.match(/is-pad/g) || []).length, 3);
});

test("the year names its months across the top and Mon, Wed, Fri down the side", () => {
  const c = load();
  const html = c.yearOfStudyHtml(c.yearOfStudy([{ day: "2026-12-01", cnt: 1, ms: 60000 }], "2026-12-09"));
  const months = [...html.matchAll(/<span class="year-month">([^<]*)<\/span>/g)].map((m) => m[1]);
  assert.equal(months.length, 53, "one label slot per week column");
  // Starts 2025-12-10, three columns before January: room for its label.
  assert.equal(months.filter(Boolean).join(""), "DJFMAMJJASOND");
  // Starting 2025-12-27 leaves one column of December: its label would run into January's.
  const short = c.yearOfStudyHtml(c.yearOfStudy([{ day: "2026-12-01", cnt: 1, ms: 60000 }], "2026-12-26"));
  assert.equal([...short.matchAll(/<span class="year-month">([^<]*)<\/span>/g)].map((m) => m[1]).filter(Boolean)[0], "J");
  const days = [...html.matchAll(/<span class="year-day">([^<]*)<\/span>/g)].map((m) => m[1]);
  assert.deepEqual(days, ["", "Mo", "", "We", "", "Fr", ""]);
  assert.match(html, /grid-template-columns:repeat\(53, var\(--year-cell\)\)/);
});

test("both languages; wired into the Dashboard and its redraw", () => {
  for (const k of ["year.title", "year.studied", "year.longest", "year.restDays", "year.rest", "year.dayStudied", "year.less", "year.more", "year.label"]) {
    assert.equal(app.split('"' + k + '":').length - 1, 2, k);
  }
  assert.match(app, /renderStudyCharts\(analytics\);\n    renderYearOfStudy\(true\);/);
  assert.match(fn("redrawDashCharts"), /renderYearOfStudy\(false\)/);
  assert.match(fs.readFileSync(path.join(root, "client", "index.html"), "utf8"), /<div class="stat-card analytics-chart-card year-card hidden">[\s\S]*?id="dash-year-wrap"/);
});

test("a year fits a phone and a desktop card without overflow; squares stay square", async () => {
  const c = load();
  const rows = [];
  for (let i = 0; i < 365; i += 2) rows.push({ day: new Date(Date.parse("2026-12-09") - i * 86400000).toISOString().slice(0, 10), cnt: 3, ms: (i % 7) * 60000 + 1000 });
  const html = c.yearOfStudyHtml(c.yearOfStudy(rows, "2026-12-09"));
  const browser = await chromium.launch({ headless: true });
  try {
    for (const width of [1200, 360]) {
      const p = await browser.newPage({ viewport: { width, height: 800 } });
      await p.setContent("<!doctype html><body style='margin:0;padding:12px'><div class='stat-card'>" + html + "</div></body>");
      await p.addStyleTag({ path: path.join(root, "client", "style.css") });
      const r = await p.evaluate(() => {
        const cell = document.querySelector(".year-grid .lv-1, .year-grid .lv-2").getBoundingClientRect();
        const sc = document.querySelector(".year-scroll");
        // The second weekday name (Mon) centres on the grid's second row.
        const mon = document.querySelectorAll(".year-day")[1].getBoundingClientRect();
        const row = document.querySelectorAll(".year-grid > :not(.year-month)")[53].getBoundingClientRect();
        return { w: cell.width, h: cell.height, wide: document.documentElement.scrollWidth > innerWidth,
          scrolls: sc.scrollWidth > sc.clientWidth + 1, drift: Math.abs((mon.top + mon.bottom) / 2 - (row.top + row.bottom) / 2) };
      });
      await p.close();
      assert.equal(r.wide, false, width + "px: no sideways page scroll");
      // A phone keeps squares big enough to tell apart and scrolls the year inside the card instead.
      assert.ok(Math.abs(r.w - r.h) < 0.5 && r.w >= 10.5 && r.w <= 16.5, width + "px: square " + r.w);
      assert.equal(r.scrolls, width < 600, width + "px: year scrolls inside the card");
      assert.ok(r.drift < 1, width + "px: weekday name lines up with its row, off by " + r.drift);
    }
  } finally { await browser.close(); }
});
