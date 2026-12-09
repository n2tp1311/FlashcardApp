"use strict";

const express = require("express");
const { normalizeTz } = require("../lib/workload");
const db      = require("../db");
const { requireAuth } = require("../middleware/auth");
const { computeStreak, weekRow, weekStart, addDays } = require("../lib/streak");
const { summarizeToday } = require("../lib/today");
const { aboveAverageRun } = require("../lib/aboveAvg");
const { MASTERED_INTERVAL_SEC, MASTERED_SQL, UNSCHEDULED_SQL, inStudySql } = require("../lib/mastery");
const { userScheduler } = require("../lib/memory");
const { cardFromState, Rating } = require("../fsrs");
const router  = express.Router();

// Whole weeks back from today on attempt_daily's UTC days: today and the six days before are 0.
const WEEKS_AGO = "CAST((julianday(date('now')) - julianday(day)) / 7 AS INTEGER)";

function computeStats(attempts) {
  if (!attempts.length) return { total: 0, correct: 0, blended: 0, level: "new" };
  const total   = attempts.length;
  const correct = attempts.filter(a => a.correct === 1).length;
  const lifetimeErr = (total - correct) / total;
  const recent  = attempts.slice(-5);
  const recentErr = (recent.length - recent.filter(a => a.correct === 1).length) / recent.length;
  const blended = 0.4 * lifetimeErr + 0.6 * recentErr;
  const level   = blended < 0.3 ? "easy" : blended < 0.6 ? "medium" : "hard";
  return { total, correct, blended, level };
}

function getCardsWithStats(cardIds, userId) {
  if (!cardIds.length) return [];
  const placeholders = cardIds.map(() => "?").join(",");
  const attempts = db.prepare(
    `SELECT card_id, correct, created_at FROM attempts WHERE card_id IN (${placeholders}) AND user_id = ? ORDER BY created_at`
  ).all(...cardIds, userId);

  const byCard = {};
  attempts.forEach(a => {
    if (!byCard[a.card_id]) byCard[a.card_id] = [];
    byCard[a.card_id].push(a);
  });

  return cardIds.map(id => {
    const cardAttempts = byCard[id] || [];
    const lastAttemptAt = cardAttempts.length ? cardAttempts[cardAttempts.length - 1].created_at : 0;
    return { cardId: id, stats: computeStats(cardAttempts), lastAttemptAt };
  });
}

// GET /api/stats/lesson/:id
router.get("/lesson/:id", requireAuth, (req, res) => {
  const lesson = db.prepare(
    "SELECT l.id FROM lessons l JOIN classes c ON l.class_id = c.id WHERE l.id = ? AND c.user_id = ?"
  ).get(req.params.id, req.session.userId);
  if (!lesson) return res.status(404).json({ error: "Not found" });

  const userId = req.session.userId;
  const cards = db.prepare(
    "SELECT cards.*, cs.known, cs.last_seen_at, cs.srs_due_at, cs.last_correct_source " +
    "FROM cards " +
    "LEFT JOIN card_states cs ON cs.card_id = cards.id AND cs.user_id = ? " +
    "WHERE cards.lesson_id = ? " +
    "ORDER BY cards.sort_order, cards.created_at"
  ).all(userId, req.params.id);

  // getCardsWithStats already does a single indexed `card_id IN (...) AND user_id = ?`
  // pass over attempts (idx_attempts_cu) and computes lastAttemptAt per card along the
  // way — reuse it instead of a second query. The old last_studied_at column came from a
  // LEFT JOIN against a per-user GROUP BY subquery (aggregating every attempt the user
  // has ever made, across every lesson, before joining down to this lesson's cards) and
  // measured ~24s cold on a real account.
  const statsMap = {};
  const lastStudiedMap = {};
  getCardsWithStats(cards.map(c => c.id), userId).forEach(({ cardId, stats, lastAttemptAt }) => {
    statsMap[cardId] = stats;
    lastStudiedMap[cardId] = lastAttemptAt || null;
  });

  res.json({
    cards: cards.map(c => ({ ...c, data: JSON.parse(c.data), last_studied_at: lastStudiedMap[c.id] })),
    statsMap
  });
});

// GET /api/stats/class/:id
router.get("/class/:id", requireAuth, (req, res) => {
  const cls = db.prepare("SELECT id FROM classes WHERE id = ? AND user_id = ?")
    .get(req.params.id, req.session.userId);
  if (!cls) return res.status(404).json({ error: "Not found" });

  const cards = db.prepare(
    "SELECT cards.* FROM cards JOIN lessons ON cards.lesson_id = lessons.id WHERE lessons.class_id = ?"
  ).all(req.params.id);
  const statsMap = Object.fromEntries(
    getCardsWithStats(cards.map(c => c.id), req.session.userId)
      .map(({ cardId, stats }) => [cardId, stats])
  );
  res.json({ cards: cards.map(c => ({ ...c, data: JSON.parse(c.data) })), statsMap });
});

// GET /api/stats/hardest?scope=lesson|class|global&id=...&limit=30&sort=difficulty|recent
router.get("/hardest", requireAuth, (req, res) => {
  const { scope, id, limit = 30, sort = "difficulty" } = req.query;
  let cards;

  if (scope === "lesson") {
    const lesson = db.prepare(
      "SELECT l.id FROM lessons l JOIN classes c ON l.class_id = c.id WHERE l.id = ? AND c.user_id = ?"
    ).get(id, req.session.userId);
    if (!lesson) return res.status(404).json({ error: "Not found" });
    cards = db.prepare("SELECT * FROM cards WHERE lesson_id = ?").all(id);
  } else if (scope === "class") {
    const cls = db.prepare("SELECT id FROM classes WHERE id = ? AND user_id = ?")
      .get(id, req.session.userId);
    if (!cls) return res.status(404).json({ error: "Not found" });
    cards = db.prepare(
      "SELECT cards.* FROM cards JOIN lessons ON cards.lesson_id = lessons.id WHERE lessons.class_id = ?"
    ).all(id);
  } else {
    cards = db.prepare(
      "SELECT cards.* FROM cards " +
      "JOIN lessons ON cards.lesson_id = lessons.id " +
      "JOIN classes ON lessons.class_id = classes.id " +
      "WHERE classes.user_id = ?"
    ).all(req.session.userId);
  }

  const withStats = getCardsWithStats(cards.map(c => c.id), req.session.userId)
    .filter(x => x.stats.total > 0)
    .sort((a, b) => sort === "recent" ? b.lastAttemptAt - a.lastAttemptAt : b.stats.blended - a.stats.blended)
    .slice(0, parseInt(limit));

  const cardMap = Object.fromEntries(cards.map(c => [c.id, c]));
  res.json(withStats.map(({ cardId, stats }) => ({
    card: { ...cardMap[cardId], data: JSON.parse(cardMap[cardId].data) },
    stats
  })));
});

