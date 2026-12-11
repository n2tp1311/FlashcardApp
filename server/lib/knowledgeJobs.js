"use strict";

// Books waiting to become cards. A user uploads a book; KnowledgeApp's worker, wherever it
// runs, asks for the next job, works on it and reports back. The worker only ever calls
// out, so it can sit behind a home router. A claim comes with a lease: progress extends it,
// and a lease that runs out (the worker's machine slept or crashed) puts the job back in the
// queue, where the next claim resumes it. Every function takes the database so the rules
// can be tested on an in-memory one.

const crypto = require("crypto");

const LEASE = 10 * 60;
// A book that stops its worker three times is failed rather than retried forever.
const MAX_ATTEMPTS = 3;
const MAX_WAITING = 5;
// A finished Fetch now waits this long before the next; a failed one does not, since nothing was spent.
const VOCAB_GAP = 10 * 60;
// A worker that can run Fetch now claims every 30 s when idle and reports every minute when
// busy, so 90 s of silence means none is running: the Mac is off or asleep, or its worker
// is too old. Kept in memory: after a restart the page says "offline" until the first claim.
const VOCAB_WORKER_QUIET = 90;
let vocabWorkerAt = 0;
const BOOK = "kind IS NULL";
const STATUSES = ["queued", "running", "done", "failed", "cancelled"];

const now = () => Math.floor(Date.now() / 1000);
// cost_usd stays in the table for the owner; what a book cost on the router key is not the uploader's to see.
const PUBLIC = "id, filename, size, status, step, done_units, total_units, error, class_id, " +
  "attempts, created_at, started_at, finished_at, step_started, name, language, notes, source_url, notice";

// KnowledgeApp writes "Write cards in {language}" into its prompts, so only these names go through.
const LANGUAGES = ["Vietnamese", "English", "Japanese", "Chinese", "Korean", "French", "Spanish", "German"];
const NAME_MAX = 120;
const NOTES_MAX = 500;
const NOTICE_MAX = 1000;
const URL_MAX = 500;
const YOUTUBE_HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"];

// The link as stored, or null. Only YouTube: the worker's fetcher opens a thousand sites and
// this is not a way to make it open any of them. The worker checks the host again.
function youtubeUrl(s) {
  s = String(s || "").trim();
  if (!s || s.length > URL_MAX) return null;
  let u;
  try { u = new URL(s); } catch (_) { return null; }
  if (!["http:", "https:"].includes(u.protocol) || !YOUTUBE_HOSTS.includes(u.hostname.toLowerCase())) return null;
  if (u.username || u.password || u.port) return null;
  return u.toString();
}

const clean = (s, max, keepLines) => String(s || "").replace(keepLines ? /[\u0000-\u0009\u000b-\u001f\u007f]/g : /[\u0000-\u001f\u007f]/g, " ")
  .replace(keepLines ? /[ \t]+/g : /\s+/g, " ").trim().slice(0, max);

// "Data_Science (z-lib.org).pdf" -> "Data Science": the extension, underscores and download-site tags go.
function nameFromFile(filename) {
  const stem = String(filename || "").replace(/\.[a-z0-9]{1,5}$/i, "");
  return clean(stem.replace(/\s*\([^)]*lib[^)]*\)/gi, "").replace(/_+/g, " "), NAME_MAX) || "Book";
}

// KnowledgeApp refuses to send a book into a class of the same name it never made, so a name
// already used by one of the user's classes or waiting books gets " (2)", " (3)", ...
function uniqueName(db, userId, name) {
  const key = (s) => s.trim().toLowerCase();
  const taken = new Set(db.prepare("SELECT name FROM classes WHERE user_id = ? UNION ALL " +
    "SELECT name FROM knowledge_jobs WHERE user_id = ? AND status IN ('queued','running') AND name IS NOT NULL")
    .all(userId, userId).map((r) => key(r.name)));
  let out = name;
  for (let n = 2; taken.has(key(out)); n++) out = name.slice(0, NAME_MAX - 6) + " (" + n + ")";
  return out;
}

