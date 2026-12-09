"use strict";

// KnowledgeApp → FlashcardApp sync. Authenticated by personal API token, not session.
// Every event is safe to replay: outcomes are decided from the card's current state
// (same text → noop, split card already in lesson → skipped), so KnowledgeApp can retry
// a batch whose response it never received without duplicating or re-flagging anything.

const express = require("express");
const db      = require("../db");
const { moveCards } = require("../lib/moveCards");
const classLayout = require("../lib/classLayout");
const { forEachBatch } = require("../lib/batch");
const { cardFromState } = require("../fsrs");
const { userScheduler } = require("../lib/memory");
const { requireApiToken } = require("../middleware/apiToken");
const { resetLeech } = require("../lib/leech");
const { studiedSql } = require("../lib/labels");
const { validClozeText, validGapfill } = require("../lib/cloze");
const { rateLimit, byApiUser } = require("../middleware/rateLimit");
const router  = express.Router();

const MAX_EVENTS = 500;
const MAX_LINK_UNITS = 2000;
const MAX_SPLIT_CARDS = 20;
const MAX_ID_LEN = 128;
const MAX_TEXT_LEN = 20000;
const MAX_LINK_CARDS = 2000;
const MAX_ADD_CARDS = 500;
const MAX_REMOVE_CARDS = 1000;
const MAX_CONVERT_CARDS = 500;
const MAX_TITLE_LEN = 200;
const MAX_SOURCES = 500;
const MAX_SOURCE_LEN = 4000;
const MAX_RELATED = 3;
const MAX_NEEDS = 10;
const MAX_KNOWN_CHARS = 5000;
const MAX_BOOK_NAME = 200;
const MAX_LAYOUT_LESSONS = 500;
const MAX_LAYOUT_CARDS = 10000;
const EVENT_TYPES = ["updated", "deleted", "restored", "split"];

const limiter = rateLimit({ windowMs: 60 * 1000, max: 120, message: "Too many sync requests. Try again later.", keyFn: byApiUser });
router.use(requireApiToken, limiter);

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function isId(v) {
  return typeof v === "string" && v.length > 0 && v.length <= MAX_ID_LEN;
}

function isText(v) {
  return typeof v === "string" && v.trim().length > 0 && v.length <= MAX_TEXT_LEN;
}

// A card's text arrives as term + def, as `cloze` (one sentence with {{c1::…}} gaps), as
// `gapfill` (a passage, {text, distractors?, title?}), or as `mcq` (a scenario question,
// {question, correct, distractors: 1-4, explanation?}). The kinds never mix on one item.
function validMcq(m) {
  return !!m && isText(m.question) && isText(m.correct) && Array.isArray(m.distractors)
    && m.distractors.length >= 1 && m.distractors.length <= 4 && m.distractors.every(isText)
    && (m.explanation === undefined || isText(m.explanation));
}

function cardText(item) {
  if (item.mcq !== undefined) {
    const m = item.mcq;
    if (item.term !== undefined || item.def !== undefined || item.cloze !== undefined || item.gapfill !== undefined || !validMcq(m)) return null;
    const out = { question: m.question.trim(), correct: m.correct.trim(), distractors: m.distractors.map(w => w.trim()) };
    if (m.explanation !== undefined) out.explanation = m.explanation.trim();
    return { mcq: out };
  }
  if (item.gapfill !== undefined) {
    const g = item.gapfill;
    if (item.term !== undefined || item.def !== undefined || item.cloze !== undefined || !validGapfill(g)) return null;
    const out = { text: g.text.trim() };
    if (g.title !== undefined && g.title.trim()) out.title = g.title.trim();
    if (g.distractors !== undefined) out.distractors = g.distractors.map(w => w.trim());
    return { gapfill: out };
  }
  if (item.cloze !== undefined)
    return item.term === undefined && item.def === undefined && validClozeText(item.cloze)
      ? { cloze: item.cloze.trim() } : null;
  return isText(item.term) && isText(item.def) ? { term: item.term.trim(), def: item.def.trim() } : null;
}

function cardRow(text) {
  if (text.mcq !== undefined) return { format: "mcq", data: JSON.stringify(text.mcq) };
  if (text.gapfill !== undefined) return { format: "gapfill", data: JSON.stringify(text.gapfill) };
  return text.cloze !== undefined
    ? { format: "cloze", data: JSON.stringify({ text: text.cloze }) }
    : { format: "term-def", data: JSON.stringify({ term: text.term, def: text.def }) };
}

function validateEvent(ev) {
  if (!ev || !EVENT_TYPES.includes(ev.type)) return "type must be one of " + EVENT_TYPES.join(", ");
  if (!isId(ev.external_id)) return "external_id required";
  if (ev.type === "updated" || ev.type === "restored") {
    if (!cardText(ev)) return "term and def, cloze with a {{c1::…}} gap, gapfill with 2-8 gaps, or mcq, required";
  }
  if (ev.merged_into !== undefined) {
    if (ev.type !== "deleted" || !isId(ev.merged_into) || ev.merged_into === ev.external_id)
      return "merged_into is only for a deleted event, and names another unit";
  }
  if (ev.type === "split") {
    if (!Array.isArray(ev.cards) || ev.cards.length < 1 || ev.cards.length > MAX_SPLIT_CARDS)
      return "cards must be an array of 1-" + MAX_SPLIT_CARDS;
    for (const c of ev.cards) {
      if (!c || !isId(c.external_id) || !cardText(c))
        return "each split card needs external_id, and term and def, cloze or gapfill";
    }
  }
  return null;
}

function cardsForExternalId(userId, externalId) {
  return db.prepare(
    "SELECT cards.* FROM cards " +
    "JOIN lessons ON cards.lesson_id = lessons.id " +
    "JOIN classes ON lessons.class_id = classes.id " +
    "WHERE classes.user_id = ? AND cards.external_id = ?"
  ).all(userId, externalId);
}

function applyUpdate(card, text, now, userId) {
  const mcq = text.mcq !== undefined;
  const cloze = text.cloze !== undefined, gapfill = text.gapfill !== undefined;
  if (card.format !== (mcq ? "mcq" : gapfill ? "gapfill" : cloze ? "cloze" : "term-def")) return false;
  let old;
  try { old = JSON.parse(card.data); } catch (_) { old = {}; }
  const trimmed = v => (typeof v === "string" ? v.trim() : v);
  // A passage or a scenario is replaced whole: its options belong to its text.
  const nextData = mcq ? JSON.stringify(text.mcq) : gapfill ? JSON.stringify(text.gapfill)
    : JSON.stringify(cloze ? { ...old, text: text.cloze } : { ...old, term: text.term, def: text.def });
  if (mcq && card.data !== nextData && old.question === text.mcq.question && old.correct === text.mcq.correct
      && JSON.stringify(old.distractors) === JSON.stringify(text.mcq.distractors)) {
    // Only the explanation changed: nothing the learner answers changed, so the schedule
    // and the card's review state stay as they are.
    db.prepare("UPDATE cards SET data = ? WHERE id = ?").run(nextData, card.id);
    return true;
  }
  if (mcq || gapfill ? card.data === nextData
      : cloze ? trimmed(old.text) === text.cloze : trimmed(old.term) === text.term && trimmed(old.def) === text.def) return false;
  const prev = card.upstream_prev_data ?? card.data;
  if (prev === nextData) {
    db.prepare(
      "UPDATE cards SET data = ?, upstream_change = NULL, upstream_changed_at = NULL, upstream_prev_data = NULL WHERE id = ?"
    ).run(nextData, card.id);
  } else {
    db.prepare(
      "UPDATE cards SET data = ?, upstream_change = 'updated', upstream_changed_at = ?, upstream_prev_data = ? WHERE id = ?"
    ).run(nextData, now, prev, card.id);
    // Due now, but stability/difficulty untouched: a reworded card is re-checked soon
    // without being demoted to brand new. Cards never reviewed have no due date and stay new.
    db.prepare(
      "UPDATE card_states SET srs_due_at = ? WHERE card_id = ? AND user_id = ? AND srs_due_at IS NOT NULL AND srs_due_at > ?"
    ).run(now, card.id, userId, now);
  }
  // New wording, so the lapses that made it a leech belong to the old text.
  resetLeech(db, card.id);
  return true;
}