// GET /api/stats/trend?scope=lesson|class&id=... — weekly accuracy for the last 8 weeks,
// scoped to one lesson/class (the Dashboard's Weekly Trend is volume-only and unscoped).
router.get("/trend", requireAuth, (req, res) => {
  const { scope, id } = req.query;
  const uid = req.session.userId;
  let cardIdRows;

  if (scope === "lesson") {
    const lesson = db.prepare(
      "SELECT l.id FROM lessons l JOIN classes c ON l.class_id = c.id WHERE l.id = ? AND c.user_id = ?"
    ).get(id, uid);
    if (!lesson) return res.status(404).json({ error: "Not found" });
    cardIdRows = db.prepare("SELECT id FROM cards WHERE lesson_id = ?").all(id);
  } else if (scope === "class") {
    const cls = db.prepare("SELECT id FROM classes WHERE id = ? AND user_id = ?").get(id, uid);
    if (!cls) return res.status(404).json({ error: "Not found" });
    cardIdRows = db.prepare(
      "SELECT cards.id FROM cards JOIN lessons ON cards.lesson_id = lessons.id WHERE lessons.class_id = ?"
    ).all(id);
  } else {
    return res.status(400).json({ error: "scope must be lesson or class" });
  }

  const cardIds = cardIdRows.map(r => r.id);
  if (!cardIds.length) return res.json([]);

  const placeholders = cardIds.map(() => "?").join(",");
  const rows = db.prepare(
    `SELECT CAST((strftime('%s','now') - created_at) / 604800 AS INTEGER) AS weeks_ago, ` +
    `COUNT(*) AS total, SUM(CASE WHEN correct=1 THEN 1 ELSE 0 END) AS correct ` +
    `FROM attempts WHERE card_id IN (${placeholders}) AND user_id = ? ` +
    `AND created_at >= strftime('%s','now') - ? GROUP BY weeks_ago`
  ).all(...cardIds, uid, 8 * 604800);

  res.json(rows);
});

// Memory state of each card in a lesson or class, for the mastery bar (mastered: see
// lib/mastery.js). A card without FSRS state has never been scheduled and counts as new, as
// cardFromState() treats it. `scope` is a fixed condition on `c`, never user input.

function masteryCounts(scope, id, userId) {
  const rows = db.prepare(
    "SELECT bucket, COUNT(*) AS n FROM (" +
    "  SELECT CASE" +
    "    WHEN cs.card_id IS NULL OR cs.fsrs_stability IS NULL THEN 'new'" +
    "    WHEN cs.fsrs_state IN (1,3) THEN 'learning'" +
    "    WHEN " + MASTERED_SQL + " THEN 'mastered'" +
    "    ELSE 'known' END AS bucket" +
    "  FROM cards c LEFT JOIN card_states cs ON cs.card_id = c.id AND cs.user_id = ?" +
    "  WHERE " + scope + " AND " + inStudySql("c") +
    ") GROUP BY bucket"
  ).all(MASTERED_INTERVAL_SEC, userId, id);
  const mastery = { new: 0, learning: 0, known: 0, mastered: 0 };
  rows.forEach(r => { mastery[r.bucket] = r.n; });
  return mastery;
}

const lessonMastery = (lessonId, userId) => masteryCounts("c.lesson_id = ?", lessonId, userId);
const classMastery = (classId, userId) =>
  masteryCounts("c.lesson_id IN (SELECT id FROM lessons WHERE class_id = ?)", classId, userId);

function lessonProgress(lessonId, userId) {
  const total = db.prepare("SELECT COUNT(*) as n FROM cards WHERE lesson_id = ?").get(lessonId).n;
  const known = db.prepare(
    "SELECT COUNT(*) as n FROM card_states cs " +
    "JOIN cards ON cs.card_id = cards.id " +
    "WHERE cards.lesson_id = ? AND cs.user_id = ? AND cs.known = 1"
  ).get(lessonId, userId).n;
  return { total, known, mastery: lessonMastery(lessonId, userId) };
}

function classProgress(classId, userId) {
  const total = db.prepare(
    "SELECT COUNT(*) as n FROM cards c JOIN lessons l ON c.lesson_id = l.id WHERE l.class_id = ?"
  ).get(classId).n;
  const known = db.prepare(
    "SELECT COUNT(*) as n FROM card_states cs " +
    "JOIN cards ON cs.card_id = cards.id " +
    "JOIN lessons ON cards.lesson_id = lessons.id " +
    "WHERE lessons.class_id = ? AND cs.user_id = ? AND cs.known = 1"
  ).get(classId, userId).n;
  return { total, known, mastery: classMastery(classId, userId) };
}

// GET /api/stats/progress/lesson/:id
router.get("/progress/lesson/:id", requireAuth, (req, res) => {
  const lesson = db.prepare(
    "SELECT l.id FROM lessons l JOIN classes c ON l.class_id = c.id WHERE l.id = ? AND c.user_id = ?"
  ).get(req.params.id, req.session.userId);
  if (!lesson) return res.status(404).json({ error: "Not found" });

  res.json(lessonProgress(req.params.id, req.session.userId));
});

// POST /api/stats/progress/lessons  { ids: [...] } -> { [id]: { total, known, mastery } }
// A class screen's bars in one request, as /progress/classes does for Home.
router.post("/progress/lessons", requireAuth, (req, res) => {
  const ids = req.body && req.body.ids;
  if (!Array.isArray(ids) || ids.some(id => typeof id !== "string")) return res.status(400).json({ error: "ids must be an array of strings" });
  const uid = req.session.userId;
  const own = db.prepare("SELECT l.id FROM lessons l JOIN classes c ON l.class_id = c.id WHERE l.id = ? AND c.user_id = ?");
  const out = {};
  ids.slice(0, 1000).forEach(id => {
    if (!out[id] && own.get(id, uid)) out[id] = lessonProgress(id, uid);
  });
  res.json(out);
});

// GET /api/stats/progress/class/:id
router.get("/progress/class/:id", requireAuth, (req, res) => {
  const cls = db.prepare("SELECT id FROM classes WHERE id = ? AND user_id = ?")
    .get(req.params.id, req.session.userId);
  if (!cls) return res.status(404).json({ error: "Not found" });

  res.json(classProgress(req.params.id, req.session.userId));
});

// POST /api/stats/progress/classes  { ids: [...] } -> { [id]: { total, known, mastery } }
// Every class on Home in one request; one per class made Home's first paint wait on a queue
// of them over a phone connection. Classes that are not the user's are left out.
router.post("/progress/classes", requireAuth, (req, res) => {
  const ids = req.body && req.body.ids;
  if (!Array.isArray(ids) || ids.some(id => typeof id !== "string")) return res.status(400).json({ error: "ids must be an array of strings" });
  const uid = req.session.userId;
  const out = {};
  const own = db.prepare("SELECT id FROM classes WHERE id = ? AND user_id = ?");
  ids.slice(0, 500).forEach(id => {
    if (!out[id] && own.get(id, uid)) out[id] = classProgress(id, uid);
  });
  res.json(out);
});

// POST /api/stats/difficulty-map  { cardIds: [...] }
router.post("/difficulty-map", requireAuth, (req, res) => {
  const { cardIds } = req.body;
  if (!Array.isArray(cardIds) || !cardIds.length) return res.json({});

  const placeholders = cardIds.map(() => "?").join(",");
  const attempts = db.prepare(
    `SELECT card_id, correct FROM attempts WHERE card_id IN (${placeholders}) AND user_id = ? ORDER BY created_at`
  ).all(...cardIds, req.session.userId);

  const byCard = {};
  attempts.forEach(a => {
    if (!byCard[a.card_id]) byCard[a.card_id] = [];
    byCard[a.card_id].push(a);
  });

  const map = {};
  cardIds.forEach(id => { map[id] = computeStats(byCard[id] || []); });
  res.json(map);
});

