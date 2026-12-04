"use strict";

const express              = require("express");
const compression          = require("compression");
const session              = require("express-session");
const SQLiteSessionStore   = require("./sessionStore");
const path                 = require("path");
const fs           = require("fs");
const db                   = require("./db");
const { requestLog }             = require("./middleware/requestLog");
const { startEventLoopWatchdog } = require("./middleware/watchdog");
const { rateLimit }              = require("./middleware/rateLimit");
const env                        = require("./config/env");
const { isAdmin }                = require("./middleware/admin");
const { inlineJson }             = require("./lib/inlineJson");

const app    = express();
// Railway terminates connections at its edge proxy — without this, req.ip is the
// proxy's address for every request, and rateLimit.js (keyed on req.ip) collapses
// into one shared bucket across all users instead of one per real client. Gated to
// production (Dockerfile sets NODE_ENV=production) since trusting X-Forwarded-For
// with no proxy in front — local dev, or any deployment reachable directly — lets a
// client set req.ip to whatever it wants via that header, bypassing rate limits.
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);
const PORT   = process.env.PORT || 3000;
const ROOT   = path.join(__dirname, "..");
const CLIENT = path.join(ROOT, "client");
const DATA   = path.join(ROOT, "data");

if (!fs.existsSync(DATA)) fs.mkdirSync(DATA, { recursive: true });
const UPLOADS = require("path").join(DATA, "uploads");
if (!fs.existsSync(UPLOADS)) fs.mkdirSync(UPLOADS, { recursive: true });

// ── Middleware ────────────────────────────────────────────
app.use(requestLog);
app.use(require("./middleware/securityHeaders").securityHeaders(process.env.NODE_ENV === "production"));
// gzip the response body — biggest win on GET /api/export (a full account dump can
// run several MB as JSON) and the larger class/lesson/card list responses. Runs via
// zlib's async binding (libuv thread pool), not the main thread, so it doesn't add
// to the synchronous-blocking risk the rest of this reliability pass is about.
app.use(compression());
// Auth bodies are always tiny (email/password/token strings) — capped separately
// and tightly, since express.json() runs before any route's rate limiter, so on
// login/register/forgot/reset-password a large body gets fully parsed (a
// synchronous, event-loop-blocking cost) before the limiter ever gets a chance to
// reject the request. Scoped to the /api/auth prefix so it doesn't touch the global
// limit below, which stays generous for POST /api/import — a full account export
// (classes+lessons+cards+attempts+states as JSON) can legitimately run several MB
// for a long-lived, heavily-reviewed account.
app.use("/api/auth", express.json({ limit: "10kb" }));
app.use(express.json({ limit: "10mb" }));

// Unauthenticated, no DB write — Railway checks this only while a deploy is
// rolling out (not on an already-live instance, confirmed against Railway's docs),
// but it's also useful for manual checks and any future external uptime monitor.
// Rate-limited too: it runs a synchronous DB call like everything else in this app,
// so a tight-loop hit against it is exactly the kind of abuse the watchdog exists to
// catch — without this, /health would be the one endpoint left able to trip its own
// safety mechanism. 60/min per IP comfortably covers any real uptime monitor (these
// typically poll every 30s-1min) while blocking a hammering loop.
const healthLimiter = rateLimit({ windowMs: 60 * 1000, max: 60, message: "Too many requests" });
app.get("/health", healthLimiter, (req, res) => {
  try {
    db.prepare("SELECT 1").get();
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error("[health] DB check failed:", e.message);
    res.status(503).json({ ok: false });
  }
});

// Mounted before the session middleware: token-authenticated, so it must never create a session.
app.use("/api/integrations/knowledge", require("./routes/integrations"));
app.use("/api/pages", require("./routes/pages"));
app.use("/api/knowledge/worker", require("./routes/knowledge").worker);
const BACKUPS = path.join(DATA, "backups");
app.use("/api/backup", require("./routes/backup")(BACKUPS));

app.use(session({
  store: new SQLiteSessionStore(),
  secret: env.sessionSecret(),
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 30 * 24 * 60 * 60 * 1000,
    httpOnly: true,
    sameSite: "lax",
    // "auto": Secure whenever the request came over HTTPS (behind Railway's proxy, through
    // trust proxy), so the cookie never travels over plain http there, and localhost still works.
    secure: "auto"
  }
}));
// After the session, before every route: a suspended or deleted account's session ends here.
app.use(require("./middleware/auth").sessionGuard);

