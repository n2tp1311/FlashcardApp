"use strict";
// Home's card (homeRitualCard): today's goal as one sentence, the session's two halves in the
// order they run, one Study now button, and the stats as a line at the foot. The Dashboard
// keeps the tiles. Built in a vm with the app's own helpers, then laid out in a browser.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
function fn(name) {
  const start = app.indexOf("\nfunction " + name + "(");
  assert.ok(start >= 0, name);
  return app.slice(start, app.indexOf("\n}\n", start) + 3);
}

function load(over) {
  const ctx = {
    state: Object.assign({ dailyGoal: 50, language: "en", studyNowDue: 104, maxReviewsPerDay: 500, studyNowMode: "quiz", studyNowFirst: "review" }, over),
    t: (k, v) => k + (v ? "|" + Object.keys(v).map((x) => x + "=" + v[x]).join(",") : ""),
    escHtml: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"),
    resume: ""
  };
  vm.createContext(ctx);
  vm.runInContext("var ICON_FLAME = '<svg></svg>'; var DEFAULT_DASH_METRIC_CONFIG = {}; var ETA_FALLBACK_MS = { flashcard: 8000, quiz: 12000 };" +
    "var STUDY_NOW_MODES = ['flashcard', 'quiz']; var STUDY_NOW_EXTRA = 10; var STUDY_NOW_FIRSTS = ['review', 'new'];" +
    "function formatStudyDuration(ms) { return Math.round(ms / 60000) + ' min'; }" +
    "function _streakResetCountdownText() { return 'resets'; }" +
    "function resumeSessionHtml() { return resume; }" +
    ["homeRitualCard", "ritualHalvesHtml", "studyNowPlan", "studyNowMode", "studyNowFirst", "hasCardLabels", "studyNowFilter", "studyNowKindsText", "studyNowSettingsLinkHtml"].map(fn).join(""), ctx);
  return ctx;
}

const today = { count: 37, activity: { studyMs: 0, newCards: 0, reviews: 37 }, medianMs: { flashcard: 9000, quiz: 14000 } };
const studyTime = { windowDays: 14, avgDailyMs: 38 * 60000 };
const summary = { cards: 3000, mastery: { mastered: 1240, known: 600, learning: 310, new: 850 } };
const est = { estimatedNewCards: 61, availableNewCards: 850, byClass: [{ id: 3, name: "Done Book", available: 0 }, { id: 2, name: "Deep Learning", available: 400 }] };
const card = (ctx, t, e) => ctx.homeRitualCard(7, studyTime, summary, e || est, t || today);

test("the goal is the headline; the halves run in order, the first outlined, each as wide as its cards", () => {
  const out = card(load());
  assert.match(out, /<h2 class="ritual-head">goal\.left\|n=13<\/h2>/);
  assert.match(out, /class="ritual-goal" role="img" aria-label="goal\.progress\|done=37,goal=50"><i style="width:74\.0%">/);
  const halves = [...out.matchAll(/class="ritual-half is-(\w)( is-first)?" style="flex-grow:(\d+)">/g)].map((m) => [m[1], !!m[2], +m[3]]);
  assert.deepEqual(halves, [["r", true, 104], ["n", false, 61]]);
  // Reviews as a quiz, new cards as flashcards from the top class that still has new cards.
  assert.match(out, /studyNow\.minutes\|n=24 · studyNow\.quiz/);
  assert.match(out, /studyNow\.minutes\|n=9 · Deep Learning/);
  assert.match(out, /data-study-now="104,61" data-time-flashcard="studyNow\.minutes\|n=25" data-time-quiz="studyNow\.minutes\|n=33">/);
  assert.match(out, /data-sn-settings>studyNow\.settings ›<\/button><\/div><\/div><\/div>$/, "the settings link ends the foot line");
});

test("each half is a radio for which goes first; a click moves the outline, not the halves", () => {
  const out = card(load());
  assert.match(out, /<div class="ritual-halves" role="radiogroup" aria-label="studyNow\.orderLabel">/);
  assert.match(out, /<button type="button" role="radio" aria-checked="true" data-study-now-first="review" class="ritual-half is-r is-first"/);
  assert.match(out, /<button type="button" role="radio" aria-checked="false" data-study-now-first="new" class="ritual-half is-n"/);
  assert.match(app, /setStudyNowFirst\(firstBtn\.dataset\.studyNowFirst\);\n[^\n]*\n    if \(firstBtn\.closest\("\.ritual"\)\) firstBtn\.parentNode\.querySelectorAll\("\.ritual-half"\)\.forEach/);
  const one = card(load({ studyNowDue: 0 }));
  assert.doesNotMatch(one, /<button[^>]*ritual-half|radiogroup/, "one half is no choice");
});

