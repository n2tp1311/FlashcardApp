"use strict";

const crypto = require("crypto");
const db     = require("../db");
const knowledgeJobs = require("../lib/knowledgeJobs");
const { workerTokenOk } = require("./worker");

// Tokens are 256 bits of randomness, so a fast unsalted hash is enough — there is no
// low-entropy secret here for a slow hash to protect.
function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// Sets req.userId, never req.session: sessions use saveUninitialized:false, so touching
// req.session from a token-authenticated call would create a session row per request.
function requireApiToken(req, res, next) {
  if (req.get("x-knowledge-lease")) return asJobOwner(req, res, next);
  const m = /^Bearer (\S+)$/.exec(req.get("authorization") || "");
  if (!m) return res.status(401).json({ error: "API token required" });
  const row = db.prepare("SELECT t.id, t.user_id, t.last_used_at, u.suspended_at FROM api_tokens t " +
    "JOIN users u ON u.id = t.user_id WHERE t.token_hash = ?").get(hashToken(m[1]));
  if (!row) return res.status(401).json({ error: "Invalid API token" });
  if (row.suspended_at) return res.status(403).json({ error: "Account suspended", code: "account_suspended" });
  const now = Math.floor(Date.now() / 1000);
  if (!row.last_used_at || row.last_used_at < now - 60)
    db.prepare("UPDATE api_tokens SET last_used_at = ? WHERE id = ?").run(now, row.id);
  req.userId = row.user_id;
  next();
}

// The book worker writes a user's cards with its own token plus X-Knowledge-Lease, the lease
// of a job it holds for that user. The user comes from the job, never from the request, so
// the worker token alone writes to no account, and a cancelled job stops writing at once.
function asJobOwner(req, res, next) {
  if (!process.env.PAGES_WORKER_TOKEN || !workerTokenOk(req)) return res.status(401).json({ error: "Worker token required" });
  const job = knowledgeJobs.heldByLease(db, req.get("x-knowledge-lease"));
  if (!job) return res.status(409).json({ error: "Job not held", code: "not_held" });
  const u = db.prepare("SELECT suspended_at FROM users WHERE id = ?").get(job.user_id);
  if (!u || u.suspended_at) return res.status(403).json({ error: "Account suspended", code: "account_suspended" });
  req.userId = job.user_id;
  next();
}

module.exports = { requireApiToken, hashToken };
