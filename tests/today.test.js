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

function load(goal) {
  const ctx = {
    state: { dailyGoal: goal, language: "en" },
    t: function(k, v) { return k + (v ? "|" + Object.keys(v).map(function(x) { return x + "=" + v[x]; }).join(",") : ""); },
    escHtml: function(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"); }
  };
  vm.createContext(ctx);
  vm.runInContext("var GOAL_RING_R = 22; var ICON_TODAY_TIME = '', ICON_TODAY_NEW = '', ICON_TODAY_REVIEW = '', ICON_FLAME = '', ICON_SETTINGS = '';" +
    "var DASH_METRICS = [{ key: 'library', labelKey: 'stat.libraryProgress' }]; var MASTERY_ORDER = ['mastered', 'known', 'learning'];" +
    "var DEFAULT_DASH_METRIC_CONFIG = { streak: 'show' };" +
    "function formatStudyDuration(ms) { return Math.round(ms / 60000) + ' min'; }" +
    "function _streakResetCountdownText() { return 'resets'; }" +
    "function _dashMetricHint() { return 'hint'; }" +
    "function resumeSessionHtml() { return ''; }" +
    "var STUDY_NOW_MODES = ['flashcard', 'quiz'];" +
    ["dailyGoalRing", "weekdayLabel",
     "heroStudyTimeTile", "studySparkline", "studyNowMode", "studyNowFirst", "hasCardLabels", "studyNowFilter", "studyNowKindsText", "studyNowSettingsLinkHtml", "studyNowPlan", "dueTotal"].map(extract).join(""), ctx);
  return ctx;
}

const week = ["done", "done", "rest", "done", "today", "future", "future"].map(function(status, i) {
  return { day: new Date(Date.UTC(2026, 8, 28 + i)).toISOString().slice(0, 10), status: status, isToday: status === "today" };
});

test("Daily goal is a saved preference, 20 by default, both languages", function() {
  assert.match(app, /\n  dailyGoal: 20,\n/);
  assert.match(html, /id="pref-daily-goal"[\s\S]{0,200}data-value="0"/);
  assert.match(app, /dailyGoal: dailyGoal \}/);
  assert.match(app, /typeof prefs\.dailyGoal === "number"/);
  for (const k of ["goal.progress", "goal.left", "goal.met", "pref.dailyGoal"]) {
    assert.equal(app.split('"' + k + '":').length - 1, 2, k);
  }
});

test("dashboard and /today share one computation, so Home and the session end agree", function() {
  assert.match(stats, /const today = todayStats\(uid\);\n  const streak = today\.streak;/);
  assert.match(stats, /router\.get\("\/today", requireAuth/);
  assert.doesNotMatch(stats, /let streak = 0;/, "the old streak loop must be gone");
});

test("the review cap and the Home chip count reviews the same way", function() {
  assert.match(stats, /router\.get\("\/reviews-today"[\s\S]{0,200}todayActivity\(req\.session\.userId\)\.reviews/);
  assert.match(stats, /activity: todayActivity\(uid\)/);
});

const { summarizeToday } = require("../server/lib/today");

test("a card is new on the day of its first answer; later days' answers are reviews", function() {
  const s = summarizeToday([
    { card_id: "a", duration_ms: 4000, seen_before: 0 },
    { card_id: "a", duration_ms: 3000, seen_before: 0 },
    { card_id: "b", duration_ms: 5000, seen_before: 1 },
    { card_id: "b", duration_ms: null, seen_before: 1 },
    { card_id: "c", duration_ms: 2000, seen_before: 0 }
  ]);
  assert.deepEqual(s, { studyMs: 14000, newCards: 2, reviews: 2 });
});

const activity = { studyMs: 105 * 60000, newCards: 44, reviews: 212 };
const studyTime = { totalMs: 33 * 3600000, avgDailyMs: 64 * 60000, minDailyMs: 27 * 60000, maxDailyMs: 127 * 60000, windowDays: 30,
  daily: [{ day: "2026-09-30", ms: 3600000 }, { day: "2026-10-01", ms: 0 }, { day: "2026-10-02", ms: 6300000 }] };


test("the sparkline draws every day of the window, today last, the average dashed", function() {
  const ctx = load(20);
  const svg = ctx.studySparkline(studyTime.daily, studyTime.avgDailyMs, false);
  assert.match(svg, /<path class="dash-spark-line" d="M0\.0 [\d.]+ L150\.0 52\.0 L300\.0 4\.0"/, "a 0-minute day sits on the floor, the max at the top");
  assert.match(svg, /dash-spark-avg/);
  assert.match(svg, /<circle class="dash-spark-dot" cx="300\.0" cy="4\.0"/);
  assert.equal(ctx.studySparkline([{ day: "x", ms: 1 }], 0, false), "");
  assert.match(ctx.studySparkline(studyTime.daily, 0, true), /dash-spark-note/, "all-time says which days the line covers");
});

test("the dashboard sends a zero-filled daily series for the sparkline", function() {
  assert.match(stats, /const sparkDays = windowDays \|\| 30;/);
  assert.match(stats, /daily\.push\(\{ day, ms: dayMs\.get\(day\) \|\| 0, avgMs: /);
  assert.match(stats, /windowDays:  windowDays,\n      daily,\n/);
});

test("the sparkline's dashed line follows each day's rolling average when the server sends it", function() {
  const ctx = load(20);
  const daily = [{ day: "a", ms: 3600000, avgMs: 1800000 }, { day: "b", ms: 0, avgMs: 2400000 }, { day: "c", ms: 7200000, avgMs: 1600000 }];
  const svg = ctx.studySparkline(daily, 9e9, false);
  assert.match(svg, /<path class="dash-spark-avg" d="M0\.0 [\d.]+ L150\.0 [\d.]+ L300\.0 [\d.]+"/);
  assert.match(svg, /<path class="dash-spark-line" d="M0\.0 [\d.]+ L150\.0 52\.0 L300\.0 4\.0"/, "the flat window average is ignored for scale");
});