// GET /api/stats/dashboard
router.get("/dashboard", requireAuth, (req, res) => {
  const uid = req.session.userId;

  // Summary counts — archived classes are excluded from all dashboard aggregation
  const totalClasses  = db.prepare("SELECT COUNT(*) AS n FROM classes WHERE user_id = ? AND archived = 0").get(uid).n;
  const totalLessons  = db.prepare(
    "SELECT COUNT(*) AS n FROM lessons l JOIN classes c ON l.class_id = c.id WHERE c.user_id = ? AND c.archived = 0"
  ).get(uid).n;
  const totalCards    = db.prepare(
    "SELECT COUNT(*) AS n FROM cards ca JOIN lessons l ON ca.lesson_id = l.id JOIN classes c ON l.class_id = c.id WHERE c.user_id = ? AND c.archived = 0"
  ).get(uid).n;
  const totalSessions = db.prepare("SELECT COUNT(*) AS n FROM quiz_sessions WHERE user_id = ?").get(uid).n;
  const attRow        = db.prepare(
    "SELECT SUM(cnt) AS total, SUM(CASE WHEN correct = 1 THEN cnt ELSE 0 END) AS correct_count FROM attempt_daily WHERE user_id = ?"
  ).get(uid);

  // Due for review — lessons with at least 1 card whose srs_due_at has passed
  const allLessons = db.prepare(
    "SELECT l.id, l.title, l.class_id, c.name AS class_name FROM lessons l JOIN classes c ON l.class_id = c.id WHERE c.user_id = ? AND c.archived = 0"
  ).all(uid);

  const nowSec = Math.floor(Date.now() / 1000);
  const dueRows = db.prepare(
    "SELECT ca.lesson_id, COUNT(*) AS due_count " +
    "FROM cards ca " +
    "JOIN card_states cs ON cs.card_id = ca.id AND cs.user_id = ? " +
    "JOIN lessons l ON ca.lesson_id = l.id " +
    "JOIN classes c ON l.class_id = c.id " +
    "WHERE c.user_id = ? AND c.archived = 0 AND cs.srs_due_at IS NOT NULL AND cs.srs_due_at <= ? AND " + inStudySql("ca") + " " +
    "GROUP BY ca.lesson_id"
  ).all(uid, uid, nowSec);

  const dueLessonIds = new Set(dueRows.map(r => r.lesson_id));
  const dueCountMap  = {};
  dueRows.forEach(r => { dueCountMap[r.lesson_id] = r.due_count; });
  const dueForReview = allLessons
    .filter(l => dueLessonIds.has(l.id))
    .map(l => ({ ...l, dueCount: dueCountMap[l.id] || 0 }));

  // Every lesson with its card count and mastered count, for the Dashboard's lesson table.
  // Mastered is the lesson mastery bar's definition (lib/mastery.js).
  const masteryMap = {};
  db.prepare(
    "SELECT ca.lesson_id, COUNT(*) AS cards, SUM(CASE WHEN " + MASTERED_SQL + " THEN 1 ELSE 0 END) AS mastered " +
    "FROM cards ca JOIN lessons l ON ca.lesson_id = l.id JOIN classes c ON l.class_id = c.id " +
    "LEFT JOIN card_states cs ON cs.card_id = ca.id AND cs.user_id = ? " +
    "WHERE c.user_id = ? AND c.archived = 0 AND " + inStudySql("ca") + " GROUP BY ca.lesson_id"
  ).all(MASTERED_INTERVAL_SEC, uid, uid).forEach(r => { masteryMap[r.lesson_id] = r; });
  const lessons = allLessons.map(l => ({
    ...l, cards: masteryMap[l.id] ? masteryMap[l.id].cards : 0, mastered: masteryMap[l.id] ? masteryMap[l.id].mastered || 0 : 0
  }));

  // Class-level due aggregation — derived from dueCountMap, no extra DB query
  const dueByClass = {};
  allLessons.forEach(l => {
    if (dueCountMap[l.id]) dueByClass[l.class_id] = (dueByClass[l.class_id] || 0) + dueCountMap[l.id];
  });

  // Study streak — consecutive days with at least one graded attempt. Was based on
  // quiz_sessions (only written when a Quiz session reaches the results screen), so
  // Flashcard-only study, or a Quiz session started but not finished, was invisible to
  // the streak — a user could study daily and still see it reset. attempts is written
  // immediately by both modes (per Flashcard grade, per Quiz answer), so it reflects
  // "did you study" rather than "did you finish a quiz." One missed day a week is a rest
  // day (see ../lib/streak.js).
  const today = todayStats(uid);
  const streak = today.streak;

  // Study Time (total + Avg/Min/Max per study day) — windowed if ?days= is given (clamped
  // 7-90, same range as /analytics), else all-time (the original, backward-compatible
  // default). Grouped by day so a day with attempts but no tracked duration (made before
  // duration_ms shipped) is excluded rather than counted as a 0-minute day, which would
  // skew avg/min down and always win "min."
  //
  // Cutoff is calendar-day-aligned (date(...) >= date('now', '-N days')), not a raw
  // now-minus-N*86400-seconds instant. A seconds-based cutoff can fall mid-day, so the
  // oldest included day would only get the attempts after that instant summed — a
  // truncated fraction of what the all-time query computes for that same day. That
  // fake, artificially-small "day total" could then undercut the true minimum, making
  // Min(window) appear lower than Min(all-time), which is otherwise impossible since a
  // window is a subset of complete days. Aligning to full calendar days means every
  // counted day is either wholly in or wholly out — never a partial sum.
  const parsedWindowDays = parseInt(req.query.days, 10);
  const windowDays = (!isNaN(parsedWindowDays) && parsedWindowDays > 0)
    ? Math.min(90, Math.max(7, parsedWindowDays))
    : null;
  const windowClause = windowDays ? "AND day >= date('now', ?)" : "";
  const windowParams = windowDays ? [uid, "-" + windowDays + " days"] : [uid];

  // Study time from the attempt_daily rollup; a day whose attempts carry no duration has
  // samples = 0 and stays out, as SUM(duration_ms) IS NULL kept it out before.
  const totalMsRow = db.prepare(
    `SELECT SUM(ms) AS total FROM attempt_daily WHERE user_id = ? ${windowClause}`
  ).get(...windowParams);

  const studyTimeStatsRow = db.prepare(`
    SELECT AVG(ms) AS avg, MIN(ms) AS min, MAX(ms) AS max, COUNT(*) AS trackedDays
    FROM (
      SELECT SUM(ms) AS ms
      FROM attempt_daily
      WHERE user_id = ? ${windowClause}
      GROUP BY day
      HAVING SUM(samples) > 0
    )
  `).get(...windowParams);

  // Study minutes per calendar day for the hero card's sparkline, every day of the window
  // (the last 30 for all-time) with unstudied days as 0, oldest first, today last. Each day
  // carries the rolling 30-day mean it was measured against, from the whole history, so a
  // 7-day window still draws a 30-day average.
  const sparkDays = windowDays || 30;
  const dayRows = db.prepare(
    "SELECT day, CASE WHEN SUM(samples) > 0 THEN SUM(ms) END AS ms FROM attempt_daily " +
    "WHERE user_id = ? GROUP BY day"
  ).all(uid);
  const dayMs = new Map(dayRows.map(r => [r.day, r.ms || 0]));
  const todayStr = new Date().toISOString().slice(0, 10);
  const run = aboveAverageRun(dayRows, todayStr);
  const daily = [];
  for (let i = sparkDays - 1; i >= 0; i--) {
    const day = addDays(todayStr, -i);
    daily.push({ day, ms: dayMs.get(day) || 0, avgMs: run.avgByDay.get(day) || 0 });
  }

  res.json({
    summary: {
      classes:      totalClasses,
      lessons:      totalLessons,
      cards:        totalCards,
      quizSessions: totalSessions,
      // SUM over no rows is NULL, which Home printed as "null Attempts" on a new account.
      attempts:     attRow.total || 0,
      // The whole library's memory states, for the hero card's progress bar.
      mastery:      masteryCounts(
        "c.lesson_id IN (SELECT l.id FROM lessons l JOIN classes k ON l.class_id = k.id WHERE k.user_id = ? AND k.archived = 0)",
        uid, uid)
    },
    accuracy:          { correct: attRow.correct_count || 0, total: attRow.total || 0 },
    dueForReview,
    dueByClass,
    lessons,
    streak,
    today,
    studyTime: {
      totalMs:     totalMsRow.total || 0,
      avgDailyMs:  Math.round(studyTimeStatsRow.avg || 0),
      minDailyMs:  studyTimeStatsRow.min || 0,
      maxDailyMs:  studyTimeStatsRow.max || 0,
      trackedDays: studyTimeStatsRow.trackedDays || 0,
      windowDays:  windowDays,
      daily,
      aboveAvg: { current: run.current, best: run.best, todayAbove: run.todayAbove, todayMs: run.todayMs, todayAvgMs: run.todayAvgMs }
    }
  });
});