function applyDeleted(card, now) {
  if (card.upstream_change === "deleted") return false;
  db.prepare("UPDATE cards SET upstream_change = 'deleted', upstream_changed_at = ? WHERE id = ?").run(now, card.id);
  return true;
}

// KnowledgeApp merged this card's unit into another. Where the other unit's card is in the
// same class, this card is the same concept twice, so it is removed -- a flag alone was
// cleared by "Mark all shown as reviewed" and left both cards in the class. Each user's
// progress moves over when it is ahead (more reviews, then the later review); the keeper
// wins a tie. Attempts stay as they are, as on any delete, so history and stats keep them.
function applyMerged(card, mergedInto) {
  const keeper = db.prepare(
    "SELECT cards.id FROM cards JOIN lessons ON cards.lesson_id = lessons.id " +
    "WHERE cards.external_id = ? AND cards.id != ? " +
    "AND lessons.class_id = (SELECT class_id FROM lessons WHERE id = ?) ORDER BY cards.rowid LIMIT 1"
  ).get(mergedInto, card.id, card.lesson_id);
  if (!keeper) return false;
  const rank = s => [s.fsrs_reps || 0, s.fsrs_last_review_at || 0];
  db.prepare("SELECT * FROM card_states WHERE card_id = ?").all(card.id).forEach(s => {
    const k = db.prepare("SELECT * FROM card_states WHERE card_id = ? AND user_id = ?").get(keeper.id, s.user_id);
    if (k) {
      const [a, b] = [rank(s), rank(k)];
      if (a[0] < b[0] || (a[0] === b[0] && a[1] <= b[1])) return;
      db.prepare("DELETE FROM card_states WHERE card_id = ? AND user_id = ?").run(keeper.id, s.user_id);
    }
    db.prepare("UPDATE card_states SET card_id = ? WHERE card_id = ? AND user_id = ?").run(keeper.id, card.id, s.user_id);
  });
  db.prepare("DELETE FROM cards WHERE id = ?").run(card.id);
  return true;
}

function applyRestored(card, text, now, userId) {
  let changed = false;
  if (card.upstream_change === "deleted") {
    const next = card.upstream_prev_data == null ? null : "updated";
    db.prepare("UPDATE cards SET upstream_change = ?, upstream_changed_at = ? WHERE id = ?")
      .run(next, next ? card.upstream_changed_at : null, card.id);
    card = { ...card, upstream_change: next };
    changed = true;
  }
  return applyUpdate(card, text, now, userId) || changed;
}