test("Learn first outlines the new cards where they stand; one half is just Today", () => {
  const out = card(load({ studyNowFirst: "new" }));
  assert.ok(out.indexOf('class="ritual-half is-r"') < out.indexOf('class="ritual-half is-n is-first"'), "reviews stay on the left");
  assert.match(out, /is-r"[^>]*><span class="ritual-half-when">hero\.then<\/span>/);
  assert.match(out, /is-n is-first"[^>]*><span class="ritual-half-when">hero\.first<\/span>/);
  const one = card(load({ studyNowDue: 0 }));
  assert.match(one, /<div class="ritual-half is-n is-first" style="flex-grow:61"><span class="ritual-half-when">hero\.today<\/span><b>studyNow\.new\|n=61<\/b>/);
  assert.doesNotMatch(one, /is-r/);
});

test("done, capped, no cards and a session to resume each say so in the headline's place", () => {
  const met = { count: 58, activity: { studyMs: 0, newCards: 61, reviews: 104 }, medianMs: {} };
  const done = card(load({ studyNowDue: 0 }), met);
  assert.match(done, /dash-hero-card ritual is-done/);
  assert.match(done, /<h2 class="ritual-head">studyNow\.doneTitle<\/h2><p class="ritual-sub">studyNow\.doneSub · hero\.cardsToday\|n=58<\/p>/);
  assert.match(done, /class="ritual-goal is-met"/);
  assert.match(done, /data-study-now="0,10">studyNow\.more\|n=10/);
  const capped = card(load({ maxReviewsPerDay: 104, studyNowDue: 130 }), met);
  assert.match(capped, /studyNow\.capTitle<\/h2><p class="ritual-sub">studyNow\.capSub\|n=130/);
  assert.doesNotMatch(capped, /is-done/);
  const empty = load({ studyNowDue: 0 }).homeRitualCard(0, studyTime, { cards: 0 }, null, { count: 0, activity: {} });
  assert.match(empty, /studyNow\.noCardsTitle[\s\S]*data-new-class/);
  assert.doesNotMatch(empty, /data-sn-settings/);
  const ctx = load(); ctx.resume = '<button class="study-now" data-resume>r</button>';
  const resumed = card(ctx);
  assert.match(resumed, /<div class="ritual-resume"><button class="study-now" data-resume>/);
  assert.doesNotMatch(resumed, /ritual-halves/);
});

test("the foot line follows the metric settings, and the data Study settings needs is kept", () => {
  const ctx = load({ dashMetricConfig: { streak: "hidden", library: "hidden" } });
  const out = card(ctx);
  assert.doesNotMatch(out, /hero\.streakDays|hero\.masteredOf/);
  assert.match(out, /hero\.perDayLast\|time=\u0000,n=14|<b>38 min<\/b>/);
  assert.equal(ctx.state._dashHeroData.newCardEstimate, est);
  const all = card(load());
  assert.match(all, /class="ritual-streak is-lit" title="resets"><svg><\/svg>hero\.streakDays\|n=<b>7<\/b><\/span>/);
});

test("both languages have the new strings", () => {
  for (const k of ["hero.streakDays", "hero.perDayLast", "hero.masteredOf", "hero.first", "hero.then"]) {
    assert.equal(app.split('"' + k + '":').length - 1, 2, k);
  }
});

let browser;
test.before(async () => { browser = await chromium.launch({ headless: true }); });
test.after(async () => { if (browser) await browser.close(); });

async function layout(width) {
  const p = await browser.newPage({ viewport: { width, height: 900 } });
  await p.setContent("<!doctype html><body style='margin:0;padding:12px'>" + card(load()) + "</body>");
  await p.addStyleTag({ path: path.join(root, "client", "style.css") });
  const r = await p.evaluate(() => {
    const [a, b] = [...document.querySelectorAll(".ritual-half")].map((el) => el.getBoundingClientRect());
    const go = document.querySelector(".ritual-go").getBoundingClientRect();
    return { a: { x: a.left, y: a.top, w: a.width }, b: { x: b.left, y: b.top, w: b.width }, goH: go.height,
      overflow: [...document.querySelectorAll("*")].filter((el) => el.getBoundingClientRect().right > innerWidth + 0.5).map((el) => el.className).join(", ") };
  });
  await p.close();
  return r;
}

test("wide: halves side by side, reviews wider; phone: stacked, nothing overflows", async () => {
  const wide = await layout(1100);
  assert.equal(Math.round(wide.a.y), Math.round(wide.b.y));
  assert.ok(wide.a.w > wide.b.w * 1.3, "104 reviews take more room than 61 new");
  const phone = await layout(360);
  assert.ok(phone.b.y > phone.a.y, "stacked");
  assert.equal(phone.overflow, "", "no sideways scroll");
  assert.ok(phone.goH >= 44, "the button is a full touch target");
});

test("a met goal bursts from the middle of Home's goal bar", async () => {
  const met = { count: 58, activity: { studyMs: 0, newCards: 0, reviews: 58 }, medianMs: {} };
  const p = await browser.newPage({ viewport: { width: 900, height: 700 } });
  await p.setContent("<!doctype html><body style='margin:0;padding:12px'>" + card(load({ studyNowDue: 0 }), met) + "</body>");
  await p.addStyleTag({ path: path.join(root, "client", "style.css") });
  await p.addScriptTag({ content: fn("goalSparkOnce") });
  const r = await p.evaluate(() => {
    const hero = document.querySelector(".dash-hero-card");
    goalSparkOnce(hero);
    const bar = document.querySelector(".ritual-goal").getBoundingClientRect();
    const fill = document.querySelector(".ritual-goal > i").getBoundingClientRect();
    const spark = document.querySelector(".goal-spark").getBoundingClientRect();
    return { dots: document.querySelectorAll(".ritual-goal .goal-spark i").length, fillW: fill.width, barW: bar.width,
      dx: Math.round(spark.left - (bar.left + bar.width / 2)), dy: Math.round(spark.top - (bar.top + bar.height / 2)) };
  });
  await p.close();
  assert.equal(r.dots, 8, "one burst of eight dots");
  assert.equal(r.fillW, r.barW, "the burst's dots do not take the fill's style");
  assert.deepEqual([r.dx, r.dy], [0, 0]);
});