// GET /api/stats/year — each UTC day of the last 365 with an answer: answers and study time
// (null when no answer that day was timed). The Dashboard's year of study draws it.
router.get("/year", requireAuth, function(req, res) {
  var rows = db.prepare(
    "SELECT day, SUM(cnt) AS cnt, CASE WHEN SUM(samples) > 0 THEN SUM(ms) END AS ms " +
    "FROM attempt_daily WHERE user_id=? AND day >= date('now', '-364 days') GROUP BY day ORDER BY day"
  ).all(req.session.userId);
  res.json({ days: rows });
});

// GET /api/stats/map[?class_id=]  The knowledge map: one ring per class, or with class_id one
// per chapter of that class (the lesson title before " — "), each at its cards' median place
// on KnowledgeApp's map (cards.map_x, map_y) with counts [new, weak, known]. Weak is the
// rule of GET /cards/:id/related: studied, and not yet in review or due now.
const CHAPTER_SEP = " — ";
// Not the median() below: that one rounds to whole milliseconds.
function mapMedian(v) { v.sort((a, b) => a - b); const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; }
function mapGroups(rows, keyOf, now) {
  const groups = new Map();
  rows.forEach(r => {
    const key = keyOf(r);
    let g = groups.get(key);
    if (!g) groups.set(key, g = { key, xs: [], ys: [], n: [0, 0, 0], lessons: [] });
    g.xs.push(r.x); g.ys.push(r.y);
    const weak = r.srs_due_at != null && (r.fsrs_state !== 2 || r.srs_due_at <= now);
    g.n[r.srs_due_at == null ? 0 : weak ? 1 : 2]++;
    if (g.lessons.indexOf(r.lesson_id) < 0) g.lessons.push(r.lesson_id);
  });
  return [...groups.values()].map(g => ({ key: g.key, x: mapMedian(g.xs), y: mapMedian(g.ys), n: g.n, lessons: g.lessons }));
}
router.get("/map", requireAuth, function(req, res) {
  const uid = req.session.userId, classId = req.query.class_id ? String(req.query.class_id) : null;
  const rows = db.prepare(
    "SELECT l.class_id, l.id AS lesson_id, l.title, c.map_x AS x, c.map_y AS y, cs.srs_due_at, cs.fsrs_state " +
    "FROM cards c JOIN lessons l ON l.id = c.lesson_id JOIN classes k ON k.id = l.class_id " +
    "LEFT JOIN card_states cs ON cs.card_id = c.id AND cs.user_id = ? " +
    "WHERE k.user_id = ? AND c.map_x IS NOT NULL AND c.map_y IS NOT NULL" + (classId ? " AND l.class_id = ?" : "")
  ).all(...[uid, uid].concat(classId ? [classId] : []));
  const now = Math.floor(Date.now() / 1000);
  const groups = classId
    ? mapGroups(rows, r => String(r.title || "").split(CHAPTER_SEP)[0].trim(), now)
    : mapGroups(rows, r => r.class_id, now).map(g => { delete g.lessons; return g; });
  res.json({ groups });
});