// Rewrites the lesson's order densely (0..n-1) with new cards placed after their anchors.
// A shift of `sort_order > anchor` is not enough: sort_order is COUNT-based and repeats,
// so a card tied with the anchor but created later would still sort before the new cards.
// Opens no transaction; callers run it inside theirs.
function placeInLesson(lessonId, anchored, tail) {
  const rows = db.prepare(
    "SELECT id, sort_order FROM cards WHERE lesson_id = ? ORDER BY sort_order, created_at, rowid"
  ).all(lessonId);
  const order = [];
  rows.forEach(r => {
    order.push({ existing: r });
    (anchored.get(r.id) || []).forEach(item => order.push({ item }));
  });
  tail.forEach(item => order.push({ item }));

  const placed = [];
  order.forEach((entry, i) => {
    if (entry.existing) {
      if (entry.existing.sort_order !== i)
        db.prepare("UPDATE cards SET sort_order = ? WHERE id = ?").run(i, entry.existing.id);
      return;
    }
    const id = genId();
    const row = cardRow(cardText(entry.item));
    db.prepare("INSERT INTO cards (id, lesson_id, format, data, sort_order, external_id) VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, lessonId, row.format, row.data, i, entry.item.external_id);
    placed.push({ item: entry.item, id });
  });
  return placed;
}

function applySplit(anchor, newCards) {
  const existing = new Set(
    db.prepare("SELECT external_id FROM cards WHERE lesson_id = ? AND external_id IS NOT NULL")
      .all(anchor.lesson_id).map(r => r.external_id)
  );
  const toAdd = newCards.filter(c => !existing.has(c.external_id));
  if (toAdd.length === 0) return false;
  placeInLesson(anchor.lesson_id, new Map([[anchor.id, toAdd]]), []);
  return true;
}

function ownClass(userId, classId) {
  return db.prepare("SELECT id, name, archived FROM classes WHERE id = ? AND user_id = ?").get(classId, userId);
}

function ensureVocabularyLesson(userId) {
  const rows = db.prepare("SELECT id, name, archived FROM classes WHERE user_id = ? ORDER BY created_at, id").all(userId);
  let cls = rows.find(row => row.name === "English Vocabulary" && !row.archived);
  if (!cls) {
    const names = new Set(rows.map(row => row.name));
    let name = "English Vocabulary", suffix = 2;
    while (names.has(name)) name = "English Vocabulary (" + suffix++ + ")";
    const id = genId();
    const order = db.prepare("SELECT COUNT(*) AS n FROM classes WHERE user_id = ?").get(userId).n;
    db.prepare("INSERT INTO classes (id, user_id, name, color, icon, sort_order) VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, userId, name, "#0f766e", "book", order);
    cls = { id, name };
  }

  const lessons = db.prepare("SELECT id, title, format FROM lessons WHERE class_id = ? ORDER BY sort_order, created_at")
    .all(cls.id);
  let lesson = lessons.find(row => row.title === "Saved Words" && row.format === "term-def");
  if (!lesson) {
    const titles = new Set(lessons.map(row => row.title));
    let title = "Saved Words", suffix = 2;
    while (titles.has(title)) title = "Saved Words (" + suffix++ + ")";
    const id = genId();
    const order = db.prepare("SELECT COALESCE(MAX(sort_order), -1) + 1 AS n FROM lessons WHERE class_id = ?")
      .get(cls.id).n;
    db.prepare("INSERT INTO lessons (id, class_id, title, format, sort_order) VALUES (?, ?, ?, 'term-def', ?)")
      .run(id, cls.id, title, order);
    lesson = { id, title, format: "term-def" };
  }
  return { class: cls, lesson };
}

// GET /api/integrations/knowledge/ping — lets KnowledgeApp check its token
router.get("/ping", (req, res) => {
  const user = db.prepare("SELECT email FROM users WHERE id = ?").get(req.userId);
  res.json({ ok: true, email: user ? user.email : null });
});

// POST /api/integrations/knowledge/events  { events: [...] }
router.post("/events", (req, res) => {
  const events = req.body && req.body.events;
  if (!Array.isArray(events) || events.length < 1 || events.length > MAX_EVENTS)
    return res.status(400).json({ error: "events must be an array of 1-" + MAX_EVENTS });
  for (let i = 0; i < events.length; i++) {
    if (!events[i] || !isId(events[i].id))
      return res.status(400).json({ error: "event " + i + ": id required" });
  }

  const userId = req.userId;
  const held = new Set();
  const results = events.map(ev => {
    const invalid = validateEvent(ev);
    if (invalid) return { id: ev.id, status: "invalid", cards: 0, error: invalid };
    if (held.has(ev.external_id))
      return { id: ev.id, status: "error", cards: 0, error: "held: earlier event for this card failed" };
    try {
      return db.transaction(() => {
        const cards = cardsForExternalId(userId, ev.external_id);
        if (cards.length === 0) return { id: ev.id, status: "not_found", cards: 0 };
        const now = Math.floor(Date.now() / 1000);
        let touched = 0;
        cards.forEach(card => {
          let changed = false;
          if (ev.type === "updated")  changed = applyUpdate(card, cardText(ev), now, userId);
          if (ev.type === "deleted")
            changed = (ev.merged_into && applyMerged(card, ev.merged_into)) || applyDeleted(card, now);
          if (ev.type === "restored") changed = applyRestored(card, cardText(ev), now, userId);
          if (ev.type === "split")    changed = applySplit(card, ev.cards);
          if (changed) touched++;
        });
        return { id: ev.id, status: touched ? "applied" : "noop", cards: touched };
      })();
    } catch (e) {
      console.error("[integrations] event failed:", e.message);
      held.add(ev.external_id);
      return { id: ev.id, status: "error", cards: 0, error: "internal error" };
    }
  });
  res.json({ results });
});

// POST /api/integrations/knowledge/link  { units: [{external_id, term, def}] }
// One-time backfill for cards imported before external ids existed: exact trimmed
// term+def match, only fills cards that have no link yet.
router.post("/link", (req, res) => {
  const units = req.body && req.body.units;
  if (!Array.isArray(units) || units.length < 1 || units.length > MAX_LINK_UNITS)
    return res.status(400).json({ error: "units must be an array of 1-" + MAX_LINK_UNITS });

  const byText = new Map();
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (!u || !isId(u.external_id) || typeof u.term !== "string" || typeof u.def !== "string")
      return res.status(400).json({ error: "unit " + i + ": external_id, term and def required" });
    const key = u.term.trim() + "\u0000" + u.def.trim();
    if (!byText.has(key)) byText.set(key, new Set());
    byText.get(key).add(u.external_id);
  }
  let ambiguous = 0;
  byText.forEach((ids, key) => { if (ids.size > 1) { ambiguous++; byText.delete(key); } });

  const cards = db.prepare(
    "SELECT cards.id, cards.data FROM cards " +
    "JOIN lessons ON cards.lesson_id = lessons.id " +
    "JOIN classes ON lessons.class_id = classes.id " +
    "WHERE classes.user_id = ? AND cards.format = 'term-def' AND cards.external_id IS NULL"
  ).all(req.userId);

  const links = [];
  const matched = new Set();
  cards.forEach(card => {
    let data;
    try { data = JSON.parse(card.data); } catch (_) { return; }
    if (typeof data.term !== "string" || typeof data.def !== "string") return;
    const ids = byText.get(data.term.trim() + "\u0000" + data.def.trim());
    if (!ids) return;
    const externalId = ids.values().next().value;
    links.push([externalId, card.id]);
    matched.add(externalId);
  });

  db.transaction(() => {
    const stmt = db.prepare("UPDATE cards SET external_id = ? WHERE id = ? AND external_id IS NULL");
    links.forEach(([externalId, cardId]) => stmt.run(externalId, cardId));
  })();

  res.json({
    linked_cards: links.length,
    matched_units: matched.size,
    unmatched_units: byText.size - matched.size,
    ambiguous
  });
});

// POST /api/integrations/knowledge/sources  { sources: [{external_id | card_id, text, before?, after?, related?}] }
// Sets the book passage on every card of this user linked to each unit. A card made before
// KnowledgeApp has no unit, so KnowledgeApp finds its passage by the card's own words and
// sends it by card_id -- which only ever touches a card with no external_id: a linked card's
// passage belongs to its unit and the next sync would put that back.
// A new passage clears the learner's verdict on the old one (a 'good' stays when the same
// text is resent), and the passage the learner rejected is never written back. `before` and
// `after` are the book's text around the passage, shown behind "Read more". `related` is the
// same concept's passage in other books, [{book, text}]; a resend without it clears it. Replaying a batch
// writes the same text again; a unit or card with nothing to update counts as not_found.
router.post("/sources", (req, res) => {
  const sources = req.body && req.body.sources;
  if (!Array.isArray(sources) || sources.length < 1 || sources.length > MAX_SOURCES)
    return res.status(400).json({ error: "sources must be an array of 1-" + MAX_SOURCES });
  for (let i = 0; i < sources.length; i++) {
    const s = sources[i];
    if (!s || isId(s.external_id) === isId(s.card_id) || typeof s.text !== "string" || !s.text.trim() || s.text.length > MAX_SOURCE_LEN)
      return res.status(400).json({ error: "source " + i + ": one of external_id or card_id, and text (1-" + MAX_SOURCE_LEN + " chars) required" });
    if ([s.before, s.after].some(x => x != null && (typeof x !== "string" || x.length > MAX_SOURCE_LEN)))
      return res.status(400).json({ error: "source " + i + ": before and after are text of at most " + MAX_SOURCE_LEN + " chars" });
    if (s.related != null && (!Array.isArray(s.related) || s.related.length > MAX_RELATED || !s.related.every(r =>
      r && typeof r.book === "string" && r.book.trim() && r.book.length <= MAX_BOOK_NAME &&
      typeof r.text === "string" && r.text.trim() && r.text.length <= MAX_SOURCE_LEN)))
      return res.status(400).json({ error: "source " + i + ": related is at most " + MAX_RELATED + " of {book, text}" });
  }
  let updated = 0, notFound = 0;
  db.transaction(() => {
    const byUnit = db.prepare(
      "UPDATE cards SET source = ?, source_verdict = CASE WHEN source IS ? THEN source_verdict ELSE NULL END, source_note = NULL, " +
      "source_before = ?, source_after = ?, source_related = ? WHERE external_id = ? AND source_rejected IS NOT ? AND lesson_id IN (" +
      "SELECT lessons.id FROM lessons JOIN classes ON lessons.class_id = classes.id WHERE classes.user_id = ?)"
    );
    const byCard = db.prepare(
      "UPDATE cards SET source = ?, source_verdict = CASE WHEN source IS ? THEN source_verdict ELSE NULL END, source_note = NULL, " +
      "source_before = ?, source_after = ?, source_related = ? WHERE id = ? AND external_id IS NULL AND source_rejected IS NOT ? AND lesson_id IN (" +
      "SELECT lessons.id FROM lessons JOIN classes ON lessons.class_id = classes.id WHERE classes.user_id = ?)"
    );
    sources.forEach(s => {
      const text = s.text.trim();
      const ctx = (x) => (typeof x === "string" && x.trim() ? x.trim() : null);
      const related = s.related && s.related.length
        ? JSON.stringify(s.related.map(r => ({ book: r.book.trim(), text: r.text.trim() }))) : null;
      const n = (s.card_id ? byCard : byUnit).run(text, text, ctx(s.before), ctx(s.after), related, s.card_id || s.external_id, text, req.userId).changes;
      if (n) updated += n; else notFound++;
    });
  })();
  res.json({ updated, not_found: notFound });
});

// POST /api/integrations/knowledge/needs  { needs: [{external_id, needs: [external_id]}] }
// Sets which cards each linked card builds on (cards.needs). An empty list clears it. The
// listed ids are not checked here: a prerequisite not synced yet simply is not offered until
// it is, since the study screen looks them up in the card's own class when it needs them.
router.post("/needs", (req, res) => {
  const needs = req.body && req.body.needs;
  if (!Array.isArray(needs) || needs.length < 1 || needs.length > MAX_SOURCES)
    return res.status(400).json({ error: "needs must be an array of 1-" + MAX_SOURCES });
  for (let i = 0; i < needs.length; i++) {
    const n = needs[i];
    if (!n || !isId(n.external_id) || !Array.isArray(n.needs) || n.needs.length > MAX_NEEDS || !n.needs.every(isId))
      return res.status(400).json({ error: "needs " + i + ": external_id and needs (at most " + MAX_NEEDS + " external ids) required" });
  }
  let updated = 0, notFound = 0;
  db.transaction(() => {
    const set = db.prepare(
      "UPDATE cards SET needs = ? WHERE external_id = ? AND lesson_id IN (" +
      "SELECT lessons.id FROM lessons JOIN classes ON lessons.class_id = classes.id WHERE classes.user_id = ?)"
    );
    needs.forEach(n => {
      const c = set.run(n.needs.length ? JSON.stringify(n.needs) : null, n.external_id, req.userId).changes;
      if (c) updated += c; else notFound++;
    });
  })();
  res.json({ updated, not_found: notFound });
});

// POST /api/integrations/knowledge/labels  { labels: [{external_id, kinds: [name], style: name}] }
// Sets each linked card's labels (cards.labels). The names are not checked against a list:
// KnowledgeApp's list of labels changes, and the study filter offers whatever the cards carry.
const MAX_LABEL_CHARS = 40, MAX_KINDS = 5;
router.post("/labels", (req, res) => {
  const labels = req.body && req.body.labels;
  if (!Array.isArray(labels) || labels.length < 1 || labels.length > MAX_SOURCES)
    return res.status(400).json({ error: "labels must be an array of 1-" + MAX_SOURCES });
  const name = (v) => typeof v === "string" && v.trim().length > 0 && v.length <= MAX_LABEL_CHARS;
  for (let i = 0; i < labels.length; i++) {
    const l = labels[i];
    if (!l || !isId(l.external_id) || !Array.isArray(l.kinds) || l.kinds.length < 1 || l.kinds.length > MAX_KINDS ||
        !l.kinds.every(name) || !name(l.style))
      return res.status(400).json({ error: "labels " + i + ": external_id, kinds (1-" + MAX_KINDS + " names) and style required" });
  }
  let updated = 0, notFound = 0;
  db.transaction(() => {
    const set = db.prepare(
      "UPDATE cards SET labels = ? WHERE external_id = ? AND lesson_id IN (" +
      "SELECT lessons.id FROM lessons JOIN classes ON lessons.class_id = classes.id WHERE classes.user_id = ?)"
    );
    labels.forEach(l => {
      const c = set.run(JSON.stringify({ kinds: l.kinds, style: l.style }), l.external_id, req.userId).changes;
      if (c) updated += c; else notFound++;
    });
  })();
  res.json({ updated, not_found: notFound });
});

// POST /api/integrations/knowledge/known  { known: [{external_id, from: {book, term, def} | null}] }
// Sets what each linked card's learner already knows (cards.known_from). null clears it.
router.post("/known", (req, res) => {
  const known = req.body && req.body.known;
  if (!Array.isArray(known) || known.length < 1 || known.length > MAX_SOURCES)
    return res.status(400).json({ error: "known must be an array of 1-" + MAX_SOURCES });
  const text = (v) => typeof v === "string" && v.trim().length > 0 && v.length <= MAX_KNOWN_CHARS;
  for (let i = 0; i < known.length; i++) {
    const k = known[i];
    if (!k || !isId(k.external_id) || !(k.from === null || (k.from && text(k.from.book) && text(k.from.term) && text(k.from.def))))
      return res.status(400).json({ error: "known " + i + ": external_id and from (null, or book, term and def) required" });
  }
  let updated = 0, notFound = 0;
  db.transaction(() => {
    const set = db.prepare(
      "UPDATE cards SET known_from = ? WHERE external_id = ? AND lesson_id IN (" +
      "SELECT lessons.id FROM lessons JOIN classes ON lessons.class_id = classes.id WHERE classes.user_id = ?)"
    );
    known.forEach(k => {
      const v = k.from && JSON.stringify({ book: k.from.book, term: k.from.term, def: k.from.def });
      const c = set.run(v, k.external_id, req.userId).changes;
      if (c) updated += c; else notFound++;
    });
  })();
  res.json({ updated, not_found: notFound });
});

// POST /api/integrations/knowledge/map  { map: [{external_id, x, y}] }
// Sets each linked card's place on KnowledgeApp's map (cards.map_x, map_y). null clears it.
router.post("/map", (req, res) => {
  const map = req.body && req.body.map;
  if (!Array.isArray(map) || map.length < 1 || map.length > MAX_SOURCES)
    return res.status(400).json({ error: "map must be an array of 1-" + MAX_SOURCES });
  const coord = (v) => v === null || (typeof v === "number" && v >= -1 && v <= 2);
  for (let i = 0; i < map.length; i++) {
    const m = map[i];
    if (!m || !isId(m.external_id) || !coord(m.x) || !coord(m.y) || (m.x === null) !== (m.y === null))
      return res.status(400).json({ error: "map " + i + ": external_id, x and y (numbers, or both null) required" });
  }
  let updated = 0, notFound = 0;
  db.transaction(() => {
    const set = db.prepare(
      "UPDATE cards SET map_x = ?, map_y = ? WHERE external_id = ? AND lesson_id IN (" +
      "SELECT lessons.id FROM lessons JOIN classes ON lessons.class_id = classes.id WHERE classes.user_id = ?)"
    );
    map.forEach(m => {
      const c = set.run(m.x, m.y, m.external_id, req.userId).changes;
      if (c) updated += c; else notFound++;
    });
  })();
  res.json({ updated, not_found: notFound });
});

// POST /api/integrations/knowledge/siblings  { siblings: [{external_id, of}] }
// Marks each scenario card with the concept card it asks about (cards.sibling_of).
router.post("/siblings", (req, res) => {
  const siblings = req.body && req.body.siblings;
  if (!Array.isArray(siblings) || siblings.length < 1 || siblings.length > MAX_SOURCES ||
      !siblings.every(s => s && isId(s.external_id) && isId(s.of) && s.of !== s.external_id))
    return res.status(400).json({ error: "siblings must be 1-" + MAX_SOURCES + " of {external_id, of}" });
  let updated = 0, notFound = 0;
  db.transaction(() => {
    const set = db.prepare(
      "UPDATE cards SET sibling_of = ? WHERE external_id = ? AND lesson_id IN (" +
      "SELECT lessons.id FROM lessons JOIN classes ON lessons.class_id = classes.id WHERE classes.user_id = ?)"
    );
    siblings.forEach(s => {
      const c = set.run(s.of, s.external_id, req.userId).changes;
      if (c) updated += c; else notFound++;
    });
  })();
  res.json({ updated, not_found: notFound });
});

// GET /api/integrations/knowledge/classes — what KnowledgeApp can reconcile into
router.get("/classes", (req, res) => {
  const rows = db.prepare(
    "SELECT cl.id, cl.name, cl.archived, COUNT(DISTINCT l.id) AS lessons, COUNT(ca.id) AS cards, " +
    "COALESCE(SUM(ca.format = 'term-def'), 0) AS term_def_cards, COUNT(ca.external_id) AS linked_cards " +
    "FROM classes cl LEFT JOIN lessons l ON l.class_id = cl.id LEFT JOIN cards ca ON ca.lesson_id = l.id " +
    "WHERE cl.user_id = ? GROUP BY cl.id ORDER BY cl.sort_order, cl.created_at"
  ).all(req.userId);
  res.json({ classes: rows.map(r => ({ ...r, archived: !!r.archived })) });
});

// POST /api/integrations/knowledge/classes  { name, color?, icon? }
// Lets KnowledgeApp create the class for a book that has none, so "sync this book" works
// without a manual import. Always creates: KnowledgeApp keeps the book → class mapping and
// only calls this when it has none, and refuses on its side when a class of that name
// already exists (that class is the user's and should be reconciled, not duplicated).
router.post("/classes", (req, res) => {
  const body = req.body || {};
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name || name.length > MAX_TITLE_LEN) return res.status(400).json({ error: "name must be 1-" + MAX_TITLE_LEN + " chars" });
  const color = typeof body.color === "string" && /^#[0-9a-fA-F]{3,8}$/.test(body.color) ? body.color : "#2563eb";
  const icon = typeof body.icon === "string" && body.icon.length <= 40 ? body.icon : "book";
  const count = db.prepare("SELECT COUNT(*) AS n FROM classes WHERE user_id = ?").get(req.userId).n;
  const id = genId();
  db.prepare("INSERT INTO classes (id, user_id, name, color, icon, sort_order, tags) VALUES (?, ?, ?, ?, ?, ?, '[]')")
    .run(id, req.userId, name, color, icon, count);
  res.status(201).json({ id, name, archived: false, lessons: 0, cards: 0, term_def_cards: 0, linked_cards: 0 });
});