// ── API Routes ────────────────────────────────────────────
app.use("/api/auth",    require("./routes/auth"));
app.use("/api/classes", require("./routes/classes"));
app.use("/api",         require("./routes/lessons"));
app.use("/api",         require("./routes/cards"));
app.use("/api/attempts",require("./routes/attempts"));
app.use("/api/memory",  require("./routes/memory"));
app.use("/api/reminders", require("./routes/reminders"));
app.use("/api/stats",   require("./routes/stats"));
const { exportRouter, importRouter } = require("./routes/exportImport");
app.use("/api/export",  exportRouter);
app.use("/api/import",  importRouter);
app.use("/api/share",   require("./routes/share"));
app.use("/api/review",  require("./routes/review"));
app.use("/api/upload",  require("./routes/upload"));
app.use("/api/search",  require("./routes/search"));
app.use("/api/tokens",  require("./routes/apiTokens"));
app.use("/api/translation", require("./routes/translation"));
app.use("/api/vocabulary", require("./routes/vocabulary"));
app.use("/api/achievements", require("./routes/achievements"));
app.use("/api/crams",   require("./routes/crams"));
app.use("/api/plan",    require("./routes/plan"));
app.use("/api/admin",   require("./routes/admin"));
app.use("/api/knowledge/jobs", require("./routes/knowledge").user);
app.use("/uploads",     require("./routes/upload").serveUploads(UPLOADS));

// ── Helper: inject APP_CONFIG and serve index.html ───────
const indexHtml = path.join(CLIENT, "index.html");

function serveApp(res, config) {
  const html     = fs.readFileSync(indexHtml, "utf8");
  const injected = html.replace(
    "</head>",
    `<script>window.APP_CONFIG = ${inlineJson(config)};</script>\n</head>`
  );
  res.send(injected);
}

function baseConfig(req) {
  return {
    mode: "server",
    googleEnabled: !!env.GOOGLE_CLIENT_ID,
    aiSuggestEnabled: !!env.ANTHROPIC_API_KEY,
    translationEnabled: !!env.ANTHROPIC_API_KEY,
    user: req.session.userId
      ? { id: req.session.userId, name: req.session.userName, email: req.session.userEmail,
          isAdmin: isAdmin(req.session.userId) }
      : null
  };
}

// ── Frontend Routes ───────────────────────────────────────
app.get("/", (req, res) => serveApp(res, baseConfig(req)));

app.get("/share/:token", (req, res) =>
  serveApp(res, { ...baseConfig(req), shareToken: req.params.token }));

// googleEnabled/user are deliberately forced off here regardless of baseConfig — this page
// is reached unauthenticated (a password-reset email link), and Google-OAuth accounts have
// no password to reset in the first place. aiSuggestEnabled has no such reason to differ
// (it doesn't gate anything reachable from this page), so it still comes from baseConfig —
// otherwise a client that never does a full navigation away from here after resetting would
// be stuck with a stale "AI suggest" flag for the rest of that page load.
app.get("/reset-password", (req, res) =>
  serveApp(res, { ...baseConfig(req), googleEnabled: false, user: null, resetToken: req.query.token || null }));

app.get("/favicon.ico", (req, res) => res.status(204).end());

// Serve static assets from client/
app.use(express.static(CLIENT, { index: false }));

// ── Start ─────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`Flashcard server running at http://localhost:${PORT}`);
});

startEventLoopWatchdog();

// Study reminders: one check a minute (lib/reminders.js). A failure is logged and the next
// minute tries again; it must never take the server down.
{
  const reminders = require("./lib/reminders");
  let running = false;
  setInterval(function() {
    if (running) return;
    let p;
    try { p = reminders.webPush(db); } catch (e) { return; }
    running = true;
    reminders.runReminders(db, Math.floor(Date.now() / 1000), p.send)
      .catch(function(e) { console.error("[reminders]", e && e.message); })
      .finally(function() { running = false; });
  }, 60 * 1000);
}

setInterval(function() {
  db.prepare("DELETE FROM sessions WHERE expired <= ?").run(Math.floor(Date.now() / 1000));
}, 24 * 60 * 60 * 1000);

// Nightly database copy (lib/backup.js), checked every ten minutes and at start. A
// failure is logged and retried at the next check; it must never take the server down.
{
  const backup = require("./lib/backup");
  const hour = Number(process.env.BACKUP_HOUR_UTC || 18);
  const check = function() {
    try {
      if (!backup.due(BACKUPS, Date.now(), hour)) return;
      const t = Date.now();
      const file = backup.snapshot(db, BACKUPS, Date.now());
      if (file) console.log("[backup] wrote " + path.basename(file) + " in " + (Date.now() - t) + " ms");
    } catch (e) {
      console.error("[backup]", e && e.message);
    }
  };
  setTimeout(check, 60 * 1000).unref();
  setInterval(check, 10 * 60 * 1000).unref();
}