router.get("/analytics", requireAuth, function(req, res) {
  var uid = req.session.userId;
  var parsedDays = parseInt(req.query.days, 10);
  var days = Math.min(90, Math.max(7, isNaN(parsedDays) ? 60 : parsedDays));
  var secs = days * 86400;
  // Day-level charts read the attempt_daily rollup (lib/attemptDaily.js), so the window is
  // whole UTC days and a week is seven of them counted back from today, not 604,800
  // seconds back from this instant: a bucket edge can move by up to a day.
  var since = "-" + days + " days";

  var heatmapRows = db.prepare(
    "SELECT day, SUM(cnt) AS cnt, CASE WHEN SUM(samples) > 0 THEN SUM(ms) END AS ms " +
    "FROM attempt_daily WHERE user_id=? AND day >= date('now', ?) GROUP BY day"
  ).all(uid, since);

  var weeklyRows = db.prepare(
    "SELECT " + WEEKS_AGO + " AS weeks_ago, SUM(cnt) AS cnt, SUM(CASE WHEN correct=1 THEN cnt ELSE 0 END) AS correct " +
    "FROM attempt_daily WHERE user_id=? AND day >= date('now', ?) GROUP BY weeks_ago"
  ).all(uid, since);

  // New-card introduction pace over time: each card's first-ever attempt (across all of the
  // user's history, not just this window) is the day it was "new" to them. Same underlying
  // signal as /new-card-estimate's historical-pace query, just bucketed by week instead of
  // reduced to a single average — lets the trend chart show whether pace is rising or falling.
  var newCardsWeeklyRows = db.prepare(`
    SELECT CAST((strftime('%s','now') - first_seen) / 604800 AS INTEGER) AS weeks_ago, COUNT(*) AS cnt
    FROM (
      SELECT card_id, MIN(created_at) AS first_seen
      FROM attempts
      WHERE user_id = ?
      GROUP BY card_id
    )
    WHERE first_seen >= strftime('%s','now') - ?
    GROUP BY weeks_ago
  `).all(uid, secs);

  // Summed per card first, then joined: joining every attempt to its card, lesson and class
  // cost three lookups per attempt (287 -> 145 ms on a 120k-attempt account). An index on
  // (user_id, card_id, ...) halved it again, but node-sqlite3-wasm's planner then chose it
  // for the dashboard's ORDER BY created_at LIMIT query, 1 ms -> 159 ms, so there is none.
  var lessonRows = db.prepare(
    "SELECT l.id, l.title, cl.name AS class_name, " +
    "SUM(a.n) AS total_attempts, SUM(a.c) AS correct_attempts " +
    "FROM (SELECT card_id, COUNT(*) AS n, SUM(correct) AS c FROM attempts WHERE user_id=? GROUP BY card_id) a " +
    "JOIN cards c ON c.id=a.card_id " +
    "JOIN lessons l ON l.id=c.lesson_id " +
    "JOIN classes cl ON cl.id=l.class_id AND cl.user_id=? AND cl.archived=0 " +
    "GROUP BY l.id " +
    "ORDER BY (correct_attempts * 1.0 / total_attempts) ASC"
  ).all(uid, uid);


  // Retention is represented as observed weekly accuracy, not predicted FSRS recall.
  // The client zero-fills missing weeks using the same window as the study-volume trend.
  var retentionTrend = weeklyRows.map(function(r) {
    return { weeks_ago: r.weeks_ago, total: r.cnt, correct: r.correct || 0 };
  });
  var gradeDistribution = db.prepare(
    "SELECT source, NULLIF(grade, '') AS grade, correct, SUM(cnt) AS cnt FROM attempt_daily " +
    "WHERE user_id=? AND day >= date('now', ?) " +
    "GROUP BY source, grade, correct ORDER BY source, grade"
  ).all(uid, since);

  // Only attempts with measured duration contribute. Older attempts and quiz sessions
  // without timing data are excluded rather than treated as zero-second reviews.
  var reviewTimeWeeklyRows = db.prepare(
    "SELECT " + WEEKS_AGO + " AS weeks_ago, SUM(samples) AS samples, SUM(ms) * 1.0 / SUM(samples) AS avg_ms " +
    "FROM attempt_daily WHERE user_id=? AND day >= date('now', ?) AND samples > 0 GROUP BY weeks_ago"
  ).all(uid, since);

  // Card history is fetched on demand by /card-history/:cardId; avoid shipping every
  // attempt row with each dashboard request.

  // Struggling lessons — windowed (was lifetime on /dashboard; a lesson shouldn't stay
  // flagged long after the user actually fixed it) and requires >=3 attempted cards so
  // one bad card early on doesn't flag an otherwise-fine lesson.
  var attemptRows = db.prepare(
    "SELECT a.card_id, a.correct, l.id AS lesson_id, l.title, c.name AS class_name " +
    "FROM attempts a " +
    "JOIN cards ca ON a.card_id = ca.id " +
    "JOIN lessons l ON ca.lesson_id = l.id " +
    "JOIN classes c ON l.class_id = c.id " +
    "WHERE c.user_id=? AND a.user_id=? AND c.archived=0 AND a.created_at >= strftime('%s','now') - ? " +
    "ORDER BY l.id, ca.id, a.created_at"
  ).all(uid, uid, secs);

  var lessonCardAttempts = {};
  var lessonMeta = {};
  attemptRows.forEach(function(r) {
    if (!lessonCardAttempts[r.lesson_id]) lessonCardAttempts[r.lesson_id] = {};
    if (!lessonCardAttempts[r.lesson_id][r.card_id]) lessonCardAttempts[r.lesson_id][r.card_id] = [];
    lessonCardAttempts[r.lesson_id][r.card_id].push({ correct: r.correct });
    lessonMeta[r.lesson_id] = { id: r.lesson_id, title: r.title, class_name: r.class_name };
  });

  var MIN_STRUGGLING_SAMPLE = 3;
  var strugglingLessons = [];
  Object.keys(lessonCardAttempts).forEach(function(lid) {
    var cardsAttempted = Object.values(lessonCardAttempts[lid]);
    if (cardsAttempted.length < MIN_STRUGGLING_SAMPLE) return;
    var hardCount = cardsAttempted.filter(function(atts) { return computeStats(atts).level === "hard"; }).length;
    var hardRatio = hardCount / cardsAttempted.length;
    if (hardRatio > 0.4) strugglingLessons.push(Object.assign({}, lessonMeta[lid], { hardRatio: hardRatio }));
  });
  strugglingLessons.sort(function(a, b) { return b.hardRatio - a.hardRatio; });

  res.json({
    heatmap: heatmapRows,
    weeklyTrend: weeklyRows,
    retentionTrend: retentionTrend,
    gradeDistribution: gradeDistribution,
    reviewTimeTrend: reviewTimeWeeklyRows,
    newCardsWeeklyTrend: newCardsWeeklyRows,
    lessonBreakdown: lessonRows,
    strugglingLessons: strugglingLessons,
    days: days
  });
});

router.get("/card-history/:cardId", requireAuth, function(req, res) {
  var uid = req.session.userId;
  var card = db.prepare(
    "SELECT c.id, c.format, c.data FROM cards c " +
    "JOIN lessons l ON l.id=c.lesson_id " +
    "JOIN classes cl ON cl.id=l.class_id " +
    "WHERE c.id=? AND cl.user_id=?"
  ).get(req.params.cardId, uid);
  if (!card) return res.status(404).json({ error: "Not found" });

  var attemptLimit = 500;
  var attempts = db.prepare(
    "SELECT created_at, correct, source, grade, duration_ms FROM attempts " +
    "WHERE card_id=? AND user_id=? ORDER BY created_at DESC, id DESC LIMIT ?"
  ).all(card.id, uid, attemptLimit + 1);
  var hasMore = attempts.length > attemptLimit;
  if (hasMore) attempts.pop();
  attempts.reverse();
  res.json({ card: card, attempts: attempts, hasMore: hasMore });
});

router.get("/accuracy/classes", requireAuth, function(req, res) {
  var uid = req.session.userId;
  var rows = db.prepare(
    "SELECT l.class_id, COUNT(a.id) AS total, " +
    "SUM(CASE WHEN a.correct = 1 THEN 1 ELSE 0 END) AS correct " +
    "FROM attempts a " +
    "JOIN cards c ON a.card_id = c.id " +
    "JOIN lessons l ON c.lesson_id = l.id " +
    "JOIN classes cl ON l.class_id = cl.id " +
    "WHERE a.user_id = ? AND cl.user_id = ? " +
    "GROUP BY l.class_id"
  ).all(uid, uid);
  var map = {};
  rows.forEach(function(r) { map[r.class_id] = { correct: r.correct || 0, total: r.total || 0 }; });
  res.json(map);
});

router.get("/accuracy/lessons", requireAuth, function(req, res) {
  var uid = req.session.userId;
  var classId = req.query.classId;
  if (!classId) return res.status(400).json({ error: "classId required" });
  var cls = db.prepare("SELECT id FROM classes WHERE id = ? AND user_id = ?").get(classId, uid);
  if (!cls) return res.status(404).json({ error: "Not found" });
  var rows = db.prepare(
    "SELECT c.lesson_id, COUNT(a.id) AS total, " +
    "SUM(CASE WHEN a.correct = 1 THEN 1 ELSE 0 END) AS correct " +
    "FROM attempts a JOIN cards c ON a.card_id = c.id " +
    "JOIN lessons l ON c.lesson_id = l.id " +
    "WHERE l.class_id = ? AND a.user_id = ? GROUP BY c.lesson_id"
  ).all(classId, uid);
  var map = {};
  rows.forEach(function(r) {
    var pct = r.total > 0 ? Math.round((r.correct || 0) / r.total * 100) : 0;
    map[r.lesson_id] = { correct: r.correct || 0, total: r.total || 0, pct: pct };
  });
  res.json(map);
});