function create(db, userId, { filename, file, size, name, language, notes, sourceUrl }, at = now()) {
  language = String(language || "");
  if (language && !LANGUAGES.includes(language)) return { ok: false, code: "bad_language" };
  const waiting = db.prepare("SELECT COUNT(*) AS n FROM knowledge_jobs WHERE user_id = ? AND status IN ('queued','running') AND " + BOOK)
    .get(userId).n;
  if (waiting >= MAX_WAITING) return { ok: false, code: "too_many_jobs", limit: MAX_WAITING };
  const id = "kj_" + crypto.randomBytes(9).toString("base64url");
  // A link left unnamed is named by the worker from the video's title (nameFromWorker), since
  // this server never opens YouTube.
  const given = clean(name, NAME_MAX) || (sourceUrl ? "" : nameFromFile(filename));
  const title = given ? uniqueName(db, userId, given) : null;
  db.prepare("INSERT INTO knowledge_jobs (id, user_id, filename, file, size, status, created_at, name, language, notes, source_url) " +
    "VALUES (?, ?, ?, ?, ?, 'queued', ?, ?, ?, ?, ?)")
    .run(id, userId, filename, file, size, at, title, language || null, clean(notes, NOTES_MAX, true) || null, sourceUrl || null);
  return { ok: true, job: get(db, userId, id) };
}

function get(db, userId, id) {
  return db.prepare(`SELECT ${PUBLIC} FROM knowledge_jobs WHERE id = ? AND user_id = ?`).get(id, userId) || null;
}

// pages and pages_status come from the page ledger, where the worker reserves them under the
// job's id once it has counted the book.
// `file` is for the route to check and drop; it never reaches the user.
function list(db, userId, limit = 50) {
  const cols = PUBLIC.split(", ").map((c) => "j." + c).join(", ");
  return db.prepare(`SELECT ${cols}, j.file, l.pages, l.status AS pages_status FROM knowledge_jobs j ` +
    "LEFT JOIN page_ledger l ON l.job_id = j.id WHERE j.user_id = ? AND j.kind IS NULL ORDER BY j.created_at DESC, j.id DESC LIMIT ?")
    .all(userId, limit);
}

// A running job is cancelled here and the worker learns it at its next report, which is
// refused. Returns the stored file so the route can delete it.
function cancel(db, userId, id, at = now()) {
  const row = db.prepare("SELECT status, file FROM knowledge_jobs WHERE id = ? AND user_id = ?").get(id, userId);
  if (!row) return { ok: false, code: "not_found" };
  if (row.status !== "queued" && row.status !== "running") return { ok: false, code: "already_" + row.status };
  db.prepare("UPDATE knowledge_jobs SET status = 'cancelled', lease = NULL, lease_until = NULL, finished_at = ? WHERE id = ?")
    .run(at, id);
  return { ok: true, file: row.file };
}

// Jobs whose lease ran out go back to the queue, or fail after MAX_ATTEMPTS claims. A failed
// job keeps its file, so the user can retry it.
function expire(db, at) {
  const stale = db.prepare("SELECT id, attempts FROM knowledge_jobs WHERE status = 'running' AND lease_until <= ?").all(at);
  for (const j of stale) {
    if (j.attempts >= MAX_ATTEMPTS) {
      db.prepare("UPDATE knowledge_jobs SET status = 'failed', error = 'The worker stopped responding ' || ? || ' times', " +
        "lease = NULL, lease_until = NULL, finished_at = ? WHERE id = ?").run(String(j.attempts), at, j.id);
    } else {
      db.prepare("UPDATE knowledge_jobs SET status = 'queued', lease = NULL, lease_until = NULL WHERE id = ?").run(j.id);
    }
  }
}

// A failed job back in the queue under the same id: KnowledgeApp continues the book where it
// stopped, and the worker reserves its pages again. Counts against MAX_WAITING like an upload.
function retry(db, userId, id) {
  const row = db.prepare("SELECT status FROM knowledge_jobs WHERE id = ? AND user_id = ?").get(id, userId);
  if (!row) return { ok: false, code: "not_found" };
  if (row.status !== "failed") return { ok: false, code: "not_failed" };
  const waiting = db.prepare("SELECT COUNT(*) AS n FROM knowledge_jobs WHERE user_id = ? AND status IN ('queued','running') AND " + BOOK)
    .get(userId).n;
  if (waiting >= MAX_WAITING) return { ok: false, code: "too_many_jobs", limit: MAX_WAITING };
  db.prepare("UPDATE knowledge_jobs SET status = 'queued', error = NULL, step = NULL, done_units = NULL, total_units = NULL, " +
    "attempts = 0, finished_at = NULL, step_started = NULL WHERE id = ?").run(id);
  return { ok: true };
}

