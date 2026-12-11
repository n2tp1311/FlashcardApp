"use strict";

const express = require("express");
const db = require("../db");
const { requireAuth } = require("../middleware/auth");
const { requireApiToken } = require("../middleware/apiToken");
const { rateLimit, byUser } = require("../middleware/rateLimit");
const { findDuplicate } = require("../lib/vocabularyDup");
const jobs = require("../lib/knowledgeJobs");

const router = express.Router();
const saveLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 100,
  message: "Too many saved words. Try again later.",
  keyFn: req => req.userId || req.session.userId,
});
const listLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  message: "Too many vocabulary requests. Try again later.",
  keyFn: byUser,
});

function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

router.get("/", requireAuth, listLimiter, (req, res) => {
  const requests = db.prepare(
    "SELECT id, selected_text, context_text, source_class_name, source_lesson_title, created_at " +
    "FROM vocabulary_requests WHERE user_id = ? AND status = 'pending' " +
    "ORDER BY created_at, id"
  ).all(req.session.userId);
  res.json({ requests });
});

// A personal API token also saves words, for scripts such as scripts/picco-vocab.js. The book
// worker's lease is refused here: it writes cards through integrations, never saved words.
const sessionOrToken = (req, res, next) =>
  (req.get("authorization") && !req.get("x-knowledge-lease") ? requireApiToken : requireAuth)(req, res, next);

router.post("/", sessionOrToken, saveLimiter, (req, res) => {
  const uid = req.userId || req.session.userId;
  const body = req.body || {};
  const selectedText = typeof body.selected_text === "string" ? body.selected_text.trim() : "";
  const contextText = typeof body.context_text === "string" ? body.context_text.trim() : "";
  const sourceCardId = typeof body.source_card_id === "string" ? body.source_card_id : null;
  if (!selectedText || selectedText.length > 1000)
    return res.status(400).json({ error: "Select 1-1000 characters to save" , code: "vocabSelection" });
  if (contextText.length > 4000)
    return res.status(400).json({ error: "Context must be at most 4000 characters" , code: "vocabContext" });

  let source = null;
  if (sourceCardId) {
    source = db.prepare(
      "SELECT ca.id, cl.name AS class_name, l.title AS lesson_title " +
      "FROM cards ca JOIN lessons l ON l.id = ca.lesson_id " +
      "JOIN classes cl ON cl.id = l.class_id " +
      "WHERE ca.id = ? AND cl.user_id = ?"
    ).get(sourceCardId, uid);
    if (!source) return res.status(404).json({ error: "Source card not found" });
  }

  // A completed request whose card was since deleted no longer stands: saving the word again
  // is how the user gets it back.
  const standing = db.prepare(
    "SELECT v.id, v.status, v.selected_text, v.context_text FROM vocabulary_requests v " +
    "LEFT JOIN cards c ON c.id = v.card_id " +
    "WHERE v.user_id = ? AND (v.status = 'pending' OR c.id IS NOT NULL)"
  ).all(uid);
  const dup = findDuplicate(standing, selectedText, contextText);
  if (dup) {
    return res.status(409).json({
      error: dup.status === "pending"
        ? "This word is already waiting in the vocabulary queue with the same context"
        : "This word is already in your vocabulary deck with the same context",
      code: dup.status === "pending" ? "duplicateWordQueued" : "duplicateWordFetched", id: dup.id
    });
  }

  const id = genId();
  db.prepare(
    "INSERT INTO vocabulary_requests " +
    "(id, user_id, selected_text, context_text, source_card_id, source_class_name, source_lesson_title) " +
    "VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(id, uid, selectedText, contextText,
    source ? source.id : null, source ? source.class_name : null, source ? source.lesson_title : null);

  res.status(201).json({ id, status: "pending" });
});

// Fetch now: a job in the book queue that KnowledgeApp's worker defines the waiting words in.
// Without PAGES_WORKER_TOKEN no worker runs, so the page hides the button on this 404.
// Declared before /:id, which DELETE /fetch would otherwise match.
const workerOn = (req, res, next) =>
  process.env.PAGES_WORKER_TOKEN ? next() : res.status(404).json({ error: "Not found", code: "worker_off" });

router.get("/fetch", requireAuth, workerOn, listLimiter, (req, res) => {
  res.json({ job: jobs.vocabularyStatus(db, req.session.userId) });
});

router.post("/fetch", requireAuth, workerOn, listLimiter, (req, res) => {
  const pending = db.prepare("SELECT COUNT(*) AS n FROM vocabulary_requests WHERE user_id = ? AND status = 'pending'")
    .get(req.session.userId).n;
  const r = jobs.createVocabulary(db, req.session.userId, pending);
  if (r.ok) return res.json({ job: r.job });
  if (r.code === "no_words") return res.status(409).json({ error: "No words are waiting", code: "vocabNoWords" });
  res.status(429).json({ error: "Fetched a moment ago", code: "vocabTooSoon", nextAt: r.nextAt });
});

router.delete("/fetch", requireAuth, workerOn, listLimiter, (req, res) => {
  const job = jobs.vocabularyStatus(db, req.session.userId);
  if (!job || (job.status !== "queued" && job.status !== "running")) return res.status(404).json({ error: "Nothing to cancel" });
  jobs.cancel(db, req.session.userId, job.id);
  res.json({ job: jobs.vocabularyStatus(db, req.session.userId) });
});

router.delete("/:id", requireAuth, saveLimiter, (req, res) => {
  const result = db.prepare(
    "DELETE FROM vocabulary_requests WHERE id = ? AND user_id = ? AND status = 'pending'"
  ).run(req.params.id, req.session.userId);
  if (result.changes) return res.status(204).end();

  const request = db.prepare(
    "SELECT status FROM vocabulary_requests WHERE id = ? AND user_id = ?"
  ).get(req.params.id, req.session.userId);
  if (!request) return res.status(404).json({ error: "Vocabulary request not found" });
  res.status(409).json({ error: "This word has already been fetched", code: "alreadyFetched" });
});

module.exports = router;
