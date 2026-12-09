const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "client", "index.html"), "utf8");
const stats = fs.readFileSync(path.join(root, "server", "routes", "stats.js"), "utf8");

function extract(name) {
  const start = app.indexOf("\nfunction " + name + "(");
  assert.ok(start >= 0, "missing " + name);
  return app.slice(start, app.indexOf("\n}\n", start) + 3);
}

const ctx = {
  state: {},
  t: function(k, v) { return k + (v ? "|" + Object.keys(v).map(function(x) { return x + "=" + v[x]; }).join(",") : ""); },
  escHtml: function(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"); },
  futureDueBuckets: function(d) { return d.days; }
};
vm.createContext(ctx);
vm.runInContext(extract("heroDueTile"), ctx);

test("due tile: the total and one button reviewing it all; the lessons are not listed again", function() {
  const due = [1, 2, 3, 4, 5].map(i => ({ id: "l" + i, class_id: "k", title: "L" + i, class_name: "K", dueCount: i }));
  const out = ctx.heroDueTile(due, { windowDays: 14, days: [{ n: 0, cnt: 9 }, { n: 1, cnt: 2 }, { n: 5, cnt: 3 }] });
  assert.match(out, /dash-tile-num">15</);
  // Study now with every due card and no new ones: the same session Home's button runs.
  assert.match(out, /class="btn btn-primary dash-due-review" data-study-now="all,0">dashboard\.reviewAllDue\|n=15</);
  assert.doesNotMatch(out, /data-due-lesson|L5/);
  assert.match(out, /dashboard\.dueLater\|n=5,days=14/);
  // None coming: says so, rather than "0 more due".
  assert.match(ctx.heroDueTile(due, { windowDays: 14, days: [{ n: 0, cnt: 9 }] }), /dashboard\.dueLaterNone\|n=0,days=14/);
  const none = ctx.heroDueTile([], null);
  assert.match(none, /dashboard\.allCaughtUp/);
  assert.doesNotMatch(none, /data-study-now/);
});

test("the Dashboard is its charts only: no tabs, no Overview, no lesson table", function() {
  assert.match(html, /<section class="dash-panel" id="dash-panel-charts">/);
  for (const gone of ["dash-tabs", "dash-panel-overview", "dash-panel-lessons", "dash-summary-grid", "dash-attn-list",
    "dash-lesson-table", "dash-lesson-wrap", "dash-due-list", "dash-struggle-list", "dash-period-note", "dash-ach-strip"]) {
    assert.doesNotMatch(html, new RegExp('id="' + gone + '"'));
    assert.doesNotMatch(app, new RegExp('"' + gone + '"'));
  }
  for (const gone of ["setDashTab", "renderDashLessons", "dashLessonTableHtml", "renderDashAchievements", "openDashLessonRow"]) {
    assert.doesNotMatch(app, new RegExp("function " + gone + "\\("), gone);
  }
  assert.doesNotMatch(app, /"dashboard\.tab(Overview|Charts|Lessons)":/);
  const charts = html.slice(html.indexOf('id="dash-panel-charts"'));
  assert.match(charts, /id="dash-period-bar"/);
  assert.match(charts, /id="dash-studytime-card"/);
});

test("the hero card is refreshed on Home only; Study now keeps the due lessons", function() {
  assert.match(extract("_refreshDashHeroCards"), /#home-summary-grid \.dash-hero-card/);
  assert.match(extract("_refreshDashHeroCards"), /renderDashStudyTime\(\);/);
  assert.match(extract("renderDashboard"), /state\.studyNowDueLessons = d\.dueForReview \|\| \[\];/);
});

test("the metric settings open from a gear beside the period pills", function() {
  const head = html.slice(html.indexOf('id="dash-period-bar"'), html.indexOf('id="dash-chart-kpis"'));
  assert.match(head, /id="btn-dash-metrics"[^>]*data-i18n-aria="dashboard\.configureMetrics"/);
  assert.match(app, /getElementById\("btn-dash-metrics"\)\.addEventListener\("click", function\(\) \{\n  _dashMetricDraft[^\n]*\n[^\n]*\n[^\n]*\n[^\n]*\n  openModal\("dash-metrics"\);/);
});

test("server: no lesson table data on /dashboard or /analytics", function() {
  assert.doesNotMatch(stats, /masteryMap|lessonBreakdown|strugglingLessons/);
});

test("strings still used exist in both languages", function() {
  for (const k of ["dueNow", "cardsDue", "reviewAllDue", "dueLater", "dueLaterNone", "achAll"]) {
    assert.ok(app.split('"dashboard.' + k + '":').length - 1 >= 2, k);
  }
});

test("the Dashboard has no CSV export: no button, string or route", function() {
  const stats = fs.readFileSync(path.join(__dirname, "..", "server", "routes", "stats.js"), "utf8");
  assert.doesNotMatch(html, /btn-dashboard-export/);
  assert.doesNotMatch(app, /dashboard\.exportCsv|analytics\/export/);
  assert.doesNotMatch(stats, /analytics\/export|text\/csv/);
});
