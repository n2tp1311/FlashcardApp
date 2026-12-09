const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "client", "index.html"), "utf8");
const stats = fs.readFileSync(path.join(root, "server", "routes", "stats.js"), "utf8");

function extract(name) {
  const start = app.indexOf("\nfunction " + name + "(");
  assert.ok(start >= 0, "missing " + name);
  return app.slice(start, app.indexOf("\n}\n", start) + 3);
}

test("the Dashboard is its charts only: no tabs, no Overview, no lesson table", function() {
  assert.match(html, /<section class="dash-panel" id="dash-panel-charts">/);
  for (const gone of ["dash-tabs", "dash-panel-overview", "dash-panel-lessons", "dash-summary-grid", "dash-attn-list",
    "dash-lesson-table", "dash-lesson-wrap", "dash-due-list", "dash-struggle-list", "dash-period-note", "dash-ach-strip"]) {
    assert.doesNotMatch(html, new RegExp('id="' + gone + '"'));
    assert.doesNotMatch(app, new RegExp('"' + gone + '"'));
  }
  for (const gone of ["setDashTab", "renderDashLessons", "dashLessonTableHtml", "renderDashAchievements", "openDashLessonRow",
    "streakTimeHeroCard", "heroDueTile", "heroStreakTile", "heroTodayTile", "studyNowHtml", "openDueReview"]) {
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

test("the Dashboard has no CSV export: no button, string or route", function() {
  const stats = fs.readFileSync(path.join(__dirname, "..", "server", "routes", "stats.js"), "utf8");
  assert.doesNotMatch(html, /btn-dashboard-export/);
  assert.doesNotMatch(app, /dashboard\.exportCsv|analytics\/export/);
  assert.doesNotMatch(stats, /analytics\/export|text\/csv/);
});
