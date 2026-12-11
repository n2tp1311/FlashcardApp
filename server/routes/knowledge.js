"use strict";

// Books into cards on the server (lib/knowledgeJobs.js). `user` is mounted under the session:
// upload a book, list your jobs, cancel, retry or delete one. `worker` is mounted before it and answers only
// PAGES_WORKER_TOKEN: claim the next job, fetch its file, report progress, finish. Pages are
// reserved, committed and refunded through /api/pages as before, by the worker, which counts
// them. Without PAGES_WORKER_TOKEN nothing would ever run a job, so both are a 404.
const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const db = require("../db");
const jobs = require("../lib/knowledgeJobs");
const { requireAuth } = require("../middleware/auth");
const { requireWorker } = require("../middleware/worker");
const { rateLimit, byUser } = require("../middleware/rateLimit");

const DIR = process.env.KNOWLEDGE_DIR || path.join(__dirname, "..", "..", "data", "knowledge");
const MAX_BYTES = 100 * 1024 * 1024;
const EXTS = [".pdf", ".epub", ".docx", ".txt", ".md"];

function enabled(req, res, next) {
  if (!process.env.PAGES_WORKER_TOKEN) return res.status(404).json({ error: "Not found" });
  next();
}

// The type comes from the first bytes, not the name the uploader chose: PDF starts %PDF,
// EPUB and DOCX are zip files, and text must hold no NUL byte.
function looksLike(ext, head) {
  if (ext === ".pdf") return head.subarray(0, 5).toString("latin1") === "%PDF-";
  if (ext === ".epub" || ext === ".docx") return head.subarray(0, 4).equals(Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  return head.indexOf(0) === -1;
}

function headOf(file, n = 4096) {
  const fd = fs.openSync(file, "r");
  try {
    const buf = Buffer.alloc(n);
    return buf.subarray(0, fs.readSync(fd, buf, 0, n, 0));
  } finally { fs.closeSync(fd); }
}

function remove(name) {
  if (name) fs.rmSync(path.join(DIR, path.basename(name)), { force: true });
}

// multer hands the file name over as latin1; a Vietnamese name arrives as mojibake without this.
function displayName(original) {
  const utf8 = Buffer.from(original || "", "latin1").toString("utf8");
  const name = (utf8.includes("�") ? original : utf8).replace(/[\u0000-\u001f]/g, "").trim();
  return (name || "book").slice(0, 200);
}

const upload = multer({
  storage: multer.diskStorage({
    destination(_req, _file, cb) { fs.mkdirSync(DIR, { recursive: true }); cb(null, DIR); },
    filename(_req, file, cb) { cb(null, crypto.randomBytes(12).toString("hex") + path.extname(file.originalname).toLowerCase()); },
  }),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter(_req, file, cb) {
    if (!EXTS.includes(path.extname(file.originalname).toLowerCase()))
      return cb(Object.assign(new Error("Accepted: " + EXTS.join(", ")), { code: "bad_type" }));
    cb(null, true);
  },
});

const user = express.Router();
const uploadLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 20, message: "Too many uploads. Try again later.", keyFn: byUser });

const stored = (name) => !!name && fs.existsSync(path.join(DIR, path.basename(name)));

// A failed job can be retried while its file is here; jobs that failed before failed files
// were kept cannot.
user.get("/", enabled, requireAuth, (req, res) => {
  res.json(jobs.list(db, req.session.userId).map(({ file, ...j }) =>
    ({ ...j, retryable: j.status === "failed" && (!!j.source_url || stored(file)) })));
});

user.post("/", enabled, requireAuth, uploadLimiter, (req, res) => {
  upload.single("book")(req, res, (err) => {
    if (err) {
      if (req.file) remove(req.file.filename);
      const big = err.code === "LIMIT_FILE_SIZE";
      return res.status(big ? 413 : 400).json({ error: big ? "The book is larger than 100 MB" : err.message, code: err.code || "bad_upload" });
    }
    if (!req.file) return res.status(400).json({ error: "No book uploaded" });
    const ext = path.extname(req.file.filename);
    if (!looksLike(ext, headOf(req.file.path))) {
      remove(req.file.filename);
      return res.status(400).json({ error: "The file is not a real " + ext.slice(1).toUpperCase(), code: "bad_type" });
    }
    const r = jobs.create(db, req.session.userId,
      { filename: displayName(req.file.originalname), file: req.file.filename, size: req.file.size,
        name: req.body.name, language: req.body.language, notes: req.body.notes });
    if (!r.ok) {
      remove(req.file.filename);
      if (r.code === "bad_language") return res.status(400).json({ error: "Choose a language from the list", code: r.code });
      return res.status(409).json({ error: "Wait for your books in the queue to finish", ...r });
    }
    res.status(201).json(r.job);
  });
});