// PUT /api/integrations/knowledge/lessons/:id { title }
// Changes the title in place so card ids and learner progress remain untouched.
router.put("/lessons/:id", (req, res) => {
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  if (!title || Array.from(title).length > MAX_TITLE_LEN)
    return res.status(400).json({ error: "title must be 1-" + MAX_TITLE_LEN + " chars" });
  const lesson = db.prepare(
    "SELECT l.id FROM lessons l JOIN classes c ON l.class_id = c.id WHERE l.id = ? AND c.user_id = ?"
  ).get(req.params.id, req.userId);
  if (!lesson) return res.status(404).json({ error: "Not found" });
  db.prepare("UPDATE lessons SET title = ? WHERE id = ?").run(title, lesson.id);
  res.json({ id: lesson.id, title });
});

// PUT /api/integrations/knowledge/classes/:id/layout
//   { lessons: [{ title, external_ids }], concept?: [{ title, external_ids }] }
// The class's lessons as KnowledgeApp has them now: `lessons` by chapter, and `concept` by
// concept when the book has that layout too. Both are stored (lib/classLayout.js) and the one
// the learner picked for the class is applied, so the learner's switch needs no KnowledgeApp
// run. A sync without `concept` drops the stored one and shows the class by chapter.
function layoutError(targets, name, item, seen) {
  if (!Array.isArray(targets) || targets.length < 1 || targets.length > MAX_LAYOUT_LESSONS)
    return name + " must be an array of 1-" + MAX_LAYOUT_LESSONS;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    const title = typeof t?.title === "string" ? t.title.trim() : "";
    if (!title || Array.from(title).length > MAX_TITLE_LEN)
      return item + " " + i + ": title must be 1-" + MAX_TITLE_LEN + " chars";
    if (!Array.isArray(t.external_ids) || !t.external_ids.every(isId))
      return item + " " + i + ": external_ids must be an array of ids";
    for (const ext of t.external_ids) {
      if (seen.has(ext)) return "external_id " + ext + " is in more than one place";
      seen.add(ext);
    }
  }
  if (seen.size > MAX_LAYOUT_CARDS) return "at most " + MAX_LAYOUT_CARDS + " cards";
  return null;
}