// A finished job off the list. Its cards and its page history stay. Returns the file to delete.
function remove(db, userId, id) {
  const row = db.prepare("SELECT status, file FROM knowledge_jobs WHERE id = ? AND user_id = ?").get(id, userId);
  if (!row) return { ok: false, code: "not_found" };
  if (row.status === "queued" || row.status === "running") return { ok: false, code: "still_" + row.status };
  db.prepare("DELETE FROM knowledge_jobs WHERE id = ?").run(id);
  return { ok: true, file: row.file };
}

// The oldest queued job of a user with nothing running and an account not suspended. One
// job per user at a time keeps one user's ten books from holding everyone else's.
// `vocabulary` false: the worker asking predates Fetch now and would take the job for a book
// with no file, failing it with a book's error. It is left for a worker that says it can.
function claim(db, at = now(), vocabulary = true) {
  if (vocabulary) vocabWorkerAt = at;
  return db.transaction(() => {
    expire(db, at);
    const row = db.prepare(
      "SELECT j.id, j.user_id, j.filename, j.size, j.attempts, j.name, j.language, j.notes, j.source_url, j.kind, u.email, u.name AS user_name FROM knowledge_jobs j JOIN users u ON u.id = j.user_id " +
      "WHERE j.status = 'queued' AND u.suspended_at IS NULL" + (vocabulary ? "" : " AND j.kind IS NULL") + " AND NOT EXISTS (" +
      "  SELECT 1 FROM knowledge_jobs r WHERE r.user_id = j.user_id AND r.status = 'running') " +
      // A word fetch takes seconds and a book an hour, so a fetch goes ahead of books queued before it.
      "ORDER BY j.kind IS NULL, j.created_at, j.id LIMIT 1").get();
    if (!row) return { job: null };
    const lease = crypto.randomBytes(24).toString("base64url");
    db.prepare("UPDATE knowledge_jobs SET status = 'running', lease = ?, lease_until = ?, attempts = attempts + 1, " +
      "started_at = COALESCE(started_at, ?) WHERE id = ?").run(lease, at + LEASE, at, row.id);
    return {
      job: { id: row.id, userId: row.user_id, filename: row.filename, size: row.size, attempt: row.attempts + 1,
        name: row.name || (row.source_url ? "" : nameFromFile(row.filename)), language: row.language || "", notes: row.notes || "",
        sourceUrl: row.source_url || "", kind: row.kind || "book",
        // The worker labels the user's store with these, so `ka ui` can say whose it is.
        userEmail: row.email, userName: row.user_name,
        lease, leaseUntil: at + LEASE },
    };
  })();
}

// The running job this lease holds, or null: cancelled, finished, expired or never existed.
function held(db, id, lease, at = now()) {
  if (typeof lease !== "string" || !lease) return null;
  return db.prepare("SELECT id, user_id, file FROM knowledge_jobs WHERE id = ? AND lease = ? AND status = 'running' AND lease_until > ?")
    .get(id, lease, at) || null;
}

function heldByLease(db, lease, at = now()) {
  if (typeof lease !== "string" || !lease) return null;
  return db.prepare("SELECT id, user_id FROM knowledge_jobs WHERE lease = ? AND status = 'running' AND lease_until > ?")
    .get(lease, at) || null;
}

// Which of the five steps a step text names: "3/5 clean · …" is the third; the sync after the
// five ("sending cards …") belongs to the fifth.
function stepIndex(step) {
  if (typeof step !== "string") return -1;
  const m = step.match(/^([1-5])\/5 /);
  if (m) return +m[1] - 1;
  return /^sending/.test(step) ? 4 : -1;
}

function progress(db, id, lease, { step, done, total, costUsd }, at = now(), vocabulary = false) {
  if (!held(db, id, lease, at)) return { ok: false, code: "not_held" };
  if (vocabulary) vocabWorkerAt = at;
  // The first report naming a step is when it began; a resumed job keeps the times it had.
  const i = stepIndex(step);
  let started = null;
  if (i >= 0) {
    const row = db.prepare("SELECT step_started FROM knowledge_jobs WHERE id = ?").get(id);
    let times = [];
    try { times = JSON.parse(row.step_started || "[]"); } catch (_) {}
    if (!Array.isArray(times)) times = [];
    if (!times[i]) { times[i] = at; started = JSON.stringify(times); }
  }
  db.prepare("UPDATE knowledge_jobs SET step = COALESCE(?, step), done_units = COALESCE(?, done_units), " +
    "total_units = COALESCE(?, total_units), cost_usd = COALESCE(?, cost_usd), step_started = COALESCE(?, step_started), " +
    "lease_until = ? WHERE id = ?")
    .run(step ?? null, done ?? null, total ?? null, costUsd ?? null, started, at + LEASE, id);
  return { ok: true, leaseUntil: at + LEASE };
}

