# FlashcardApp — how it works

A guide to the whole system: what each part decides, what it stores, where it can
fail, and why it was built the way it was. `docs/features.md` lists what the app
does, screen by screen; `docs/decisions.md` keeps every decision in the order it
was made, including the ones later reversed. This guide is the current picture:
read it to understand the app as it stands, then go to `decisions.md` for the
history behind a choice.

---

## 1. What the app is for

You study cards. The app decides when you see each one again, so that you review a
card shortly before you would have forgotten it, and not much earlier. Everything
else — the Home screen, the streak, the charts, the achievements — exists to make
that loop easy to start every day and honest about how it is going.

Most of the cards are not typed by hand. KnowledgeApp, a separate program on the
owner's Mac, reads books, turns them into term–definition cards and pushes them
here. FlashcardApp owns the learner's side: the schedule, the answers, the progress.
KnowledgeApp owns the content's side: where a card came from and how it should be
worded. The boundary between the two is one of the main shapes of this codebase
(§13).

Two ideas run through every part:

- **The answer is the unit of truth.** Every grade is a row in `attempts`, and
  almost every number on screen — streak, daily goal, accuracy, study time, new
  cards today, achievements — is computed from those rows when it is asked for,
  not counted up as things happen. A rule can change and the whole history obeys
  it at once; an undone answer disappears from every number at once.
- **A day is a UTC day.** The streak, the daily goal, the review cap, the weekly
  recap and the "Resets in" countdown all roll over at UTC midnight, which is
  07:00 in Vietnam. It is a known cost (§9), kept because moving to local days
  would rewrite every user's history. Load balancing is the one exception: it
  uses local days, because an "easy Saturday" has to be the learner's Saturday.

---

## 2. The shape of the system

```
  browser (client/app.js, one file, no build step)
     │   fetch /api/*  (session cookie)
     ▼
  Express (server/index.js) ── one Node process
     │
     ├─ routes/*.js ──────────► db.js ──► data/flashcards.db   (SQLite, WAL)
     ├─ lib/*.js   pure rules: streak, workload, memory, undo, leech, …
     ├─ every minute: reminders (web push)
     └─ every 10 min: nightly backup check

  KnowledgeApp (owner's Mac)
     │   Bearer token  /api/integrations/knowledge/*
     └─► routes/integrations.js  (mounted before the session middleware)
```

**One process, one database file.** The server is a single Express process on
Railway with a SQLite file on a Railway volume. SQLite is loaded through
`node-sqlite3-wasm`, a WebAssembly build that needs no native compilation — chosen
at the start so the Docker image (`node:20-alpine`) builds anywhere. The Railway
service itself (the Dockerfile builder, the `/health` check, the volume at
`/app/data/`) is described in `.railway/railway.ts` and changed with
`railway config plan` then `railway config apply`; pushing to `main` deploys the code
but does not apply that file. Its variables are left to Railway, so secrets never sit
in it. A config that omits the volume would delete it on apply, so read every plan
for a destroy line first. Its cost shapes
much of the server: **every query is synchronous and runs on the event loop**. While
one request is inside SQLite, no other request is answered. Most of §14 is about
living with that.

**No client build.** `client/app.js` (about 15,400 lines), `client/style.css` and
`client/index.html` are served as they are. There is no bundler, no framework and
no npm package in the browser. That is why i18n is hand-rolled (§16), why FSRS's
interval previews come from the server rather than a client copy of the
scheduler (§6), and why tests extract functions from `app.js` by text (§19). The
cost is a very large file; the gain is that what is deployed is exactly what is in
the repository.

**Server mode and local mode.** The same client runs in two modes. Served by
Express, `window.APP_CONFIG.mode` is `"server"` and the client talks to the API
through `SQLiteAdapter`. Opened without a server it falls back to
`LocalStorageAdapter`, which keeps classes and cards in the browser. Local mode is
the original version of the app and is not the supported path: no scheduler
counts, no due dates, no stats, no sync. Features that need the server say
"server mode only" in `features.md`; the client checks `IS_SERVER` before showing
them.

**Where things live.**

| Part | Files |
|---|---|
| HTTP setup, timers | `server/index.js` |
| Schema, migrations, statement wrapper | `server/db.js` |
| Scheduler glue | `server/fsrs.js`, `lib/memory.js`, `lib/workload.js` |
| Answering, undo | `routes/attempts.js`, `lib/undo.js`, `lib/leech.js` |
| Day-based numbers | `lib/streak.js`, `lib/today.js`, `lib/aboveAvg.js`, `routes/stats.js` |
| Stats rollup | `lib/attemptDaily.js` |
| Achievements | `lib/achievements.js`, `routes/achievements.js` |
| KnowledgeApp | `routes/integrations.js`, `middleware/apiToken.js` |
| Reliability | `lib/dbLock.js`, `middleware/watchdog.js`, `middleware/rateLimit.js`, `lib/backup.js` |
| Reminders | `lib/reminders.js`, `routes/reminders.js`, `client/sw.js` |
| Client | `client/app.js`, `client/style.css`, `client/index.html`, `client/sw.js` |

---

## 3. Data model

```
users ─┬─< classes ─< lessons ─< cards
       │                           │
       ├─< card_states (card_id, user_id) ── the schedule
       ├─< attempts ── every answer (card_id kept, no foreign key)
       ├─< attempt_daily ── attempts summed per day (kept by triggers)
       └─ preferences (JSON column), fsrs_model, fsrs_last_fit
```

**Ids** are short strings made by `genId()` (time in base 36 plus random
characters) and are never reused. An attempt's id is made on the client
(`c` + 20 characters) so that a resend can be recognised (§12).

**`cards.data` is JSON**, with a different shape per format (§4). The format is a
column on both the lesson and the card; KnowledgeApp's cloze and passage cards sit
in term-def lessons, so a lesson's format describes most of its cards, not all.

**`card_states`** holds one row per card per user: the FSRS fields
(`fsrs_stability`, `fsrs_difficulty`, `fsrs_state`, `fsrs_reps`, `fsrs_lapses`,
`fsrs_learning_steps`, `fsrs_last_review_at`), the due time `srs_due_at`, the
manual `known` flag, `last_correct_source` (for Needs Recall, §5), `leech_base`
(§5) and `last_seen_at`. **A card with no `card_states` row is a new card** — never
answered. That is the definition every "new cards" number uses. `srs_step` is the
old fixed-ladder scheduler's column, left in place but no longer read or written.

**`attempts` has no foreign key to `cards`.** Deleting a class, lesson or card used
to cascade into its answers and wipe study time, heatmap days and streak. The key
was dropped (2026-09-13) rather than set to NULL, which would have merged every
deleted card's answers into one group and undercounted per-card numbers such as new
cards per week. Orphaned answers keep their original `card_id`; since ids are never
reused they cannot attach to another card. Cards are about eight times the size of
attempts, so deleting content still frees most of the space. `card_states` keeps its
cascade: a schedule for a card that no longer exists means nothing.

Other tables, by owner:

| Table | What it holds |
|---|---|
| `sessions` | express-session rows (`sessionStore.js`); a daily sweep deletes expired ones |
| `api_tokens` | KnowledgeApp tokens, SHA-256 only (§15) |
| `external_card_deletions` | linked cards the learner deleted, read by KnowledgeApp (§13) |
| `vocabulary_requests` | words saved for KnowledgeApp to define (§13) |
| `rewrite_requests` | cards the learner asked KnowledgeApp to fix: leeches and ⚑ flags, with `issue`, `note`, KnowledgeApp's `outcome_note`, and for a rewrite the wording before and after (`before_term`, `before_def`, `after_term`, `after_def`) (§5, §13) |
| `crams` | a test date and its lessons; progress is read from attempts (§8) |
| `class_layouts` | a KnowledgeApp class's two lesson layouts, by chapter and by concept, as KnowledgeApp sent them, and which one the class shows (`active`) (§13) |
| `study_events`, `user_achievements` | the few facts achievements need that nothing else stores (§11) |
| `push_subscriptions`, `reminder_log`, `app_secrets` | reminders (§17) |
| `user_plans`, `plan_changes`, `page_ledger` | plans and pages: each user's plan, every change to it, every use of pages (§18b) |
| `knowledge_jobs` | books uploaded to become cards, waiting for or held by KnowledgeApp's worker (§13) |
| `users.suspended_at`, `suspended_by`, `suspended_note`; `account_actions` | a suspended account, and every suspend, restore and delete; no foreign key, so a deleted account's line stays (§18c) |
| `class_share_links`, `class_invites` | sharing (§18) |
| `quiz_sessions` | finished quiz sessions; read only for the dashboard summary's `quizSessions`, which nothing shows since the hero card's Sessions count went (2026-11-23) |

**Preferences** are one JSON column on `users`. `PUT /api/auth/preferences` merges
what the client sends into what is stored, so a client that does not know a newer key
cannot erase it. The client caches the blob in `localStorage["fc-preferences"]` and
applies it on load (`applyPrefs`). The personal FSRS model is deliberately **not** in
preferences: that PUT stores whatever a client sends, and model parameters must only
ever come from the optimizer.

**Migrations** live in `db.js`. A new column is an `ALTER TABLE … ADD COLUMN` in a
`try` (it fails harmlessly once the column exists). A table rebuild or a backfill goes
through `runMigration(name, fn)`, which records its name in `schema_migrations` so it
runs once. Two traps were found here and are now written into the code:

- `runMigration` swallows errors. A migration that fails part-way is not retried
  and nothing reports it. The `attempt_daily_rollup` migration therefore opens its
  own transaction, so a failure rolls back instead of leaving triggers without their
  backfill.
- A migration that binds several parameters must run **after** the `db.prepare`
  wrapper further down the file. The first FSRS backfill ran before it; every
  `UPDATE` silently bound nothing, and the migration was marked done. A
  pre-migration backup diff caught it.

### Case-insensitive search in Vietnamese

SQLite's `LOWER()` and `LIKE` fold ASCII letters only, so "Đ", "Ố" and "Ư" stayed upper
case and a search for "định lý" missed "Định lý". `server/db.js` registers `fold()`,
JavaScript's `toLowerCase()` after NFC (macOS and some keyboards send a vowel and its
marks as separate code points), and `GET /api/search` uses it. It runs in JavaScript once
per row: 105 ms against `LOWER()`'s 41 ms over 80k cards, measured. So a query that is all
ASCII keeps `LOWER()`, which is enough because text matching an ASCII query is ASCII
itself. Accents still count: "dinh ly" does not find "định lý".

---

## 4. Card formats

| Format | `data` | Studied as |
|---|---|---|
| `term-def` | `{term, def, explanation?}` | front / back; quiz options are other cards' definitions |
| `mcq` | `{question, correct, distractors[1-4], explanation?}` | its own options, 2–5 |
| `true-false` | `{statement, correct: "true"/"false", explanation?}` | two buttons |
| `image-def` | `{image, def}` | image front; server mode only (uploads) |
| `cloze` | `{text}` with `{{c1::answer}}` gaps | one hidden gap |
| `gapfill` | `{text, distractors?, title?}` | a passage, every gap from a word bank |

**Cloze** uses Anki's syntax so a card reads the same in both apps and survives
plain-text export. A card hides only its `c1` gaps; KnowledgeApp sends one sentence
per gap, each its own card, because each hidden detail is remembered at its own rate
and needs its own schedule. The sentence is rendered piece by piece around the gap,
since KaTeX renders late and the gap could not be found in its output afterwards —
which is why a gap inside `$…$` math cannot work, and KnowledgeApp keeps gaps out of
math (`lib/cloze.js`).

**Gapfill** is the opposite trade: one passage, one schedule, every gap at once from
a word bank of the answers plus the passage's own wrong words. The gaps are meant to
be read together, and splitting them would show the same passage several times a
session. The cost is that one weak gap reschedules the whole passage. The grade is
suggested from the number of mistakes (Know It, Hard or Learning) and the learner may
override it, since a slip is not the same as not knowing.
The passage runs the full width of the card, as the word bank under it does. It used to
be capped at 62 characters a line for readability, which on a laptop left it stopping
halfway across the card above a full-width bank; the card's own width is limit enough.

The edit dialog takes the wrong words one per line, not as a comma list. Book words
carry commas ("1,000", "however, the"), and the comma field split them on Save, so
opening a passage and saving it rewrote the book's wording without anyone typing a
character. An untouched field also gives back the stored list as it was, rather than a
re-parsed copy of it.

**Vocabulary terms** may end in IPA, `resilient /rɪˈzɪliənt/`
(`client/vocabulary-term.js`). The headword is shown large with the IPA under it, and
the speaker reads only the headword: a voice spells IPA out letter by letter.

---

## 5. Answering a card — `POST /api/attempts`

This one route is where learning is recorded. It does, in one transaction:

1. **Check the card is the user's.** The ownership join is the only gate; there is
   no foreign key on `attempts` to do it.
2. **Return `duplicate` for a known `clientId`.** The client resends answers it could
   not confirm (§12). One that already arrived must not be scheduled twice.
3. **Clear an upstream `updated` flag.** Answering a card KnowledgeApp reworded counts
   as having seen the change. A `deleted` flag is not cleared: a removal needs an
   explicit acknowledgement, or studying would hide the notice.
4. **Insert the attempt**, with the duration clamped to 5 minutes (a card can be left
   open on screen for hours) and a snapshot of the schedule it is about to change
   (`prev_state`, for undo, §7). The client already leaves out time the app spent hidden:
   on `visibilitychange` back to visible it moves the card's shown-at time forward by the
   time away (`shiftCardClocks`). Before that, switching apps mid-card and answering on
   return added up to five minutes of time spent elsewhere, and a few of those a day made
   Studied read high. The clamp stays for a card left on an unattended screen, which
   the page cannot tell from slow thinking.
5. **Stop here if the card was not due.** The answer counts for stats, but the
   schedule is left alone. This is what makes cramming, retries and browsing harmless
   to FSRS: a card drilled five times in an hour is scheduled once. The response says
   `notDue`, and the client says so under the card.
6. **Rate the answer and schedule the card** with the user's own scheduler (§6),
   then move a review's due date to a quieter day within its fuzz range (§6).
7. **Count lapses for leeches** and report `became_leech` on the one answer that
   crosses the line.
8. **Mark the picked card forgotten too.** A wrong term-def or image-def quiz answer
   is another card's definition, and the client sends that card as `pickedCardId`
   (§8). Choosing it means the learner does not know that card's term either, so the
   picked card is rated Again with the same scheduler, even if it is not due. It gets
   no attempt row of its own: one question is one answer in every count. The asked
   card's row records `picked_card_id`, and `picked_prev_state` holds the picked
   card's snapshot for undo (§7). Nothing is rescheduled when the asked card was not
   due (step 5: cramming stays harmless), or when the picked card was never studied:
   choosing a definition you have not met yet is not forgetting it. The id is still
   recorded then, so the rule can be measured later. An id that is not another of the
   user's cards is dropped, never refused. The response's `picked` gives the card's
   new due date; the memory strip drops its dot to the left too, quietly, so the ring and
   the caption stay on the card that was asked.

   The recorded pick also pairs the two cards as **mixed up** (`server/lib/mixups.js`,
   §8 Quiz). One pick either way round makes the pair; it leaves once the last two quiz
   answers on either of its cards since its latest pick are both right. Nothing is stored
   for it: `mixedWith` reads `attempts` (index `idx_attempts_picked` over the rows with a
   pick) in one query for all
   the user's pairs, so undoing the answer undoes the pair too. A query per pair was slow
   once a learner had hundreds. Both card lists, `GET
   /lessons/:id/cards` and `POST /cards/by-lessons`, give each card `mixed_with`, its
   partners as `[{id, n}]`, `n` counting the picks.

After the transaction it records `due_zero` if nothing is left due (§11), sends the
response, and then — with `setImmediate`, so the next card is not held up — may start
a background fit of the personal model (§6).

### The rating

`ratingFor(correct, grade, source)` in `server/fsrs.js` maps the app's answer onto
FSRS's four ratings:

| Answer | Rating |
|---|---|
| wrong (flashcard Learning, wrong quiz option, quiz "I don't know") | Again |
| flashcard Hard | Hard |
| flashcard Know It (no grade sent) | Good |
| flashcard Confident (`grade: "easy"`) | Easy |
| quiz correct (`grade: "medium"`) | Good |
| quiz correct, no grade (older clients) | Hard |

**A right quiz answer is rated Good.** Until 2026-11-27 every right quiz answer was
Hard unless the learner turned on "Quiz answers count as Know It", on the grounds that
choosing an option is recognition. The user removed that rule and the preference: it
penalised answers the learner knew. A Guessing switch to rate a lucky pick Hard was
built and removed the same day; with "I don't know" under the options too there were
two ways to say one thing, and the user kept "I don't know" (§8). So a lucky pick now
counts as Good. The server still rates a right quiz answer with no grade Hard, for a
client cached from before. How fast the answer came does not change the rating.

The grade is the client's; the server trusted a client-sent grade on flashcards
already, so this opens nothing new. The attempt keeps `source = "quiz"`, so the stats
can still tell the two apart.

### Needs Recall

`last_correct_source` records whether a card's latest correct answer was a flashcard
or a quiz. **Needs Recall** in Study Setup is the due cards whose latest correct answer
was a quiz — known only by recognition. A graded quiz answer is stored as `flashcard`,
since it is scheduled like one. Every right answer from the current client is graded, so
Needs Recall now holds only cards whose last right answer came before 2026-11-27. Choosing the filter switches the
mode to Flashcard but does not lock it.

### Leeches

A leech is a card forgotten 8 times since its text last changed (Anki's default,
`lib/leech.js`). The count is FSRS's own `fsrs_lapses` minus `card_states.leech_base`,
and the base moves up to the current count whenever the card's text changes — by the
learner's edit or by a KnowledgeApp update. A rewritten card therefore starts clean
without losing its schedule, and undo, which restores `fsrs_lapses`, keeps the count
right with nothing else to update. A second counter would have had to be kept in step
by every one of those paths.

On the answer that makes the eighth lapse, the study screen offers **Edit card**,
**Ask KnowledgeApp to rewrite** (term-def cards synced from KnowledgeApp only) or
**Keep studying**. The prompt is driven by the server's `became_leech`, not by the
client comparing counts, so it shows once, and an offline answer replayed later never
pops it up out of context. **Nothing is suspended.** Anki suspends leeches by default;
here the fix is a better card, not fewer reviews, and a suspended card is easy to
forget about.

**Likely cause.** Reviewing a leech again rarely helps; fixing why it fails does. The
dialog asks `GET /cards/:id/leech-cause` and names one cause, guessed from what is
already recorded with no model call (`leechCause` in `routes/cards.js`). They are tried in
the order the learner can act on them during a session:

1. **Mixed up** with another card (§8 Quiz, mixed-up pairs; the partner picked most
   often). **Tell them apart** sets the two side by side in the dialog.
2. **Builds on weak cards**: the `cards.needs` the "Learn these first" offer uses (§8
   Flashcards), only the weak ones. **Review N first** puts them, then this card, straight
   after in a flashcard session; from the card list's tag it starts a flashcard session of
   them. In a quiz there is no place for them, so the cause is only named.
3. **The answer is long**: a back over 40 words (`LEECH_LONG_WORDS`). Ask KnowledgeApp to
   rewrite reads **Ask KnowledgeApp to shorten it**.
4. **No clear cause found**: the wording is the likeliest suspect; Edit and rewrite stay
   as before.

The fix for causes 1 and 2 becomes the main button and Edit card steps back to an outline.
Neither ends the session open behind the dialog, which a new session would have (and with
it the session's resume). Until the cause arrives, or offline, the dialog reads as before.
A leech's rewrite request stores the cause it had then (`rewrite_requests.cause`,
`cause_detail`: the partner's term and definition, the weak cards' terms, or the word
count), so KnowledgeApp fixes that rather than guessing (§13).

### Moving a card

**Move to…** in a lesson's Select bar moves the selected cards to another lesson, in the
same class or another (`POST /api/cards/move {card_ids, lesson_id}`). Only `lesson_id` and
`sort_order` change: `card_states` and `attempts` are keyed by card, so the review history
and due date move with it. Recreating the card elsewhere, the only way before, started
its reviews over. The case that prompted it was an older card in the wrong book: a card on
Voulgaris sat in Thinking in Bets, which never mentions him, so it could never get a passage.

Three refusals, each counted in the reply and named in the toast:

- **A KnowledgeApp card is not moved** (`external_id` set). KnowledgeApp places it, and
  the next sync would put it back.
- **Only into a lesson of the same format.** The dialog lists only those lessons; the
  server checks again.
- Another user's cards and lessons read as not found.

Moving to another class drops the card's passage and its verdict, because it came from the
old class's book. KnowledgeApp keeps, per older card, the book it last searched, so a card
in a new class is searched in the new book on the next sync. Within a class the passage
stays. The button shows only with the server store; the offline store has no move.

KnowledgeApp's token can make the same move (`POST /api/integrations/knowledge/move-cards`),
so a misplaced card can be fixed from KnowledgeApp's side when the learner asks for it.
Both routes call `lib/moveCards.js`, so the token can move nothing the Select bar could
not: only that user's cards, never a KnowledgeApp card, only into a lesson of the same
format. The token could already add, convert and remove cards, so this widens what it
can do by one narrow verb, not to the learner's whole session.

### Flagging a card

Any term-def card synced from KnowledgeApp has a ⚑ in the ⋯ menu on the flashcard and quiz
screens and on each card in the lesson's list. A quiz question built from such a card can be
flagged too: the card is what gets fixed, not the generated options. It opens a sheet of checkboxes -- the fact is wrong, the front is
unclear, the back is too long or muddled, a typo or broken formula, something else -- with
an optional note (required for "something else"). Several can be ticked, since one bad card
often has more than one problem; they are stored comma-joined in `issue`, in the sheet's
order, and sent to KnowledgeApp as an `issues` list. Sending it is the leech request with a
reason -- the same `rewrite_requests` row, now with `issue` and `note` -- so it shares
the leech's queue, its "edit it yourself and the request is dropped" rule, and the way
the fix comes back, rather than opening a second channel to KnowledgeApp. The leech
prompt's own request sends no issues and is stored as `leech`; it never overwrites a flag
already waiting, while a second flag replaces the first's issue and note.