router.put("/classes/:id/layout", (req, res) => {
  const chapter = req.body?.lessons, concept = req.body?.concept;
  const err = layoutError(chapter, "lessons", "lesson", new Set()) ||
    (concept === undefined || concept === null ? null : layoutError(concept, "concept", "concept lesson", new Set()));
  if (err) return res.status(400).json({ error: err });

  const cls = ownClass(req.userId, req.params.id);
  if (!cls) return res.status(404).json({ error: "Not found" });

  let out;
  db.transaction(() => {
    const had = classLayout.stored(cls.id);
    const active = concept && had?.active === "concept" ? "concept" : "chapter";
    classLayout.save(cls.id, chapter, concept || null, active);
    out = classLayout.apply(req.userId, cls.id, active === "concept" ? concept : chapter);
    out.active = active;
  })();
  res.json(out);
});

// GET /api/integrations/knowledge/classes/:id/cards
// Every card is returned: term-def rows carry term/def, other formats carry their raw
// `data` so KnowledgeApp can rewrite them as term-def (see /convert-cards).
// `position` replaces sort_order, which repeats and so means nothing on its own.
router.get("/classes/:id/cards", (req, res) => {
  const cls = ownClass(req.userId, req.params.id);
  if (!cls) return res.status(404).json({ error: "Not found" });

  const lessons = db.prepare(
    "SELECT l.id, l.title, l.format, COUNT(ca.id) AS card_count FROM lessons l " +
    "LEFT JOIN cards ca ON ca.lesson_id = l.id WHERE l.class_id = ? GROUP BY l.id ORDER BY l.sort_order, l.created_at"
  ).all(cls.id).map((l, i) => ({ id: l.id, title: l.title, format: l.format, position: i, card_count: l.card_count }));

  const rows = db.prepare(
    "SELECT ca.id, ca.lesson_id, ca.format, ca.data, ca.external_id, ca.upstream_change, ca.source, ca.source_verdict, ca.source_rejected, ca.source_note, cs.known, cs.srs_due_at, cs.fsrs_reps, " +
    "cs.fsrs_state, cs.fsrs_stability, cs.fsrs_difficulty, cs.fsrs_lapses, cs.fsrs_last_review_at, " +
    "CASE WHEN " + studiedSql("ca") + " THEN 0 ELSE 1 END AS not_studying " +
    "FROM cards ca JOIN lessons l ON ca.lesson_id = l.id " +
    "LEFT JOIN card_states cs ON cs.card_id = ca.id AND cs.user_id = ? " +
    "WHERE l.class_id = ? ORDER BY l.sort_order, l.created_at, ca.sort_order, ca.created_at, ca.rowid"
  ).all(req.userId, cls.id);

  const positions = new Map();
  const cards = [];
  const nowDate = new Date();
  const scheduler = userScheduler(db, req.userId);
  rows.forEach(r => {
    const position = positions.get(r.lesson_id) || 0;
    positions.set(r.lesson_id, position + 1);
    let data;
    try { data = JSON.parse(r.data); } catch (_) { return; }
    const card = {
      id: r.id, lesson_id: r.lesson_id, position, format: r.format,
      external_id: r.external_id, upstream_change: r.upstream_change,
      // "Did this passage help?" -- the passage judged and the answer. KnowledgeApp keeps a
      // rejected one out of every later search for this card.
      source_feedback: r.source_verdict === "bad" && r.source_rejected ? { verdict: "bad", text: r.source_rejected, note: r.source_note || "" }
        : r.source_verdict === "good" && r.source ? { verdict: "good", text: r.source } : null,
      studied: r.srs_due_at != null || (r.fsrs_reps || 0) > 0,
      // Left out by the learner's Which cards choice (lib/labels.js): counted nowhere here, so
      // KnowledgeApp leaves it out of a book's coverage too.
      not_studying: r.not_studying === 1,
      known: r.known == null ? null : r.known === 1,
      // Learning progress, read by KnowledgeApp's Fetch to measure how much of a book the
      // learner has actually taken in. Raw FSRS values; the interpretation lives there.
      progress: {
        state: r.fsrs_state == null ? null : r.fsrs_state,          // 0 new, 1 learning, 2 review, 3 relearning
        stability: r.fsrs_stability == null ? null : r.fsrs_stability,   // days
        difficulty: r.fsrs_difficulty == null ? null : r.fsrs_difficulty,
        reps: r.fsrs_reps || 0,
        lapses: r.fsrs_lapses || 0,
        last_review_at: r.fsrs_last_review_at || null,              // unix seconds
        due_at: r.srs_due_at || null,
        // Probability of recall right now, from the same scheduler that sets the due dates,
        // so KnowledgeApp never has to copy FSRS parameters that could drift.
        retrievability: r.fsrs_stability == null || !r.fsrs_last_review_at ? null
          : Number(scheduler.get_retrievability(cardFromState({
              fsrs_stability: r.fsrs_stability, fsrs_difficulty: r.fsrs_difficulty, fsrs_state: r.fsrs_state,
              fsrs_reps: r.fsrs_reps, fsrs_lapses: r.fsrs_lapses, fsrs_last_review_at: r.fsrs_last_review_at,
              srs_due_at: r.srs_due_at }, nowDate), nowDate, false).toFixed(4))
      }
    };
    if (r.format === "term-def") {
      if (typeof data.term !== "string" || typeof data.def !== "string") return;
      card.term = data.term; card.def = data.def;
    } else if (r.format === "cloze") {
      if (typeof data.text !== "string") return;
      card.cloze = data.text;
    } else if (r.format === "gapfill") {
      if (typeof data.text !== "string") return;
      card.gapfill = data;
    } else {
      card.data = data;
    }
    cards.push(card);
  });

  // Which layout the class shows, so KnowledgeApp names its lessons by that layout's titles.
  const layout = classLayout.summary(cls.id);
  res.json({ class: { id: cls.id, name: cls.name, archived: !!cls.archived }, lessons, cards,
    lesson_layout: layout ? layout.active : "chapter" });
});