// What the worker learned opening a link: the video's title, for a job the user left unnamed
// (made unique like a typed name, and never replacing one), and a notice for the user. Returns
// the name the job now has, which the worker must use for the class.
function nameFromWorker(db, id, lease, { name, notice }, at = now()) {
  const job = held(db, id, lease, at);
  if (!job) return { ok: false, code: "not_held" };
  const row = db.prepare("SELECT name FROM knowledge_jobs WHERE id = ?").get(id);
  let title = row.name;
  if (!title && clean(name, NAME_MAX)) {
    title = uniqueName(db, job.user_id, clean(name, NAME_MAX));
    db.prepare("UPDATE knowledge_jobs SET name = ? WHERE id = ?").run(title, id);
  }
  if (notice !== undefined) db.prepare("UPDATE knowledge_jobs SET notice = ? WHERE id = ?").run(clean(notice, NOTICE_MAX, true) || null, id);
  return { ok: true, name: title || "" };
}

function finish(db, id, lease, { ok, error, costUsd, classId }, at = now()) {
  const job = held(db, id, lease, at);
  if (!job) return { ok: false, code: "not_held" };
  db.prepare("UPDATE knowledge_jobs SET status = ?, error = ?, cost_usd = COALESCE(?, cost_usd), class_id = COALESCE(?, class_id), " +
    "lease = NULL, lease_until = NULL, finished_at = ? WHERE id = ?")
    .run(ok ? "done" : "failed", ok ? null : (error || "Failed"), costUsd ?? null, classId ?? null, at, id);
  // shortcut: a failed book's file stays until the user deletes the job; prune old ones if the disk fills.
  return { ok: true, file: ok ? job.file : null };
}

// Fetch now on Vocabulary: one waiting or running at a time (pressing again returns it), none
// while the user has no word waiting, and VOCAB_GAP after one that finished.
function createVocabulary(db, userId, pending, at = now()) {
  const open = db.prepare("SELECT id FROM knowledge_jobs WHERE user_id = ? AND kind = 'vocabulary' AND status IN ('queued','running')").get(userId);
  if (open) return { ok: true, job: vocabularyStatus(db, userId, at) };
  if (!pending) return { ok: false, code: "no_words" };
  const last = db.prepare("SELECT MAX(finished_at) AS t FROM knowledge_jobs WHERE user_id = ? AND kind = 'vocabulary' AND status = 'done'").get(userId).t;
  if (last && last + VOCAB_GAP > at) return { ok: false, code: "too_soon", nextAt: last + VOCAB_GAP };
  const id = "kj_" + crypto.randomBytes(9).toString("base64url");
  db.prepare("INSERT INTO knowledge_jobs (id, user_id, filename, file, size, status, created_at, kind) VALUES (?, ?, 'vocabulary', '', 0, 'queued', ?, 'vocabulary')")
    .run(id, userId, at);
  return { ok: true, job: vocabularyStatus(db, userId, at) };
}

// The user's latest Fetch now, with when the next may start (nextAt), or null if they never pressed it.
function vocabularyStatus(db, userId, at = now()) {
  const row = db.prepare("SELECT id, status, done_units, total_units, error, created_at, started_at, finished_at FROM knowledge_jobs " +
    "WHERE user_id = ? AND kind = 'vocabulary' ORDER BY created_at DESC, id DESC LIMIT 1").get(userId);
  if (!row) return null;
  row.nextAt = row.status === "done" && row.finished_at + VOCAB_GAP > at ? row.finished_at + VOCAB_GAP : null;
  row.workerUp = at - vocabWorkerAt < VOCAB_WORKER_QUIET;
  row.now = at;
  return row;
}

module.exports = { LEASE, VOCAB_GAP, createVocabulary, vocabularyStatus, MAX_ATTEMPTS, MAX_WAITING, STATUSES, LANGUAGES, nameFromFile, youtubeUrl, create, get, list, cancel, retry, remove, claim, held, heldByLease,
  progress, nameFromWorker, finish };