While a request is pending, the card sits out: Study now, Study Setup (every filter) and
every due count leave it out (`notHeldSql()` in `lib/mastery.js`, part of `inStudySql()`,
and `inStudy()` on the client's `rewrite_pending`). Reviewing text the learner has just said is wrong only drills
the mistake. Its schedule is untouched, so once KnowledgeApp answers it comes back exactly
as due as it was. The cost: a card KnowledgeApp leaves pending for days is not reviewed
for days. A session already running keeps a card flagged in it.

Once sent, the ⚑ is filled in. KnowledgeApp fixes only what was flagged, from the book
passage, and may leave the card as it was -- a "wrong" fact the book does not contradict,
say. Whatever it decides, it sends a one-sentence verdict (`outcome_note`): what was wrong
and what changed, or why the card stayed. A rewrite also carries the front and back before
and after. The sheet shows the verdict the next time the learner opens that card's ⚑,
with each changed side as the old wording struck through above the new, read from
`GET /api/cards/:id/rewrite-request` after the sheet opens so a slow answer never holds
it. A rewrite used to come back as a bare "rewrote this card", and seeing what had changed
meant remembering the old card. There is no push for it: a verdict the learner did not go
looking for would be noise. **Your feedback** in Preferences lists every request, newest
first (`GET /api/rewrite-requests`, the last 100): class, what was flagged, the card's
current front, the learner's note, and the answer or "Waiting". Every string in both comes
from a model or a book, so both are built with `textContent`. On both study screens the ⚑
(**Report this card**, shortened at the user's request from "Report a problem with this
card") is in the card menu, after Edit and above the divider before Delete; on the flashcard
screen it is locked with Edit during the retype drill.

A dialog body is a scrolling flex column, and flex children shrink before a container
scrolls: on a short phone screen the note box collapsed to a sliver with its placeholder
cut off, and so did the card editors' front and back boxes (measured at 360×500: the flag
note 18px of 42, the term-def front 28 of 42). Textareas and fieldsets directly in a
dialog body no longer shrink; `tests/leech.test.js` measures every dialog textarea at that
size.

---

## 6. Scheduling

### FSRS

The scheduler is FSRS through `ts-fsrs` (`server/fsrs.js`). Each card carries a
stability (days until recall falls to 90%) and a difficulty, and a card is scheduled
for the moment its predicted recall falls to the user's target. It replaced a fixed
ladder (10 min → 1 h → 4 h → 1 d → 3 d → 7 d → 21 d, then doubling) on 2026-08-06.
Existing progress was carried over by estimating each card's stability from its old
step, with a neutral difficulty of 5; due dates were left untouched so nobody's queue
reshuffled on the day.

The **maximum interval is 365 days**, against FSRS's default of 100 years, to match
the old ladder. Learning cards (FSRS states Learning and Relearning) step through
minutes; Review cards get intervals in days.

**Interval previews come from the server.** Each grade button shows what it would do
("Know It · 4h"). These are computed by `previewIntervals()` with the user's own
scheduler and attached to every card the API returns as `fsrs_preview_*`, rather than
recomputed in the browser. A client copy of FSRS would need a bundler and would drift
whenever the parameters or target changed. The preview is hidden on a card that is not
due, since grading it changes nothing (§5).

### How much to remember — three named choices

Preferences → Memory offers **Fewer reviews (85%)**, **Balanced (90%)** and **Remember
more (95%)**, stored as `preferences.targetRecall`. Each says what it buys (about 1
card in 7, 10 or 20 forgotten) and, once there are review cards, roughly what it costs
in reviews a day (`loadByTarget`, which leaves out lapses and so compares choices
rather than forecasting). The first version was a percentage slider plus a "train"
button that showed prediction errors; the user's verdict was that a learner cannot
weigh those numbers, so they were replaced with choices stated in reviews and
forgetting. A value saved by the old slider maps to the nearest choice.

### Adapt to my memory

FSRS has 21 parameters, fitted by default to a large public dataset. **Adapt to my
memory** (on by default) fits them to the user's own answers with the official
optimizer (`@open-spaced-repetition/binding`, the Rust `fsrs-rs`) (`lib/memory.js`):

- The first fit is at **400 answers**; below that a fit is mostly noise. The next fit
  comes after 1,000 more answers, or as many as the last fit used if that is fewer
  (400, 800, 1,600, 2,600…), because a small fit gains most from new data.
- Each card's history is rebuilt from `attempts` (rated with `ratingFor`, days in
  the user's local time). The fit trains on the earlier 80% and is compared with the
  defaults on the latest 20%, which neither saw; only each day's first cross-day answer
  counts there, since same-day reviews are not what the target controls (and the
  binding's `evaluate()` rejects them).
- **The fit is used only if it predicts better than the defaults.** Otherwise the
  defaults stay. Every outcome is written to `users.fsrs_last_fit`, so a fit that was
  no better is not retried on every answer. One status line under the switch says
  what happened.
- It runs in a **child process** (`lib/trainWorker.js`). On a history whose reviews all
  fell on one day the native optimizer panicked, and a native panic aborts the process
  it is in — in the server, every user's outage.

Measured: 3,200 training items fit in about 0.5 s, a real 596-answer history in 0.6 s.
On that history the fit was 27.5% error against the default's 27.8%, too close to be
worth applying — which is why the comparison decides, not the existence of a fit.

**What a new model does not do:** it applies to each card from its next answer.
Stability already stored is not recomputed. Replaying a history would have to
reproduce which answers were early (and so did not reschedule) and where the
balancer had moved each due date; a wrong replay would be worse than one review cycle
on old values. Turning the switch off ignores the stored model without deleting it.

`userScheduler(db, userId)` is the one place a scheduler is built, cached per
parameter set and target. Every due date, every preview and the recall KnowledgeApp
reads (`retrievability`) come from it.

### Load balancing and easy days

FSRS gives every card an exact interval, so cards learned together come due together,
and one big study day becomes a spike of reviews a week later. ts-fsrs's own fuzz was
off. `lib/workload.js` lets a review interval of **2.5 days or more** land anywhere in
**Anki's fuzz range** around it — about ±15% for short intervals, narrowing to ±5% past
20 days, so a 10-day interval can land on day 8 to 12 — and picks the day in that
range with the fewest reviews already due. Recall a few percent off the target date is
within a point or two of the target, so the schedule keeps its quality while the load
evens out.

- The pick is **deterministic** (fewest due, ties to the exact interval) rather than
  Anki's weighted random choice, so a test can say where a card lands. Each answer
  counts the cards already placed, so a batch learned together still spreads.
- **Easy days** are weekdays marked Light or Minimum. A Light day's reviews count
  double and a Minimum day's twenty times, so the balancer picks one only when every
  other day in range is fuller. A card never leaves its range, so a light day gets
  fewer reviews, not none.
- Learning steps and intervals under 2.5 days are never moved: they are minutes or
  hours, and moving one by a day would undo what the step is for.
- **Days here are local**, from the timezone offset each answer carries. Everywhere
  else days are UTC; a light Saturday that started at 07:00 in Vietnam would not be
  Saturday.

The cost is one indexed query over the user's due dates per review answer. The
interval shown on a grade button is the unbalanced one, so a card can land a day or
two either side of it.

---

## 7. Undo

After any flashcard grade a pill reads "Marked Confident · Undo" for 6 seconds
(`Ctrl/⌘+Z` too). Undo **deletes the attempt and writes back the schedule from the
snapshot** taken when the answer was recorded (`attempts.prev_state`,
`DELETE /api/attempts/:id`, `lib/undo.js`).

- **A snapshot, because FSRS cannot run backwards.** Stability and difficulty after an
  answer do not determine the values before it. The cost is a short JSON string on
  every attempt row, kept forever though only ten minutes of it can be used.
- **Deleted, not marked.** A misclick is not a study event. Marking it undone would
  have made every stat query — streak, goal, accuracy, study time, the rollup — learn
  to skip it. A trigger keeps `attempt_daily` right on the delete (§10).
- **Only the card's latest answer, and only for 10 minutes.** Restoring an older
  snapshot would silently discard the answers after it. "Latest" is by `rowid`, not
  `created_at`, so two answers in the same second are still ordered. The server window
  is longer than the pill so an undo waiting in the offline queue still lands.
- **Flashcards only.** A quiz answer is checked by the app, so there is no misjudged
  grade to take back, and an undo there would be a way to retry a wrong answer.

A snapshot of `{"notDue":true}` says the answer changed nothing, so nothing is
restored; `{"row":null}` says it was the card's first answer. A NULL `prev_state` is
an answer from before the column existed and cannot be undone.

Undoing an answer that also marked a picked card forgotten (§5, step 8) writes that
card back from `picked_prev_state` too, unless the picked card has been answered, or
picked again, since: its own later answer stands.

---

## 8. Studying, on the client

A session is built in the browser from cards the API returns, and every answer is
posted as it is made. Nothing about a session is stored on the server except the
answers — so leaving mid-session loses nothing that matters, and the session's shape
(order, position) lives only in memory, or in `localStorage` for Resume.

### Study Setup

Four choices, saveable as named presets (server-stored, reorderable, keys 1–9):

- **Count**: 10, 25, 50 or all.
- **Filter**: All, Due Only, Needs Recall, Learning, Updated (changed by KnowledgeApp),
  Leeches, and Mixed up, which shows only when the chosen lessons hold both cards of a
  mixed-up pair (§5, step 8), with the pair count on it. Picking it switches Mode to Quiz,
  where its drill runs (§8 Quiz). The footer reads "Study N of M matching cards" and Start is disabled at 0.
  When Due Only finds nothing only because of the daily review cap, Setup says so
  instead of "No cards match": the Home badge is deliberately uncapped, so an empty
  result next to "20 due" looked like a bug (§9).
- **Mode**: Flashcards, Flashcard & Write, Quiz.
- **Order**: In Order, Shuffle, Interleaved (multi-lesson only), Cram.

A preset chip is one button: a tap anywhere on it applies the preset, and it stays marked
until a pill changes what it set. Only its 78x20 name used to apply it, with a 22px
delete 4px away, so a slightly wide tap asked to delete it; deleting now lives only in
Manage presets.

Until a preset exists there is no Presets section: an empty row, a gear with nothing to
manage and the save button had taken 106px above Card Count on a phone. "+ Save these
settings as a preset" comes after Card Order, since it saves the choices above it; the
chips stay on top, where applying one is a tap or a digit.

**Shuffle** is weighted: a card's difficulty level, from its answer history, puts it in
the pool three times (hard), twice (medium) or once, before de-duplication, which front-
loads the hard ones. **Interleaved** groups cards by lesson, weighted-shuffles each
group, then takes one from each group in turn (`roundRobinMerge`). A plain shuffle only
interleaves on average; round-robin guarantees alternation while every group has cards,
which is the point of interleaved practice.

There is no study direction setting: a card is always studied front to back.

**On a wide screen (1024px and up)** Setup spans the window like a settings page: each
section is a row with its name in a 180px column and its choices beside it, so it reads top
to bottom in the phone's order, and Start Studying sits at the right of the footer with the
match count beside it. It was a 480px column with a 480px button. Two columns of sections
was the other layout previewed; the eye had to jump between them.

### Flashcards

- **Skim the chapter first** (`showSkim`, 2026-12-09). A flashcard session (not cram) with
  three or more new term cards opens on a contents page of them: a numbered heading per
  lesson (its topic, from "chapter — topic"), each term with the first twelve words of its
  definition, at most forty listed. Start and Skip both begin the session; seeing the
  chapter's shape first makes the cards land as parts of one thing. "Don't skim first in
  this class" turns it off for the class of the first new card, kept on this device
  (`localStorage["fc-skim-off"]`). New means never answered: no `last_studied_at` and no
  `fsrs_last_review_at`, which moves on the client at a grade, so Retry missed does not
  skim again.
- **Lines on the back.** A line break in a card's back is shown, so numbered reasoning steps
  stay one under another.
- **Backwards cards.** A term-def card can be shown the other way: "Which term?" over its
  definition, with the term's words blanked as in a backwards quiz question (§8 Quiz,
  `quizMaskTerm`). The back shows the term, then the full definition below a rule. The
  card's ⋯ menu picks Term → definition, Definition → term or Mix both, stored per device in
  `localStorage["fc-card-direction"]`, apart from the quiz's: the user wanted the quiz mixed
  by default but cards left forward unless asked. Each card's way is drawn once per session
  (`state.fcReverse`), and a change applies from the next card. Backwards, the answer that
  Flashcard & Write checks, hints and reads aloud is the bare headword, without a
  vocabulary term's /IPA/, which cannot be typed back. The grade schedules the same card.
- **Show answer first.** Until the card is flipped, the grade row is one Show answer
  button (`Space`), as in Anki. Grading a card sight-unseen contradicted the app's own
  advice to recall first, and four faded buttons read as broken. It is filled, between two
  arrow buttons for the previous and next card on one row (`←`/`→` still work). Pale, under
  outlined Prev and Next buttons, it read as the weakest button on the screen (3.6:1) though
  it is the only thing to do there. After the flip the arrows lose their edge and sit above
  the grades. The arrows carry their names ("Previous card (←)", "Next card (→)", "Finish"
  on the last card) as tooltip and aria-label. Four layouts were previewed at phone size;
  the user picked this one over keeping the dots on one row or replacing them with a count.
- **On a phone the card takes the free height**, and the buttons are one grid that is the
  same height on both faces: arrows on the top row and the grades 2×2 under them, all 52px
  tall. Before the flip the grades are kept but invisible, holding that height, and the
  arrows and Show answer take the bottom row. With the rows sized by what was showing, the
  card shrank 108px in the middle of its flip. The cost is about 110px of empty space
  between the card and Show answer on the front.
- **Four grades**: Learning (Again), Hard, Know It (Good), Confident (Easy), keys 1–4,
  swipe right for Know It and left for Learning.
- **There is no row of dots.** Until 2026-11-22 a row under the card had a dot per card
  (green for Know It, red for Learning, a click jumped to that card), 40 of them around the
  current card. On a phone it wrapped to two rows, and the header's progress bar already
  shows where you are. Jumping to a card by its dot went with it; Prev and Next remain.
- **Flashcard & Write** adds a text box on the front. What is typed is never checked;
  it is echoed on the back for comparison. Two things make it more than a text box:
  - **Hints** uncover the answer one word at a time. Using one caps the grade at
    Hard — an answer recalled with words showing was not recalled unaided, and Know It
    or Confident would push the next review further out than the memory supports. The
    cap is enforced in `markCard()` as well as on the buttons, because the keys and the
    swipe do not go through a disabled button.
  - **Forced retype**: grading Learning or Hard requires typing the answer once on the
    back before moving on, tolerating one typo (edit distance 1). An answer containing
    LaTeX gets an "I recalled it" button instead, since its stored text is `$…$`
    source the learner never sees.
  - **Typing on a phone.** Curly quotes, dashes and "…" are folded to plain characters
    before the comparison (`normalizeAnswerText`), because iOS Smart Punctuation types
    `don’t` and a correct retype failed against the card's `don't`. Both boxes switch off
    autocorrect, autocapitalize and spellcheck: autocorrect "fixed" a term into a
    different word. Enter pressed while an IME is still composing (Telex or VNI,
    `isComposing` or keyCode 229) confirms the syllable and does not answer. Before, it
    sent half a Vietnamese word.
- **From the book.** On a KnowledgeApp card the back shows the book passage the card came
  from, open as soon as the answer shows. The passage is stored on the card
  (`cards.source`), so there is no model call. It used to wait behind "Why is this the
  answer?" and a box asking for the learner's own reason first, on the grounds that
  explaining before checking makes a miss stick. The learner found the extra step got in
  the way and asked to see the proof at once (2026-10-30), so the button, the reason box
  and `state.sessionMissed` (which opened the passage early after a miss) are gone.
  A card made before KnowledgeApp has no unit, so KnowledgeApp searches the book with
  the card's own words and sends the passage by `card_id`. The server sets it only on a
  card with no `external_id`: a linked card's passage belongs to its unit, and the next
  sync would overwrite anything else. KnowledgeApp sends one only when it is close in
  meaning to the card (cosine 0.75), so about one older card in five gets a passage;
  a wrong passage would mislead more than none.
  The term's words are marked in the passage with a filled highlight, and since 2026-11-08
  the answer's words with a lighter one (bold, underlined; `sourceDefPattern()`), so the
  learner sees where the book says what the card says, not only where it names the term.
  An answer word is cut to a stem (4+ letters, trailing -ing/-ed/-es/-e/-s dropped) and
  matches the start of a word, so "estimate" also marks "estimator". Everyday words
  (`SOURCE_DEF_STOP`), the term's own words and LaTeX are skipped; where a term and an
  answer match overlap, the term's mark wins. The cost is some noise: a common content
  word in the answer is marked wherever it appears in the passage.
  In the quiz the passage sits folded under the answer, so **B** opens and closes it
  (`toggleQuizSource()`), in a quiz otherwise answered from the keyboard. It does nothing
  before an answer, when there is no passage to show, and nothing while a text box has
  focus, so typing a "b" into the "What should it show?" note is not taken as the shortcut.
  On both study screens **E**, **F** and **D** press the card's Edit, ⚑ and Delete buttons
  (`cardToolKey()`), which were otherwise the only mouse-only steps left in a session. A key
  answers only when its button is visible, so F does nothing on a card KnowledgeApp did not
  make. D still opens the delete confirmation, but with Delete focused, so D then Enter
  deletes. The confirmation otherwise focuses Cancel, so that a stray Enter keeps the card.
  Pressing D is the deliberate step, so here Enter only confirms it, and Esc still cancels.
  Under each passage: **Did this passage help? Yes / Doesn't match.** Doesn't match takes
  the passage off the card at once (`cards.source_rejected` keeps it for Undo), and the
  next KnowledgeApp sync sends the next-best passage or none. KnowledgeApp chooses
  passages by word overlap, which is sometimes wrong in ways only a reader sees -- ESL's
  Bootstrap card showed a mangled formula -- so the learner is the last check. `/sources`
  never writes a rejected passage back, and a new passage clears the old verdict. Yes is
  stored too (`source_verdict = 'good'`): it stops the question for that passage, and
  gives KnowledgeApp real evidence for its thresholds.
  After Doesn't match, one optional line asks **What should it show?** (`cards.source_note`,
  at most 300 characters, Enter or Send). A rejection only tells KnowledgeApp where not to
  look, and its next-best sentence is often the same idea restated a page later, which the
  learner turns down again. KnowledgeApp reads the note with the verdict and weights its
  words in the next search. The note is typed after the passage is already gone, so a
  second `bad` on a card already judged bad stores the note instead of being refused for
  having no passage. Undo, Yes and a newly sent passage clear it.
  **The card's sentence** (`sourceBestSentence`, 2026-12-09): the sentence of the passage
  with the most of the card's words (term or answer stems, at least two) is drawn at full
  strength with a highlighter stroke across its lower half, so the eye lands where the card
  came from and the rest reads as context. A one-sentence passage is not marked, since all
  of it is that sentence. No section or page is shown: KnowledgeApp deliberately sends no
  heading (`sources.py`: its chunk headings are often wrong for a book's later chapters,
  and a wrong label misleads more than none), and it keeps no page numbers.
  **Read more** opens the book's text either side of the passage, about 120 words each
  in whole sentences (`source_before`, `source_after`). A passage is often the definition
  alone, and the explanation is the next paragraph: ESL's Bootstrap passage stops one
  sentence before the book says how bootstrap samples are drawn. It opens in place,
  quieter than the passage, so there is nothing to close. The card's term words are
  marked with a tint of the palette's accent (`color-mix` of `--primary`), which follows
  every theme. The cost is storage: about 240 more words per card, roughly 45 MB over
  30,000 cards.
  **Another book explains it too.** When KnowledgeApp links the card to the same concept
  in other books, their passages arrive with it (`source_related`, JSON `[{book, text}]`,
  at most three) and show as buttons above the passage: "This book", then each book's
  name. Choosing one swaps the passage in place, with the card's words marked; Read more
  and "Did this passage help?" are about this card's own passage, so they go while
  another book's shows. A second book helps because it says the same thing differently.
  Few cards have one (about 170 of 30,000): KnowledgeApp links books only when it is sure
  the concept is the same.
  **Learn these first.** A card forgotten again and again often rests on another card the
  learner is also unsure of: its definition names it. KnowledgeApp sends those links
  (`cards.needs`, JSON external ids, in the order the definition names them, at most five).
  From the third time a card is forgotten (two lapses since its last edit, then this miss),
  `GET /cards/:id/needs` returns those cards from the same class with a `weak` flag: never
  scheduled, still learning or relearning, or due now. If any weak one has not been seen
  this session, the flashcard holds before advancing and asks: review them first, then
  this card again? Yes puts them straight after, then the card, and a prerequisite already
  later in the session moves up instead of showing twice. Skip moves on. A failed lookup,
  or one answered after an undo or a move to another card, never holds the session.
  Flashcards only, and only on the server, where the links and the weak test live. The
  cost is a pause on those cards, and a session a few cards longer when the learner says yes.
  **Related cards.** The same links, both ways, under one folded button on the back of a
  KnowledgeApp flashcard: "Related cards · N", like Read more. `GET /cards/:id/related`
  returns the cards this card's definition names (`builds on`, in `cards.needs` order) and the
  cards in its class that name it (`used in`, the first five in study order, with the total:
  one card is named by up to 139). The second list is found by searching each card's `needs`
  for the quoted id, so `s:1` does not match `s:12`. A row opens its definition in place, as
  text. "Still learning" marks a card studied and now learning, relearning or due; one never
  studied is not marked, or a new class would mark every row. It is folded because the links
  are word matches: one lesson's three "Early Stopping — …" cards were each linked to all four
  cards that say "early stopping", so a wrong link should cost a line behind a tap, not a line
  on every card. Looked up as the card is shown; a reply for a card already left is dropped.
  Flashcards only, not gap-fill passages or the quiz.
  **Card neighbours** (`relatedChips`, 2026-12-09) sit above that button, always shown: one
  wrapping line of chips, "Builds on" with up to three of the cards it builds on, each
  coloured by memory state (`state` on each `builds_on` row: dashed for never studied, amber
  for still learning or due, green for remembered), then "Also in" with the other books
  that explain the same concept (`cards.source_related`). A builds-on chip opens the list
  and its row. This undoes part of the folding above for the builds-on links: the user
  picked visible neighbours from the redesign previews, accepting that a wrong word-match
  link now costs a chip on the back. The used-in list stays folded.
  **The quiz still opens it only after a miss.** A wrong quiz answer opens the passage (a
  wrong answer waits for Next anyway); a right one keeps it folded, because a right answer
  moves on by itself and an open panel would stop it. Plain Flashcard mode adds no step
  after a Learning grade -- a pause on every lapse was previewed and not chosen, because it
  costs a tap on the cards you are already struggling with.

### Quiz

`buildQuizOptions(card)` decides the choices:

| Format | Options |
|---|---|
| `mcq` | the card's own `correct` + `distractors` |
| `true-false` | True, False |
| `term-def`, `image-def` | the definition + up to 3 other definitions of the same format and the same book (below), the likeliest to be mistaken first (below) |
| `term-def` asked backwards | the term + up to 3 other term-def cards' terms, chosen the same way |
| `cloze` | what fills the other cloze cards' gaps |
| `gapfill` | one gap asked, the others filled in; wrong words from the passage's own distractors first, then its other gaps, never another passage's |

With too few other definitions a question shows fewer choices rather than padding with
"—", which gave the answer away. A retry of missed cards keeps the whole session as the
distractor pool, or two missed cards would make a two-option question.

**Wrong answers come from the asked card's own book** (its class; `quizBookPool`), from the
session, the quiz pool and the open lesson. A Study now session mixes books, and a
mathematics definition beside a question on meditation is ruled out by its subject alone.
Since that session holds only the due cards, a Study now quiz also loads every card of
their lessons as its pool (`state.studyNowPool`).

**The wrong answers are the ones likeliest to be mistaken.** `quizDistractors` scores each
candidate: 0.3 for the asked card's own lesson, plus 0.7 times how close its length is to
the answer's (shorter over longer), plus a random part up to 0.35, and takes the top three.
Drawn at random, a two-word option beside three sentences could be ruled out without
knowing the term. The random part keeps the same three from coming back every time; it is
too small to let a one-word option in when sentence-length ones exist. Cloze answers are
scored the same way.

**A wrong option must be wrong.** Two kinds of card never become one. The first is a card
about the same idea: its term starts the same before " — ", as in "Early Stopping —
definition" and "Early Stopping — mechanism" (`quizSameConcept`). The second is an answer
that shares at least 60% of its words with the right one (`quizTooClose`, Dice over words of
three letters or more). The rule covers `quizMixRival` too, which passes over such a partner
for the next one. The user met a question where "halts training when overfitting begins,
retaining the parameters…" stood as wrong beside "halts training whenever overfitting
begins…" as right. Both were true of early stopping, so the question had no wrong answer to
rule out. The Mixed up drill is untouched: telling those two apart is the point there.

**A saved word's example stays hidden in a quiz.** A Vocabulary card's definition ends with
"Example: …", and the sentence uses the word, so as an option or a backwards question it
gave the answer away. `quizHideExample` cuts it from the options, the blanked question and
what the speaker reads. Once answered it comes back: in small italics under each option
(`renderQuizOptionText`), or in the filled-in backwards question, and going back to the card
shows it again. Flashcards always show it.

**MCQ options are only as good as the card.** The app never invents an MCQ distractor;
if a card's own `distractors` contains a correct statement, the quiz will show two right
answers. Such a card has to be edited.

**A wrong pick names its card.** For term-def and image-def, `quizPickedCardId` finds the
card whose definition the learner chose (same format, not the asked card, first in the
session, pool, lesson order) and sends it with the answer, which marks that card
forgotten as well (§5, step 8). An MCQ's wrong options are not cards, so they name none.
A line under the options says so: "You picked the definition of *patience*." The second
sentence, "That card is back in today's reviews too.", is added only when the response's
`picked` says the card was marked, so it is not claimed for a cram answer, an unseen card,
or an answer still waiting offline. Image cards have no term to name and get no line.
The line is kept on the result, so Prev back to the question shows it again.

**Mixed-up pairs.** On a term-def card the line also sets the two cards side by side, the
asked one first, headed "Mixed up N times" (from the card's `mixed_with`, plus this pick)
or "Tell them apart" the first time. When the two share much of their wording (at least
40% of the shorter definition's words of four letters or more, `QUIZ_COMPARE_OVERLAP`),
every shared word is dimmed, short ones included, so the words that tell them apart stand
out. Two unlike definitions are shown plain: marking the words only one had, the first
version, marked nearly every word, and its tint was hard to see in dark mode. It is a plain
word comparison, no model, so "learn" and "learns" count as different; a definition with
LaTeX is shown as is, since splitting it into words breaks the formula (`quizComparePanel`).
Since 2026-12-09 the pair after a wrong pick is two labelled cards on one tinted panel:
**The answer** (the asked card, green edge) and **You picked** (red edge), so it is plain
which is which without reading the terms. The leech dialog shows the same pair unlabelled,
since nothing was picked there (`quizComparePanel(cmp, asked)`).
Each of the two cards has its own ⋯ menu (Edit card, Report this card, Delete card), because
the card menu above the question reaches only the asked card, and a near-duplicate is
usually the other one (`quizCompareMenu`; its items are copies of that menu's). Deleting the
other card strikes its column through and drops it from the session and the pools wrong
options are drawn from (`quizForgetCard`), and the question stays; deleting the asked card
moves on as the card menu does. Like any deletion it reaches KnowledgeApp on its next Fetch
progress. The leech dialog's comparison has no menu.
A scenario (an `mcq` card from KnowledgeApp's `ka scenarios`) answered wrong gets the same
panel: its options are concept names, so the two to compare are the concept it asks about
(`cards.sibling_of`, or the card the right answer names) and the one the picked option
names, both in the same class. Their cards are rarely in the session, since Study now keeps a
scenario and its concept on different days, so the quiz asks the server for them after the
answer (`GET /api/cards/:id/scenario-pair?picked=`, `quizScenarioPair`) and shows the panel
only if the learner is still on that answer. A name is matched on the front without its
facet ("Dropout — why it works" -> "Dropout", as `scenarios.py` writes options), the plain
card before its facets. A scenario pick is not counted as a mix-up: the heading says "Tell
them apart", and neither concept card is marked forgotten. Study Setup's Mixed up filter starts a quiz of the
paired cards in which each card offers only two options, its own answer and its partner's
(the session's partner with the most picks, `quizMixPartner`), under the subtitle "Tell
them apart · mixed up N times". The quiz direction still applies: backwards, the options
are the two terms. A card whose partner is not in the session, or would show the same
text, asks as usual. The drill is set only by that filter (`state.pendingMixedUp`, read by
`launchStudy`).

**Every other quiz offers the partner too.** Study now and any quiz outside the drill keep four
options, and one of them is always the definition (backwards, the term) of the card this one
was mixed up with most (`quizMixRival`). The question says nothing about it: a subtitle would
tell the learner one option is a trap, and only the drill, which is about the pair, keeps one.
Once answered, that option gets a small amber tag naming its card, "Mixed up before · Adam: bias
correction" (backwards, where the option is the term, just "Mixed up before"); in the grid it
takes the number's place (`markQuizRival`, agreed 2026-12-04 from a preview of two designs). A wrong pick rates both cards
Again (§5, step 8), so a pair comes back soon anyway; what was missing was that it came back
with random options, and the two right answers that end a pair could come from easy options
without the learner telling the two apart. Four options and not the drill's two, which a guess
gets right half the time (agreed 2026-12-04). Study now's cards carry `mixed_with` with each
partner's `lesson_id`, and the client loads those lessons into the pool too, because a partner
often sits in a lesson outside the session; `quizBookPool` keeps a partner even then, so a pick
of its definition is still recorded as that card (`quizPickedCardId`).

**Answer keys.** `1`–`5` pick an option, and `Q` `W` `A` `S` pick 1–4 for a hand that
stays on the left of the keyboard: in the 2×2 tiles they sit where the options do. With
⌘, Ctrl or Alt held they are not answers, so ⌘W and ⌘Q still close the tab.

**"I don't know" (key 0).** A dashed row under the options, in every quiz format. With
four options a guess is right one time in four and counts as remembered; this lets the
learner say they do not know instead. It is sent as a wrong answer (Again on the asked
card), but no option was chosen, so none turns red, no `pickedCardId` is sent and no
other card is marked forgotten. The right option is shown, the sheet reads "Here's the
answer", the streak resets, and it waits for Next like a wrong answer. It makes no error
sound or buzz: saying so is not a mistake. The row is not shown on a replay of an answered
question. The result keeps `dontKnow`; the server is not told the difference.

**Backwards questions.** A term-def card can be asked the other way: "Which term?" over its
definition, with terms as the options. Recalling a term from its meaning is a harder
retrieval than recognising the meaning, and practising both makes the card stick. The quiz
settings menu chooses Term → definition, Definition → term, or Mix both, the default, which
asks about half each way (`localStorage["fc-quiz-direction"]`, per device). Each card's way
is drawn once per session (`state.quizReverse`), so Prev/Next replays the same question;
a new choice applies from the next question, never the one on screen, whose answer would
otherwise be checked against a question it was not asked. The answer schedules the same
card as a forward one.

The definition often names its term ("Patience defines…"), which would give the answer to
anyone matching words, so the term's words are blanked to `____` outside LaTeX, using the
same word match that marks the term in the book passage (`sourceTermPattern`). Once the
question is answered, right, wrong or "I don't know", and on a replay, the blanks are filled
back in: the book's sentence shows whole with the term's words marked in green
(`renderQuizReverseDef`, marking with the book passage's `markSourceWords`), so the learner
reads what the blanks hid. A wrong pick
is the card whose term was chosen, and its line names it: "You picked *Retraining*." What
that term means is in the compare panel under it (Mixed-up pairs, above); the line used to
repeat it, which said the same definition twice. The speaker reads the blanked definition. Other formats,
image cards included, are always asked forward.

**Bars pinned to the bottom sit on the visible bottom edge**, wherever the page is scrolled:
the quiz answer sheet, the flashcard Prev/Next/grade row and the session-end buttons. In
the Home Screen app on iOS 26 they floated about 120px up with the page showing under them.
iOS can lay the page out in a viewport shorter than the screen: visualViewport.offsetTop
stays above 0 after the keyboard closes, and the layout viewport can come back short after
the app resumes; fixed and sticky elements are placed against that short viewport.
`syncVvShift()` sets `--vv-shift` to the visible bottom minus the layout bottom, and those
bars' `translate` moves them down by it. In the full-screen Home Screen app
(black-translucent, `viewport-fit=cover`) the layout viewport should be the whole screen, so
a portrait `innerHeight` below `screen.height` counts as the gap too; in Safari it does not,
since a toolbar legitimately takes that height. It is recomputed on viewport resize and
scroll, on resume (`pageshow`, `visibilitychange`) and when the sheet opens, and is 0
wherever the sizes agree. It was fixed blind: no desktop browser reproduces the short
viewport, so the tests check the arithmetic, not the phone. Every screen also has a band of
the page colour behind the status bar (`.screen.active::before`, as Home already had): with
the translucent status bar, a study card's text scrolled up under the clock.

**The question card says what each answer would do to the schedule**, before it is
answered: a small line at its bottom edge, "✗ 10 min ✓ 15d" (`#quiz-outcomes`; screen
readers hear "If right: back in 15d"). Wrong comes first, as the flip card's grade buttons
run from Again to Easy; the user asked for that order. The check and cross are the app's
SVG icons: the ✓ ✗ characters fell back to a symbol font that matched nothing around them. The flip card shows each grade's interval on its
button; a quiz showed nothing, so the learner could not see a right answer's reward or a
wrong one's cost. It first went on the answer sheet ("Next review in 15d · was 12d"), but a
right answer moves on after 1.2 s, too fast to read it, so it moved up to where it can be
read while thinking. The user chose this place from three previews (two chips under the
question, this line, the top bar): it adds no row, so the options stay where they were; the
cost is small type. They also dropped "was 12d", the interval the card had been given, as
noise. After answering, the outcome that happened is bold and the other struck through.
Times come from the card's previews (a right quiz answer is rated Good; a wrong one Again;
`quizOutcomeTimes`), and the outcome that
happened is replaced by the server's due date when the answer is saved, since load
balancing may move a review by a day. A card not due yet keeps its schedule whatever the
answer, so it shows no line and the not-due hint explains. A replayed card (Back) shows
the times from before its answer, with that answer marked.