// GET /api/stats/srs-distribution — buckets by the FSRS interval a card is currently
// scheduled at (srs_due_at minus its last review), using the same perceptual boundaries the
// old fixed-step ladder used (10m/1h/4h/1d/3d/7d/21d/...), so the chart's shape stays
// familiar even though the underlying scheduler is now continuous, not step-indexed. Cards
// still in FSRS's Learning/Relearning state get their own bucket since they're qualitatively
// different from "a Review card with a short interval."
//
// Optional ?days= scopes to cards last reviewed within that window (calendar-day-aligned,
// same pattern as the Study Time fix — never a raw-seconds cutoff, which would let a
// straddled day corrupt the bucket a card falls into). Matches this chart's home inside the
// period-pill-gated "Study Charts" section, where every sibling chart already respects the
// selected window — this one silently didn't, showing an always-all-time snapshot regardless
// of the pill selected.
router.get("/srs-distribution", requireAuth, (req, res) => {
  const parsedWindowDays = parseInt(req.query.days, 10);
  const windowDays = (!isNaN(parsedWindowDays) && parsedWindowDays > 0)
    ? Math.min(90, Math.max(7, parsedWindowDays))
    : null;
  const windowClause = windowDays
    ? "AND date(COALESCE(fsrs_last_review_at, updated_at), 'unixepoch') >= date('now', ?)"
    : "";
  const params = windowDays
    ? [req.session.userId, "-" + windowDays + " days"]
    : [req.session.userId];

  const rows = db.prepare(
    "SELECT bucket, COUNT(*) AS cnt FROM (" +
    "  SELECT" +
    "    CASE" +
    "      WHEN fsrs_state IN (1,3) THEN 'learning'" +
    "      WHEN iv <    3600 THEN 'b_10m'  WHEN iv <   14400 THEN 'b_1h'" +
    "      WHEN iv <   86400 THEN 'b_4h'   WHEN iv <  259200 THEN 'b_1d'" +
    "      WHEN iv <  604800 THEN 'b_3d'   WHEN iv < 1814400 THEN 'b_7d'" +
    "      WHEN iv < 3628800 THEN 'b_21d'  WHEN iv < 7257600 THEN 'b_42d'" +
    "      WHEN iv <14515200 THEN 'b_84d'  WHEN iv <29030400 THEN 'b_168d'" +
    "      WHEN iv <31536000 THEN 'b_336d' ELSE 'b_1yr'" +
    "    END AS bucket" +
    "  FROM (" +
    "    SELECT fsrs_state, srs_due_at - COALESCE(fsrs_last_review_at, updated_at) AS iv" +
    "    FROM card_states WHERE user_id = ? AND srs_due_at IS NOT NULL " + windowClause +
    "  )" +
    ") GROUP BY bucket"
  ).all(...params);
  res.json(rows);
});

// GET /api/stats/future-due — how many cards are due over the next FUTURE_DUE_WINDOW_DAYS days.
// Cards already due or overdue count toward today, and archived classes are left out, so the
// Today bar agrees with the "Due for Review" count instead of reading "nothing due" beside it.
const FUTURE_DUE_WINDOW_DAYS = 14;
// ?tz= (Date#getTimezoneOffset minutes) groups by the user's local days, which is how the
// workload preview lines bars up with the easy days; without it the days are UTC as elsewhere.
router.get("/future-due", requireAuth, (req, res) => {
  const shift = -normalizeTz(Number(req.query.tz)) * 60;
  const rows = db.prepare(
    "SELECT CASE WHEN cs.srs_due_at <= strftime('%s','now') THEN date(strftime('%s','now') + ?, 'unixepoch') " +
    "ELSE date(cs.srs_due_at + ?, 'unixepoch') END AS day, COUNT(*) AS cnt " +
    "FROM card_states cs JOIN cards ca ON ca.id = cs.card_id " +
    "JOIN lessons l ON l.id = ca.lesson_id JOIN classes c ON c.id = l.class_id " +
    "WHERE cs.user_id = ? AND c.user_id = ? AND c.archived = 0 " +
    "AND cs.srs_due_at IS NOT NULL AND cs.srs_due_at <= strftime('%s','now') + ? AND " + inStudySql("ca") + " " +
    "GROUP BY day"
  ).all(shift, shift, req.session.userId, req.session.userId, FUTURE_DUE_WINDOW_DAYS * 86400);
  res.json({ days: rows, windowDays: FUTURE_DUE_WINDOW_DAYS });
});

// What the home board and the end of a session need about today: cards answered, the
// streak with its rest days, this week's row, and the user's typical seconds per card.
const MEDIAN_SAMPLE = 200;