// A YouTube video or playlist in place of a file. Nothing is fetched here: the worker reads the
// captions and refuses a video that has none.
user.post("/link", enabled, requireAuth, uploadLimiter, (req, res) => {
  const { url, name, language, notes } = req.body || {};
  const link = jobs.youtubeUrl(url);
  if (!link) return res.status(400).json({ error: "Only YouTube video and playlist links can be added", code: "bad_link" });
  const r = jobs.create(db, req.session.userId, { filename: link, file: "", size: 0, name, language, notes, sourceUrl: link });
  if (!r.ok) {
    if (r.code === "bad_language") return res.status(400).json({ error: "Choose a language from the list", code: r.code });
    return res.status(409).json({ error: "Wait for your books in the queue to finish", ...r });
  }
  res.status(201).json(r.job);
});

user.get("/:id", enabled, requireAuth, (req, res) => {
  const job = jobs.get(db, req.session.userId, req.params.id);
  if (!job) return res.status(404).json({ error: "Not found" });
  res.json(job);
});

user.post("/:id/retry", enabled, requireAuth, (req, res) => {
  const job = db.prepare("SELECT file, source_url FROM knowledge_jobs WHERE id = ? AND user_id = ?").get(req.params.id, req.session.userId);
  if (job && !job.source_url && !stored(job.file)) return res.status(409).json({ error: "The book is no longer stored; upload it again", code: "file_gone" });
  const r = jobs.retry(db, req.session.userId, req.params.id);
  if (!r.ok) return res.status(r.code === "not_found" ? 404 : 409).json({ error: r.code, ...r });
  res.json(jobs.get(db, req.session.userId, req.params.id));
});

user.delete("/:id", enabled, requireAuth, (req, res) => {
  const r = jobs.remove(db, req.session.userId, req.params.id);
  if (!r.ok) return res.status(r.code === "not_found" ? 404 : 409).json({ error: r.code, code: r.code });
  remove(r.file);
  res.status(204).end();
});

user.post("/:id/cancel", enabled, requireAuth, (req, res) => {
  const r = jobs.cancel(db, req.session.userId, req.params.id);
  if (!r.ok) return res.status(r.code === "not_found" ? 404 : 409).json({ error: r.code, code: r.code });
  remove(r.file);
  res.json(jobs.get(db, req.session.userId, req.params.id));
});

const worker = express.Router();
worker.use(requireWorker);

worker.post("/claim", (req, res) => {
  const kinds = String(req.get("x-worker-kinds") || "").split(",").map((s) => s.trim());
  res.json({ job: jobs.claim(db, undefined, kinds.includes("vocabulary")).job });
});

const lease = (req) => req.get("x-knowledge-lease");

worker.get("/jobs/:id/file", (req, res) => {
  const job = jobs.held(db, req.params.id, lease(req));
  if (!job) return res.status(409).json({ error: "Job not held", code: "not_held" });
  if (!job.file) return res.status(404).json({ error: "This job is a link, not a file", code: "no_file" });
  res.sendFile(path.join(DIR, path.basename(job.file)), { dotfiles: "deny" });
});

const count = (v) => v === undefined || (Number.isInteger(v) && v >= 0 && v <= 1e7);
const cost = (v) => v === undefined || (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1e4);

worker.post("/jobs/:id/progress", (req, res) => {
  const { step, done, total, costUsd } = req.body || {};
  if ((step !== undefined && (typeof step !== "string" || step.length > 100)) || !count(done) || !count(total) || !cost(costUsd))
    return res.status(400).json({ error: "step is text; done and total whole numbers; costUsd a number" });
  const r = jobs.progress(db, req.params.id, lease(req), { step, done, total, costUsd }, undefined,
    String(req.get("x-worker-kinds") || "").includes("vocabulary"));
  if (!r.ok) return res.status(409).json({ error: "Job not held", code: r.code });
  res.json(r);
});

worker.post("/jobs/:id/source", (req, res) => {
  const { name, notice } = req.body || {};
  if ((name !== undefined && (typeof name !== "string" || name.length > 500))
      || (notice !== undefined && (typeof notice !== "string" || notice.length > 2000)))
    return res.status(400).json({ error: "name and notice are text" });
  const r = jobs.nameFromWorker(db, req.params.id, lease(req), { name, notice });
  if (!r.ok) return res.status(409).json({ error: "Job not held", code: r.code });
  res.json(r);
});

worker.post("/jobs/:id/done", (req, res) => {
  const { ok, error, costUsd, classId } = req.body || {};
  if (typeof ok !== "boolean" || !cost(costUsd) || (error !== undefined && typeof error !== "string")
      || (classId !== undefined && (typeof classId !== "string" || classId.length > 128)))
    return res.status(400).json({ error: "ok is true or false; error text; costUsd a number; classId text" });
  const r = jobs.finish(db, req.params.id, lease(req),
    { ok, error: error && error.slice(0, 2000), costUsd, classId });
  if (!r.ok) return res.status(409).json({ error: "Job not held", code: r.code });
  remove(r.file);
  res.json({ ok: true });
});

module.exports = { user, worker, DIR, looksLike, displayName };