A correct answer moves on by itself after 1.2 s (`QUIZ_ADVANCE_MS`); a wrong one waits for
Next, so the right option can be studied for as long as it takes. A correct answer used to
wait too whenever there was an explanation or a book passage, and since nearly every synced
card carries a passage, the user pressed Next after almost every question. Reading after a
right answer is opt-in instead: opening the explanation or the passage, or selecting a word
to save, stops the timer (`pauseQuizAdvance`) and shows Next. Briefly every answer moved on,
a wrong one after 2.5 s; the user wanted the wrong answer to wait. After a wrong answer the right
option is scrolled above the sheet (`revealRightQuizOption`): on a phone the sheet
covered the lower options, so the one thing worth seeing was under it. Each new question
starts at the top of the page, since a page left scrolled put a different option under
the finger that had pressed Next. On a phone (`scrollQuizToEnd`, under 768px) it then
scrolls down just far enough for the last option to clear the bottom of the screen, and
after any answer, right or wrong, far enough for the options and the Explanation to clear
the sheet. The user asked for this: on a phone the header and toolbar pushed the last
options off the screen, and every question started with a swipe. It stops at the last
thing on the card rather than the page's end, because the end is the empty padding left
for the sheet, and scrolling there pushed the question off the top. A bottom sheet answers each choice (praise, combos
at 3, 5, 10 and every ten after, a calm line on a miss) and holds Next in the same place
every time. It appears only in Quiz, where the app decides right from wrong: praising a
flashcard self-grade would be praising the learner for their own button press.

**The quiz has no toolbar row.** Its seven icons (answer layout, mic, music, the volume
caret, Edit, ⚑, Delete) took a row on a phone between the memory strip and the question, for
buttons used a few times a session. The user picked, from four previewed layouts, the one
that removes the row: the session settings (answer layout, hands-free, music and its volume)
are in a menu behind the sliders button in the header, beside the score, and the card actions
(Edit, ⚑, then Delete below a divider) in a ⋯ menu on the question card's top-left corner,
opposite the speaker. The settings menu stays open while it is changed, so the volume can
follow the music switch; a card action closes its menu as it runs. Each row's text is the
action it takes ("Show answers in a list", "Turn on music (M)"), as the icons' labels were.
The cost is a second tap for Edit and ⚑; the keys `E`, `F`, `D`, `V` and `M` still act at
once. The flashcard screen lost its row of Edit, ⚑ and Delete the same way: they and Shuffle
are in one ⋯ menu that replaced the Shuffle button in its header. The card's two top corners
were taken (speaker and translate on the left, the difficulty badge on the right), so the
user picked, from three previewed placements, the header over a ⋯ beside the speaker. `S`
still shuffles at once. A new card or question closes a menu left open by a key answer.
`tests/quiz-menus.test.js`

**Answers can be spoken, hands-free.** The mic row in the quiz's settings menu (or `V`) turns
listening on for this quiz only. Every quiz starts with the mic off and leaving the quiz
turns it off (`quizVoice.on`, not stored). It was first a per-device setting that started
listening on its own at every quiz; the user wanted it off until asked for each time. A
start from a tap is also the one iOS reliably allows. A status line under the question says what it is
doing: "Listening · say 1–4 or A–D", "Heard "bê" → 2", "Didn't catch "banana"". It uses
the browser's Web Speech API in the app's language (`vi-VN` or `en-US`), and only its best
guess: with alternatives on, a said "dừng" came back with "đúng" second and answered True.
`voiceCommand()` reads that guess after dropping filler words (answer, option, số, câu,
chọn, đáp án…):

| Said | Does |
|---|---|
| `1`–`5`, one…five, một…năm (also "to", "for", "won", as Chrome writes a lone number) | that option |
| A–E, bee/bê, see/xê, dee/đê | that option (not on a true/false card) |
| đúng / sai, true / false | True / False on a true/false card |
| next, tiếp, tiếp theo | Next, once the card is answered |
| stop, dừng lại (and a bare dừng, except on a true/false card) | turns listening off |

It acts on the recogniser's interim guess once that has stayed the same for 0.25 s
(`QUIZ_VOICE_STABLE_MS`), or on the final result if that comes first. The final result
only arrives after the recogniser has heard 1–2 s of silence, which after a one-word
answer felt slow; the user said so. Each utterance (session and result index) is acted on
once, so the final "tiếp theo" after an interim "tiếp" does not press Next again on the
following card.

Anything else, or a number past the options shown, answers nothing and says what was
heard: a guess would grade the card. A bare "dừng" on a true/false card is ignored
because one misheard vowel makes it "đúng". Nothing is answered while a modal is open,
while the app is reading a term aloud (a spoken term would answer itself), or in the
first 0.6 s of a card, when a word said for the last card can still arrive. A wrong
answer waits for "next" like it waits for a tap; the user chose that, so the right option
can be read. The app does not read the question aloud (the user turned that off in the
preview). After 2 minutes with nothing heard, listening pauses ("tap the mic to resume"),
so a quiz left open does not keep the microphone on. WebKit ends a recognition session
every few seconds, so `startQuizVoice` restarts it on `end`; a session that ends at once
three times without hearing anything pauses instead of looping. A refused microphone
shows "Microphone blocked". Listening stops when the quiz is left, the page is hidden or
the language changes (then restarts in the new one). The button is hidden where the
browser has no speech recognition or the page is not a secure context.

Caveats the code cannot fix: Chrome sends the audio to Google to recognise it, while
Safari on iOS and macOS recognises on the device; on iPhone the page's other sounds get
quieter while the mic is open, and a restart that is not from a tap can be refused, which
shows as the pause; Android Chrome plays a chime on each restart. `tests/quiz-voice.test.js`

