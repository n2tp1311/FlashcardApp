"use strict";

const path = require("path");
const fs   = require("fs");
const { Database } = require("node-sqlite3-wasm");
const attemptDaily = require("./lib/attemptDaily");
const dbLock = require("./lib/dbLock");

const DATA_DIR = path.join(__dirname, "..", "data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// A lock left by a process that died is cleared; one whose holder is alive stops this
// start instead (lib/dbLock.js).
const DB_FILE = path.join(DATA_DIR, "flashcards.db");
dbLock.claim(DB_FILE);

const db = new Database(DB_FILE);

// Write-ahead log, synced at checkpoints rather than at every commit. With the default
// rollback journal each commit cost several fsyncs, and node-sqlite3-wasm is synchronous,
// so a KnowledgeApp sync of 500 events -- one transaction each -- held the whole server
// for ~7.8 s on a laptop SSD (17 ms with this), longer on Railway's volume, where it
// ended in 502s. The cost of synchronous=NORMAL: a power cut or host crash can lose the
// last commits since a checkpoint; the file stays consistent, and a process crash or
// restart loses nothing. WAL needs shared memory that this WASM build has no VFS for,
// so it is on only with locking_mode=EXCLUSIVE -- without it journal_mode quietly stays
// "delete" -- which keeps any second process out of the file while the server runs.
//
// WAL is recorded in the file itself, and node-sqlite3-wasm cannot open a WAL file
// without EXCLUSIVE: code from before this change fails with "unable to open database
// file". Before rolling back past it, start once with DB_JOURNAL_MODE=delete, which
// turns the file back into a rollback-journal database.
// SQLite's LOWER() and LIKE fold ASCII only: "Đ", "Ố" or "Ư" stayed upper case, and a
// search for "định lý" missed a card titled "Định lý". NFC too, because macOS and some
// keyboards send a vowel and its marks as separate code points.
db.function("fold", function(text) {
  return text == null ? null : String(text).normalize("NFC").toLowerCase();
}, { deterministic: true });

db.exec("PRAGMA locking_mode = EXCLUSIVE");
if (process.env.DB_JOURNAL_MODE === "delete") {
  db.get("PRAGMA journal_mode = DELETE");
  db.exec("PRAGMA locking_mode = NORMAL");
} else {
  const journal = db.get("PRAGMA journal_mode = WAL").journal_mode;
  if (journal !== "wal") console.error("[db] journal_mode is " + journal + ", not wal: every commit will fsync");
  db.exec("PRAGMA synchronous = NORMAL");

  // The exclusive lock is held from the journal_mode pragma on; record who holds it, and
  // let go of it on a normal stop so the next start need not wait for the heartbeat to age.
  const release = dbLock.hold(DB_FILE, {
    onLost: function() {
      console.error("[db] another process took over " + DB_FILE + "; stopping before it is written twice");
      process.exit(1);
    }
  });
  // db.close() removes the lock only if every statement has been finalized; one left open
  // makes close_v2 a zombie close that keeps it. Every write is in the WAL already, and this
  // process is the holder and is exiting, so it removes the lock itself either way.
  const stop = function() {
    release();
    try { db.close(); } catch (e) { console.error("[db] close", e.message); }
    fs.rmSync(DB_FILE + ".lock", { recursive: true, force: true });
    process.exit(0);
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}

db.exec("PRAGMA foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    email         TEXT UNIQUE NOT NULL,
    name          TEXT NOT NULL,
    password_hash TEXT,
    google_id     TEXT UNIQUE,
    avatar_url    TEXT,
    created_at    INTEGER NOT NULL DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token      TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    used       INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS classes (
    id         TEXT PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    color      TEXT NOT NULL DEFAULT '#2563eb',
    icon       TEXT NOT NULL DEFAULT 'book',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS lessons (
    id         TEXT PRIMARY KEY,
    class_id   TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    title      TEXT NOT NULL,
    format     TEXT NOT NULL CHECK (format IN ('term-def','mcq')),
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS cards (
    id         TEXT PRIMARY KEY,
    lesson_id  TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
    format     TEXT NOT NULL CHECK (format IN ('term-def','mcq')),
    data       TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS attempts (
    id         TEXT PRIMARY KEY,
    card_id    TEXT NOT NULL,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    correct    INTEGER NOT NULL CHECK (correct IN (0,1)),
    source     TEXT NOT NULL CHECK (source IN ('quiz','flashcard','recall')),
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS card_states (
    card_id    TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    known      INTEGER,
    updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
    PRIMARY KEY (card_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS class_share_links (
    class_id   TEXT PRIMARY KEY REFERENCES classes(id) ON DELETE CASCADE,
    token      TEXT UNIQUE NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS class_invites (
    id         TEXT PRIMARY KEY,
    class_id   TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    invited_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    UNIQUE (class_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS quiz_sessions (
    id             TEXT PRIMARY KEY,
    user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    lesson_ids     TEXT NOT NULL,
    score          INTEGER NOT NULL,
    total          INTEGER NOT NULL,
    taken_at       INTEGER NOT NULL DEFAULT (unixepoch()),
    next_review_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    sid     TEXT PRIMARY KEY,
    sess    TEXT NOT NULL,
    expired INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_expired ON sessions(expired);

  CREATE INDEX IF NOT EXISTS idx_quiz_sessions_user ON quiz_sessions(user_id);

  CREATE INDEX IF NOT EXISTS idx_classes_user   ON classes(user_id);
  CREATE INDEX IF NOT EXISTS idx_lessons_class  ON lessons(class_id);
  CREATE INDEX IF NOT EXISTS idx_cards_lesson   ON cards(lesson_id);
  CREATE INDEX IF NOT EXISTS idx_attempts_card  ON attempts(card_id);
  CREATE INDEX IF NOT EXISTS idx_attempts_user  ON attempts(user_id);
  CREATE INDEX IF NOT EXISTS idx_attempts_cu    ON attempts(card_id, user_id);
  CREATE INDEX IF NOT EXISTS idx_states_user    ON card_states(user_id);
  CREATE INDEX IF NOT EXISTS idx_invites_user   ON class_invites(user_id);
  CREATE INDEX IF NOT EXISTS idx_invites_class  ON class_invites(class_id);
`);

// Schema migration tracking — each migration runs exactly once
try { db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)"); } catch (_) {}

function runMigration(name, fn) {
  try {
    // Finalize explicitly (bypassing the db.prepare shim below): an unfinalized statement left
    // open by an already-applied migration's check makes a later DROP TABLE fail with
    // "database table is locked", silently skipping table-rebuild migrations.
    const check = Database.prototype.prepare.call(db, "SELECT 1 FROM schema_migrations WHERE name = ?");
    let applied;
    try { applied = check.get(name); } finally { check.finalize(); }
    if (applied) return;
    fn();
    // db.run finalizes its statement; migrations before the shim below would otherwise
    // leave this one open, with the effect described above.
    db.run("INSERT OR IGNORE INTO schema_migrations (name) VALUES (?)", [name]);
  } catch (_) {
    try { db.exec("PRAGMA foreign_keys = ON"); } catch (__) {}
  }
}

// Migration: allow 'recall' as a source value in attempts table
runMigration("attempts_recall_source", function() {
  db.exec("PRAGMA foreign_keys = OFF");
  db.exec(`
    CREATE TABLE IF NOT EXISTS attempts_v2 (
      id         TEXT PRIMARY KEY,
      card_id    TEXT NOT NULL,
      user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      correct    INTEGER NOT NULL CHECK (correct IN (0,1)),
      source     TEXT NOT NULL CHECK (source IN ('quiz','flashcard','recall')),
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    INSERT OR IGNORE INTO attempts_v2 SELECT * FROM attempts;
    DROP TABLE attempts;
    ALTER TABLE attempts_v2 RENAME TO attempts;
  `);
  db.exec("PRAGMA foreign_keys = ON");
});

// Migration: remove CHECK constraint on lessons.format to support image-def
runMigration("lessons_remove_format_check", function() {
  db.exec("PRAGMA foreign_keys = OFF");
  db.exec(`
    CREATE TABLE IF NOT EXISTS lessons_v2 (
      id         TEXT PRIMARY KEY,
      class_id   TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
      title      TEXT NOT NULL,
      format     TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    INSERT OR IGNORE INTO lessons_v2 SELECT * FROM lessons;
    DROP TABLE lessons;
    ALTER TABLE lessons_v2 RENAME TO lessons;
  `);
  db.exec("PRAGMA foreign_keys = ON");
});

// Migration: remove CHECK constraint on cards.format to support image-def
runMigration("cards_remove_format_check", function() {
  db.exec("PRAGMA foreign_keys = OFF");
  db.exec(`
    CREATE TABLE IF NOT EXISTS cards_v2 (
      id         TEXT PRIMARY KEY,
      lesson_id  TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
      format     TEXT NOT NULL,
      data       TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL DEFAULT (unixepoch())
    );
    INSERT OR IGNORE INTO cards_v2 SELECT * FROM cards;
    DROP TABLE cards;
    ALTER TABLE cards_v2 RENAME TO cards;
  `);
  db.exec("PRAGMA foreign_keys = ON");
});

try { db.exec("CREATE INDEX IF NOT EXISTS idx_lessons_class ON lessons(class_id)"); } catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_cards_lesson ON cards(lesson_id)"); } catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_states_user_due ON card_states(user_id, srs_due_at)"); } catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_attempts_cu_created ON attempts(card_id, user_id, created_at)"); } catch (_) {}
// GET /api/stats/analytics runs several windowed queries (heatmap, weekly trend, accuracy
// by source, total duration, struggling lessons) all filtered by user_id + created_at range
// with no card_id predicate — the existing (card_id, user_id, created_at) index can't help there.
try { db.exec("CREATE INDEX IF NOT EXISTS idx_attempts_user_created ON attempts(user_id, created_at)"); } catch (_) {}

// Migration: add preferences JSON column to users
try { db.exec("ALTER TABLE users ADD COLUMN preferences TEXT"); } catch (_) {}

// Google sign-in columns. CREATE TABLE IF NOT EXISTS leaves a users table made before them
// untouched, and the production one was: every Google sign-in failed with "no such column:
// google_id". SQLite cannot add a UNIQUE column, so uniqueness is a unique index.
try { db.exec("ALTER TABLE users ADD COLUMN google_id TEXT"); } catch (_) {}
try { db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT"); } catch (_) {}
try { db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_id ON users(google_id)"); } catch (_) {}

// Migration: add level column to classes for manual course ordering
try { db.exec("ALTER TABLE classes ADD COLUMN level INTEGER"); } catch (_) {}

// Migration: add archived flag to classes — archived classes are excluded from due/review aggregation
try { db.exec("ALTER TABLE classes ADD COLUMN archived INTEGER NOT NULL DEFAULT 0"); } catch (_) {}
// Pinned classes stay at the top of Home whatever the sort, in the order they were pinned.
try { db.exec("ALTER TABLE classes ADD COLUMN pinned_at INTEGER"); } catch (_) {}

// Migration: add last_seen_at to card_states for per-card visit tracking
try { db.exec("ALTER TABLE card_states ADD COLUMN last_seen_at INTEGER"); } catch (_) {}

// Migration: per-card SRS intervals
try { db.exec("ALTER TABLE card_states ADD COLUMN srs_step INTEGER NOT NULL DEFAULT 0"); } catch (_) {}
try { db.exec("ALTER TABLE card_states ADD COLUMN srs_due_at INTEGER"); } catch (_) {}

// Migration: track time spent per attempt (client-measured, clamped server-side)
try { db.exec("ALTER TABLE attempts ADD COLUMN duration_ms INTEGER"); } catch (_) {}

// Migration: persist the client-submitted self-grade (easy/hard) on each attempt —
// previously received in the request body and used to compute srs_step, then discarded
try { db.exec("ALTER TABLE attempts ADD COLUMN grade TEXT"); } catch (_) {}

// Migration: drop the attempts.card_id -> cards FK so deleting a card/lesson/class frees the
// card storage but keeps study history (study time, heatmap, streak, accuracy). Orphaned
// attempts keep their original card_id (ids are never reused) so per-card groupings like
// new-cards-per-week stay accurate. Own BEGIN/ROLLBACK because runMigration swallows errors
// and a failure after DROP TABLE would otherwise lose every attempt.
runMigration("attempts_drop_card_fk", function() {
  db.exec("PRAGMA foreign_keys = OFF");
  try {
    db.exec("BEGIN");
    db.exec(`
      DROP TABLE IF EXISTS attempts_v3;
      CREATE TABLE attempts_v3 (
        id          TEXT PRIMARY KEY,
        card_id     TEXT NOT NULL,
        user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        correct     INTEGER NOT NULL CHECK (correct IN (0,1)),
        source      TEXT NOT NULL CHECK (source IN ('quiz','flashcard','recall')),
        created_at  INTEGER NOT NULL DEFAULT (unixepoch()),
        duration_ms INTEGER,
        grade       TEXT
      );
      INSERT INTO attempts_v3 (id, card_id, user_id, correct, source, created_at, duration_ms, grade)
        SELECT id, card_id, user_id, correct, source, created_at, duration_ms, grade FROM attempts;
      DROP TABLE attempts;
      ALTER TABLE attempts_v3 RENAME TO attempts;
      CREATE INDEX IF NOT EXISTS idx_attempts_card         ON attempts(card_id);
      CREATE INDEX IF NOT EXISTS idx_attempts_user         ON attempts(user_id);
      CREATE INDEX IF NOT EXISTS idx_attempts_cu           ON attempts(card_id, user_id);
      CREATE INDEX IF NOT EXISTS idx_attempts_cu_created   ON attempts(card_id, user_id, created_at);
      CREATE INDEX IF NOT EXISTS idx_attempts_user_created ON attempts(user_id, created_at);
    `);
    db.exec("COMMIT");
  } catch (e) {
    try { db.exec("ROLLBACK"); } catch (_) {}
    throw e;
  } finally {
    db.exec("PRAGMA foreign_keys = ON");
  }
});

// Migration: the card's schedule from before each answer, so the latest grade can be undone
// (server/lib/undo.js). After the attempts_drop_card_fk rebuild above, which lists its columns.
try { db.exec("ALTER TABLE attempts ADD COLUMN prev_state TEXT"); } catch (_) {}

// Migration: free-text tags on classes, stored as a JSON array string
try { db.exec("ALTER TABLE classes ADD COLUMN tags TEXT"); } catch (_) {}

// Migration: FSRS scheduler state, replacing the fixed srs_step ladder. srs_due_at is
// reused as-is (still "when this card is next due", just computed differently now), so
// this only adds genuinely new columns. srs_step is left in place, inert, rather than
// dropped — nothing writes it anymore after this, and dropping columns is unnecessary
// risk on a table that's had a real corruption incident before.
try { db.exec("ALTER TABLE card_states ADD COLUMN fsrs_stability REAL"); } catch (_) {}
try { db.exec("ALTER TABLE card_states ADD COLUMN fsrs_difficulty REAL"); } catch (_) {}
try { db.exec("ALTER TABLE card_states ADD COLUMN fsrs_state INTEGER NOT NULL DEFAULT 0"); } catch (_) {}
try { db.exec("ALTER TABLE card_states ADD COLUMN fsrs_reps INTEGER NOT NULL DEFAULT 0"); } catch (_) {}
try { db.exec("ALTER TABLE card_states ADD COLUMN fsrs_lapses INTEGER NOT NULL DEFAULT 0"); } catch (_) {}
try { db.exec("ALTER TABLE card_states ADD COLUMN fsrs_learning_steps INTEGER NOT NULL DEFAULT 0"); } catch (_) {}
try { db.exec("ALTER TABLE card_states ADD COLUMN fsrs_last_review_at INTEGER"); } catch (_) {}
try { db.exec("ALTER TABLE card_states ADD COLUMN last_correct_source TEXT"); } catch (_) {}

// KnowledgeApp sync: personal API tokens (only a SHA-256 hash is stored) and per-card
// upstream link + "changed upstream, needs review" flag. upstream_change is NULL,
// 'updated' or 'deleted'; upstream_prev_data keeps the card's data from before the first
// unacknowledged upstream change so the user can compare.
try {
  db.exec(`CREATE TABLE IF NOT EXISTS api_tokens (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name         TEXT NOT NULL,
    token_hash   TEXT UNIQUE NOT NULL,
    prefix       TEXT NOT NULL,
    created_at   INTEGER NOT NULL DEFAULT (unixepoch()),
    last_used_at INTEGER
  )`);
} catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_api_tokens_user ON api_tokens(user_id)"); } catch (_) {}
try { db.exec("ALTER TABLE cards ADD COLUMN external_id TEXT"); } catch (_) {}
try { db.exec("ALTER TABLE cards ADD COLUMN upstream_change TEXT"); } catch (_) {}
try { db.exec("ALTER TABLE cards ADD COLUMN upstream_changed_at INTEGER"); } catch (_) {}
try { db.exec("ALTER TABLE cards ADD COLUMN upstream_prev_data TEXT"); } catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_cards_external ON cards(external_id)"); } catch (_) {}
// JSON {format, data} of a card before KnowledgeApp converted it to term-def; kept so the
// conversion can be undone. Separate from upstream_prev_data, which only ever holds term-def
// content tied to an "updated" flag.
try { db.exec("ALTER TABLE cards ADD COLUMN converted_from TEXT"); } catch (_) {}
// The book passage a KnowledgeApp card was written from, shown under the answer. Plain text;
// KnowledgeApp picks a ~100-word excerpt, so this never holds a whole chapter.
try { db.exec("ALTER TABLE cards ADD COLUMN source TEXT"); } catch (_) {}
// The learner's answer to "Did this passage help?": 'good', or 'bad' -- then the passage
// moves to source_rejected (kept for undo, and read by KnowledgeApp so it never sends that
// passage again) and the card shows none until KnowledgeApp sends a better one.
try { db.exec("ALTER TABLE cards ADD COLUMN source_verdict TEXT"); } catch (_) {}
try { db.exec("ALTER TABLE cards ADD COLUMN source_rejected TEXT"); } catch (_) {}
// The learner's optional line after "Doesn't match": what the passage should have shown.
// KnowledgeApp reads it with the verdict and searches for that; cleared with the verdict.
try { db.exec("ALTER TABLE cards ADD COLUMN source_note TEXT"); } catch (_) {}
// The book's text either side of the passage (~120 words each), behind "Read more": the
// passage is often the definition alone, and the explanation is the next paragraph.
try { db.exec("ALTER TABLE cards ADD COLUMN source_before TEXT"); } catch (_) {}
try { db.exec("ALTER TABLE cards ADD COLUMN source_after TEXT"); } catch (_) {}
// The same concept's passage in other books, as JSON [{book, text}] (at most three), shown
// as one button per book above the passage. KnowledgeApp links cards across books by meaning.
try { db.exec("ALTER TABLE cards ADD COLUMN source_related TEXT"); } catch (_) {}
// The cards this card's definition builds on, as JSON [external_id] in the order the
// definition names them (KnowledgeApp's prereqs.py). Offered when the card keeps being forgotten.
try { db.exec("ALTER TABLE cards ADD COLUMN needs TEXT"); } catch (_) {}
// The card of another book that already taught this concept, as JSON {book, term, def}
// (KnowledgeApp's known.py). Shown on the back while the card is still new.
try { db.exec("ALTER TABLE cards ADD COLUMN known_from TEXT"); } catch (_) {}
// The external_id of the concept card a scenario card asks about (KnowledgeApp's
// scenarios.py). Study now keeps the two apart.
try { db.exec("ALTER TABLE cards ADD COLUMN sibling_of TEXT"); } catch (_) {}
// What the card asks and how it is written, as JSON {kinds: [name], style: name}
// (KnowledgeApp's card_labels.py), for studying only some kinds. The names are KnowledgeApp's
// and can change, so nothing here lists them.
try { db.exec("ALTER TABLE cards ADD COLUMN labels TEXT"); } catch (_) {}
// The card's place on KnowledgeApp's knowledge map (mapping.py), in [0, 1]: close cards are
// close in meaning. GET /api/stats/map rings each book and chapter at its cards' median.
try { db.exec("ALTER TABLE cards ADD COLUMN map_x REAL"); } catch (_) {}
try { db.exec("ALTER TABLE cards ADD COLUMN map_y REAL"); } catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_cards_sibling ON cards(sibling_of) WHERE sibling_of IS NOT NULL"); } catch (_) {}
// A linked card (external_id set) the learner deleted: KnowledgeApp reads these so the card
// is never synced back. `kind` says how it went. 'card' is a single-card delete, "this card is
// wrong", and KnowledgeApp removes the unit behind it. 'lesson' came with its whole lesson,
// "stop studying these": KnowledgeApp keeps the units and only stops sending them here.
// Deleting a class writes none -- that is unpairing the book, handled on the other side.
try {
  db.exec(`CREATE TABLE IF NOT EXISTS external_card_deletions (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    external_id TEXT NOT NULL,
    card_id     TEXT NOT NULL,
    deleted_at  INTEGER NOT NULL DEFAULT (unixepoch())
  )`);
} catch (_) {}
try { db.exec("ALTER TABLE external_card_deletions ADD COLUMN kind TEXT NOT NULL DEFAULT 'card'"); } catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_ext_deletions_user ON external_card_deletions(user_id, id)"); } catch (_) {}

// A test to cram for: its lessons and date (routes/crams.js). Per-card progress is not kept
// here -- it is read from attempts since created_at. A round is recorded only when finished,
// with the cards missed in it, which set the next round's goals.
try {
  db.exec(`CREATE TABLE IF NOT EXISTS crams (
    id            TEXT PRIMARY KEY,
    user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    lesson_ids    TEXT NOT NULL,
    test_at       INTEGER NOT NULL,
    created_at    INTEGER NOT NULL DEFAULT (unixepoch()),
    rounds        INTEGER NOT NULL DEFAULT 0,
    last_round_at INTEGER,
    last_missed   TEXT,
    archived_at   INTEGER
  )`);
} catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_crams_user ON crams(user_id, test_at)"); } catch (_) {}

// The two layouts KnowledgeApp sends for a class (lib/classLayout.js): by chapter, and by
// concept when the book has one, as [{ title, external_ids }] JSON. `active` is the
// learner's pick on the class screen; every layout KnowledgeApp sends is applied in it.
try {
  db.exec(`CREATE TABLE IF NOT EXISTS class_layouts (
    class_id   TEXT PRIMARY KEY REFERENCES classes(id) ON DELETE CASCADE,
    chapter    TEXT NOT NULL,
    concept    TEXT,
    active     TEXT NOT NULL DEFAULT 'chapter' CHECK (active IN ('chapter', 'concept')),
    updated_at INTEGER NOT NULL DEFAULT (unixepoch())
  )`);
} catch (_) {}

// Selected English terms waiting for KnowledgeApp to add a definition and example.
try {
  db.exec(`CREATE TABLE IF NOT EXISTS vocabulary_requests (
    id                 TEXT PRIMARY KEY,
    user_id            TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    selected_text      TEXT NOT NULL,
    context_text       TEXT NOT NULL,
    source_card_id     TEXT,
    source_class_name  TEXT,
    source_lesson_title TEXT,
    status             TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed')),
    card_id            TEXT,
    created_at         INTEGER NOT NULL DEFAULT (unixepoch()),
    completed_at       INTEGER
  )`);
} catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_vocabulary_requests_user_status ON vocabulary_requests(user_id, status, created_at)"); } catch (_) {}

// Leeches (lib/leech.js): lapses are counted from leech_base, moved up when the card's text
// changes. A rewrite request asks KnowledgeApp to rewrite a linked leech; the new text comes
// back through the normal sync events, and KnowledgeApp then marks the request done.
try { db.exec("ALTER TABLE card_states ADD COLUMN leech_base INTEGER NOT NULL DEFAULT 0"); } catch (_) {}
try {
  db.exec(`CREATE TABLE IF NOT EXISTS rewrite_requests (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    card_id      TEXT NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
    lapses       INTEGER NOT NULL,
    status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','completed')),
    outcome      TEXT,
    created_at   INTEGER NOT NULL DEFAULT (unixepoch()),
    completed_at INTEGER
  )`);
} catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_rewrite_requests_user_status ON rewrite_requests(user_id, status, created_at)"); } catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_rewrite_requests_card ON rewrite_requests(card_id)"); } catch (_) {}
// Any linked card can be flagged, not only a leech: `issue` says what the learner found wrong,
// several comma-joined ('leech' for a request from the leech prompt), `note` is their own words, and `outcome_note`
// is KnowledgeApp's reason when it left the card as it was.
try { db.exec("ALTER TABLE rewrite_requests ADD COLUMN issue TEXT NOT NULL DEFAULT 'leech'"); } catch (_) {}
try { db.exec("ALTER TABLE rewrite_requests ADD COLUMN note TEXT"); } catch (_) {}
try { db.exec("ALTER TABLE rewrite_requests ADD COLUMN outcome_note TEXT"); } catch (_) {}
// The wording before and after a rewrite, sent by KnowledgeApp when it closes the request, so
// the learner sees what changed without having to remember the old card.
// A leech request's likely cause (routes/cards.js leechCause): 'mixed', 'needs', 'long' or
// 'unclear', and its detail as JSON, for KnowledgeApp's rewrite to address.
for (const col of ["cause", "cause_detail"]) {
  try { db.exec("ALTER TABLE rewrite_requests ADD COLUMN " + col + " TEXT"); } catch (_) {}
}
for (const col of ["before_term", "before_def", "after_term", "after_def"]) {
  try { db.exec("ALTER TABLE rewrite_requests ADD COLUMN " + col + " TEXT"); } catch (_) {}
}

// A personal FSRS model (lib/memory.js), as JSON { w, trainedAt, reviews, errorDefault,
// errorPersonal }. Its own columns, not preferences: the preferences PUT takes whatever the
// client sends, and the parameters must only ever come from the optimizer. fsrs_last_fit
// is the last fit's outcome, used or not, so a fit that was no better is not retried on
// every answer. fsrs_candidate held a fit awaiting the user's approval in the first
// version, which asked; it is no longer read.
try { db.exec("ALTER TABLE users ADD COLUMN fsrs_model TEXT"); } catch (_) {}
try { db.exec("ALTER TABLE users ADD COLUMN fsrs_candidate TEXT"); } catch (_) {}
try { db.exec("ALTER TABLE users ADD COLUMN fsrs_last_fit TEXT"); } catch (_) {}

// Achievements. Most are worked out from attempts and card states; these record the few
// things nothing else stores. typed: the answer was typed in Flashcard & Write (Writer).
// study_events: one row per (kind, ref) -- a day the due list was emptied (due_zero), a quiz
// card looked back at after a wrong answer (second_look), a card edited during study
// (card_fix) -- so a repeat of the same thing counts once.
try { db.exec("ALTER TABLE attempts ADD COLUMN typed INTEGER"); } catch (_) {}
// picked_card_id: a wrong quiz answer that was another card's definition names that card;
// picked_prev_state is that card's schedule before the answer counted as Again on it, for undo.
try { db.exec("ALTER TABLE attempts ADD COLUMN picked_card_id TEXT"); } catch (_) {}
try { db.exec("ALTER TABLE attempts ADD COLUMN picked_prev_state TEXT"); } catch (_) {}
// Mixed-up pairs (lib/mixups.js) read only the answers that picked another card.
try { db.exec("CREATE INDEX IF NOT EXISTS idx_attempts_picked ON attempts(user_id, picked_card_id) WHERE picked_card_id IS NOT NULL"); } catch (_) {}
try {
  db.exec(`CREATE TABLE IF NOT EXISTS study_events (
    id         INTEGER PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL,
    ref        TEXT NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    UNIQUE (user_id, kind, ref)
  )`);
} catch (_) {}
// The highest tier of each achievement ever reached, and when: an effort achievement stays
// earned even if the data behind it later changes (an undone answer, a deleted card).
try {
  db.exec(`CREATE TABLE IF NOT EXISTS user_achievements (
    user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    key       TEXT NOT NULL,
    tier      INTEGER NOT NULL,
    earned_at INTEGER NOT NULL DEFAULT (unixepoch()),
    PRIMARY KEY (user_id, key)
  )`);
} catch (_) {}

// Study reminders (lib/reminders.js). push_subscriptions: one row per device that turned
// reminders on; the endpoint is unique because a browser keeps one per site, and a second
// account signing in on it takes it over. reminder_log: one row per reminder sent, so the
// once-a-minute check sends each at most once a day. app_secrets holds the VAPID keys when
// the environment does not: they must outlive restarts or every subscription stops working.
try {
  db.exec(`CREATE TABLE IF NOT EXISTS push_subscriptions (
    id         INTEGER PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    endpoint   TEXT NOT NULL UNIQUE,
    p256dh     TEXT NOT NULL,
    auth       TEXT NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  )`);
} catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id)"); } catch (_) {}
try {
  db.exec(`CREATE TABLE IF NOT EXISTS reminder_log (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind    TEXT NOT NULL,
    day     TEXT NOT NULL,
    PRIMARY KEY (user_id, kind, day)
  )`);
} catch (_) {}
try { db.exec("CREATE TABLE IF NOT EXISTS app_secrets (name TEXT PRIMARY KEY, value TEXT NOT NULL)"); } catch (_) {}

require("./lib/statements").shimPrepare(db);

// node-sqlite3-wasm has no .transaction() — implement with BEGIN/COMMIT/ROLLBACK.
db.transaction = function(fn) {
  return function(...args) {
    db.exec("BEGIN");
    try {
      const result = fn(...args);
      db.exec("COMMIT");
      return result;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  };
};

// One-time backfill: estimate initial FSRS stability/difficulty for cards that already
// had SRS progress under the old fixed-step ladder, so existing users don't get bumped
// back to "brand new" on migration day. srs_due_at is deliberately left untouched — this
// only fills in the new fsrs_* columns, it never reschedules anything. Must run after the
// db.prepare shim above (this uses multi-param .run() calls, which need array binding).
runMigration("fsrs_backfill_from_srs_step", function() {
  // Frozen snapshot of the old ladder's interval table. Copied here rather than imported
  // from attempts.js, since that file's ladder is removed once FSRS lands — this migration
  // must stay correct and reproducible independent of that file's later contents.
  var OLD_SRS_INTERVALS = [600, 3600, 14400, 86400, 259200, 604800, 1814400];
  var OLD_SRS_MAX_INTERVAL = 365 * 86400;
  function oldGetInterval(step) {
    if (step < OLD_SRS_INTERVALS.length) return OLD_SRS_INTERVALS[step];
    var extra = step - (OLD_SRS_INTERVALS.length - 1);
    return Math.min(OLD_SRS_INTERVALS[OLD_SRS_INTERVALS.length - 1] * Math.pow(2, extra), OLD_SRS_MAX_INTERVAL);
  }
  var DEFAULT_DIFFICULTY = 5.0; // neutral midpoint of FSRS's 1-10 scale — no per-card
                                 // difficulty signal exists in the old data to do better

  var rows = db.prepare(
    "SELECT card_id, user_id, srs_step, srs_due_at FROM card_states WHERE srs_due_at IS NOT NULL"
  ).all();
  rows.forEach(function(r) {
    var stabilityDays = oldGetInterval(r.srs_step || 0) / 86400;
    var state = (r.srs_step || 0) === 0 ? 1 /* Learning */ : 2 /* Review */;
    db.prepare(
      "UPDATE card_states SET fsrs_stability = ?, fsrs_difficulty = ?, fsrs_state = ?, " +
      "fsrs_reps = 1, fsrs_lapses = 0 WHERE card_id = ? AND user_id = ?"
    ).run(stabilityDays, DEFAULT_DIFFICULTY, state, r.card_id, r.user_id);
  });

  // Backfill last_correct_source from real attempt history, powering the redesigned
  // Needs Recall filter (which used to infer this from srs_step position).
  db.exec(
    "UPDATE card_states SET last_correct_source = (" +
    "  SELECT a.source FROM attempts a" +
    "  WHERE a.card_id = card_states.card_id AND a.user_id = card_states.user_id AND a.correct = 1" +
    "  ORDER BY a.created_at DESC LIMIT 1" +
    ") WHERE last_correct_source IS NULL"
  );
});

// attempt_daily: the rollup the heatmap, trends, grade mix and study time read instead of
// rescanning attempts (lib/attemptDaily.js says why it is kept by triggers). Own
// BEGIN/ROLLBACK: runMigration swallows errors, and triggers without the backfill would
// silently undercount every chart from then on. A later migration that rebuilds attempts
// drops the triggers with the old table and must call attemptDaily.install again.
runMigration("attempt_daily_rollup", function() {
  try {
    db.exec("BEGIN");
    attemptDaily.install(db);
    db.exec("COMMIT");
  } catch (e) {
    try { db.exec("ROLLBACK"); } catch (_) {}
    throw e;
  }
});

// Achievements went from one to five levels each (lib/achievements.js). user_achievements
// stores a level number, which means a different threshold on the new ladder: a 30-day
// streak was tier 2 of [7, 30, 100, 365] and is tier 3 of [3, 7, 30, 100, 365]. Each recorded
// tier is moved to the new level of the threshold it stood for. Every old threshold is on its
// new ladder, so nothing is lost. Both ladders are frozen here, so this stays correct whatever
// the module's later ladders are.
runMigration("achievement_ladders_v2", function() {
  var OLD = {
    dayStreak: [7, 30, 100, 365], daysStudied: [30, 100, 365], goalKeeper: [7, 30], aboveAverage: [7, 14, 30],
    comeback: [1], steadyRhythm: [4], dueZero: [7, 30], classMastered: [1], lessonMastered: [1, 10, 50],
    longTermCards: [100, 500, 2000], longMemory: [50], vocabInUse: [10, 50, 200], toughOne: [1, 10, 50],
    leechCleared: [1], recallCleared: [1], writer: [100, 500, 2000], deepSession: [1], hoursStudied: [1, 10, 50, 100],
    recallFirst: [1], mixedPractice: [1], secondLook: [1], cardFixer: [1, 10], wordCollector: [10, 50, 200],
    explorer: [1], builder: [100, 500, 2000], fromTheBook: [1], freshStart: [100]
  };
  // longMemory's one step was "50 reviews of month-old cards at 90%": its new first level.
  var NEW = {
    dayStreak: [3, 7, 30, 100, 365], daysStudied: [10, 30, 100, 365, 1000], goalKeeper: [3, 7, 14, 30, 60],
    aboveAverage: [3, 7, 14, 30, 60], comeback: [1, 2, 4, 7, 12], steadyRhythm: [2, 4, 8, 16, 32],
    dueZero: [3, 7, 14, 30, 60], classMastered: [1, 2, 4, 7, 12], lessonMastered: [1, 10, 50, 150, 400],
    longTermCards: [100, 500, 2000, 5000, 12000], longMemory: [50, 150, 400, 1000, 2500],
    vocabInUse: [10, 50, 200, 500, 1200], toughOne: [1, 10, 50, 150, 400], leechCleared: [1, 3, 7, 15, 30],
    recallCleared: [1, 7, 30, 100, 250], writer: [100, 500, 2000, 5000, 12000], deepSession: [1, 5, 20, 50, 120],
    hoursStudied: [1, 10, 50, 100, 250], recallFirst: [1, 4, 12, 26, 52], mixedPractice: [1, 5, 20, 50, 120],
    secondLook: [1, 5, 20, 50, 120], cardFixer: [1, 10, 30, 75, 150], wordCollector: [10, 50, 200, 500, 1200],
    explorer: [1, 4, 12, 26, 52], builder: [100, 500, 2000, 5000, 12000], fromTheBook: [1, 2, 4, 7, 12],
    freshStart: [100, 250, 500, 1000, 2000]
  };
  var rows = db.prepare("SELECT user_id, key, tier FROM user_achievements").all();
  var set = db.prepare("UPDATE user_achievements SET tier = ? WHERE user_id = ? AND key = ?");
  rows.forEach(function(r) {
    var old = OLD[r.key], next = NEW[r.key];
    if (!old || !next || r.tier < 1) return;
    var reached = old[Math.min(r.tier, old.length) - 1];
    var tier = next.filter(function(x) { return x <= reached; }).length;
    if (tier !== r.tier) set.run(tier, r.user_id, r.key);
  });
});

// Plans and pages (lib/plans.js). user_plans: one row per user who was ever given a plan;
// a user without one is on Free. plan_changes: every change, by an admin or by the server
// itself when a plan expires or a scheduled downgrade starts (by_user_id NULL).
// page_ledger: every use of pages. A "job" row is a book the worker converts: reserved,
// then committed or refunded; an "adjust" row is an admin's manual change.
try {
  db.exec(`CREATE TABLE IF NOT EXISTS user_plans (
    user_id            TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    plan               TEXT NOT NULL,
    anchor_at          INTEGER NOT NULL,
    expires_at         INTEGER,
    pending_plan       TEXT,
    pending_at         INTEGER,
    pending_expires_at INTEGER,
    updated_at         INTEGER NOT NULL DEFAULT (unixepoch())
  )`);
} catch (_) {}
try {
  db.exec(`CREATE TABLE IF NOT EXISTS plan_changes (
    id         INTEGER PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    by_user_id TEXT,
    from_plan  TEXT NOT NULL,
    to_plan    TEXT NOT NULL,
    starts_at  INTEGER NOT NULL,
    expires_at INTEGER,
    note       TEXT,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  )`);
} catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_plan_changes_user ON plan_changes(user_id, id)"); } catch (_) {}
try {
  db.exec(`CREATE TABLE IF NOT EXISTS page_ledger (
    id         INTEGER PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind       TEXT NOT NULL CHECK (kind IN ('job','adjust')),
    plan       TEXT NOT NULL,
    pages      INTEGER NOT NULL,
    status     TEXT NOT NULL CHECK (status IN ('reserved','committed','refunded','done')),
    job_id     TEXT UNIQUE,
    title      TEXT,
    note       TEXT,
    by_user_id TEXT,
    created_at INTEGER NOT NULL,
    settled_at INTEGER
  )`);
} catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_page_ledger_user ON page_ledger(user_id, created_at)"); } catch (_) {}
// The admin page counts active users by attempts in a time window, across all users.
try { db.exec("CREATE INDEX IF NOT EXISTS idx_attempts_created ON attempts(created_at)"); } catch (_) {}

// Suspended accounts (lib/accounts.js). A suspended user keeps every row; suspended_at set
// is the whole switch. account_actions logs suspend, restore and delete, and has no foreign
// key to users on purpose: a deleted account's line, email included, must outlive it.
try { db.exec("ALTER TABLE users ADD COLUMN suspended_at INTEGER"); } catch (_) {}
try { db.exec("ALTER TABLE users ADD COLUMN suspended_by TEXT"); } catch (_) {}
try { db.exec("ALTER TABLE users ADD COLUMN suspended_note TEXT"); } catch (_) {}
try {
  db.exec(`CREATE TABLE IF NOT EXISTS account_actions (
    id         INTEGER PRIMARY KEY,
    user_id    TEXT NOT NULL,
    email      TEXT NOT NULL,
    action     TEXT NOT NULL CHECK (action IN ('suspend','restore','delete')),
    by_user_id TEXT,
    note       TEXT,
    pages      INTEGER,
    created_at INTEGER NOT NULL
  )`);
} catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_account_actions_created ON account_actions(created_at)"); } catch (_) {}

// Books waiting to become cards (lib/knowledgeJobs.js). file is a name inside
// data/knowledge/, deleted when the job ends; lease is the secret the worker holding the job
// signs its reports with.
try {
  db.exec(`CREATE TABLE IF NOT EXISTS knowledge_jobs (
    id          TEXT PRIMARY KEY,
    user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    filename    TEXT NOT NULL,
    file        TEXT NOT NULL,
    size        INTEGER NOT NULL,
    status      TEXT NOT NULL CHECK (status IN ('queued','running','done','failed','cancelled')),
    step        TEXT,
    done_units  INTEGER,
    total_units INTEGER,
    cost_usd    REAL,
    error       TEXT,
    class_id    TEXT,
    lease       TEXT,
    lease_until INTEGER,
    attempts    INTEGER NOT NULL DEFAULT 0,
    created_at  INTEGER NOT NULL,
    started_at  INTEGER,
    finished_at INTEGER,
    step_started TEXT,
    name        TEXT,
    language    TEXT,
    notes       TEXT,
    source_url  TEXT,
    notice      TEXT,
    kind        TEXT
  )`);
} catch (_) {}
// When each of KnowledgeApp's five steps began, as a JSON array, so My books can say how long each took.
try { db.exec("ALTER TABLE knowledge_jobs ADD COLUMN step_started TEXT"); } catch (_) {}
// What the user chose on upload: the class name, the card language ("" = the book's own) and notes for the model.
for (const col of ["name", "language", "notes"]) {
  try { db.exec(`ALTER TABLE knowledge_jobs ADD COLUMN ${col} TEXT`); } catch (_) {}
}
// A YouTube link in place of a file (file is then ''), and what the worker found worth telling
// the user about it: auto-generated captions, playlist videos left out.
for (const col of ["source_url", "notice"]) {
  try { db.exec(`ALTER TABLE knowledge_jobs ADD COLUMN ${col} TEXT`); } catch (_) {}
}
// 'vocabulary': the user pressed Fetch now on Vocabulary and the worker defines their waiting
// words; NULL is a book. Same queue, lease and reports, so nothing else on the Mac has to run.
try { db.exec("ALTER TABLE knowledge_jobs ADD COLUMN kind TEXT"); } catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_knowledge_jobs_user ON knowledge_jobs(user_id, created_at)"); } catch (_) {}
try { db.exec("CREATE INDEX IF NOT EXISTS idx_knowledge_jobs_status ON knowledge_jobs(status, created_at)"); } catch (_) {}

module.exports = db;