// GET /api/integrations/knowledge/deletions?since=<id>
// Linked cards the learner deleted (kind 'card' or 'lesson'), oldest first, after the cursor KnowledgeApp last saw.
// Read-only: KnowledgeApp keeps the cursor, so a response lost in transit is simply re-read.
router.get("/deletions", (req, res) => {
  const since = Number.parseInt(req.query.since, 10);
  const rows = db.prepare(
    "SELECT id, external_id, card_id, kind, deleted_at FROM external_card_deletions " +
    "WHERE user_id = ? AND id > ? ORDER BY id LIMIT 1000"
  ).all(req.userId, Number.isFinite(since) && since > 0 ? since : 0);
  res.json({ deletions: rows, more: rows.length === 1000 });
});

// POST /api/integrations/knowledge/link-cards  { links: [{card_id, external_id}] }
// Links cards KnowledgeApp matched by meaning, where /link can only match exact text.
// Never overwrites a different link; touches nothing but external_id.
router.post("/link-cards", (req, res) => {
  const links = req.body && req.body.links;
  if (!Array.isArray(links) || links.length < 1 || links.length > MAX_LINK_CARDS)
    return res.status(400).json({ error: "links must be an array of 1-" + MAX_LINK_CARDS });
  for (let i = 0; i < links.length; i++) {
    if (!links[i] || !isId(links[i].card_id) || !isId(links[i].external_id))
      return res.status(400).json({ error: "link " + i + ": card_id and external_id required" });
  }

  try {
    const owned = new Map();
    forEachBatch([...new Set(links.map(l => l.card_id))], chunk => {
      db.prepare(
        "SELECT cards.id, cards.format, cards.external_id FROM cards " +
        "JOIN lessons ON cards.lesson_id = lessons.id JOIN classes ON lessons.class_id = classes.id " +
        "WHERE classes.user_id = ? AND cards.id IN (" + chunk.map(() => "?").join(",") + ")"
      ).all(req.userId, ...chunk).forEach(r => owned.set(r.id, r));
    });

    const counts = { linked: 0, already: 0, conflict: 0, not_found: 0, invalid: 0 };
    const results = [];
    db.transaction(() => {
      links.forEach(l => {
        const card = owned.get(l.card_id);
        let out;
        if (!card) out = { status: "not_found" };
        else if (card.format !== "term-def") out = { status: "invalid", error: "only term-def cards can be linked" };
        else if (card.external_id === l.external_id) out = { status: "already" };
        else if (card.external_id != null) out = { status: "conflict", current_external_id: card.external_id };
        else {
          db.prepare("UPDATE cards SET external_id = ? WHERE id = ? AND external_id IS NULL").run(l.external_id, card.id);
          card.external_id = l.external_id;
          out = { status: "linked" };
        }
        counts[out.status]++;
        results.push({ card_id: l.card_id, external_id: l.external_id, ...out });
      });
    })();
    res.json({ results, ...counts });
  } catch (e) {
    console.error("[integrations] link-cards failed:", e.message);
    res.status(500).json({ error: "internal error" });
  }
});

// POST /api/integrations/knowledge/convert-cards  { cards: [{card_id, term, def}] }
// Rewrites mcq / true-false cards as term-def in place. The card id is kept, so card_states,
// attempts and the FSRS schedule stay exactly as they were — deliberately not made due:
// the user chose to keep the current schedule. The original {format, data} goes to
// converted_from (first conversion only) so it can be undone. A lesson whose cards are all
// term-def afterwards becomes a term-def lesson.
router.post("/convert-cards", (req, res) => {
  const items = req.body && req.body.cards;
  if (!Array.isArray(items) || items.length < 1 || items.length > MAX_CONVERT_CARDS)
    return res.status(400).json({ error: "cards must be an array of 1-" + MAX_CONVERT_CARDS });
  for (let i = 0; i < items.length; i++) {
    const c = items[i];
    if (!c || !isId(c.card_id) || !isText(c.term) || !isText(c.def))
      return res.status(400).json({ error: "card " + i + ": card_id, term and def required" });
  }

  try {
    const owned = new Map();
    forEachBatch([...new Set(items.map(c => c.card_id))], chunk => {
      db.prepare(
        "SELECT cards.id, cards.lesson_id, cards.format, cards.data, cards.converted_from FROM cards " +
        "JOIN lessons ON cards.lesson_id = lessons.id JOIN classes ON lessons.class_id = classes.id " +
        "WHERE classes.user_id = ? AND cards.id IN (" + chunk.map(() => "?").join(",") + ")"
      ).all(req.userId, ...chunk).forEach(r => owned.set(r.id, r));
    });

    const counts = { converted: 0, already: 0, not_found: 0, invalid: 0 };
    const results = [];
    const touched = new Set();
    const lessonsConverted = [];
    db.transaction(() => {
      items.forEach(c => {
        const card = owned.get(c.card_id);
        const term = c.term.trim(), def = c.def.trim();
        let out;
        if (!card) out = { status: "not_found" };
        else if (card.format === "term-def") {
          let d; try { d = JSON.parse(card.data); } catch (_) { d = {}; }
          out = (typeof d.term === "string" && d.term.trim() === term && typeof d.def === "string" && d.def.trim() === def)
            ? { status: "already" }
            : { status: "invalid", error: "card is already term-def; send an updated event to change its text" };
        } else if (card.format === "image-def") {
          out = { status: "invalid", error: "image-def cards are not converted: the image would be lost" };
        } else if (card.format === "cloze") {
          out = { status: "invalid", error: "cloze cards are not converted: they sit beside a term-def card already" };
        } else if (card.format === "gapfill") {
          out = { status: "invalid", error: "gapfill passages are not converted: they sit beside term-def cards already" };
        } else {
          db.prepare("UPDATE cards SET format = 'term-def', data = ?, converted_from = COALESCE(converted_from, ?) WHERE id = ?")
            .run(JSON.stringify({ term, def }), JSON.stringify({ format: card.format, data: JSON.parse(card.data) }), card.id);
          card.format = "term-def";
          card.data = JSON.stringify({ term, def });
          touched.add(card.lesson_id);
          out = { status: "converted" };
        }
        counts[out.status]++;
        results.push({ card_id: c.card_id, ...out });
      });

      touched.forEach(lessonId => {
        const left = db.prepare("SELECT COUNT(*) AS n FROM cards WHERE lesson_id = ? AND format NOT IN ('term-def', 'cloze', 'gapfill')").get(lessonId).n;
        if (left === 0) {
          const changed = db.prepare("UPDATE lessons SET format = 'term-def' WHERE id = ? AND format != 'term-def'").run(lessonId);
          if (changed.changes) lessonsConverted.push(lessonId);
        }
      });
    })();
    res.json({ results, lessons_converted: lessonsConverted, ...counts });
  } catch (e) {
    console.error("[integrations] convert-cards failed:", e.message);
    res.status(500).json({ error: "internal error" });
  }
});