**Music, if wanted, that keeps changing while the answers are right.** The music row in the
quiz's settings menu (or `M`) plays music written for the app and synthesized on the spot; no
audio file ships. The earlier version added parts at 3 and 6 in a row and then never changed
again, which grew dull. Now, after 3, 4 or 5 right answers in a row (`quizMusicDraw()`, drawn
evenly each time so the next change cannot be counted on), one of four elements changes:
drums, bass, melody or chord progression (`quizMusicOnAnswer()`). The first four changes bring
each off its plain kind in that order; after that a random element other than the one changed
last moves to another of its kinds, for as long as the run lasts. Each element is a list in
`QUIZ_MUSIC_KINDS` (index 0 the plain one, then five kinds of drums, bass and chords and ten
melodies; the melody's plain kind is silence),
and the rules pick from however many entries there are, so adding a kind is adding an entry.
The key (C major) and the kick on every beat never change. A change lands on the next bar, a
new progression on the next four-bar phrase, and a soft cymbal marks it.

Melodies are written as chord tones (0–3 of the bar's chord) and scale steps ("u"/"d" from the
note before), not fixed notes, so every progression fits every melody; a test plays each
melody over each progression and checks every note is in C major and between MIDI 55 and 76.
The user asked for lyrical lines, so five of the ten move stepwise like a sung one, and all
use a soft voice (sine and triangle, slow attack, late vibrato, an echo). After hearing the
first preview the user found it high: the melody and arpeggio sit an octave lower, around
250–600 Hz, the hi-hats are softer, and the whole mix is cut above 8 kHz (`QUIZ_MUSIC_TOP`).

Tempo is 128 BPM and never higher: the user tried a tempo that rose with the run and found
it pressing. A wrong answer glides it down to 120 over two bars, each right answer brings
2 BPM back, and it stops at 128. A wrong answer also muffles the mix (a lowpass that opens
from 700 Hz over 2.2 s) and returns the element changed last to its plain kind; each further
wrong answer undoes one more change. Every answer moves the song on whether the music is
playing or not, so music turned on mid-run joins it where the run is; `startQuiz()` starts
each quiz from the plain song. One master volume, under the music row in the same menu
(0–100, default 50, Reset); the user asked for nothing more.

Unlike the mic, the choice is remembered (`localStorage["fc-quiz-music"]`, default off, and
`fc-quiz-music-volume`): the user picked that. It plays only on the quiz screen with the
page visible (`quizMusicWanted()`), stops while the mic listens, since the recogniser would
hear it, and drops to 30% while a term is read aloud, back when the reading ends or after
8 s if the browser never says so. It has its own `AudioContext`, not the answer sounds'
`soundContext()`, because that one is closed and rebuilt when the app returns from the
background, which would cut the loop. Notes are scheduled 0.12 s ahead on a 25 ms timer, so
a busy main thread delays the timer, not the beat. The browser only starts audio after a
tap, so the music starts from the button or `M`, and a remembered "on" starts with the next
quiz, which a tap has opened. Escape closes an open menu before it leaves the quiz.
`tests/quiz-music.test.js`

### Memory strip

Above the card in flashcard and quiz sessions, a strip shows where each card answered in
this session will next come back: one dot per card, on a log scale from 1 day at the left
to 1 year at the right, with a line at one month. The newest dot is ringed, a dashed ring
and a trail show where the card was before, and the caption says "Back in 21d, was 3d".
The count on the right is how many cards are now past a month. The point is to make the
effect of a session visible: a good session moves the dots right, which the grade
buttons' intervals only hint at one card at a time.

The strip appears with the first answer. Empty, it was a box above the first card saying
cards will land there, which took about 60px from the card for no information.

- **One dot per card.** A card answered twice (a Learning card that comes back) keeps one
  dot, at its latest place; its "was" is where this session last put it.
- **Placed at once, then corrected.** The dot goes where the grade's `fsrs_preview_*` puts
  it, so it lands under the finger, and moves to the reply's `srs_due_at` when it comes,
  because the server moves reviews to a quieter day (§6) and the preview does not. A
  queued answer offline keeps the preview's place.
- **What moves nothing:** cram (a queue in front of the scheduler, not the scheduler),
  a card that is not due (the server leaves its schedule alone), and local mode (no
  previews to place a card by), where the strip is hidden. A not-due answer only changes
  the caption. If the client thought a card was due and the server says it was not, the
  dot is taken back; the caption says so only if no later answer has replaced it.
- **Quiz retries.** A quiz never changes the card's `srs_due_at` on the client, because a
  replayed answer (Prev) shows the intervals from before it. So the strip keeps the
  quiz's new due dates itself (`memStrip.dueAt`), and a retry later in the same quiz is
  known not to be due.
- **The card picked by mistake.** A wrong quiz answer also rates the picked card Again
  (§5, step 8), so it gets a red dot of its own once the server answers. Until 2026-12-07
  only the card asked moved, and two forgotten cards showed as one dot.
- **Undo** of a flashcard grade puts the strip back as it was, the caption too.
- **On a phone** the strip has no axis labels and a 26px plot, about 53px in all, so a
  four-option quiz question still fits a 375×667 screen without scrolling; the month line
  and the count share the primary colour, which is what names the line. Columns shrink
  their dots as they fill (6, 4, then 3px), so a long session fits; past about 27 cards in
  one column the rest are clipped.
- **On a wide screen** (768px and up) the strip spans the study column like the card, framed,
  and from 1024px it keeps to the column's Width choice (Narrow, Medium or Wide; section 16),
  16px under the header and above the toolbar. It was briefly capped to the card's 600px
  column; the learner prefers desktop screens that use the width (see "Study screens on a
  wide screen" in section 16).
- Each half of a Study now run is its own session, so the strip starts empty for the new
  cards. A resumed session also starts empty: the strip is not saved.

**At the session end** the flashcard summary and the quiz results show the same strip
twice: *Before* (grey dots, where each answered card stood when the session began) above
*Now*. The headline says the most that is true: "N cards will now stay with you past a
month" with "Before this session: M." when more cards are past a month than before; else
"N cards pushed further out"; else "These cards need a few more goes".
- **The cards that fought back** (`sessionHardest`, 2026-12-09) sit under the strip: at
  most three, missed most first ("missed 2 times", "missed once"), then slowest ("slow,
  41 s"). A card answered right counts only if it took at least twice the session's median
  answer and 20 s, so a calm session shows no list. Both answer paths tally each card's
  misses and longest answer (`noteSessionCard`); undoing a flashcard grade puts the tally
  back. Cards with no term (cloze) are left out, having no short name to show. On a wide
  screen they are a row of their own under the strip, up to three side by side, and a
  scenario card's term, its whole question, is cut at three lines with the rest in its
  tooltip. Until 2026-12-10 the list had no grid area, fell into the ring's 170px column
  and ran a word to a line down the page; `tests/end-layout.test.js` now checks that every
  block of both end screens has an area.
- **The quiz results lose the ring** when the strip shows: the effect leads, and the score
  stays in the tiles and the "N correct out of M" line. Without the strip (local mode, no
  answers) the ring and grade are as before.
- **The next half's button** ("Learn 61 new cards · ~16 min") carries its time, at the
  flashcard median from before the session.
- **Where a card stood** is its interval at its first answer this session,
  `srs_due_at - fsrs_last_review_at`, kept as `start` on its entry. A new card has none:
  it is left off the Before row, counted in the note "N new cards had no place before
  this session", and never counted as pushed further out. A card with a due date but no
  last-review time was studied before, so it is not called new; its start is unknown.
- **A graded card's `fsrs_last_review_at`** now moves with its `srs_due_at` on the client
  (undo puts both back), because Retry missed reuses the same card objects: without it, a
  card just answered Again would start the retry at its old, long interval.
- The headline compares totals. A card that falls back from past a month shows as a red
  dot on the Now row; the headline does not subtract it.
- The month mark is one constant, `MONTH_SECONDS`, shared with the in-session count.

### Cram

Cramming is the opposite of what FSRS is for — the same card several times in an hour —
so cram is **a different queue in front of the scheduler, not a change to it**. Every
answer still goes to `POST /api/attempts`, which leaves a card that is not due untouched
(§5), so drilling cannot push intervals around. In a round, a missed card comes back 3
cards later and a recalled one 8, and a card leaves after 3 correct answers. A dated
cram (`crams` table) spaces rounds at 15% of the time left, between 20 minutes and a
day, turns into a final review of the most-missed cards within 12 hours of the test, and
suggests sleep after 22:00 with the test under a day away (`docs/research.md` §6).
Per-card progress is read from `attempts` since the cram began rather than stored, so
undo and offline replays correct it with nothing to keep in step.

On a wide screen (1024px and up) the cram screen is one framed band across the window: the
countdown, the readiness bar and Start on one row, the round's status and Change date / End
cram under them. It was a 480px column; stacking it at full width was the other layout
previewed.

### Study now

Home's Today tile starts one session across every class: due cards, most overdue first,
then never-answered cards in course order (class, lesson, card). **The server picks the
cards** (`POST /api/cards/study-now`): building the session in the browser would mean
downloading every card of every lesson, thousands for a library made from whole books,
to use a few dozen. **The client says how many of each**, because it already holds the
review cap, today's reviews and the new-card estimate, and the button must promise the
numbers it shows. `reviews: null` means no cap.

Due cards come first and are not mixed with new ones: overdue reviews are what a missed
day costs, new cards are optional. New cards keep course order, because a book's
chapters build on each other.

**A new card already learnt elsewhere says so.** KnowledgeApp links the same concept across
books, and sends a linked card what the learner already remembers (`POST
/api/integrations/knowledge/known`, stored as `cards.known_from`: the other book, its term and
definition). The back of the card shows it while the card has no schedule, and suggests rating
it Confident if it is the same idea. Nothing is skipped or rescheduled: the link is sometimes
only close (a general term joined to one case of it), so the learner compares and decides. It
is not shown in a cram.

**A scenario and its concept are kept apart.** A scenario card names the concept card it asks
about (`cards.sibling_of`, sent by KnowledgeApp through `POST
/api/integrations/knowledge/siblings`). Each keeps its own schedule, because picking an answer
from four is easier than recalling it and should not push the recall card further out. In
Study now a new scenario is offered only once the concept card's stability is 21 days
(`SIBLING_STABILITY_DAYS`); a scenario waits while its concept is due or was answered today
(UTC); and a concept waits for the rest of the day after its scenario was answered. Seeing one
just before the other would answer it. The library and class counts still include waiting
cards, so the button can offer fewer than they suggest. Opening the lesson is not restricted. A scenario whose
concept card was deleted is not held.

**A new card waits for what it builds on.** If a card it names in `cards.needs` (§ on
KnowledgeApp's prerequisites) has been forgotten 3 times or more (`HOLD_LAPSES`) and is not
back in review, Study now leaves the new card for later and takes the next one, so the
session still has as many. It is released as soon as the shaky card is answered back into
review and is not due. Learning a card on top of one that keeps slipping adds another card
to forget. Only Study now holds back; opening the lesson still shows every card. A shaky
card in an archived class, or one waiting on a rewrite, holds nothing, because it is never
offered for review and its dependants would wait for ever. The links are KnowledgeApp's
word matches, so a passing mention can delay a card it did not need to. The new-card
estimate and class counts still include held cards. The idea, repair before building, is
from LearnHarness.

**Reviews and new cards are two sessions.** The user quizzes to review and uses flashcards
to learn new terms: a quiz on a card never seen tests a guess, and a flip card on a known
one is slower than picking an answer. So the button starts the due cards in the mode its
menu chooses (Flashcards or Quiz, remembered in the account's preferences as
`studyNowMode` because it is a habit, not a property of one phone), and holds the new cards
back. The reviews' summary then offers "Learn N new cards", which starts them as
flashcards; Back to Home drops them. With nothing due the button goes straight to the new
cards and Study order is not shown, since it has nothing to decide. The cards are fetched once,
when the button is pressed, and split by whether they have a due date, so the second
session costs no request. The cost: a learner who wants to quiz new cards has to go
through Study Setup.

**Which half goes first is the learner's.** A second choice, Review first | Learn first, is
offered only when the run has both halves, and is saved as `studyNowFirst` beside
`studyNowMode`. Reviews first stays the default -- an overdue card is the one nearest to
being forgotten -- but on a day spent starting a new class the user wanted the new terms
while fresh, and reviews after. Learning first changes only the order: the new cards still
run as flashcards and the reviews in the chosen mode, and the first summary offers "Review
N cards" instead of "Learn N new cards". The run carries `first` and `mode`, so the bar and
the second session do not have to re-read the menu, whose choice may have changed since. The
cost: Back to Home after the new cards skips the reviews, the ones that cannot wait.

**Which cards: a kind of card or a style can be left out.** KnowledgeApp labels each card
with what it asks (Definition, Use case, Proof...) and how it is written (Intuitive or
Formal), in `cards.labels` (`POST /api/integrations/knowledge/labels`). On the Study now
settings screen (below), *Which cards* holds Written as (Both, then each style) and Kinds of
card: every kind as a pill with how many cards it labels, ticked while it is studied. The
names come from `POST /api/cards/label-counts`, never from a list here, so a kind
KnowledgeApp adds later shows up by itself. It is saved as `studyNowFilter`
(`{skip: [kinds], style: name or null}`) beside `studyNowMode`. The line under Study now
names what is skipped briefly: one or two kinds by name, more as "skip N kinds" (a first
version listed every skipped kind and ran to three lines). Until 2026-12-09 these were two
lines under the button, each opening a tick list in their place with ‹ Options to go back.

A card is studied unless every one of its kinds is skipped or its style is not the one kept;
a card with no labels (one of the learner's own, or a book not labelled yet) is always
studied. Left-out cards keep their schedule and wait: a due one stays due until the filter
is lifted.

**A left-out card is "Filtered out", and counts nowhere.** The user asked that these cards
be treated like deleted ones everywhere, but kept: nothing is stored per card, the state is
worked out from the card's labels and the saved choice. `studiedSql()` in `lib/labels.js`
reads the owner's `studyNowFilter` from `users.preferences` inside the query, and
`inStudySql()` in `lib/mastery.js` (not held for a rewrite, and studied) replaced
`notHeldSql()` in every count: Study now, the class and lesson due counts, the Dashboard,
the new-card estimate and the done date, mastery, the 14-day forecast, "due zero" and the
reminder's due count. Study setup and the lesson's Review due button drop them on the
client (`inStudy()` mirrors it). A changed choice or a relabelled card is right at once,
with no migration; the cost is a lookup per labelled card, about 10 ms over 3,800 cards.
In the lesson's card list they stay, faded, with "Filtered out · Proof" in place of the
difficulty pill and "You are skipping Proof in Study now ⚙" under the text, and the header
reads "12 cards · 3 filtered out"; the user picked this from three previews (that, a small
label beside the term, or moved to the end of the lesson). It was "Not studying" until
2026-12-08, which beside "not studied" in KnowledgeApp's Progress bar read as the same
thing; both apps now say "filtered out". `label-counts` still returns how
many due and new cards wait, for "Which cards · 5 hidden" on the settings screen and, when they
are all that is left, the done state's "Show all kinds of card". Home fetches the counts again
when the settings screen is left, once the choice is saved, since the server reads it there;
leaving with nothing changed fetches nothing.

**The button says the time; its settings are a screen of their own.** The button reads
"Study now" with the time on the right, a bar split by how many reviews and new cards the
run has (only when it has both), and "77 to review · 61 new" under it; the bar and the dots
tell the halves apart by lightness, so they read on every palette's fill. Under it is one
quiet line of what is set ("Quiz · Review first · skip 3 kinds · Intuitive") and
**Study settings ›**, which opens the Study now settings screen (`#screen-study-settings`,
`openStudySettings()`): one 720px column built from the Preferences rows, with How you study
(Review with, Study order), Which cards (Written as, Kinds of card) as pills, each with a
line on what it does, and Learn priority (below) as the list itself. Back, or the phone's
back gesture, returns to the screen it came from. The line names the mode only when there
are reviews and the order only when there are both halves; with nothing to study the link
stays under the done state. The user found the old button too busy and picked the
time-first button from previews. The settings then went behind a gear (2026-12-08), were
shown as rows with no gear, and became a row of chips when the hero became a band; the
chips wrapped into a ragged second row and the user asked for a settings screen instead,
picking one column from three previews (2026-12-09). The cost: changing Quiz to Flashcards
is two taps and a Back instead of one.

When nothing is due, the button gives way to "All done for today" with "Learn N more new
cards" beside it. Its label shares the `flex: 1` of the button's label, whose zero basis
gave all the room to the button (which does not wrap its text), so on a phone the title
stood one word a line. In the done state the label has a 10em basis, and the button wraps
under the text when both do not fit.

**The study bar shows the whole run.** Since a Study now run is two sessions, the bar in
each spans both: the reviews, then the new cards, with a notch where the new cards start
and a tick at the middle of each half, and labels under it ("Review 35 · New 50", then
"Reviewed ✓ · New 10/50" with the review half green). The user wanted to see the
milestones from the first card -- how far the reviews go and when learning starts --
rather than a bar that fills, empties and fills again. With Learn first the halves swap places on the
bar ("New 50 · Review 35", then "Learned ✓ · Review 35"), and the time left during the new
cards counts the reviews to come at the review mode's median. Study now passes the run to
`launchStudy` through `state.pendingStudyNowRun`, because the first card renders inside
that call; any other session starts with none. A retry of the missed cards has fewer cards
than the run expects, so it shows the plain bar. Other sessions have one bar with a tick
at its middle. The text above names the part ("Review 1 / 20", "New 1 / 1"): a bare
"1 / 20" read as if the new cards were in it. Its time left is the run's, the reviews left
plus the new cards to come at the flashcard median. A part under four cards gets no middle
tick (`PB_MID_MIN_CARDS`); in a one-card half it sat against the notch like a glitch.

**Study now takes every class; Learn priority sets their order.** Reviews come from every
class that is not archived, and new cards from the top of the study order. The order is the
Learn priority list at the foot of the Study now settings screen (it was a sheet opened by a
"Learn priority · Deep Learning" chip until 2026-12-09; the name "Learn priority" replaced
"New cards from …" and "Study order", which repeated the Review first | Learn first
heading). It only orders: each class has a handle, dragged with a finger or a mouse, or
moved with the arrow keys on the focused handle. A ⤒ button at each row's end moves that
class straight to the top and saves, because with a dozen books a drag from the bottom meant
scrolling while holding the row; the first class keeps the button invisible so the column
stays lined up, and a Completed class has none. It shows only with two classes or more.
`GET /api/stats/new-card-estimate` returns `byClass` (each class with its untouched cards,
in `sort_order`), so the list fills with no request of its own; only its dates (below) need
one. The list has no card border around it: on a phone the class names need the width.
From 768px the list is a table: a heading
row (New left, Done, Mastered) and each class's figures in those columns, so the numbers
and dates line up from row to row. At 420px the figures stacked three deep; set on one
line as text they started wherever the previous one ended and read as ragged. Each cell
keeps its words ("done", "new left") in a `.sn-lbl` that the table hides, so a phone still
shows the labelled, stacked form with no second markup. The column widths are in `rem`,
not `em`: the heading's smaller type made `em` columns narrower there, and the headings
sat off their columns.

The first version was a checklist with the order inside it, applied by Done, and saved as
`studyNowClasses`. The user set an order, closed the panel by tapping its chip again, and
the order was gone, because only Done saved; and they never used the pick, which only
narrowed Study now to a few books. So the pick went (a `studyNowClasses` left in preferences
is ignored; the server still accepts `classIds`, now unused) and **every move saves as it
lands**: one `POST /api/classes/order` per drop or arrow step, chained so two quick moves
reach the server in the order they were made. Leaving the screen any way keeps the order, and
"Saved ✓" under the list says so. The ids sent take the first places and the user's other
classes (archived ones) follow in their old order, so every `sort_order` is rewritten
without two classes sharing a place. That `sort_order` is the "class" in Study now's course
order, so no new column was needed. Home's sort menu offers it as **Study order**, first in
the list: having set an order, the user found Home still sorted by Level and nothing on the
page showed it. Pinned classes still come first there, as under every sort. Each save also
rewrites Home's cached class list the way the server does, so the new order shows without a
reload. Reviews are not reordered: an overdue card is overdue whichever book it is from.

**Each class in the Learn priority list says about when it will be Completed and Mastered.** Under "250 new
left" come "done 28 Nov" and "mastered 18 Dec"; a Completed class has "mastered 8 Nov", and
one whose cards are all mastered reads **Mastered** instead of Completed. The words are the
app's own: Completed is every card with a due date (`UNSCHEDULED_SQL`), Mastered every card a
Review card 21 days or more out (`MASTERED_SQL`). Two other forms were previewed -- the dates on
the class page, and a calendar of bars -- and the user picked the sheet: it is where the
order is set, and a move shows what it does to the dates at once.

The dates come from `GET /api/stats/class-eta`, fetched when the settings screen opens and kept
for ten minutes, since it is often opened a few times while deciding. It is not part of
`/new-card-estimate`, which loads with every Home view; this one seeks once per card (§10).
It returns three things, and the page does the rest so a drag recomputes without a request:

- **Pace**: new cards actually learned per calendar day over the last 28 days (fewer for a
  younger account, never under 7). Not the daily goal: the goal is what Study now offers,
  this is what the learner did, and days off count. Cards of archived classes count too --
  it measures how fast the learner takes on cards, not which class they came from. No pace
  (nothing new in four weeks) shows no dates.
- **Time to master** (`masterDays`): the median days from a card's first answer to the review
  that put it 21 days out. When a card became mastered is not stored, so the sample is the 500
  most recently reviewed cards mastered on an interval of at most 60 days: FSRS grows a passed
  interval two to three times, so their last review is very likely the one that crossed 21.
  Only cards that did master are in it, so it leans optimistic. With
  fewer than 20 such cards the learner's own scheduler is run answering Good every time
  (load balancing ignored); on the local development account that came to 13 days.
- **Per class**: its cards, those not mastered, and `readyAt`, when its learned but unmastered
  cards should all be mastered. Each card is taken at the latest of its next review (only a
  review masters), `masterDays` after its first answer, and the share of `masterDays` its
  interval is still short of 21 days, counted from now. The last is for a lapsed card long
  past its usual time: without it the class showed today's date every day until it was.

Study now drains the order from the top, so the page walks the classes in order adding up their
new cards: a class is done after `ceil(cards so far / pace)` days, today being the first, and
mastered `masterDays` after that, or at `readyAt` if later. A drag or an arrow step re-sorts
`byClass` and rewrites each row's text in place, which keeps the handle's focus. If the request
fails the rows read as before. The dates are a reading of the current pace, not a plan: they
move with every session, every lapse and every reorder. They first carried a "~" to say so;
the user found it cluttered the sheet and it was dropped, so nothing on the row marks them as
estimates.

**A new card is one with no due date** (`UNSCHEDULED_SQL` in `lib/mastery.js`), not one
with no `card_states` row. Showing a card without grading it writes `last_seen_at`, and
toggling Know It writes `known`; both create a row with no schedule. Counted by the row
alone, such a card was neither new nor due: Study now never offered it, the class read
Completed, and the class's mastery bar still showed it as New (AI-300 had a quarter of its
cards in that state). Study now, the new-card estimate and its per-class counts all use the
one rule. It keys on `srs_due_at`, not `fsrs_stability`, because the due query keys on
`srs_due_at` too, so no card can be both due and new in one session. The mastery bar keeps
the scheduler's own rule (`cardFromState`: no stability means new); the two differ only for
an imported row with a due date and no stability, which comes up as due.

**A class with no new cards left** is marked Completed and sits below the rest, out of the
drag, since there is nothing left for its place to decide; its reviews still come. It keeps
its own place in `sort_order`, though (`studyOrderMerged`): the dragged classes fill the
places classes with new cards held, and a Completed one is sent where it was. Sent at the
bottom, as the first version did, it lost where the user had put it, and when KnowledgeApp
syncs new cards into a finished book it should come back there. New cards flow on without a
step from the user: the cards query orders by class, so a top class with 3 left and a goal of
20 gives those 3 and 17 from the next. The session that takes a class's last new cards says
so on its end screen, "No new cards left in The Signal and The Noise" with "New cards now
come from Advanced Analytics with Pyspark." under it (`classDoneExtra`, from the estimate
fetched when the session began and again at its end; only after a session with new cards),
placed after a new badge and before the other extras. The drag listens on the document
rather than capturing the pointer on the handle: moving the row in the DOM detaches the
handle for a moment, which releases a capture, and the first version stopped after one
step. This orders classes against each other; the order inside a KnowledgeApp class stays
the book's (below).

The chip's container has `contain: inline-size`. Without it the label, which cannot wrap,
set the minimum width of the Today tile: "Advanced Analytics with Pyspark"
made the page 425px wide on a 390px phone instead of ending in "…".

**An account with no cards is not "done".** With nothing due the tile reads "All done for
today", which on a new account told someone who had not started that they had finished.
With no cards at all (`summary.cards` is 0) it says "No cards yet" and offers New class.
Likewise an empty Home says "No classes match these filters" when filters hide every
class, and offers New class only when there are none. An empty class offers + Lesson.

### Resume

A flashcard session left part way comes back on Home as "Continue · 5 cards left". It is
saved in `localStorage` (`fc-resume-<user id>`) after every grade and undo — card ids in
order, grades so far, which cards were new, the lessons and the time spent. **On the
device, not the account**: every grade is already saved to the account; what a close
loses is only the session's shape, worth keeping for the rest of a day but not worth a
table, a route and a sync story. It expires at the UTC day change, and stores ids only,
so resuming reloads the cards and an edit made meanwhile is never undone by a stale copy.
Quiz and cram are not saved: a quiz's options are drawn per session, and cram rounds
reorder as they are answered. With two cards or fewer left nothing is saved.

### Session end

The summary compares `GET /api/stats/today` from the start of the session with a fresh
read at the end, after the offline queue has drained (`store.writesSettled()`), and says
what changed: "Day streak 9 → 10", "Daily goal reached", a new medal, a finished lesson,
a new daily record. **Measured, not inferred**: the server owns the day boundary and the
rest-day rule, and a client-side guess would disagree with Home the first time either
changed. The cost is a request at each end; offline, the lines are left out rather than
guessed. At most three extras are shown, what happened before what nearly happened.

Those lines arrive a second or so after the screen, so on a phone the buttons are pinned
to the bottom of the screen from the start. Below the content, the late lines pushed Back to
Lesson from 560px to 1034px down a 667px screen, moving it out from under a finger on its
way to tap. The cost is a strip of screen the buttons always hold: two rows on Results.

**One filled button.** Of Learn new, Retry missed and Back to Lesson, only the first one shown
is filled; the rest are outlined like Retry and Change Setup (`setResultsPrimary`, run when
Retry missed or Learn new is shown or hidden). With Retry missed and Back both filled, the
row had two "next steps" and read as a jumble.

**On a wide screen (1024px and up)** both end screens are a grid that fits 1288×720 without
scrolling, where the single 400px column put the buttons below the fold. Results: the ring,
grade and "7 correct out of 8" on the left of the headline, tiles, streak and medal; then the
memory strip at full width; then one row of buttons. The flashcard summary: headline, tiles
and the streak and medal lines side by side; the memory strip beside the new/review split and
grade bars; one row of buttons. Two layouts were previewed; two columns with the buttons
stacked on the right was the other. Neither screen has a width cap: the grid spans the window, as
every desktop study screen does.

---

## 9. The daily numbers

### Streak and rest days

`lib/streak.js` counts consecutive UTC days with at least one graded answer, flashcard
or quiz. **One missed day per Monday–Sunday week is a rest day**: it does not break the
streak and does not add to it. It is Duolingo's Streak Freeze made automatic and free —
the app has no currency to buy one with, and a rule nobody has to manage cannot be
forgotten. Its purpose is to stop one missed Sunday ending a 60-day run, which is when
people stop altogether.

- A rest day bridges **one** gap. Two missed days in a row end the streak, even across a
  week boundary, so the rule cannot be read as "every other day".
- Walking back from today, the most recent gap of a week takes that week's rest day.
- **Today is never a gap**: until UTC midnight it is still open.
- It is computed over the whole history, so some streaks grew on the day it shipped.

While today is unstudied and the rest day is still free, Home says "Rest day available
today" instead of a countdown, because missing today would not reset anything.

### The UTC day

The streak's day, the daily goal, the review cap and the weekly recap use the UTC date
(`date(created_at, 'unixepoch')`), so they roll over together at one moment. For a
learner in Vietnam that moment is 07:00. The countdown's tooltip says so, the evening
streak reminder is timed for it (§17), and its text names no hour. Moving to local days
would be the better design but would change every user's history.

### New cards and reviews today

`lib/today.js`: **a card is new on the UTC day of its first answer, and every answer to a
card first answered on an earlier day is a review.** A new card answered twice today is
one new card and no reviews: the second answer is still learning it. No "new" flag is
stored; a card's first answer date says when it was new.

- **Max reviews per day** caps sessions, not badges. It applies to Due Only, Needs
  Recall, the lesson's quick quiz, the Dashboard's due rows and Study now; due counts
  elsewhere stay true, as in Anki ("limits affect sessions, not totals"). It counts
  reviews only — the same number Home shows against it ("269 / 300"). It once counted
  every answer today, new cards included; changing it meant anyone who had set the cap
  with the old count in mind now gets a few more reviews a day.
- **New cards recommended today** (`GET /api/stats/new-card-estimate`) is the user's
  average new cards per active day, scaled by accuracy over the last 7 days (×1.15 at
  85% or more, ×1.0 from 70%, ×0.7 from 50%, ×0.4 below), capped at the cards left.
  Under three active days it is a flat 10, with different wording, so a new account is
  not shown a fake-precise number. Today's new cards count towards the pool: capping by
  the never-touched pool alone shrank the goal as it was met ("6 / 0" after learning the
  last six).
- **Daily goal**: cards answered today, every graded flashcard and quiz answer (Off, 10,
  20, 30, 50; default 20). Cards, not minutes or XP, because cards are what the app
  already counts and the number visibly moves with every answer.

### Above-average run

A second streak in the Streak tile: consecutive days whose study time beat the mean of
the 30 days before them, **unstudied days counted as 0** (`lib/aboveAvg.js`). Counting
skipped days is what makes it a rolling mean of the habit: after a week off the bar
drops and a normal day counts again, while a study-day average would hold the bar at
the learner's best weeks. Today joins the run only after it passes its mean; until then
the run shown ends yesterday, with the minutes still needed — the same convention as
the day streak, so a run does not read as broken every morning. With no run the pill is
left out, and "best" with it when there has never been one: a green "▲ 0 days above
average" read as an achievement. Only the line with the minutes that start a run remains.

### Weekly recap

On the first Home of a week, a sheet: days studied, answers and new cards against the
week before, and the class with the most answers. It was meant to show "the class that
advanced most", but mastery is a current state with no history, so when a card became
mastered is not known. Seen weeks are stored in preferences (`weekRecapSeen`), so a recap
closed on the phone does not reappear on the laptop.

---

## 10. Stats and the rollup

**`attempt_daily`** holds attempts summed per user, UTC day, source, grade and
correct (`lib/attemptDaily.js`). A year of study, the weekly trends, grade mix and study
time read it instead of rescanning `attempts`.

**A year of study** (`GET /api/stats/year`, `yearOfStudy`, 2026-12-09) heads the Study
charts tab: one square per UTC day for the last 365 days from `attempt_daily`, in week
columns, darker in four steps by that day's study time against the year's busiest day
(answers with no timing still count as the lightest step). A day with no answer after the
first studied day is a **rest day**, drawn as an outline rather than a fill: a gap, not a
failure. Days before the first studied one are blank, so a new account does not read as a
year of rest, and today is not a rest day until it is over. Above the grid one line says
"231 days studied · longest run 48 days · 19 rest days". The period pills do not change
it, and it is fetched once when the Dashboard opens; a redraw reuses the answer. Local
mode has no rollup and shows nothing.

Month names run across the top (a month's name sits over the week its 1st falls in; the
year's first, part-month name is dropped when January's would land within three columns of
it) and Mon, Wed, Fri down the left, as on the old heatmap. On 2026-12-10 the N-day
heatmap was removed: it was the last 7 to 90 of the same 365 squares, coloured by answers
instead of minutes. A square is `--year-cell`, the card's width shared by 53 weeks
(`cqw`), between 11 and 16px. On a phone 53 squares of 11px do not fit, so the weeks scroll
sideways inside the card and open at this week; at the old 5px a phone showed dots and the
month names overlapped. The weekday names are a column outside the scroller, so they stay
while the weeks move; `position: sticky` inside the grid could not do it, since a grid
item sticks only within its own cell. `tests/year-of-study.test.js` measures both widths.

Measured on a synthetic account the size of the real one (80k cards, 120k attempts):
`/api/stats/analytics` took 0.98 s and `/api/stats/dashboard` 0.38 s, during which the
synchronous server answered nobody. The rollup is about 3k rows for 120k attempts, and
the heatmap query fell from 182 ms to 1 ms.

**`GET /api/stats/class-eta`** (Study order's dates, §8) avoids a scan of the learner's
answers, which is what would cost here: the pace counts cards first answered in the window
with a range on `idx_attempts_user_created` and a `NOT EXISTS` seek on
`idx_attempts_cu_created` for an earlier answer, instead of grouping all history the way
`/new-card-estimate` does. The time-to-master sample picks its 500 cards first and then looks
up each one's first answer; per class, the first-answer seek runs only for learned cards not
yet mastered. It is fetched only when the settings screen opens. On the local development copy (600
answers) it answers in 48 ms; it has not been measured on the production account.

- **Kept by triggers, not by route code.** Attempts are written by grading, deleted by
  undo, re-sent by the account import and removed by an account's cascade delete. A
  trigger runs inside whichever transaction wrote the attempt, so no future writer can
  forget it. The write cost was too small to measure, about 15 ms per answer either way,
  nearly all of it the commit.
- **Derived data.** `attempts` stays the source of truth; `rebuild()` recomputes the
  table, and a test holds the incrementally kept table equal to a rebuild after inserts,
  undo, edits, a duplicate import and an account delete.
- **The trap:** a migration that rebuilds `attempts` drops the triggers with the old
  table and must call `attemptDaily.install` again. `db.js` says so where the
  migrations are.
- `grade` is `''` rather than NULL in the key, because a NULL never conflicts and the
  upsert would add a row each time.

The per-card queries (lesson breakdown, struggling lessons; both went with the Dashboard's
lesson table on 2026-12-10) needed each attempt's card,
which the rollup drops. An index on `(user_id, card_id, created_at, correct)` sped the
breakdown up, but node-sqlite3-wasm's planner, which has no statistics, also chose it
for the dashboard's `ORDER BY created_at DESC LIMIT` query — 1 ms to 159 ms — so there is
no such index. Summing per card before joining took the breakdown from 287 to 145 ms.

**Windows are whole UTC days.** Counting back `days × 86400` seconds cut the oldest
heatmap day partway (331 of its 1,024 attempts in the measurement).

**Mastered** means a Review card scheduled 21 days or more out — Anki's "mature" line,
and an edge of the Memory Interval chart, so the two agree (`lib/mastery.js`). The
lesson mastery bar, the class medallion, the library bar at the foot of the hero card and
the achievements all use this one definition. A class shows **Learned** once no card is New or Learning and **Mastered**
once every card is mastered; neither is stored, so a card falling back takes it away —
a badge that outlived its claim would say something untrue. Both count only the cards
Study now can show: a card filtered out by the class's *Which cards* choice, or held for a
rewrite, is left out of the mastery counts, and the check and the mastery bar compare with
those counts, not with every card in the class (`inStudyTotal()`). Compared with every
card, one filtered-out card kept a finished class from its check for good. An incomplete
class shows at most 99%, so 239 of 240 never reads "100%".

**Accuracy is observed, not predicted**: the weekly Accuracy chart is correct answers
over all answers, not FSRS's predicted recall.
An empty weekly chart (Accuracy, Retention) says "No answers in the last 8 weeks": it
used to say "No attempted cards yet", which beside "Attempted: 5" on a class last studied
months ago read as a bug.

**A list screen's bars come in one request.** Home asked twice per class (its lesson list,
only to count it, and `GET /progress/class/:id`), 22 requests for six classes, and the class
screen twice per lesson (every card, only to count them, and `GET /progress/lesson/:id`),
a hundred for a fifty-lesson book, each a round trip on a phone connection. Now
`GET /api/classes` carries `lesson_count`, the lesson list carries `card_count`, and
`POST /progress/classes` and `POST /progress/lessons` answer for every id at once, from the
same `classProgress`/`lessonProgress` the single routes use, and leave out ids that are not
the user's. Home keeps what it loaded, so a re-sort or a filter asks nothing; coming back
to Home loads it again. The offline store has no round trips to save and answers the batch
calls one id at a time. POST because the id lists outgrow a URL; nothing is written.

---

## 11. Achievements

35 achievements in five groups, **computed from stored data on every request**
(`lib/achievements.js` is pure; `routes/achievements.js` gathers the facts, about 30 ms
on the test account). Computing rather than counting means the rules can change and the
whole history counts at once. They reward showing up, struggling and method more than
volume; nothing rewards cramming (there is no "most cards in a day").

- **Every achievement has five levels**: bronze, silver, gold, platinum, diamond, one medal
  colour each. The user asked for levels on every achievement with each rank-up harder
  than the last, so every ladder's steps grow (Day streak 3 / 7 / 30 / 100 / 365; a test
  holds every ladder to it): the first level comes within days, the last takes a year or
  more. Achievements that were one-off became counts so they can have levels (Comeback:
  how many times; Deep session, Mixed practice: sessions; Recall over recognition,
  Explorer: weeks; From the book: books studied; Leech cleared: cards). Until the first
  level, a few keep the line that shows how close the first is ("18 / 25 min", "64% of
  70%"); after it, every line counts toward the next level.
- **The ladders changed under stored tiers.** `user_achievements` holds a level number, and
  level 2 of the old Day streak ladder (30 days) is level 3 of the new one. The migration
  `achievement_ladders_v2` moves each recorded tier to the level of the threshold it stood
  for, with both ladders frozen inside it. Every old threshold is on its new ladder, so no
  level anyone had is lost, and nothing reads as newly earned.
- **Eight were added**: Full month (every day of a UTC calendar month), Deep memory
  (cards due 90+ days out; lossable like mastery), Cards learned (cards with a due date),
  Chapter done and Book done (every card in a lesson, or in a class from KnowledgeApp,
  learned; the moment Study order calls a class Completed, but kept once reached), Sharp
  session (20+ quiz answers at 90%), Second chance (missed, then right in the same
  session, once per card per session) and Passage solved. "Learned" means a due date, the
  rule Study now uses for new cards (§8), so Book done and Completed cannot disagree.
- **Earned tiers are stored** (`user_achievements`) only so an achievement about the past
  — a 30-day streak — is not taken away when the streak ends, and so the page can say
  when it was earned.
- **Five describe the present** (Class mastered, Lesson mastered, Cards in long-term
  memory, Deep memory, Vocabulary in use). Those show the current tier and fade to
  "was earned" when lost. Recall cleared used to be one of them; it now counts the days
  Needs Recall was found empty. Nothing stored that history, so `GET /api/achievements`
  records a `recall_zero` day when it finds the list empty: days count from this release,
  and only days on which the page or a session end asked.
- **Six needed data the app did not record**, so they count from the day they shipped:
  `attempts.typed` (Writer), and `study_events` rows `second_look`, `card_fix`,
  `passage_solved`, `recall_zero` and `due_zero`. **Due zero is written only by the server**, after an answer leaves nothing
  due, because a client-reported "nothing was due" could be posted by anyone. Second look,
  Card fixer and `passage_solved` are client events, since only the client sees them; the
  worst a forged one does is award itself a badge. A solved passage is sent as
  `cardId:date`, so checking the same passage twice in a day counts once.
- Sessions are inferred from 10-minute gaps, because attempts carry no session id.
- **The progress line agrees with its number.** English has a singular for each unit ("0 / 1
  month", not "1 months"); Vietnamese has no plural to agree. Class mastered says "Best
  class: 42% mastered" while no class is: its target is always 100%, so "0% of 100%" said
  nothing.
- The session end's "Almost there ... this session +N" subtracts the value before the
  session from the value after, rounded to the decimals the values carry. Hours come with
  one decimal, and 99.9 − 99.7 in floating point printed "+0.20000000000000284".

---

## 12. Offline, and the service worker

**Answers survive a bad connection.** A grade made on flaky mobile data used to be
dropped silently: the card turned green, the request never landed, and the schedule
drifted. Now every answer and known-state write goes through one queue in the client
(`SQLiteAdapter`):

- A write that fails for a reason that may pass — no response, a 15 s timeout, 401,
  408, 429, 5xx, or a 200 that is not JSON (a captive portal) — is appended to
  `localStorage["fc-pending-writes:<userId>"]` and replayed in order. Other 4xx are
  dropped. A plain 500 is retried up to 5 times, so a persistent server bug cannot wedge
  the queue.
- **The key is chosen when the answer is made**, because a 401 signs the user out before
  the failure comes back.
- **One promise chain** carries every queued write, new or replayed, so a replay and a
  new answer never interleave and known-state PUTs stay in order with their attempts.
- **Idempotency by client id.** A request can arrive and lose its response, so each
  attempt carries a random `clientId` used as its primary key; the server answers
  `duplicate` for one it already has (§5). The insert, the flag clear and the schedule
  update share one transaction — otherwise a failure after the insert would leave an
  attempt whose schedule never moved, and the resend would be skipped as a duplicate.

Accepted costs: a replayed answer is dated and scheduled at replay time (accepting a
client timestamp would let any client backdate reviews), and two open tabs can both
replay the same queue — attempts de-duplicate, and the worst case is a stale known-state
PUT winning. Undo goes through the same queue, so offline an answer and its undo replay
in order.

**When the queue drains:** on `online`, at login, before the next answer, when the app
comes back to the screen (`visibilitychange`), and once a minute while it is on screen.
`online` alone was not enough: iOS rarely fires it when a weak signal recovers, and an
app reopened from the background fires nothing, so answers sat on the phone until the
next session. A drain with an empty queue sends nothing, so the timer costs no requests.

**Home says when it cannot load.** A failed class list used to leave Home blank with no
message, which is what an offline launch looked like. It now says the app is offline (or
that the classes could not load), offers Try again, and reloads on its own at `online`.
A list already shown in this visit is kept rather than replaced by the message.

**The service worker** (`client/sw.js`) keeps the app shell available offline:
network-first for the app files, so a deploy shows on the next load, but the network
gets 3 seconds (`NETWORK_WAIT_MS`) before a cached copy answers instead. On a weak
signal a request neither fails nor answers, and waiting on it was a white screen for as
long as the phone held the connection; the late answer still refreshes the cache. The
cost: a deploy can take one extra launch to show on a slow connection. With nothing
cached the app keeps waiting rather than answer with an error; cache-first for
`/vendor/` (KaTeX ships with the app, since loading it from a CDN on a weak signal left
formulas as raw `$\hat\beta$`); and it never answers `/api`, `/auth`, `/uploads`,
`/share` or `/reset-password`. It also shows reminder notifications (§17).

---

## 13. KnowledgeApp integration

KnowledgeApp runs on the owner's Mac; FlashcardApp runs on Railway. **Only KnowledgeApp
can start a conversation**, so the integration is push: KnowledgeApp calls
`/api/integrations/knowledge/*` and reads back what it needs. A manual "import the
updated file" was rejected because changes had to arrive without a manual step.

### Authentication

A **personal API token** (Preferences → Account & data), not OAuth or a session cookie:
one user, one trusted local client, and a revocable random token is the smallest thing
that works. Only its SHA-256 is stored — 256 bits of randomness need no slow hash. The
router is mounted **before** the session middleware and sets `req.userId`, never
`req.session`: sessions use `saveUninitialized: false`, and touching the session from a
token-authenticated call would create a session row per request. It is rate-limited to
120 requests a minute per token.

### Books from users — `knowledge_jobs`

A user uploads a book (`POST /api/knowledge/jobs`, field `book`: PDF, EPUB, DOCX, TXT or
MD) and KnowledgeApp's worker turns it into cards in that user's account. The worker runs
on the owner's Mac too, so it also only calls out: it **claims** the next job
(`POST /api/knowledge/worker/claim`), fetches its file, reports progress, and finishes it.
The rules are in `server/lib/knowledgeJobs.js`; `tests/knowledge-jobs.test.js`.

- **A claim is a lease of 10 minutes**, a random secret sent back as `X-Knowledge-Lease`.
  Every progress report extends it. A lease that runs out (the Mac slept) puts the job
  back in the queue, and the next claim resumes it, since KnowledgeApp keeps each chunk's
  state; a job whose worker stopped **three times** fails instead of looping. The old
  holder's lease no longer works, so two workers never write one book.
- **One running job per user**, the oldest queued job first, and at most **five** waiting
  per user; a suspended account's books wait. One user's ten books do not hold up everyone
  else's.
- **Fetch now** on Vocabulary is a job of `kind` `vocabulary` (`kind` is NULL for a book), so
  the worker already polling this queue defines the words and nothing else on the Mac has to
  run. `POST /api/vocabulary/fetch` makes one only while a word is waiting, and returns the
  open one if the user presses twice. It refuses for 10 minutes after one finished
  (`VOCAB_GAP`, `429 vocabTooSoon`), but not after one failed, since nothing was spent.
  `GET` tells how it is going and `DELETE` cancels it; without `PAGES_WORKER_TOKEN` all three
  are `404 worker_off` and the page hides the button. A fetch goes ahead of books queued
  before it, because it takes seconds and a book an hour. It still waits for the user's
  running book, by the one-running-job rule. A fetch is not a book, so My books never lists
  one and it does not count toward the five. The worker sends the words saved and the words
  fetched as `done_units`/`total_units`. A fetch is claimed only by a worker that sends
  `X-Worker-Kinds: vocabulary`. The first fetch pressed went to a worker started before
  Fetch now existed: it took the job for a book with no file and failed it with a book's
  message. A worker that does not name it now leaves the fetch waiting for one that can.
  The same header on a claim or a progress report records that a worker able to run a
  fetch is about (`vocabWorkerAt`, in memory). The status carries `workerUp`, false after
  90 seconds of silence, and the server's `now`. Vocabulary then says "KnowledgeApp is
  offline" rather than "picks it up within 30 seconds", and counts the wait on the server's
  clock, ticking each second between its 5-second polls. Without this, the next fetch sat
  under a promise of a minute with no sign of why: the Mac's worker was still the old one.
- **Cancel** (`POST /api/knowledge/jobs/:id/cancel`) ends the job at once; the worker
  finds out at its next call, which is refused with `409 not_held`.
- **Retry** (`POST /api/knowledge/jobs/:id/retry`) puts a failed job back in the queue
  under the same id, so KnowledgeApp continues the book where it stopped rather than
  starting over. A failed job therefore keeps its file; a finished one and a cancelled one
  do not. A job that failed before files were kept answers `409 file_gone`, and the list
  marks each job `retryable`. A retry counts against the five waiting.
- **Name, language and notes** come with the upload as form fields (sent before the file,
  since multer reads only the fields ahead of it). The name becomes the class name; an empty
  one is taken from the file name without its extension, underscores or download-site tags
  ("Data_Book (z-lib.org).pdf" is "Data Book"). A name one of the user's classes or waiting
  books already has gets " (2)", " (3)": KnowledgeApp refuses to write into a class of the
  same name it never made, so a second upload of one book used to fail. The language is ""
  (the book's own) or one of eight names (`LANGUAGES`), and anything else is a `400
  bad_language`, because KnowledgeApp writes it into its prompts. Notes are cut to 500
  characters; they reach only the prompts that pick concepts and write cards (KnowledgeApp
  guide §6). The claim hands all three to the worker, with the uploader's email and name
  (`userEmail`, `userName`): KnowledgeApp labels that user's store with them, so its `ka ui`
  can say whose books it shows (KnowledgeApp guide §19a).
- **A YouTube link** (`POST /api/knowledge/jobs/link`, JSON `url`, `name`, `language`,
  `notes`) is a job with `source_url` set and no file (`file` is ''). Only YouTube hosts are
  accepted, with no user, password or port, at most 500 characters; anything else is a `400
  bad_link`. Nothing is fetched here: the worker reads the captions (KnowledgeApp guide §3)
  and the file route answers `404 no_file` for a link. The name may be left empty; the worker
  then posts the video's or playlist's title to `/jobs/:id/source`, which names the job
  unique like a typed name (never replacing one) and answers with it, since the worker must
  use that name for the class. The same call stores `notice`: JSON of the titles read from
  automatic captions and of playlist videos with none (`auto`, `autoCount`, `skipped`,
  `skippedCount`, `playlist`), kept as data so the screen says it in the reader's language,
  at most 1,000 characters. A failed link is always `retryable`, as there is no file to lose.
- **Delete** (`DELETE /api/knowledge/jobs/:id`) removes a finished, failed or cancelled job
  and its file; a waiting or running one is cancelled first. The class it made and its
  page history stay. A failed book's file stays until then: nothing prunes them yet.
- **Writing cards**: the integration routes below accept the worker token plus a held
  lease in place of a personal token, and act as the job's user. The user comes from the
  job, never from the request, so the worker token alone writes to no account.
- **Pages** are not counted here: the worker counts them and reserves, commits or refunds
  them with the job's id through `/api/pages` (§18b). A job reserved again after a refund
  (a retry, or a lease that lapsed) is charged again on the same ledger row.
- **`step_started`** is a JSON array of five times: when a progress report first named each
  of the workflow's five steps (`n/5 …`; "sending…" counts as step 5). A report never
  overwrites a time already set, so a resumed job keeps its first times; a retry clears
  them. It lets the screen say how long each finished step took.
- The user sees each job's status, step, units done of total, error, the class it made,
  and the pages it reserved with that reservation's state, joined from `page_ledger`
  (`GET /api/knowledge/jobs`); the lease, the stored file name and `cost_usd` never leave
  the server. The cost is what the book spent on the owner's model key, kept for the
  owner; the uploader pays in pages, not dollars (removed from the response 2026-12-07). The screen is **My books** (§18b).

### Links

A KnowledgeApp unit and the FlashcardApp cards made from it share an id:
`cards.external_id`. Several cards may carry one id (a card in two classes, or a class
cloned). Cards imported before external ids existed were linked once by **exact**
trimmed term and definition (`/link`), skipping any text that matched more than one
unit: a wrong link means a later update silently overwrites an unrelated card. Links by
meaning come from KnowledgeApp's side (`/link-cards`), which never overwrites a
different link.

### Events — `POST /events`

Up to 500 events a request, each applied in its own transaction so one bad event does
not undo the rest:

| Event | Effect on every linked card |
|---|---|
| `updated` | new text; flagged `updated`; **due now**, stability kept; leech count reset |
| `deleted` | flagged `deleted` only — card, schedule and history stay; with `merged_into`, removed when the survivor's card is in the same class (below) |
| `restored` | clears a `deleted` flag, then applies the text |
| `split` | the card's text becomes the first part; the other parts are added after it in its lesson |

- **Auto-apply and flag**, instead of proposing and waiting for acceptance, so there is
  no review queue to clear before studying. `upstream_prev_data` keeps the content from
  before the **first** unacknowledged change, so several edits still compare against
  what the learner actually studied. If an update brings the text back to that version,
  the flag clears itself.
- **Due now, memory kept.** Resetting a reworded card to new would throw away real
  learning for what is usually a clarification; leaving its schedule alone would let a
  changed card sit unseen for months. A card never answered has no due date and stays
  new.
- **A deletion only flags.** The learner's card, schedule and history belong to them.
  Answering does not clear a `deleted` flag (unlike `updated`), so the notice is not
  lost by studying.
- **A merge removes the duplicate.** When KnowledgeApp merges two units, the `deleted`
  event for the merged-away one carries `merged_into`, the survivor's external id. If the
  survivor's card is in the same class, the merged-away card is the same concept twice and
  is deleted outright. Each user's schedule moves to the survivor when it is ahead (more
  reviews, then the later review; the survivor wins a tie). Attempts stay under the old card
  id, as on any delete, so streaks and stats are unchanged. No tombstone is written: the
  learner did not delete it. With no survivor card in the class, the card is only flagged.
  Merges used to flag only, and "Mark all shown as reviewed" cleared 684 such flags while
  leaving both cards in place, so a class showed "Unsupervised learning" and
  "Unsupervised Learning" side by side.
- **Replay-safe from the card's current state, not an event log.** Same text → `noop`,
  split card already in the lesson → skipped, already deleted → `noop`. KnowledgeApp
  retries whole batches whose response it never saw; a processed-event table would be
  one more thing to grow and prune.
- If an event for a card fails, later events for the same card in that request are
  held, so they cannot apply out of order.

The **Updates** screen lists flagged cards with a word-level diff of the old and new
text — except for fields containing LaTeX, where highlight spans cannot be threaded
through KaTeX output and a diff of the raw source would show noise the learner never
sees. Mark reviewed clears the flag (with a 6-second Undo, sent when it expires, because
the server has no un-acknowledge). The Undo bar's text is one line cut with an ellipsis; a
long card name had run it past the edge of a phone screen, taking the Undo button with it.

Above the list, **By class** counts updated and removed cards per class, largest first,
whatever the Updated/Removed filter says. A KnowledgeApp merge or refresh can flag
hundreds of cards across many books at once (492 in one pass), and the lesson-grouped
list alone never said which class took the hit. Tapping a row narrows the list to that
class, and tapping it again clears it; "Mark all shown" and "Study updated cards" act on
what is shown, so they follow the choice. The block is hidden when only one class is
flagged, since the summary line already says everything.

**Delete removed cards** deletes every shown card flagged removed, in one request
(`POST /api/cards/delete-removed`), after one confirmation. Before it, a removed card could
only be deleted with its own Delete button, and "Mark all shown as reviewed" only clears the
flag, leaving the card in the deck to come back in review -- after a KnowledgeApp grounding
clean-up flagged 146 cards at once, that was 146 taps. The server deletes only cards still
flagged `deleted` and owned by the caller and skips the rest, so a list made before a
`restored` event cannot take a live card with it. Each delete writes the same tombstone as a
single delete, and attempts stay, so stats and streaks are unchanged. The button is hidden
when no removed card is shown.

### The knowledge map

KnowledgeApp sends each linked card's place on its own map (`POST
/api/integrations/knowledge/map`, `{external_id, x, y}`, into `cards.map_x`, `map_y`; null
clears). The positions come from its t-SNE layout of every card it holds, so two cards close
together are close in meaning, across books too. One card's place says little (the 2026-10-19
reason for not building a map); the mean of a book's or a chapter's cards is steadier, so
the map draws only those. It is the mean, as KnowledgeApp's own book bubbles are, so a book
sits in the same place in both apps; it was the median until 2026-12-10.

`GET /api/stats/map` gives one ring per class with placed cards: its mean `x`, `y` and its
cards counted `[new, weak, known]`, with the weak rule of the builds-on chips (§8: studied,
and not yet in review or due now). With `class_id` it gives one ring per chapter of that
class, the lesson title before " — ", with the chapter's lesson ids.

Home's view toggle has a third button, Map (server mode only: the offline store has no
positions). A class screen gets List | Map beside the sort when two or more of its chapters
are placed. `renderKnowledgeMap` draws each ring sized by its card count with a green arc for
remembered and amber for to review, the percentage (or the chapter number) inside and the
name under it. Tapping a ring shows its counts, Open class or Study this chapter, and the
three rings closest in meaning. `mapPlace` places them linearly between the
lowest and highest x and y, as KnowledgeApp draws them, then pushes overlapping
ring-and-label boxes apart. Until 2026-12-10 each axis was half linear and half by rank, so
one far book could not squeeze the rest into a corner; it also spread a tight cluster and
shrank the gaps between clusters, and the user asked for the map to match KnowledgeApp's.
Linear keeps the clusters and gaps, at the cost of more pushing inside a cluster. When long
names cannot fit 680 px it makes the map taller (boxes take at most 40% of it; half left 47
crowded names overlapping) rather than letting them overlap. The map is laid out at its box's own pixel width (300 to
1000), so a name is 12 px on any screen; on a phone-wide map the rings and edges are smaller
to leave the names room. Until 2026-12-10 it was drawn 1000 wide and kept at least 760 px,
scrolling sideways inside its box: on a phone half the books and their names were cut off
at the right edge. It is laid out once per render; a window resized afterwards scales it.

Home's class toolbar (Select, Archived, the Grid/List/Map toggle and the tag filter) wraps,
right-aligned, when a phone cannot fit it in one row; it did not wrap, and the filter sat
past the screen's edge. `tests/mobile-ux.test.js` checks it at 360 px with the phone's
viewport widening turned off, which had hidden the overflow from the older test.

A class made by hand has no place; Home says how many classes are left off.

### Classes and lessons from KnowledgeApp's side

| Route | What it is for |
|---|---|
| `GET /classes`, `POST /classes` | list classes; create one for a book that has none |
| `POST /add-cards` | add cards into an existing class, into a lesson, after a card, or into a new lesson; an item is term and def, `cloze`, `gapfill`, or `mcq` (a scenario question: `question`, `correct`, 1-4 `distractors`, optional `explanation`). KnowledgeApp sends its scenario questions as `mcq` into one **Scenarios** lesson at the end of the class; that lesson is term-def like the rest, and the study screens take each card by its own format. An `updated` event carrying `mcq` rewords a scenario like any card (flagged, due now); one that changes only the `explanation` replaces it silently, since nothing the learner answers changed |
| `PUT /classes/:id/layout` | move linked cards into KnowledgeApp's current lessons, in its order; `lessons` is the by-chapter layout, an optional `concept` the by-concept one |
| `PUT /lessons/:id` | rename a lesson in place |
| `GET /classes/:id/cards` | every card with its position, for reconciling, the learner's verdict on its passage (`source_feedback`), which layout the class shows (`lesson_layout`), and `not_studying` for a card the learner's *Which cards* choice leaves out, so KnowledgeApp's coverage leaves it out too |
| `POST /convert-cards` | rewrite mcq / true-false cards as term-def in place |
| `POST /needs` | set which cards each linked card builds on (`cards.needs`, external ids); an empty list clears it |
| `POST /labels` | set each linked card's labels, `{external_id, kinds: [1-5 names], style}`, stored as JSON in `cards.labels`; KnowledgeApp owns the names and can add or retire them, so the server checks only their shape (at most 40 characters each). Study now's *Which cards* menu filters on them (see Study now) |
| `POST /sources` | set the book passage shown under a card, with the text before and after it for Read more and the same concept's passages in other books (`related`): by `external_id` on linked cards, or by `card_id` on a card with no `external_id` |
| `POST /remove-cards` | delete cards KnowledgeApp made, for a kind of card the learner asked to take back |
| `POST /move-cards` | move the learner's own cards (never KnowledgeApp's) to another lesson, keeping their reviews; same rules as the Select bar's Move to… |
| `GET /deletions?since=` | linked cards the learner deleted |

**The study order of a KnowledgeApp class belongs to KnowledgeApp.** Lesson order and
card order follow the book as KnowledgeApp lays it out, and a change to that order starts
there (`ka lessons`, then `ka sync --relayout`, which arrives through `layout` below);
FlashcardApp does not reorder those cards by itself. Study now's "course order" (§8) is
therefore the book's order. Reordering here by prerequisite links was measured and
rejected (2026-10-19): of 38,044 links, 62% already follow book order and 26%
point to a later lesson, but most of those reach more than ten lessons ahead and a sample
of them was half word matches ("Kernel Trick" needing a convolution "Kernel") -- the rest
were the book naming a concept before its chapter explains it, on purpose. Following them
would pull chapter 18 into chapter 13. (The links are shown, folded, as each card's Related
cards, §8.) A knowledge map was considered at the same time and
not built as a way to study: Khan Academy and Duolingo both moved to a linear path, and this
data's 2-D map positions carry little meaning card by card. It came back on 2026-12-10 as an
overview only, one ring per book or chapter ("The knowledge map" below), where the positions
are medians over hundreds of cards; the study order is still the book's.

Crediting a card's prerequisites when it is answered right -- Math Academy's implicit
repetition, which would push their next reviews later -- was measured and not built
(2026-11-04). On the 30,130 answers to 2026-11-03, replayed with the learner's scheduler:
a prerequisite's cross-day review after a correct answer on a card that needs it was
recalled 95.8% of the time against 96.2% predicted (625 reviews, ±1.6), and 97.3%
against 96.8% with no such answer between (691). The answer on the harder card adds
nothing to what FSRS already knows, so a later review would only spend recall. The
likely reason is the link itself: `needs` means the definition names the other card,
and naming a term is not recalling its definition, as a Math Academy problem makes the
learner use the skill beneath it. Nearly all those reviews came at a predicted recall
above 90%, so the region where credit would matter most is barely sampled.

The rule behind all of them: **a card is moved or rewritten in place, never recreated**,
so its id, schedule and answer history survive. `layout` reuses, for each target lesson,
the existing lesson that already holds most of its cards (renamed if needed), removes
lessons the moves leave empty, and leaves the learner's own cards and empty lessons
alone. `convert-cards` keeps the schedule as it was (deliberately not due) and stores the
original in `converted_from` so the conversion can be undone. `sort_order` repeats, so
a lesson's order is rewritten densely when cards are inserted after an anchor.

**By chapter or by concept** (`server/lib/classLayout.js`, `class_layouts`). For a book
run with `ka lessons --tree`, KnowledgeApp sends two layouts: by chapter (the book's
reading order, lessons of up to 25 cards) and by concept (one topic and everything under
it, whatever its size). Both are stored, and the class is arranged by `active`, which the
learner sets with the Chapters | Concepts switch beside Sort by on the class screen
(`PUT /api/classes/:id/lesson-layout`, after a confirm). Storing both makes the switch
instant and independent of KnowledgeApp; the cost is one JSON copy of each layout per
class. A switch is the same `layout` move: cards keep their ids, schedules and history,
and only their lesson changes. A switch removes most lessons, so a cram that named a
removed lesson is pointed at the lessons its cards went to; left alone it would name
nothing and hold no cards. A later sync keeps the learner's pick, and a sync without
`concept` (the book's tree was dropped) puts the class back by chapter and hides the
switch, which only shows when a concept layout exists. Achievements already earned for a
lesson stay earned.

**No route edits an existing card's data except through events.** A wrong card fixed on
KnowledgeApp's side arrives as an `updated` event; a card that exists only here (an MCQ
typed by hand) can only be fixed in the app.

**Deletions flow back.** A linked card the learner deletes is recorded in
`external_card_deletions` with a `kind`: `card` means "this card is wrong", and
KnowledgeApp removes the unit; `lesson` came with its whole lesson, "stop studying
these", and KnowledgeApp keeps the units but stops sending them. Deleting a class
writes none — that is unpairing the book, handled on KnowledgeApp's side. KnowledgeApp
keeps the cursor, so a lost response is simply read again.

### Requests the learner sends

- **Saved words.** Selecting English text on a card (or in a quiz after answering)
  offers Save as English word; the selection and its sentence go to
  `vocabulary_requests`. KnowledgeApp defines it and adds a card to English
  Vocabulary → Saved Words, then marks the request complete. A word is a duplicate only
  **in the same context** (`lib/vocabularyDup.js`): "bank" by a river and "bank" that
  lends are two cards worth having, and the context is what tells KnowledgeApp which
  sense to define. A completed request counts only while its card exists, so deleting
  the card is how a word gets saved again. The Vocabulary screen is word cards, as many to
  a row as fit at 250px: the word, its sentence cut at two lines with the word marked (the
  sense KnowledgeApp will define), and where it came from, under a bar counting the words
  waiting. Delete is a bin icon that asks nothing: the card leaves at once and the request
  is deleted 8 seconds later unless the toast's Undo is pressed (`VOCABULARY_UNDO_MS`, as
  long as an action toast stays up). A red Delete on every card had shouted over the words,
  and a dialog for each was slower than undoing the rare slip. The bar's **Fetch now**
  sends the waiting words to KnowledgeApp at once instead of waiting for its nightly fetch
  (§13 `knowledge_jobs`). A line under the bar follows the fetch, asking every 5 seconds
  while the screen is open: waiting (after 2 minutes, "still waiting", since the Mac may be
  asleep or making a book, with Cancel), adding n of m, then the words added or what failed.
  It stays up for 10 minutes, while the button reads "Fetch again in n min". When a fetch
  it watched ends, the list reloads. On the Vocabulary screen `N` opens Add word,
  as `N` adds on the class, lesson and Home screens.
- **Saved words from an e-reader.** `POST /api/vocabulary` also takes a personal API
  token (`Authorization: Bearer`), so `scripts/picco-vocab.js` can send words clipped on a
  BOOX Picco. The Picco runs CrossPoint with a small patch (branch `clip-context` of
  `~/PycharmProjects/crosspoint-reader`): each Clip also appends a JSON line to
  `/Clip Context.jsonl` with the selection, up to 10 words before and after it, and the
  book's title. The Picco sends those lines itself, with the token in its
  `/.crosspoint/flashcard.json`, so words arrive from any network with no computer
  involved (measured: one clip, a ~0.5 s TLS handshake, ~1.3 s in all). It sends every
  waiting clip on each Wi-Fi join and from a send tile in its Control Center (the tile shows
  how many wait), stopping only at a failure such as the 100-an-hour limit. On the way into
  sleep it joins the saved network by itself when clips wait, sends at most 30 so sleep is
  not held up, and after a failed send or join waits an hour before trying again at sleep,
  so a bad token or being away from home does not cost a join on every sleep. It keeps its
  place in `/.crosspoint/flashcard-sent.txt`. The token sits in plain
  text on the card, so a lost device means revoking it in Preferences. The script below
  is the fallback and sends the same body, so running both makes no duplicates (409).
  The script reads that file over Wi-Fi
  (`http://crosspoint.local/download?path=…`) and posts the selection as the word and
  `<10 words> <selection> <10 words>` plus `— <book>` as its context, which is what
  KnowledgeApp reads to choose the sense. Stock CrossPoint's `/My Clippings.txt` holds only
  the selection, and book and page alone left a word like "bank" without its sense. Only
  words on the pages the reader has loaded are known, so a word at the top of a page has
  fewer words before it. The script remembers sent clips in `~/.picco-vocab-sent.json`
  rather than relying on the duplicate check: that check lets a word back in once its card
  is deleted, so re-sending the whole file each run would bring deleted words back. The
  cost: losing that file does exactly that once. 409 and 400 count as sent; 401, 429 and
  server errors stop the run and leave the rest for next time. The token path refuses the
  book worker's lease (it goes to the session check), and the rate limit keys on the
  token's user, so token and session saves share one 100/hour budget per account. A token
  could already write cards through §13's integrations, so this grants nothing new.
- **Leech rewrites and flags.** Ask KnowledgeApp to rewrite and ⚑ (§5) create a
  `rewrite_requests` row; `GET /rewrites` gives KnowledgeApp the card's current text,
  `issues` and `note`, and for a leech its likely `cause` and `cause_detail` (§5 Leeches),
  and the new wording comes back as an ordinary `updated` event,
  which also resets the leech count. `POST /rewrites/:id/complete` may carry `note`,
  KnowledgeApp's verdict for any outcome (300 characters at most), and for a rewrite
  `before` and `after`, each `{term, definition}`; anything else in those two is a 400. The rewrite goes through
  KnowledgeApp rather than a model call here because KnowledgeApp owns the card's source
  passage and history; the cost is waiting for its next run.

KnowledgeApp also reads progress back — per-card recall from `userScheduler` — to show
how much of each book has been learned.

---

## 14. Reliability: living with a synchronous database

### Why it matters

node-sqlite3-wasm runs every statement on the event loop. One slow query stalls every
request at once — the 2026-08-13 incident's latency graph showed p50 through p99 rising
in lockstep. Each measure below removes one way of holding the loop.

### WAL, synchronous=NORMAL, behind an exclusive lock

A KnowledgeApp sync of 500 events, one transaction each, took 7.5 s on a laptop SSD with
SQLite's default rollback journal (several fsyncs per commit), and a `/health` request
sent during it waited 7.9 s; on Railway's slower volume it ended in 502s. With WAL and
`synchronous=NORMAL` the same sync took 0.1 s and the longest wait 0.07 s. WAL alone,
still syncing every commit, was 2.4 s.

- **The cost of NORMAL**: a power cut or host crash can lose the commits since the last
  checkpoint. The file stays consistent, and a process crash or restart loses nothing
  (tested with `kill -9` and `integrity_check`). A few seconds of possible loss on a host
  failure is a better trade than a server that stops answering during every sync.
- **Why EXCLUSIVE**: WAL needs shared memory, and this WASM build has no VFS for it.
  Without `locking_mode=EXCLUSIVE`, `PRAGMA journal_mode=WAL` quietly answers `delete`.
  With it, no second process can open the file while the server runs.
- **Rolling back past this change** needs one start with `DB_JOURNAL_MODE=delete`, which
  converts the file back; older code cannot open a WAL file at all.

### The lock and its heartbeat

node-sqlite3-wasm locks a database by creating the directory `flashcards.db.lock`. A
crash leaves it behind, so `db.js` used to delete it on every start — including when its
holder was alive: a second `npm start`, or any script requiring `db.js`, took the lock
from a running server and both wrote the same file. Two writers corrupt SQLite.

Now the holder writes `owner.json` (pid, host, start time) into the lock directory and
touches it every 3 s (`lib/dbLock.js`). A start clears the lock only if its holder is
gone: on the same host, the pid is not running (or is its own, reused in a fresh
container); on another host, where a pid means nothing, the heartbeat is more than 10 s
old. A holder that finds its owner file replaced exits rather than write a file someone
else has opened. On Railway each deploy is a new container with a new hostname, so after
an unclean stop the next start can wait up to 10 s, within the 30 s healthcheck.

### Every statement is finalized

node-sqlite3-wasm has no finalizer: a prepared statement stays in SQLite until
`finalize()` or the connection closes. The `db.prepare` wrapper (which lets routes pass
spread arguments, as with better-sqlite3) never finalized, so each of the 323 call sites
left a statement behind on every request — about 2.6 KB each, and every later call slowed
in proportion: after 16k, a read took 136 µs instead of 6. Only deploys, which restart
the server, kept it usable. The wrapper now prepares, runs and finalizes on every `run`,
`get` or `all`, including when the call throws. Re-preparing costs about 4 µs a call; a
statement cache would need resets, eviction and finalizing before every close and table
rebuild, and an open statement is exactly what once made a migration's `DROP TABLE` fail
with "database table is locked". A test holds the open-statement count at zero through
the migrations and real dashboard requests.

The wrapper lives in `lib/statements.js` (`shimPrepare`). It replaces `db.prepare` on the
connection, and the library's own `db.run`, `db.get` and `db.all` call `this.prepare()`
and then `finalize()` on what comes back, which the wrapper's object does not have: on
the server's connection they run the statement and then throw "stmt.finalize is not a
function". Server code uses `db.prepare(...)` or `db.exec()`. The nightly backup called
`db.run("VACUUM INTO ?")` and failed this way every night for three weeks (below); its
tests used a connection without the wrapper and passed throughout, so they now wrap
theirs with the same `shimPrepare`.

### Watchdog, rate limits, request log

- **Watchdog** (`middleware/watchdog.js`): if the event loop stops responding for too
  long, the process exits so Railway restarts it. Railway's healthcheck runs only during
  a deploy and its restart policy only reacts to an exit, so a hung but alive process was
  invisible to both. It cannot catch a true infinite loop, only the slow-but-finishes
  case that actually happened. It measures with a monotonic clock, so a host clock jump
  cannot kill a healthy process.
- **Rate limits** (`middleware/rateLimit.js`) are in memory, since the app is one process.
  Routes behind sign-in key by user, not IP, so people behind one NAT do not use up each
  other's quota; only pre-auth routes key by IP. `trust proxy` is on in production only:
  without Railway's proxy in front, trusting `X-Forwarded-For` would let a client choose
  its own IP.
- **Request log** writes the route **pattern**, never the path, because share,
  password-reset and invite tokens travel in paths. An unmatched request logs no path at
  all for the same reason.
- `express.json` is capped at 10 KB on `/api/auth` (a large body is parsed before any
  limiter can refuse it) and 10 MB elsewhere for account imports.

### Backups

Nightly at 18:00 UTC (01:00 in Vietnam), the server writes a copy with **`VACUUM INTO`**
from inside its own connection — under EXCLUSIVE nothing else may open the file, and
copying bytes would miss whatever is in the WAL. Measured 0.39 s for a 51 MB database. It
runs `quick_check` (0.14 s, against 1.2 s for `integrity_check`, all on the event loop),
keeps seven, and writes under a temporary name renamed only after the check. A failed
attempt deletes its temporary file, and each attempt sweeps any left from earlier days.

**From 2026-10-14 to 2026-11-04 no backup was made.** `VACUUM INTO` went through the
statement wrapper (above), wrote a full copy, and threw before the check, so the copy
never got a backup's name: the route had nothing to serve, the seven-copy limit never
applied, and every ten minutes from 18:00 to midnight UTC the server rewrote the copy,
blocking the event loop each time. Three weeks of 53-138 MB `.part` files, 1.6 GB, sat
on a 4.4 GB volume, about 20 days from full. Nothing reported it: the error went to the
server log only, and the pull below, the one place meant to notice, had never been set
up. `VACUUM INTO` now runs through `db.exec`. The owner's
Mac pulls the newest at 03:00 (`scripts/pull-backup.sh`, LaunchAgent
`com.flashcardapp.backup`), runs the full `integrity_check` where time costs nothing, and
keeps 30. Two places for two losses: copies on the volume cover a bad migration or a
mistaken delete, the pulled ones cover losing the volume.

The route uses its own `BACKUP_TOKEN` (the file holds every account, so no user's session
or API token may open it), sent in a header, compared in constant time, ten tries an hour
per address; without the variable it answers 404. **Failure is loud**: a failed pull, or a
server copy more than two days old, raises a macOS notification, because backups usually
fail by stopping quietly. Uploaded images are not included, and restoring is by hand.

---

## 15. Security

- **Sessions** are express-session cookies (30 days, `httpOnly`, `sameSite=lax`, `Secure`
  whenever the request came over HTTPS, so localhost still works) stored in
  SQLite (`sessionStore.js`), because the original MemoryStore lost every login on each
  container restart. **Every sign-in gets a new session id** (`signIn()` in
  `routes/auth.js` regenerates it): an id planted in a browser before sign-in would
  otherwise become a signed-in session its planter holds. **A password reset ends every
  other session and reset link** of the account, since a reset is how someone takes back
  an account whose password another person knows.
- **Every response carries** `X-Frame-Options: DENY` and `frame-ancestors 'none'`, so no
  other site can show the app in a hidden frame and steer clicks onto it (an admin's
  Delete); `nosniff`; `Referrer-Policy: strict-origin-when-cross-origin`, which keeps a
  reset token in the address out of requests to other sites; and in production HSTS
  (`middleware/securityHeaders.js`). There is no `script-src` yet: the config is an inline
  script and the client sets inline handlers and styles in many places, so a full policy
  is a change of its own.
- **Share-link tokens** are 128 random bits from `crypto.randomBytes`. They came from
  `Math.random`, whose state can be worked out from enough of its outputs and the next
  links predicted. Links made before stay valid.
- **Passwords** are bcrypt (cost 10). **Google sign-in** is a direct OAuth code exchange
  with `fetch`, not passport; its callback is rate-limited because each hit makes two
  outbound calls. `/api/auth/google` keeps a random `state` in the session and sends it to
  Google, and the callback refuses any other, once (`reason=state_mismatch`). Without it a
  page could send a signed-in user's browser through `?link=1` and then to the callback
  with a code from the attacker's own Google account, linking that account to theirs: the
  attacker could then sign in as them. A link also needs the session to be signed in as
  the account that asked for it when the callback arrives. **A Google sign-in never joins
  a password account** with the same email (`auth_error=google_email_has_password`): a
  password sign-up never proves its email, so someone could register yours first, wait
  for your first Google sign-in to join it, and still sign in with their password. The
  owner signs in with the password, or resets it by email (which ends the other person's
  sessions), and links Google in Preferences. The cost: a first Google sign-in to a
  password account, which used to just work, now takes that step. An email Google has not
  verified (`verified_email`) is refused (`google_unverified`).
- **The page's config cannot run code.** `serveApp` writes `window.APP_CONFIG` into a
  `<script>` tag, and it carries the share token and reset token from the URL and the
  user's name. `JSON.stringify` leaves `<` as it is, so
  `/reset-password?token=</script><script>…` ran its own script as whoever opened the
  link (found by the 2026-11-24 audit). `lib/inlineJson.js` writes `<` as `<`, which
  reads back the same.
- **Uploads are images by their bytes.** `/api/upload` once kept the uploader's file name
  and believed the type the browser stated, so an `.html` file sent as `image/png` was
  served from `/uploads/` as a page on this origin. Files are now held in memory, kept
  only when their first bytes are JPEG, PNG, GIF or WebP, and named by 24 random hex
  characters plus the extension those bytes give. `/uploads` serves only image
  extensions (and `.bin`, an old upload with no extension, which is a download), with
  `X-Content-Type-Options: nosniff` and `Content-Security-Policy: default-src 'none';
  sandbox`, so a file saved before the check cannot be opened as a page.
- **API tokens** are stored as SHA-256 and shown once (§13). The **backup token** is
  separate (§14).
- **Import cannot write into another account.** `POST /api/import` once resolved a
  parent as `idMap[old] || old`, so a row could name another user's class id and be
  inserted into it. Rows now attach only to parents created from the same file.
- **Push endpoints are checked** against known push services (Google, Mozilla, Apple,
  Windows): the endpoint comes from the browser, and otherwise any signed-in user could
  make the server post to an address of their choosing.
- **Server errors carry a `code`** the client translates (`error.<code>`), keeping the
  English `error` text for API clients. The server does not know the user's language on
  unauthenticated routes, and KnowledgeApp reads the text.
- **Admins are user ids in `ADMIN_USER_IDS`**, not emails and not a database column
  (§18b). A password sign-up does not prove it owns its address, so anyone could register
  an admin's email first; and no bug that writes to the database can make an admin.
  Everyone else gets a 404 from `/api/admin`, so the routes do not show they exist.
- **The book worker has its own token**, `PAGES_WORKER_TOKEN`, so no user's API token can
  spend another user's pages or take another user's book. Without the variable
  `/api/pages`, `/api/knowledge/jobs` and `/api/knowledge/worker` are a 404. With it plus
  a job's lease the worker writes cards as that job's user only (§13).
- **An uploaded book is checked by its first bytes** (`%PDF-`, a zip for EPUB and DOCX, no
  NUL byte for text), is at most 100 MB, is stored under a random name in
  `data/knowledge/`, is never served to a browser, and is deleted when its job ends.
- **Parameterized SQL only** (`?` placeholders), a rule in `CLAUDE.md`. `IN (…)` lists go
  through `lib/batch.js` in chunks, since SQLite caps bound variables per statement.
- **Production will not start without `SESSION_SECRET`** (`sessionSecret()` in
  `config/env.js`). The fallback is written in this repository, and production ran on it
  until 2026-11-24 because nothing complained. Changing the secret signs everyone out once.
- **Invites are limited to 20 an hour** per user: whether an invite finds someone tells
  whether that email has an account, so without a limit it could test a list of
  addresses. **A name finds someone only when exactly one account has it**; before, an
  invite to "Minh" went to whichever Minh the database returned first.
- **A card's image is deleted only when no other card shows it.** A card may name any
  upload, so deleting a card that named someone else's image deleted theirs; and a cloned
  class's cards point at the original's files, so deleting the clone's card broke the
  original. `unlinkUpload` looks for the file's name in other cards' data first; names are
  random, so the match is exact. A file whose last card goes with a whole class or lesson
  is left on disk, as before.
- **Still open from the 2026-11-24 audit:** no `script-src` in the page's CSP (above).

---

## 16. The client

### One file, organised by section

`app.js` is plain ES5-style JavaScript: `var`, function declarations, string-built HTML.
Everything is global. `state` holds the session and screen state; `store` is either
`SQLiteAdapter` (server) or `LocalStorageAdapter` (local), with the same methods.
`showScreen(id)` swaps screens; there is no URL routing, so the last list screen is saved
in `localStorage["fc-last-screen"]` and restored on load.
Each screen still opens at the top, but Back from a lesson to its class, or from a class
to Home, returns to where the list was (`scrollMemory`, keyed by screen and class or
lesson id). Every screen used to open at the top, so leaving lesson 240 of a 300-lesson
class meant scrolling about 30,000px back to it. The list renders after its data
arrives, so the restore keeps trying for up to 3 s and gives up the moment the learner
scrolls.

**Every string from a card or a user goes through `escHtml()`** before it reaches
`innerHTML`. LaTeX (`$…$`) is rendered by KaTeX after the HTML is in place.

**A display formula scrolls inside itself** (`.katex-display`, everywhere, not only on the
card faces), and option text, explanations and book passages break long words and URLs.
Before, a wide formula in a quiz question or explanation made the whole study screen
wider than the phone (measured in WebKit: 458px of page on a 390px screen), so every
drag panned the page. On the flashcard a sideways drag that starts on a formula wider
than the card scrolls the formula and does not grade: the two are the same gesture, and
the formula was graded instead of read.

**An inline formula that does not fit gets its own line** (`.katex-wide`,
`fitWideInlineMath()`). KaTeX lets inline math break only between its top-level pieces, so
one wide piece -- an argmin with a long subscript -- ran out of its quiz option into the next
column (2026-12-09). Such a formula now leaves the sentence and scrolls inside itself, as a
display formula does; one that fits stays in the line. It is measured after layout and again
when KaTeX's fonts finish loading, since before then the same formula measured 44px narrower
and fitted. The cost: it is not re-checked when the window is resized.

### i18n

`TRANSLATIONS.en` and `TRANSLATIONS.vi` are plain dictionaries; `t(key, vars)` looks a key
up with English as fallback, and `applyI18n()` fills elements carrying `data-i18n*`
attributes. Hand-rolled because i18next and FormatJS expect a build step. Plurals use a
`key_one` variant when `n` is 1 (English needs nothing more; Vietnamese has no plural
forms). `applyI18n` replaces only a button's last text node, so inline SVG icons survive
a language switch.

**Server messages are English, so Vietnamese never shows them.** `serverError()`
translates a response's `code` (`error.<code>`); without one it used to show the
server's `error` text, which in Vietnamese gave toasts like "Không lưu được: Not found".
In Vietnamese a codeless error now shows the translated fallback with its status, and
the validation errors a learner can trigger (cram name and test time, a vocabulary
selection) carry codes. English still shows the server's words, which say more.

**One word per idea in Vietnamese:** a card is *thẻ*, a tag is *nhãn* ("Gợi ý thẻ" read
as "suggest cards"); due is *đến hạn*; a leech is *thẻ khó nhớ* (plain "Khó nhớ" looked
like the Hard grade, *Khó*); the Know It grade and the session's known count are both
*Đã thuộc*; Flashcards and Quiz are *Thẻ ghi nhớ* and *Trắc nghiệm* everywhere. Markup
text, `aria-label` and `alt` carry `data-i18n`, `data-i18n-aria` or `data-i18n-alt`.

**Numbers and dates follow the app's language, not the phone's.** `appLocale()` returns
`vi-VN` or `en-US` and every `toLocaleString`/`toLocaleDateString` passes it. Left to the
browser, a phone set to English printed "1,234" and "Oct 19" inside Vietnamese
sentences, where a Vietnamese reader expects "1.234" and "19 Th10". Day-month order is a
translation (`chart.dayMonth`), not a locale call, so a year-of-study tip reads the right
way round. The one exception is the cram clock in English, which keeps the phone's locale so
the phone's 12/24-hour setting wins.

### Look

Two independent preferences: **theme** (Light, Dark, Match device) and **palette**
(Parchment and about twenty others), so every palette works in both modes and Match
device keeps working whichever palette is chosen. Palettes override only neutrals,
accent and card back; semantic colours (wrong is red) are shared. **Contrast is tested,
not eyeballed**: `tests/palettes.test.js` checks every text token at 4.5:1 or more on
every surface it sits on, in every palette and mode — too many pairs to check by hand.
Dark mode has a separate High contrast option rather than a more saturated default,
following GitHub and Material: saturated colour vibrates on grey, and near-white text
halates for readers with astigmatism.

The retype check's Correct / Try again line uses `--success` and `--danger`, and the test
covers them on `--card-back`. It used fixed dark-mode greens and reds, `#4ade80` and
`#f87171`, which measured 1.47:1 and 2.34:1 on the light card back. Nord and Everforest
in dark mode get a lighter `--danger`, because their card backs are light enough to
take the shared dark red under 4.5:1 (3.98:1 in Nord).

**Style** (Classic, Playful, Neo-brutalism; `prefs.style`, `data-style`, `applyStyle()`)
sits beside them. The style is the shape -- corners, border widths, shadows, type -- and
the colour theme the colours, so every palette works under every style. Playful has rounded type
(`ui-rounded`, SF Pro Rounded on an iPhone), 18px corners and a raised lip under anything
pressable that sinks when tapped. Neo-brutalism has ink outlines, hard offset shadows,
square corners and heavy headings; at night the ink turns to bone so the outlines still
lead. Classic is everything else in `style.css` and sets no attribute.

Playful and Neo-brutalism also have colours of their own, offered as **Style colours**, the
first Colour theme under a style (`palette: "own"`). They apply only while no
`data-palette` is set, so under a style even Parchment sets `data-palette="parchment"`, and
Style colours sets none; under Classic "own" means Parchment. Leaving Classic from Parchment
starts on Style colours; any other theme is kept. The shape rules draw from `--ink` (the
theme's text colour) and `--lip` (the border mixed toward text), never from a palette's
soft `--border` or blurred `--shadow`, so Neo-brutalism's outlines are dark on light themes
and pale on dark ones. High contrast works under any theme but hides on Style colours, which
has no high-contrast set. At first paint the inline script follows the same rules, and the
boot code restores the saved contrast before applying the style, which would otherwise clear
it. `tests/styles.test.js` checks the style colours at 4.5:1; the palette test already
covers every theme. The first version kept each style to its own colours, on the grounds
that sixty combinations were untested; the user asked for themes under styles, and since
a style only changes shape, the palette checks still hold. The cost: the style rules
override about twenty component selectors by name, so a new component keeps Classic's
shape under a style until it is added there. Neo-brutalism also repaints the bars that use
`--border` as their track, since solid ink made an empty bar look full.

**A scrolling column must not shrink its rows.** A flex column with `overflow-y: auto`
shrinks its children before it scrolls, down to their `min-height` (or to nothing for a
button). With a dozen classes, the sidebar's two-line names were squeezed to 40px and ran
into the next row (2026-11-26); in a short window, the dialogs' Add distractor and Choose
image buttons were cut to half height. Class rows, and every child of a dialog and its
body except the parts that scroll themselves, have `flex-shrink: 0`.
`tests/flex-squeeze.test.js` opens the long class list and every dialog in a tall window and
a short one and fails on any row that is shorter in the short one.

### Screens on a phone

Most study happens on an iPhone, and several decisions are about it:

- **No Back trap on iPhone and iPad.** A history entry kept for Back made iOS run its own
  edge-swipe-back onto a blank snapshot of the page. On iOS no entry is ever pushed and
  the app's own edge swipe (`SCREEN_BACK_BTN`) is the only Back; elsewhere an entry exists
  only while there is somewhere in-app to go back to (`syncBackTrap`).
- **A thumb gets 44×44 without the toolbar growing.** On a touchscreen (`pointer: coarse`)
  icon buttons are 44px boxes, which does not show since they have no border. Bordered
  chips would show it, so the Study now class picker, Archived and the class
  screen's filter pills keep their size and an invisible `::after` takes the tap out to
  44×44. A select takes no pseudo-element, so the sort selects grow to 44px, and so does
  the grid/list pair: its two 36px buttons touch and their tap areas would overlap.
  The `::after` is sized from its positioned ancestor, so each chip must be positioned
  itself: when Study now's gear (since removed) became a static grid item, its tap area grew
  to the whole button box and took every tap on the settings beneath it (2026-12-08), and the
  test still taps a settings row. For the same reason nothing else may use those chips' `::after`.
  Chromium's emulated touch does not match `pointer: coarse`, so
  `tests/touch-targets.test.js` sets the pointer type at launch.
- **A due lesson row says it once.** Its "N due" badge stands alone; the line under it
  that said "N cards due for review" again, in amber at 3:1, is gone, so a due row is a line
  shorter. A lesson not yet due keeps its grey "Next review in 3d".
- **No trash can under the thumb.** Class cards, class list rows and a lesson's cards show
  Edit and a ⋯; pin, archive, ⚑ and Delete (last, in red) are in the menu (`rowMenuHtml`,
  `classActionsHtml`). On a phone those icons are always visible, so Delete had sat on every
  card where a scrolling thumb lands. An open menu lifts its row above the next one, since a
  hovered card's transform makes it a stacking context that the next card painted over.
- **Each list screen has one filled action.** The class screen's is Study class, every
  lesson in Study Setup (`openSetup` with the class's lessons, as for a selection); the
  lesson screen's is Study, placed before Quiz · N. "+ Lesson" moved into the class's ⋮:
  it was the most prominent button on a screen whose lessons mostly arrive from
  KnowledgeApp, and there was no way to study the class short of selecting every lesson.
  Under 480px a class name wraps to two lines like a lesson title; it had ended "Learni…".
- **Small text says something or is not there.** Meta text under lessons and cards is 12px,
  not 11. A lesson with no card learned yet shows no mastery bar: "0% mastered" under an
  empty bar sat on every row and hid the lessons that were moving; the class's own bar at
  the top still shows. A moving lesson puts "% mastered" at the end of its bar, not on a
  line of its own. A card in a lesson has one line of what has happened, "Next review in 3d
  · studied 2d ago", and none when it is new, since its New pill says so. "Last seen" is
  gone: it changed when a card was only shown, which read as studied beside "Last studied:
  never".
- **The sidebar lists screens; actions sit where they act.** Home's + opens New Class and
  Import file: on a phone import had been an upward arrow that read as share or export,
  and both are rare once classes arrive from KnowledgeApp. Select, a mode rather than a
  place, left the sidebar for the Your Classes toolbar beside Archived, where it also
  shows on a phone (the header had hidden it there).
- **The class screen reads as a book's contents page** (`classHeadHtml`, 2026-12-09). Above
  the class's mastery bar, one sentence says where the reader is: the first lesson in book
  order with cards due, new, or still being learned ("Lesson 6 of 20 · You're in Momentum.
  18 cards there are due."; due counts before new, new before learning), and a Continue the
  book button opens Study setup on that lesson with its time at the median card pace. The
  same lesson's row is outlined in the list, and every row is filled with green ink from the
  left by its share of mastered cards, so the list reads like a contents page marked as
  you read. With nothing left, the sentence says the book is done and there is no button.
  Sort, Select, the format filter and Chapters / Concepts work as before; the head follows the
  format filter. Local mode, with no scheduler counts, shows no sentence.
- **Home's card is a daily ritual, not a board** (`homeRitualCard`, 2026-12-09). One centred
  column, at most 680px: the date, a 120px goal bar, the goal as the headline ("13 more to
  reach your daily goal"), then Study now's two halves in the order they run ("First 104 to
  review · ~24 min · Quiz", "Then 61 new · ~9 min · Deep Learning"), reviews always on the left, the first outlined and
  each as wide as its share of the cards, then one Study now button with the total time.
  With both halves, each is a radio for Study order: clicking one saves it as first and moves
  the outline and the First / Then labels to it. The halves keep their places, reviews on the
  left; swapping them on a click felt jumpy. New
  cards are named by the top class of Learn priority that still has new cards. Streak, time a
  day over the window and cards mastered are one line at the foot, beside Study settings ›;
  the metric settings still hide each of them, but the gear is only on the Dashboard, beside its period pills. Done,
  capped, no cards and a session to resume take the headline's place with their usual
  wording. The tiles made Home something to read before starting; the user picked this from
  four directions (a forgetting curve, a concept map, this, a bookshelf). The cost on Home:
  no week dots, above-average run or mastery bar, and since 2026-12-10 the Dashboard has
  none of them either; its study-time sparkline is one of its charts. The goal-met burst came back the same day: `goalSparkOnce` takes Home's met
  goal bar as well as the Dashboard's ring and bursts from the bar's middle, so the bar does
  not clip (no `overflow: hidden`) and its fill is `.ritual-goal > i`, not the burst's dots. The column's grid is `minmax(0, 1fr)`: an auto track grew to
  the halves' nowrap text and pushed a phone sideways. `tests/home-ritual.test.js`
- **The Dashboard is its charts and nothing else.** It had three tabs: Overview (the hero
  card with Due now, and Needs attention), Charts and Lessons (every lesson in a sortable
  table). The user asked on 2026-12-10 to drop Overview and Lessons: Home's ritual card
  already says what to study, a lesson's stats open from its class, and the tables were a
  second way to the same place. So the screen opens on the period pills and the charts, the
  study-time tile among them, with the metric settings' gear (`#btn-dash-metrics`) at the
  end of the pills; it was in the hero card, the only way into those settings. With the
  table went `lessons` on `GET /api/stats/dashboard` and `lessonBreakdown` and
  `strugglingLessons` on `/analytics`, which only it read. The hero card's code went the
  same day (`streakTimeHeroCard` and its tiles: week dots, above-average run, Due now,
  library, the achievements row, the old Study now button), with its styles and strings;
  Home's ritual card and the Dashboard's study-time tile are what is left of it.
  `tests/dashboard-tabs.test.js`
- **The Dashboard has no CSV export.** Its header was Back, the title and Export CSV (90
  days of answers as `study-export.csv`), the first control on the screen for a file nothing
  read. It was removed with its route, `GET /api/stats/analytics/export`; flashcards still
  export as JSON per class or lesson.
- **An empty Study chart is one row, and names the period.** Every chart on the Dashboard
  is drawn over the period pill's window, so "No study data yet" beside a study history, and
  "No cards in SRS yet" beside cards due, were false: there was nothing *in the last 60
  days*. Each now says what is missing from that window ("No new cards in the last 60
  days") on its title's row, so seven empty charts no longer stack as 70px boxes. Chart
  titles and KPI labels are 12px; the SVG axis numbers are left at the chart's own scale.
- **Achievements keeps every badge on a phone, at 12px.** The page is long (35 badges, two
  to a row), and hiding the ones not started or dropping descriptions to three columns were
  both previewed; the user kept the full shelf and only raised the description and progress
  from 11px to 12px and the group filters to 44px on a touch screen. A touch size written
  before a plain rule with the same selector loses to it; a test now checks for that.
- **Vocabulary and Updates are titled as the sidebar names them**, "Vocabulary"/"Từ vựng"
  and "Updates"/"Cập nhật", instead of "Vocabulary inbox" and "Changes from KnowledgeApp"
  under a differently named link. Empty, each shows the sidebar's icon, a title ("No saved
  words yet", "You are up to date") and how things get there; the vocabulary intro is
  hidden then, since it would say the same. A failed Updates load has its own element
  (`#upstream-error`) rather than writing the error into the empty state's text.
- **A flashcard flips by fading, not turning.** The faces cross-fade in place over 0.2 s.
  The 3D turn it replaced swung a card as wide as a desktop window through space, its edges
  sweeping the screen and the near one swelling toward the eye; the user found it
  headache-inducing and, from a preview of a lighter turn, a vertical turn, a fade and no
  motion, picked the fade, on every screen size. A new card still shows its front at once:
  `fc-no-anim` turns the fade off around the un-flip, or the old back would fade out over
  the new card's answer. `tests/fc-flip-fade.test.js`
- **Vietnamese runs longer than English**, so a row of controls must wrap rather than
  squeeze. On Home "Lớp của bạn" shared a row with "Sắp xếp theo" and a select sized to
  "Hoạt động gần nhất", and became one word a line (81px tall at 375px, measured). The
  heading no longer wraps, the row does, and under 430px "Sort by" is for screen readers
  only.
- **A class's lessons are grouped by chapter in book order.** KnowledgeApp names a lesson
  "<chapter> — <topic>", and at 375px the chapter repeated on every row and two
  always-visible edit and delete buttons left the topic as "1. Introduction — Lear…". In
  Book order the chapter is now a heading over its lessons, with its cards and mastered
  share summed from the lessons' bars, and each row shows only the topic, wrapped to two
  lines; a lesson with no " — " is its whole chapter. Any other sort scatters a chapter,
  so it shows full names and no headings, and a class with no chapter names never gets
  them (`lessonsGroupByChapter`). Edit and delete sit behind one ⋯ (opening upward near
  the bottom of the screen) and the score moved to the meta line, so the title has about
  80% of the row. Three layouts were previewed; this one cost an extra tap to edit.
- **The study header is centred on the card.** Its progress bar sat between Exit and the
  right-hand control as a flex item, so its centre followed their widths: 20px right of the
  card in a quiz (Exit against a 25px score) and 17px left in flashcards (against a 100px
  Shuffle). Under 600px the header is three columns, the sides equal (1fr 2fr 1fr). Shuffle
  has since moved into the ⋯ menu that took its place.
- **Study screens on a wide screen span the window** (1024px and up): the card, its
  translation and explanation, Prev/Next, the quiz and the hint caption drop their
  600px cap, the card grows to 340px tall, and quiz choices sit two to a row (true/false keeps
  its own row). The learner prefers full-width desktop screens to a centred column; two
  layouts were previewed, and stacking everything at full width won over the card on the left
  with the memory strip as a 360px column on the right.
  On 2026-12-03 the learner found that too wide on a large monitor: the eyes swept edge to edge
  between the question and four tiles. Study settings (the quiz's ⚙ menu and the flashcard's
  ⋯ menu) now has a **Width** choice, Narrow 720px, Medium 960px or Wide (the whole window, as
  before), stored per device in `localStorage["fc-study-width"]` and set as `data-study-width`
  on `<html>`, so one choice covers both study modes. Medium is the default because it keeps
  four quiz tiles in one row (about 230px each) while halving the eye travel; Narrow puts the
  tiles two by two. The column, the memory strip and the answer sheet (`--quiz-col`) all
  follow it; the strip carries `width: 100%`, because the auto side margins that centre it in
  the screen's flex column otherwise shrank it to its dots (it shipped that way for an hour).
  A slider (640 to 1400px) was previewed too; three fixed widths won as one click
  with nothing to fine-tune. Below 1024px nothing changes.
- **List screens on a wide screen span the window in columns** (1100px and up): the class,
  lesson and Updates screens were a 1040px column centred by padding and now keep a 28px
  margin like Home. A class's lessons are a grid like Home's classes (3 columns at 1920px),
  a lesson's cards sit two to a row, read across so book order holds, and chapter headings
  take a whole row. One column at full width was the other option previewed: at 1920px it
  put each definition on one long line, far from its edit icon. Home was previewed too and
  kept as it was.
- **A shared class on a wide screen** (the page a share link opens, 1100px and up) shows its
  lessons as a grid of smaller tiles than the class screen's, 4 columns at 1440px, so a whole
  book fits without scrolling; those tiles are only a title and a card count. The class
  screen's 3-column grid was the other option previewed.
- **Stats on a wide screen is two columns** (1100px and up): the four numbers, which now
  share their row instead of sitting in the left corner, and the difficulty bars on the
  left; the weekly accuracy chart on the right. Bars 1,400px long were hard to compare.
  The Dashboard already spanned the window like Home and was left as it was.
- **Vocabulary and Achievements on a wide screen span the window** (1100px and up), where
  they were 900px columns. Saved words are word cards (below); each achievement group is a row
  like Study Setup, its name and count on the left and its badges beside it. A wider badge
  grid with the names above each group was the other option previewed.
- **The grades are the bottom row** of the flashcard screen, the Prev/Next arrows the row above.
  Prev/Next used to be the bottom row, 8px under Confident: a slip skipped a card
  ungraded, and on the last card the same spot is Finish. Landscape keeps one row.
- **Home reloads when the app comes back** after the UTC day changed or after 10 minutes
  away (`homeStaleOnReturn`). iOS reopens an installed app as it was left, so Home kept
  yesterday's due count and streak past the 07:00 rollover in Vietnam. A quicker glance
  away does not reload, and neither does a return with a dialog open.
- **The edge swipe closes an open dialog first**, through the same unsaved-changes guard
  as the dialog's Cancel. It used to ignore dialogs and go back behind them: the screen
  under an open card editor changed, and the editor's Save still wrote to the lesson that
  was no longer shown. The flashcard screen is the one screen it never leaves, because a
  swipe that starts at the edge there is also a swipe to grade.
- **Chart values answer a tap.** Exact numbers were only in hover titles, which a phone
  never shows. Every column of a column or line chart has a transparent, full-height hit
  area (a 2px bar, a 6px dot or a zero with no bar at all was nothing to tap), and grade
  segments and year-of-study days carry the same `data-tip`. A tap writes that text into a line
  under the chart and outlines what was tapped; the `<title>` stays for a mouse.
- **A focused field is blurred before the next card hides it.** Hidden while it had focus
  (Flashcard & Write's answer field, when a gap-fill passage came next), the field closed
  the iPhone keyboard without a blur, and the home-screen app kept the keyboard's shorter
  viewport: the sticky grade row stayed about 300pt up, over the passage's word bank, until
  the app was reopened. `renderFlashcard` now blurs it first; Write mode focuses its field
  again in the same task, so on a word card the keyboard does not drop and come back.
- **Haptics** use `navigator.vibrate` on Android; iOS has no Vibration API, so on iPhone
  the app clicks the label of a hidden `<input type="checkbox" switch>`, which plays a
  system tick on iOS 18+. Every tick is the same strength, so a pattern becomes a count.
- **Answer sounds** are synthesized with Web Audio (a two-note marimba for right, a low
  knock for wrong), only where the app judges the answer. A self-graded flashcard stays
  silent: a "wrong" knock on the learner's own Learning would read as the app disagreeing.
- **Dialogs** set `inert` on everything behind the top one rather than trapping Tab, which
  covers keyboard, pointer and screen reader in one attribute sweep.
- **The card face turned away is `inert` and `aria-hidden`.** A flip only fades the back
  out of sight, so VoiceOver read the answer before the flip. `setFlashcardFaces` sets both
  on whichever face is hidden: `inert` keeps Tab and taps out, `aria-hidden` covers readers
  that do not honour `inert`. Speak (P) still works, because a script's `click()` is not a tap.

### Preferences

Each page is shown by its own CSS rule keyed on `#modal-preferences[data-page]`, so a new
page needs one; Your feedback first shipped without it and opened blank, and a test now
checks every page has its rule.

A list of topics in three groups: **Study** (Daily plan, Memory, Reminders), **App**
(Appearance, Sound & speech, Language) and **Account** (Your feedback, Account & data; the
group hides in the offline app). Language is an EN / VI switch in the list itself, with no page,
since one choice did not need one. Daily plan, Reminders and Appearance show their current
value on the row ("20 a day", "20:00", "Dark"), read from the form so it follows a change at
once; a second summary line under every topic was tried on 2026-10-08 and dropped as clutter.
Show tutorial is a plain link under the list. On a computer the chevrons go, since the page
is already open beside the list.

Each page sets its settings in bordered cards with small section names (Appearance: Display,
Colour theme; Daily plan: Busy days; Sound & speech: When you answer, Read aloud). A hint
sits under its own label, and the control sits beside that block; when it does not fit, it
drops below instead of squeezing the hint into a one-word column. High contrast shows only
in dark mode, the one mode it changes. Colour themes are small previews of the palette's page
and accent: ten show, the rest wait behind More colours (n), and a chosen one from the rest
always shows.

The list **saves as you go**: 0.3 s after a tap, 0.8 s after typing, nothing sent when
nothing changed. There is no Cancel, so a regretted change is undone by hand.

**One bad field holds back only itself.** A Max reviews that is not a whole number keeps
its saved value and shows its error, and every other change still saves. It used to stop
the whole save, so nothing else stuck, and closing the dialog dropped every change.

**Read aloud** uses the device's own voices (Web Speech API). Which language a card is read
in comes from its writing: kana is Japanese, Hangul Korean, Chinese characters Chinese,
Vietnamese-only marks Vietnamese. Plain Latin text follows the app's language when the device
has a Vietnamese voice, else English, because the writing cannot tell French from English.
Kanji with no kana reads as Chinese. When the device has no voice for that language, a toast
says so and nothing is read: an English voice reading Japanese was the old fallback, and it
helped nobody.

Sound & speech lists a **voice per language**: the app's language, English, and any language
the speaker has read on this device. A Mac has 43 English voices, of which 35 are joke voices
(Bubbles, Zarvox) or the robotic Eloquence family (Eddy, Grandpa) repeated per accent; those
never appear (`JUNK_VOICE_RE`). Of the rest, the best of each accent is shown (home accent
first, at most four), and the others wait behind More voices. Quality is read from the
voice's name: Premium, then Enhanced, then Natural, Neural or Google. Automatic, the default,
takes the best tier, the home accent breaking ties. Tapping a voice plays a sample and keeps
the choice in this browser's storage, not in preferences: another device has other voices.
A language with one usable voice shows just that voice. The user chose these chips over a
drop-down, which cannot be heard before choosing, and over a long-press on the speaker,
which nobody finds (decisions.md, 2026-12-07). `tests/tts-voices.test.js`

---

## 17. Reminders

Web push, two kinds, each at most once a day (`lib/reminders.js`):

- **Daily**, at the learner's chosen local time (20:00 by default), only when cards are due
  **and** nothing has been answered since local midnight. A reminder on a day with nothing
  to do, or after studying, teaches people to ignore the next one.
- **Streak saver**, only when skipping today would actually end the streak (rest days
  count). It goes at 21:00 local or 22:00 UTC, whichever is earlier, so it always lands two
  hours or more before the streak's UTC day ends, and its text names no hour.

The server checks **once a minute** in the web process and sends within the hour after the
target; `reminder_log` makes each send once. A queue or cron service was not worth it for
one process on one machine; the cost is that a restart longer than an hour skips that
day's reminder. VAPID keys come from the environment or are generated once into
`app_secrets`, because they must outlive restarts or every subscription stops working. On
iPhone, push works only for a Home Screen web app, and the setting says so.

---

## 18. Sharing, export, import

- **Share links** (`class_share_links`): anyone with the token can view a class; a signed-in
  user can clone it into their account. **Invites** share a class with a user found by
  email, or by name when only one account has it (20 an hour, §15), who can clone it.
  Clones copy content, never progress or pins; an image card's clone shows the same file.
- **Export** (classes, lessons or cards as JSON) is content only; the class **Import file**
  reads it back. **Full backup** (Preferences → Account & data, `GET /api/export`) carries
  every class, lesson, card, attempt and schedule. Restoring it is not in the UI yet:
  import only ever adds, with new ids, so restoring into the same account would duplicate
  everything, and whether restore should add or replace is undecided.
- **Bulk paste** reads `term | definition` lines (a tab when a line has no `|`, for
  spreadsheet pastes; `|` inside `$…$` keeps its meaning) and lists every skipped line with
  a reason.

---

## 18b. Plans, pages and the admin page

A plan is a monthly allowance of **pages**: pages of a book turned into cards. Nothing
else is limited; studying, adding cards and syncing from KnowledgeApp cost nothing. The
book-to-cards worker takes books from the queue in §13 and spends pages through the calls
below; until it runs, pages move only when an admin moves them.
There is no payment either: an admin sets each plan by hand. The prices are the ones
fixed in KnowledgeApp's `docs/launch-roadmap.md`.

| Plan | Pages | Price |
|---|---|---|
| Free | 150, once | $0 |
| Tier 1 | 500 a month | $7 |
| Tier 2 | 1,500 a month | $14 |
| Tier 3 | 3,000 a month | $24 |

The rules live in `server/lib/plans.js`, which takes the database as an argument so
`tests/plans.test.js` runs them on an in-memory one.

- **A month starts on the day the plan started**, not on the 1st. A plan given on the 17th
  resets on the 17th, and the 29th–31st fall back to a short month's last day. App stores
  and RevenueCat count subscriptions this way, so real billing can take over without moving
  anyone's reset day. The cost: the admin page cannot say "this month" for everyone at once.
- **Free is 150 pages once and never resets.** It counts every page ever used on Free, so
  a paid plan that expires back to Free does not bring another 150.
- **An upgrade starts a new month at once**, and pages used before it do not count against
  the new allowance. **A downgrade waits** for the current month to end (`pending_plan`,
  `pending_at`). Choosing the current plan again only changes its end date and cancels a
  waiting downgrade.
- **An end date** (`expires_at`, 00:00 UTC on the chosen day) returns the user to Free.
  Expiries and waiting downgrades are applied the first time the plan is read after they
  come due, written back, and logged in `plan_changes` with no admin (`note` "expired" or
  "scheduled"). Nothing runs on a timer.
- **Every use of pages is a row** in `page_ledger`, and the pages left are always summed
  from it. A `job` row is a book: the worker **reserves** its pages when it accepts the book
  (`POST /api/pages/reserve`, `402` with `needed`, `remaining` and `resetsAt` when it does
  not fit), then **commits** (`/commit`) when the deck is made or **refunds** (`/refund`)
  when it fails. All three are keyed on `jobId`, so a retried call does not charge twice.
  A book longer than the pages left is refused whole; a deck cut off halfway would be worse
  than none.
- **A reservation nobody settles stops counting after 24 hours** (`RESERVE_TTL`), so a
  worker that crashed mid-book does not eat the allowance. Committing it later is refused
  (`reservation_expired`): the user was already shown those pages as free again.
- A `reserve` for a job whose row was refunded charges it again on that row: a retried
  book is not free. Any other repeated reserve is answered `again` and charges nothing.
- An `adjust` row is an admin's change by hand, for the hand-run pilot. It may take more
  than is left; the user then sees 0.

**My plan** (sidebar, server mode) shows the pages left with the reset day or "once" for
Free, the four plans with the current one outlined, and the ledger as "Pages used". A
reservation older than a day shows as returned, matching the count.

**My books** (sidebar, and Book to cards in Home's New menu) is where a user turns a book
into cards (§13, `knowledge_jobs`). Both entries appear only when `GET /api/knowledge/jobs`
answers, so a server without `PAGES_WORKER_TOKEN` shows neither; the sidebar badge counts
books waiting or running. The page has a drop box (or Choose a book), the pages left as
on My plan, and one row per book. A chosen book is not sent yet: the drop box becomes a
short form with the book's name (from the file), the card language and notes, and Make
cards sends it. The language and notes start as the last book's, since a reader usually
wants the same again. Each row shows the name, with a chip for a chosen language and one
for notes (the notes in its tooltip):
- **Waiting**, with Cancel;
- **Making cards**: the five steps in a row (read, write, clean, lessons, sort and send),
  read from the `n/5 <stage>` prefix KnowledgeApp's workflow puts on each step ("sending
  cards" is step 5's last part). Under each step its time: how long a finished one took
  (from `step_started`, §13), "running · 40 min" for the current one, and "~36 min" for one
  still to come. Below, the current step's parts as chips (Write definitions ✓, Merge
  duplicates 1,000/1,449); a part that runs only sometimes (translate, split) shows only
  while it runs. Then one bar for the whole book, "43% overall", the time left, the time
  so far and the pages, and Stop.

  The overall % weights each part by its share of a measured run (a 520-page book, about
  1 h 55 min): read 7, define 8, merge 41, trim 1, ground 32, lessons 9, order 1, send 1.
  Inside a part the units done of total move it. The time left is the time so far scaled
  by the % still to do, shown only after 3% and a minute, since a guess from the first
  seconds is noise; the % never goes back for a job while the page is open, and stops at 99
  until the book is done. These weights are one book's: a book with many more cards to
  merge will run behind its estimate;
- **Done**: pages and date, with Open class;
- **Failed**: pages returned and the error, with Try again while the book is still stored;
- Delete on every finished, failed or cancelled row.

**A YouTube link** goes into the field under Choose a book (Add, or Enter), or on a desktop
is pasted anywhere on My books that is not into another field. Either opens the same form,
labelled "YouTube · <link>", with the name left empty (the placeholder says the video's title
is used). A link that is not YouTube's says so; other pasted text is left alone. Paste anywhere
came first, alone, and did nothing on a phone, which has no ⌘V and pastes only into a field;
the field fixed that (decisions.md, 2026-12-07). The field sits inside the drop box's
`<label>`, which does not pass a tap on a control inside it to the file picker. A link's row has a YouTube (or YouTube playlist) chip with the
link in its tooltip; one made from automatic captions adds an amber Auto captions chip and a
line asking the reader to check names and formulas, and a playlist lists which videos used
them and which were left out for having no captions. An unreadable notice shows nothing.

It reloads every 5 seconds while a book is waiting or running and the page is open. Upload
errors (over 100 MB, not a real PDF/EPUB/DOCX/TXT/MD, five already waiting) are said in the
user's language. `tests/books-ui.test.js`.

**Admin** (sidebar, only for `ADMIN_USER_IDS`, §15) shows:
- counts of registered users and of users **active** today (since 00:00 UTC), in 7 and in
  30 days, each with its share of registered. Active means at least one answered card:
  signing in alone does not count. An index on `attempts(created_at)` keeps these
  counts from scanning the table per window;
- a 12-week chart of registered users and users active each week;
- users by plan;
- the newest 200 users, searchable by email, with join date, last answer, answers in 30
  days, classes and cards (archived classes and their cards left out), plan, end date or
  waiting downgrade, and pages used. **Change plan** takes a plan, an optional end date and
  a note; **Pages ±** takes a whole number (negative takes pages) and a reason, and warns
  when it takes more than is left. Suspended users are left out of the counts, the chart
  and users by plan (§18c).

## 18c. Suspending and deleting accounts

An admin can take an account away in two steps, from the user table on the admin page.
**Suspend** comes first and removes nothing; **Delete** works only on an account that is
already suspended, so the step that cannot be undone always follows one that can. The
rules are in `server/lib/accounts.js` (`tests/accounts.test.js`), the routes are
`POST /api/admin/users/:id/suspend | restore | delete`, and the log is
`GET /api/admin/accounts/log`. Neither step works on your own account or another admin's
(`is_admin`): an admin is named in `ADMIN_USER_IDS`, and nobody should be able to lock the
only admin out from the page.

**Suspending** sets `users.suspended_at` (with who and why) and nothing else changes in the
user's data. Its effects:
- **Every session ends.** The user's rows in `sessions` are deleted at once, and
  `sessionGuard` (`middleware/auth.js`, after the session middleware) reads the account on
  every signed-in request. The second is needed because a request already in flight can
  write its session back after the delete. It also signs out a session whose account was
  deleted. It costs one primary-key read per request.
- **Signing in says why, but only after the right password** or a Google sign-in that
  succeeds: `403 accountSuspended`, "This account is suspended. Contact the admin if you
  think this is a mistake." A wrong password still gets the usual error, so guessing
  passwords does not reveal that an account is suspended. The reason the admin wrote is
  never shown to the user.
- **No password reset.** Waiting reset links are deleted, a new request sends nothing, and
  a link that slipped through is refused.
- **API tokens answer `403 account_suspended`**, so KnowledgeApp's sync stops.
- **The book worker's reserve answers `403 account_suspended`.** A book already running still
  commits or refunds as usual.
- **No reminders.**
- **Share links answer `linkUnavailable`**, "This link is no longer available", and work
  again on restore, because the link rows stay. Copies people already made are theirs.
  Class invites are not touched.
- **The email stays taken**, so nobody can register it while the account is suspended.

**Restore** clears `suspended_at`. The plan, the pages and the share links come back
exactly as they were; the sessions that ended do not, so the user signs in again.

**Delete** needs the account's email typed in the dialog. The server checks it too
(`email_mismatch`), so no request without it can delete. It deletes the `users` row, and
foreign keys cascade to everything else: classes, cards, answers, sessions, tokens,
reminders, the plan and the page ledger. Kept: the `account_actions` lines (email, by whom,
why, when), with the pages the account used as one number on the delete line, so totals
of pages used do not drop. Uploaded images are not tied to a user and stay on disk. The
email is free to register again.

On the admin page, suspended users stay in the table with a red **Suspended** pill and a
line "Suspended {date} by {who}: {why}", and get **Restore** and **Delete…** instead of the
plan buttons. A filter shows All, Not suspended or Suspended, with counts. The stats leave
suspended users out (registered, active, the chart, users by plan), and a line under them
says how many are suspended. Below the table, the **Account log** lists the last 50
actions, with "(deleted)" beside accounts that no longer exist. On a phone both tables
scroll sideways inside their own cards. Each panel is a one-column grid set to
`minmax(0, 1fr)`: with the default auto column, the log's table, which sits inside
`#admin-log` rather than directly in the panel, widened the column and ran past the card.

---

## 19. Testing

Tests are `node:test` files in `tests/`, some driving a real browser through Playwright
(Chromium, or WebKit for iPhone behaviour). Run everything with:

```bash
node --test --test-reporter=tap tests/*.test.js
```

Patterns used throughout:

- **Client functions are extracted from `app.js` by text**: from
  `"\nfunction " + name + "("` to the next `"\n}\n"`, then run in a `vm` context with
  stubs for what they call. A function with a nested `}` at column 0 would break this,
  so client functions keep their closing brace as the only one at the margin.
- **Wiring is pinned by regex** where the harness reimplements a delegate: the test's copy
  and a regex over the real source must both hold, so the two cannot drift.
- **Server tests start the real app** on a temporary data directory and stub sign-in with
  an `x-user` header.
- **Layout is measured, not described**: tests load the real `style.css` into a browser at
  phone and desktop widths and assert positions (`end-layout`, `home-header-phone`).
- **Invariants that fail silently have a test that fails loudly**: open statements stay at
  zero (`statement-finalize`), the rollup equals a rebuild (`attempt-daily`), two servers
  cannot share a data directory (`db-lock`), WAL is really on (`wal-journal`), every
  palette passes contrast (`palettes`).

---

## 20. Keeping this guide current

This guide is ingested into KnowledgeApp as the book **FlashcardApp Guide** and studied as
a class in FlashcardApp itself. KnowledgeApp's nightly job refreshes that book at 02:00
when the committed guide has changed since its last refresh, updating cards in place so
their progress is kept. So a change to how the app works is not finished until this guide
says so, in the same commit series as the code; `CLAUDE.md` maps code to sections.

A rule alone was not trusted to hold, so `tests/guide-sync.test.js` reads git history:
since the guide was added, every commit that touches `client/`, `server/`,
`docs/features.md` or `docs/decisions.md` must be followed by a commit that touches this
guide, or the suite fails. A pure refactor opts out with a `Guide: unchanged` line in its
commit message. A forgotten update is repaired by a later guide commit, never by
rewriting pushed history. The cost: the check knows a guide commit happened, not that it
describes the change -- that part still rests on whoever writes it.