function median(values) {
  if (!values.length) return null;
  const sorted = values.slice().sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

// Today's answers with whether each card had been answered before today (UTC), the day
// boundary every other "today" number uses.
function todayActivity(uid) {
  const dayStart = Math.floor(Date.parse(new Date().toISOString().slice(0, 10) + "T00:00:00Z") / 1000);
  return summarizeToday(db.prepare(
    "SELECT a.card_id, a.duration_ms, EXISTS (SELECT 1 FROM attempts b WHERE b.card_id = a.card_id " +
    "AND b.user_id = a.user_id AND b.created_at < ?) AS seen_before " +
    "FROM attempts a WHERE a.user_id = ? AND a.created_at >= ?"
  ).all(dayStart, uid, dayStart));
}

function todayStats(uid) {
  const days = db.prepare(
    "SELECT DISTINCT date(created_at, 'unixepoch') AS day FROM attempts WHERE user_id = ? ORDER BY day DESC"
  ).all(uid).map(r => r.day);
  const todayStr = new Date().toISOString().slice(0, 10);
  const s = computeStreak(days, todayStr);
  const count = db.prepare(
    "SELECT COUNT(*) AS cnt FROM attempts WHERE user_id = ? AND date(created_at,'unixepoch') = date('now')"
  ).get(uid).cnt;
  // Flashcards and quiz questions take very different times, so each gets its own median;
  // a median, not a mean, so one card left open over lunch does not double the estimate.
  const medianMs = {};
  ["flashcard", "quiz"].forEach(source => {
    medianMs[source] = median(db.prepare(
      "SELECT duration_ms FROM attempts WHERE user_id = ? AND source = ? AND duration_ms > 0 " +
      "ORDER BY created_at DESC LIMIT ?"
    ).all(uid, source, MEDIAN_SAMPLE).map(r => r.duration_ms));
  });
  return {
    date: todayStr,
    count,
    streak: s.streak,
    studiedToday: s.studiedToday,
    restAvailableToday: s.restAvailableToday,
    week: weekRow(days, s.restDays, todayStr),
    medianMs,
    activity: todayActivity(uid),
    // The busiest earlier day, so the session-complete screen can say when today beats it.
    bestDay: db.prepare(
      "SELECT day, SUM(cnt) AS count FROM attempt_daily WHERE user_id = ? AND day < ? GROUP BY day ORDER BY count DESC, day DESC LIMIT 1"
    ).get(uid, todayStr) || null
  };
}

router.get("/today", requireAuth, (req, res) => {
  res.json(todayStats(req.session.userId));
});

// GET /api/stats/reviews-today — answers today to cards first answered on an earlier day,
// used to enforce the daily review cap. First answers to new cards do not count: the cap is
// "Max reviews per day", and the Home strip shows this same number against it.
router.get("/reviews-today", requireAuth, (req, res) => {
  res.json({ count: todayActivity(req.session.userId).reviews });
});

// GET /api/stats/new-card-estimate — estimate how many never-studied cards the user could
// reasonably introduce today, based on historical new-card pace and recent accuracy. A
// separate concept from "Max reviews per day" (reviews-today above) — that caps due-review
// load, this estimates new-card intake; deliberately kept as its own endpoint/number so the
// two "daily budget" concepts don't get merged or confused in the UI.
const NEW_CARD_ACCURACY_WINDOW_DAYS = 7;
const NEW_CARD_COLD_START_MIN_ACTIVE_DAYS = 3;
const NEW_CARD_COLD_START_MIN_RECENT_ATTEMPTS = 10;
const NEW_CARD_COLD_START_DEFAULT = 10;

router.get("/new-card-estimate", requireAuth, (req, res) => {
  const uid = req.session.userId;

  // Historical pace: for each card ever attempted, its first-attempt day is the day it was
  // "new" to this user. Average new-cards-introduced only over days that had >=1 introduction
  // (same "exclude untracked days, don't count as zero" convention as /dashboard's studyTime).
  const introRow = db.prepare(`
    SELECT COUNT(*) AS activeDays, AVG(cnt) AS avgNewPerActiveDay
    FROM (
      SELECT date(first_seen, 'unixepoch') AS day, COUNT(*) AS cnt
      FROM (
        SELECT card_id, MIN(created_at) AS first_seen
        FROM attempts
        WHERE user_id = ?
        GROUP BY card_id
      )
      GROUP BY day
    )
  `).get(uid);
  const activeDays = introRow.activeDays || 0;
  const avgNewPerActiveDay = introRow.avgNewPerActiveDay || 0;

  // Recent performance adjustment
  const accRow = db.prepare(
    "SELECT COUNT(*) AS total, SUM(CASE WHEN correct=1 THEN 1 ELSE 0 END) AS correct " +
    "FROM attempts WHERE user_id = ? AND created_at >= strftime('%s','now') - ?"
  ).get(uid, NEW_CARD_ACCURACY_WINDOW_DAYS * 86400);
  const recentTotal   = accRow.total || 0;
  const recentCorrect = accRow.correct || 0;

  let accuracyMultiplier = 1.0;
  if (recentTotal >= NEW_CARD_COLD_START_MIN_RECENT_ATTEMPTS) {
    const acc = recentCorrect / recentTotal;
    accuracyMultiplier = acc >= 0.85 ? 1.15 : acc >= 0.70 ? 1.0 : acc >= 0.50 ? 0.7 : 0.4;
  }

  // Cards never scheduled, non-archived classes only
  const availRow = db.prepare(
    "SELECT COUNT(*) AS n FROM cards ca " +
    "JOIN lessons l ON ca.lesson_id = l.id " +
    "JOIN classes c ON l.class_id = c.id " +
    "LEFT JOIN card_states cs ON cs.card_id = ca.id AND cs.user_id = ? " +
    "WHERE c.user_id = ? AND c.archived = 0 AND " + UNSCHEDULED_SQL + " AND " + inStudySql("ca")
  ).get(uid, uid);
  const availableNewCards = availRow.n || 0;
  // Per class, for Study now's class checklist: its names, and how many new cards each
  // could add when only some classes are picked.
  const byClass = db.prepare(
    "SELECT c.id, c.name, COUNT(ca.id) - COUNT(cs.srs_due_at) AS available FROM classes c " +
    "LEFT JOIN lessons l ON l.class_id = c.id " +
    "LEFT JOIN cards ca ON ca.lesson_id = l.id AND " + inStudySql("ca") + " " +
    "LEFT JOIN card_states cs ON cs.card_id = ca.id AND cs.user_id = ? " +
    "WHERE c.user_id = ? AND c.archived = 0 GROUP BY c.id ORDER BY c.sort_order, c.created_at"
  ).all(uid, uid);

  // The goal is for the whole day, so the cards already introduced today count towards what
  // it can be: they have left the never-touched pool, and capping by that pool alone shrank
  // the goal as it was met ("New cards 6 / 0" after learning the last six).
  const pool = availableNewCards + todayActivity(uid).newCards;
  const personalized = activeDays >= NEW_CARD_COLD_START_MIN_ACTIVE_DAYS;
  let estimatedNewCards = personalized
    ? Math.round(avgNewPerActiveDay * accuracyMultiplier)
    : Math.min(NEW_CARD_COLD_START_DEFAULT, pool);
  estimatedNewCards = Math.max(0, Math.min(estimatedNewCards, pool));

  res.json({
    estimatedNewCards,
    availableNewCards,
    byClass,
    personalized,
    avgNewPerActiveDay: Math.round(avgNewPerActiveDay * 10) / 10,
    activeDays,
    recentAccuracy: recentTotal > 0 ? Math.round((recentCorrect / recentTotal) * 100) : null,
    recentAttempts: recentTotal,
    accuracyMultiplier
  });
});

// GET /api/stats/class-eta — when each class should be Completed and Mastered, for the Study
// order sheet. Its own request, fetched only when the sheet opens: /new-card-estimate loads with
// every Home view, and these queries seek once per card.
//
// Pace is new cards actually learned per calendar day over the last 4 weeks, not the daily goal:
// the goal is what Study now offers, intake is what the learner did, and days off count.
// masterDays is the median time from a card's first answer to the review that mastered it. When a
// card became mastered is not stored, so the sample is cards mastered with an interval of at most
// 60 days: FSRS grows a passed interval 2-3x, so their last review is very likely the one that
// crossed 21 days. Only cards that did master are sampled, so it leans optimistic.
const ETA_PACE_WINDOW_DAYS = 28, ETA_PACE_MIN_DAYS = 7;
const ETA_MASTER_MIN_SAMPLES = 20, ETA_MASTER_SAMPLE = 500, ETA_JUST_MASTERED_MAX_SEC = 60 * 86400;

// Too few mastered cards to measure: answer Good every time with the learner's own scheduler until
// an interval reaches 21 days, and count the days to that review. Load balancing is ignored.
function simulatedMasterDays(sched) {
  const t0 = new Date();
  let card = cardFromState(null, t0), at = t0;
  for (let i = 0; i < 30; i++) {
    const next = sched.next(card, at, Rating.Good).card;
    if (next.due - at >= MASTERED_INTERVAL_SEC * 1000) return (at - t0) / 86400000;
    at = next.due; card = next;
  }
  return (at - t0) / 86400000;
}

router.get("/class-eta", requireAuth, (req, res) => {
  const uid = req.session.userId;
  const now = Math.floor(Date.now() / 1000), since = now - ETA_PACE_WINDOW_DAYS * 86400;
  const first = db.prepare("SELECT MIN(created_at) AS t FROM attempts WHERE user_id = ?").get(uid).t;
  const fresh = db.prepare(
    "SELECT COUNT(*) AS n FROM (SELECT DISTINCT card_id FROM attempts WHERE user_id = ? AND created_at >= ?) r " +
    "WHERE NOT EXISTS (SELECT 1 FROM attempts b WHERE b.card_id = r.card_id AND b.user_id = ? AND b.created_at < ?)"
  ).get(uid, since, uid, since).n;
  const days = first == null ? 0 : Math.max(ETA_PACE_MIN_DAYS, Math.min(ETA_PACE_WINDOW_DAYS, (now - first) / 86400));
  const pacePerDay = days ? fresh / days : 0;

  // The 500 most recent are picked first, so the first-answer lookup runs 500 times, not once per card.
  const samples = db.prepare(
    "SELECT s.last - (SELECT MIN(a.created_at) FROM attempts a WHERE a.card_id = s.card_id AND a.user_id = ?) AS d FROM (" +
    "SELECT card_id, fsrs_last_review_at AS last FROM card_states WHERE user_id = ? AND fsrs_state = 2 AND fsrs_stability IS NOT NULL " +
    "AND fsrs_last_review_at IS NOT NULL AND srs_due_at - fsrs_last_review_at BETWEEN ? AND ? " +
    "ORDER BY fsrs_last_review_at DESC LIMIT ?) s"
  ).all(uid, uid, MASTERED_INTERVAL_SEC, ETA_JUST_MASTERED_MAX_SEC, ETA_MASTER_SAMPLE).map(r => r.d).filter(d => d > 0);
  const measured = samples.length >= ETA_MASTER_MIN_SAMPLES;
  const masterDays = measured ? median(samples) / 86400 : simulatedMasterDays(userScheduler(db, uid));

  // readyAt: when the class's learned, unmastered cards should all be mastered. Each card is taken
  // at the latest of: its next review (only a review masters), masterDays after its first answer
  // (the usual time), and -- for a card behind that, after lapses -- the share of masterDays its
  // interval is still short of 21 days, counted from now. Without the last, a lapsed card said
  // "mastered today" every day until it was.
  const lag = masterDays * 86400;
  const rows = db.prepare(
    "SELECT c.id, COUNT(ca.id) AS total, " +
    "SUM(CASE WHEN ca.id IS NOT NULL AND NOT " + MASTERED_SQL + " THEN 1 ELSE 0 END) AS unmastered, " +
    "MAX(CASE WHEN cs.srs_due_at IS NOT NULL AND NOT " + MASTERED_SQL + " THEN max(cs.srs_due_at, " +
    "COALESCE((SELECT MIN(a.created_at) FROM attempts a WHERE a.card_id = ca.id AND a.user_id = ?), cs.updated_at) + ?, " +
    "? + ? * (1.0 - min(1.0, max(0, cs.srs_due_at - COALESCE(cs.fsrs_last_review_at, cs.updated_at)) * 1.0 / ?))) END) AS readyAt " +
    "FROM classes c LEFT JOIN lessons l ON l.class_id = c.id LEFT JOIN cards ca ON ca.lesson_id = l.id AND " + inStudySql("ca") + " " +
    "LEFT JOIN card_states cs ON cs.card_id = ca.id AND cs.user_id = ? " +
    "WHERE c.user_id = ? AND c.archived = 0 GROUP BY c.id"
  ).all(MASTERED_INTERVAL_SEC, MASTERED_INTERVAL_SEC, uid, lag, now, lag, MASTERED_INTERVAL_SEC, uid, uid);

  res.json({
    pacePerDay: Math.round(pacePerDay * 100) / 100,
    masterDays: Math.round(masterDays * 10) / 10,
    masterDaysMeasured: measured,
    classes: rows.map(r => ({
      id: r.id, total: r.total, unmastered: r.unmastered || 0,
      readyAt: r.readyAt == null ? null : Math.round(r.readyAt)
    }))
  });
});

// GET /api/stats/week-recap — last week (Monday to Sunday, on the streak's UTC days) against
// the week before, for the sheet Home shows once a week. "Top class" is the class with the most
// answers: when a card became mastered is not recorded, so mastery gained can't be counted.
function weekNumbers(uid, monday) {
  const from = Date.parse(monday + "T00:00:00Z") / 1000, to = from + 7 * 86400;
  const days = db.prepare(
    "SELECT DISTINCT date(created_at, 'unixepoch') AS day FROM attempts WHERE user_id = ? AND created_at >= ? AND created_at < ?"
  ).all(uid, from, to).map(r => r.day);
  const answers = db.prepare(
    "SELECT COUNT(*) AS n FROM attempts WHERE user_id = ? AND created_at >= ? AND created_at < ?"
  ).get(uid, from, to).n;
  const newCards = db.prepare(
    "SELECT COUNT(*) AS n FROM (SELECT MIN(created_at) AS first FROM attempts WHERE user_id = ? GROUP BY card_id) " +
    "WHERE first >= ? AND first < ?"
  ).get(uid, from, to).n;
  return { from, to, days, studyDays: days.length, answers, newCards };
}

router.get("/week-recap", requireAuth, (req, res) => {
  const uid = req.session.userId;
  const today = new Date().toISOString().slice(0, 10);
  const week = addDays(weekStart(today), -7);
  const cur = weekNumbers(uid, week);
  const prev = weekNumbers(uid, addDays(week, -7));
  const top = db.prepare(
    "SELECT c.id, c.name, COUNT(*) AS answers FROM attempts a " +
    "JOIN cards ca ON ca.id = a.card_id JOIN lessons l ON l.id = ca.lesson_id JOIN classes c ON c.id = l.class_id " +
    "WHERE a.user_id = ? AND a.created_at >= ? AND a.created_at < ? GROUP BY c.id ORDER BY answers DESC, c.name LIMIT 1"
  ).get(uid, cur.from, cur.to);
  let topClass = null;
  if (top) {
    const firsts = db.prepare(
      "SELECT COUNT(*) AS n FROM (SELECT a.card_id, MIN(a.created_at) AS first FROM attempts a " +
      "JOIN cards ca ON ca.id = a.card_id JOIN lessons l ON l.id = ca.lesson_id " +
      "WHERE a.user_id = ? AND l.class_id = ? GROUP BY a.card_id) WHERE first >= ? AND first < ?"
    ).get(uid, top.id, cur.from, cur.to).n;
    topClass = { id: top.id, name: top.name, answers: top.answers, newCards: firsts };
  }
  const user = db.prepare("SELECT preferences FROM users WHERE id = ?").get(uid);
  let prefs = {};
  try { prefs = JSON.parse((user && user.preferences) || "{}") || {}; } catch (_) {}
  res.json({
    week,
    days: Array.from({ length: 7 }, (_, i) => cur.days.includes(addDays(week, i))),
    studyDays: cur.studyDays, answers: cur.answers, newCards: cur.newCards,
    prev: { studyDays: prev.studyDays, answers: prev.answers, newCards: prev.newCards },
    topClass,
    seen: prefs.weekRecapSeen === week
  });
});

// POST /api/stats/week-recap/seen { week } — stored with the account, so a recap closed on
// the phone does not open again on the laptop.
router.post("/week-recap/seen", requireAuth, (req, res) => {
  const week = req.body && req.body.week;
  if (typeof week !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(week)) return res.status(400).json({ error: "week must be YYYY-MM-DD" });
  const uid = req.session.userId;
  const user = db.prepare("SELECT preferences FROM users WHERE id = ?").get(uid);
  let prefs = {};
  try { prefs = JSON.parse((user && user.preferences) || "{}") || {}; } catch (_) {}
  prefs.weekRecapSeen = week;
  db.prepare("UPDATE users SET preferences = ? WHERE id = ?").run(JSON.stringify(prefs), uid);
  res.json({ ok: true });
});

// POST /api/stats/lessons-done { newIds } — of the lessons holding these cards (cards that were
// new when a session began and were answered in it), the ones with no unanswered card left:
// lessons that session finished.
const LESSONS_DONE_MAX = 2000;
router.post("/lessons-done", requireAuth, (req, res) => {
  const ids = req.body && req.body.newIds;
  if (!Array.isArray(ids) || ids.length > LESSONS_DONE_MAX || !ids.every(id => typeof id === "string")) {
    return res.status(400).json({ error: "newIds must be an array of card ids" });
  }
  if (!ids.length) return res.json({ lessons: [] });
  const uid = req.session.userId;
  const lessons = db.prepare(
    "SELECT DISTINCT l.id, l.title FROM cards ca JOIN lessons l ON l.id = ca.lesson_id JOIN classes c ON c.id = l.class_id " +
    "WHERE ca.id IN (" + ids.map(() => "?").join(",") + ") AND c.user_id = ?"
  ).all(...ids, uid);
  const left = db.prepare(
    "SELECT COUNT(*) AS total, SUM(CASE WHEN EXISTS (SELECT 1 FROM attempts a WHERE a.card_id = ca.id AND a.user_id = ?) THEN 0 ELSE 1 END) AS open " +
    "FROM cards ca WHERE ca.lesson_id = ?"
  );
  res.json({ lessons: lessons.map(l => Object.assign(l, left.get(uid, l.id)))
    .filter(l => l.total > 0 && !l.open).map(l => ({ id: l.id, title: l.title, cards: l.total })) });
});

module.exports = router;