// POST /api/integrations/knowledge/add-cards
//   { class_id, cards: [{external_id, term, def | cloze | gapfill | mcq, lesson_id? | after_card_id? | new_lesson_title?}] }
// Adds into an existing class. One transaction per request; replay-safe because an
// external_id already in the class is `exists`, and a new lesson is only created
// when at least one card will actually go into it.
router.post("/add-cards", (req, res) => {
  const body = req.body || {};
  const items = body.cards;
  if (!isId(body.class_id)) return res.status(400).json({ error: "class_id required" });
  if (!Array.isArray(items) || items.length < 1 || items.length > MAX_ADD_CARDS)
    return res.status(400).json({ error: "cards must be an array of 1-" + MAX_ADD_CARDS });
  for (let i = 0; i < items.length; i++) {
    const c = items[i];
    if (!c || !isId(c.external_id) || !cardText(c))
      return res.status(400).json({ error: "card " + i + ": external_id, and term and def, cloze, gapfill or mcq, required" });
    if (c.new_lesson_title != null) {
      const t = typeof c.new_lesson_title === "string" ? c.new_lesson_title.trim() : "";
      if (!t || t.length > MAX_TITLE_LEN || c.lesson_id != null || c.after_card_id != null)
        return res.status(400).json({ error: "card " + i + ": new_lesson_title must be 1-" + MAX_TITLE_LEN + " chars, without lesson_id or after_card_id" });
    } else {
      const hasLesson = c.lesson_id != null, hasAnchor = c.after_card_id != null;
      if ((!hasLesson && !hasAnchor) || (hasLesson && !isId(c.lesson_id)) || (hasAnchor && !isId(c.after_card_id)))
        return res.status(400).json({ error: "card " + i + ": lesson_id, after_card_id or new_lesson_title required" });
    }
  }

  const cls = ownClass(req.userId, body.class_id);
  if (!cls) return res.status(404).json({ error: "Not found" });

  try {
    const results = items.map((c, index) => ({ index, external_id: c.external_id }));
    const counts = { added: 0, exists: 0, not_found: 0, invalid: 0 };
    const lessonsOut = [];

    db.transaction(() => {
      const linked = new Map();
      db.prepare(
        "SELECT ca.external_id, ca.id, ca.lesson_id FROM cards ca JOIN lessons l ON ca.lesson_id = l.id " +
        "WHERE l.class_id = ? AND ca.external_id IS NOT NULL ORDER BY ca.created_at"
      ).all(cls.id).forEach(r => { if (!linked.has(r.external_id)) linked.set(r.external_id, r); });
      const lessons = db.prepare("SELECT id, title, format FROM lessons WHERE class_id = ? ORDER BY sort_order, created_at").all(cls.id);
      const lessonById = new Map(lessons.map(l => [l.id, l]));
      const anchorStmt = db.prepare(
        "SELECT cards.id, cards.lesson_id FROM cards JOIN lessons ON cards.lesson_id = lessons.id WHERE cards.id = ? AND lessons.class_id = ?"
      );

      const byLesson = new Map();   // lessonId -> { anchored: Map(anchorId -> items), tail: items }
      const byTitle = new Map();    // title -> [{ item, result }]
      const resultOf = new Map();   // item -> its result row
      const place = (lessonId, anchorId, item, result) => {
        if (!byLesson.has(lessonId)) byLesson.set(lessonId, { anchored: new Map(), tail: [] });
        const slot = byLesson.get(lessonId);
        if (anchorId) {
          if (!slot.anchored.has(anchorId)) slot.anchored.set(anchorId, []);
          slot.anchored.get(anchorId).push(item);
        } else slot.tail.push(item);
        resultOf.set(item, result);
      };

      items.forEach((c, i) => {
        const result = results[i];
        const fail = (status, error) => { result.status = status; if (error) result.error = error; counts[status]++; };
        const hit = linked.get(c.external_id);
        if (hit) {
          // A repeat within this request has no card yet; report it without inventing an id.
          result.status = "exists";
          if (hit.id) { result.card_id = hit.id; result.lesson_id = hit.lesson_id; }
          counts.exists++;
          return;
        }

        if (c.new_lesson_title != null) {
          const title = c.new_lesson_title.trim();
          if (!byTitle.has(title)) byTitle.set(title, []);
          byTitle.get(title).push({ item: c, result });
          linked.set(c.external_id, { id: null, lesson_id: null });
          return;
        }

        let lessonId = c.lesson_id;
        if (c.after_card_id != null) {
          const anchor = anchorStmt.get(c.after_card_id, cls.id);
          if (!anchor) return fail("not_found", "after_card_id not in this class");
          if (lessonId != null && anchor.lesson_id !== lessonId) return fail("invalid", "after_card_id is not in lesson_id");
          lessonId = anchor.lesson_id;
        }
        const lesson = lessonById.get(lessonId);
        if (!lesson) return fail("not_found", "lesson_id not in this class");
        if (lesson.format !== "term-def") return fail("invalid", "lesson is not term-def");

        linked.set(c.external_id, { id: null, lesson_id: lessonId });
        place(lessonId, c.after_card_id || null, c, result);
      });

      byTitle.forEach((entries, title) => {
        let lesson = lessons.find(l => l.format === "term-def" && l.title.trim() === title);
        let created = false;
        if (!lesson) {
          lesson = { id: genId(), title, format: "term-def" };
          db.prepare(
            "INSERT INTO lessons (id, class_id, title, format, sort_order) " +
            "VALUES (?, ?, ?, 'term-def', (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM lessons WHERE class_id = ?))"
          ).run(lesson.id, cls.id, title, cls.id);
          lessons.push(lesson);
          created = true;
        }
        lessonsOut.push({ id: lesson.id, title, created });
        entries.forEach(({ item, result }) => place(lesson.id, null, item, result));
      });

      byLesson.forEach((slot, lessonId) => {
        placeInLesson(lessonId, slot.anchored, slot.tail).forEach(({ item, id }) => {
          const result = resultOf.get(item);
          result.status = "added"; result.card_id = id; result.lesson_id = lessonId;
          counts.added++;
        });
      });
    })();

    res.json({ results, lessons: lessonsOut, ...counts });
  } catch (e) {
    console.error("[integrations] add-cards failed:", e.message);
    res.status(500).json({ error: "internal error" });
  }
});

// GET /api/integrations/knowledge/vocabulary — saved words waiting for enrichment.
router.get("/vocabulary", (req, res) => {
  const rawLimit = req.query.limit == null ? "20" : req.query.limit;
  const limit = Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    return res.status(400).json({ error: "limit must be an integer from 1 to 100" });

  const requests = db.prepare(
    "SELECT id, selected_text, context_text, source_class_name, source_lesson_title, created_at " +
    "FROM vocabulary_requests WHERE user_id = ? AND status = 'pending' " +
    "ORDER BY created_at, id LIMIT ?"
  ).all(req.userId, limit);
  res.json({ requests });
});

