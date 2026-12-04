"use strict";

// KnowledgeApp's book worker signs with PAGES_WORKER_TOKEN, a token of its own, so no user
// token can spend another user's pages or take another user's book. Without the variable
// every worker route is a 404.
const crypto = require("crypto");

const sha = (s) => crypto.createHash("sha256").update(s).digest();

function workerTokenOk(req) {
  const want = process.env.PAGES_WORKER_TOKEN;
  const m = /^Bearer (\S+)$/.exec(req.get("authorization") || "");
  return !!(want && m && crypto.timingSafeEqual(sha(m[1]), sha(want)));
}

function requireWorker(req, res, next) {
  if (!process.env.PAGES_WORKER_TOKEN) return res.status(404).json({ error: "Not found" });
  if (!workerTokenOk(req)) return res.status(401).json({ error: "Worker token required" });
  next();
}

module.exports = { requireWorker, workerTokenOk };