// POST /api/integrations/knowledge/vocabulary/:id/complete — add the enriched word to its deck.
// POST /remove-cards { class_id, external_ids }: delete cards KnowledgeApp made, outright,
// with their reviews. A `deleted` event only flags a card for the learner to confirm; this is
// for a kind of card the learner asked KnowledgeApp to take back as a whole (retired gap cards).
// No deletion tombstone: the learner gave no verdict on any one card, so none goes back.
router.post("/remove-cards", (req, res) => {
  const body = req.body || {};
  const ids = body.external_ids;
  if (!isId(body.class_id)) return res.status(400).json({ error: "class_id required" });
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > MAX_REMOVE_CARDS || !ids.every(isId))
    return res.status(400).json({ error: "external_ids must be an array of 1-" + MAX_REMOVE_CARDS + " ids" });
  const cls = ownClass(req.userId, body.class_id);
  if (!cls) return res.status(404).json({ error: "Not found" });
  let removed = 0, notFound = 0;
  db.transaction(() => {
    const stmt = db.prepare("DELETE FROM cards WHERE external_id = ? AND lesson_id IN (SELECT id FROM lessons WHERE class_id = ?)");
    ids.forEach(ext => {
      const n = stmt.run(ext, cls.id).changes;
      if (n) removed += n; else notFound++;
    });
  })();
  res.json({ removed, not_found: notFound });
});

// POST /move-cards { card_ids, lesson_id }: move the user's own cards (not KnowledgeApp's) to
// another lesson, keeping their reviews -- the Select bar's "Move to…", for a card the learner
// asked KnowledgeApp to put in the right book. Same rules as /api/cards/move (lib/moveCards.js).
router.post("/move-cards", (req, res) => {
  const body = req.body || {};
  const r = moveCards(req.userId, body.card_ids, body.lesson_id);
  res.status(r.status).json(r.body);
});

router.post("/vocabulary/:id/complete", (req, res) => {
  const body = req.body || {};
  const fields = [
    ["term", 200],
    ["definition", 2000],
    ["example", 1000],
  ];
  for (const [key, max] of fields) {
    if (typeof body[key] !== "string" || !body[key].trim() || body[key].trim().length > max)
      return res.status(400).json({ error: key + " must be a non-empty string of at most " + max + " characters" });
  }

  try {
    const result = db.transaction(() => {
      const request = db.prepare(
        "SELECT id, status, card_id FROM vocabulary_requests WHERE id = ? AND user_id = ?"
      ).get(req.params.id, req.userId);
      if (!request) return { status: "not_found" };
      if (request.status === "completed") return { status: "already", card_id: request.card_id };

      const { class: cls, lesson } = ensureVocabularyLesson(req.userId);
      const order = db.prepare("SELECT COUNT(*) AS n FROM cards WHERE lesson_id = ?").get(lesson.id).n;
      const cardId = genId();
      const definition = body.definition.trim() + "\n\nExample: " + body.example.trim();
      db.prepare("INSERT INTO cards (id, lesson_id, format, data, sort_order) VALUES (?, ?, 'term-def', ?, ?)")
        .run(cardId, lesson.id, JSON.stringify({ term: body.term.trim(), def: definition }), order);
      db.prepare(
        "UPDATE vocabulary_requests SET status = 'completed', card_id = ?, completed_at = unixepoch() " +
        "WHERE id = ? AND user_id = ? AND status = 'pending'"
      ).run(cardId, request.id, req.userId);
      return { status: "completed", card_id: cardId, class_id: cls.id, lesson_id: lesson.id };
    })();

    if (result.status === "not_found") return res.status(404).json({ error: "Vocabulary request not found" });
    res.json(result);
  } catch (e) {
    console.error("[integrations] vocabulary completion failed:", e.message);
    res.status(500).json({ error: "internal error" });
  }
});

// GET /api/integrations/knowledge/rewrites — cards the user asked KnowledgeApp to fix: leeches,
// and cards flagged with an issue and the learner's note. The card's current text goes along so
// the fix starts from what the user is studying.
router.get("/rewrites", (req, res) => {
  const rawLimit = req.query.limit == null ? "20" : req.query.limit;
  const limit = Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100)
    return res.status(400).json({ error: "limit must be an integer from 1 to 100" });

  const rows = db.prepare(
    "SELECT rr.id, rr.lapses, rr.issue, rr.note, rr.cause, rr.cause_detail, rr.created_at, cards.external_id, cards.data " +
    "FROM rewrite_requests rr JOIN cards ON cards.id = rr.card_id " +
    "JOIN lessons ON lessons.id = cards.lesson_id JOIN classes ON classes.id = lessons.class_id " +
    "WHERE rr.user_id = ? AND classes.user_id = ? AND rr.status = 'pending' " +
    "ORDER BY rr.created_at, rr.id LIMIT ?"
  ).all(req.userId, req.userId, limit);
  const requests = rows.map(r => {
    let data, detail = null;
    try { data = JSON.parse(r.data); } catch (_) { data = {}; }
    try { detail = r.cause_detail ? JSON.parse(r.cause_detail) : null; } catch (_) {}
    return { id: r.id, external_id: r.external_id, term: data.term || "", def: data.def || "",
             lapses: r.lapses, issues: (r.issue || "leech").split(","), note: r.note || "", created_at: r.created_at,
             cause: r.cause || null, cause_detail: detail };
  });
  res.json({ requests });
});

const REWRITE_OUTCOMES = ["rewritten", "unchanged", "missing"];

// POST /api/integrations/knowledge/rewrites/:id/complete — KnowledgeApp is done with a request.
// The new text itself arrives as an ordinary "updated" sync event, which also resets the
// card's leech count; this only closes the request so it stops showing as pending. `note` is
// KnowledgeApp's verdict on the request, for any outcome; a rewrite also carries `before` and
// `after` ({term, definition}). The learner sees them in the card's flag and in Your feedback.
router.post("/rewrites/:id/complete", (req, res) => {
  const body = req.body || {};
  const outcome = body.outcome;
  if (!REWRITE_OUTCOMES.includes(outcome))
    return res.status(400).json({ error: "outcome must be one of " + REWRITE_OUTCOMES.join(", ") });
  if (body.note != null && typeof body.note !== "string")
    return res.status(400).json({ error: "note must be text" });
  const note = (body.note || "").trim().slice(0, 300) || null;
  const wording = {};
  for (const side of ["before", "after"]) {
    const w = body[side];
    if (w == null) continue;
    if (typeof w !== "object" || typeof w.term !== "string" || typeof w.definition !== "string")
      return res.status(400).json({ error: side + " must be {term, definition}" });
    wording[side] = [w.term.slice(0, 2000), w.definition.slice(0, 4000)];
  }
  const [beforeTerm, beforeDef] = wording.before || [null, null];
  const [afterTerm, afterDef] = wording.after || [null, null];
  const request = db.prepare("SELECT id, status, outcome FROM rewrite_requests WHERE id = ? AND user_id = ?")
    .get(req.params.id, req.userId);
  if (!request) return res.status(404).json({ error: "Rewrite request not found" });
  if (request.status === "completed") return res.json({ status: "already", outcome: request.outcome });
  db.prepare(
    "UPDATE rewrite_requests SET status = 'completed', outcome = ?, outcome_note = ?, before_term = ?, before_def = ?, " +
    "after_term = ?, after_def = ?, completed_at = unixepoch() WHERE id = ? AND status = 'pending'"
  ).run(outcome, note, beforeTerm, beforeDef, afterTerm, afterDef, request.id);
  res.json({ status: "completed", outcome });
});

module.exports = router;
