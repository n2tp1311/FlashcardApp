"use strict";
// Saved words from outside the browser: POST /api/vocabulary takes a personal API token as well
// as the session, so scripts/picco-vocab.js can send words clipped on an e-reader.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const Module = require("module");
const express = require("express");

const root = path.join(__dirname, "..");
const dbFile = path.join(root, "server", "db.js");

// The real schema and migrations, in memory: db.js opens data/flashcards.db and clears its
// lock, which must not touch a running dev server's database.
const realLoad = Module._load;
Module._load = function(request, parent, isMain) {
  if (parent && parent.filename === dbFile) {
    if (request === "node-sqlite3-wasm") {
      const { Database } = realLoad.call(this, request, parent, isMain);
      return { Database: class extends Database { constructor() { super(); } } };
    }
    if (request === "fs") return { ...fs, rmSync() {}, mkdirSync() {}, existsSync: () => true };
    if (request === "./lib/dbLock") return { claim() {}, hold() { return function() {}; } };
  }
  return realLoad.call(this, request, parent, isMain);
};
const db = require(dbFile);
Module._load = realLoad;

function stub(rel, exports) {
  const file = require.resolve(path.join(root, rel));
  require.cache[file] = { id: file, filename: file, loaded: true, exports };
}
stub("server/middleware/auth.js", {
  requireAuth(req, res, next) {
    if (!req.get("x-user")) return res.status(401).json({ error: "Not authenticated" });
    req.session = { userId: req.get("x-user") }; next();
  }
});
const { hashToken } = require(path.join(root, "server/middleware/apiToken"));
const { parseClippings } = require(path.join(root, "scripts/picco-vocab.js"));

const server = express();
server.use(express.json());
server.use((req, _res, next) => { req.session = {}; next(); });
server.use("/api/vocabulary", require(path.join(root, "server/routes/vocabulary.js")));

db.exec("INSERT INTO users (id, email, name) VALUES ('u1', 'a@x', 'A'), ('u2', 'b@x', 'B')");
db.prepare("INSERT INTO api_tokens (id, user_id, name, token_hash, prefix) VALUES ('t1', 'u1', 'picco', ?, 'fc_')").run(hashToken("fc_tok"));

let base, listener;
test.before(() => new Promise((ok) => { listener = server.listen(0, "127.0.0.1", () => { base = "http://127.0.0.1:" + listener.address().port; ok(); }); }));
test.after(() => listener.close());

const save = (headers, body) => fetch(base + "/api/vocabulary", {
  method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body)
});
const owners = word => db.prepare("SELECT user_id FROM vocabulary_requests WHERE selected_text = ?").all(word).map(r => r.user_id);

test("a valid token saves the word to the token's owner, and the same clip again is a duplicate", async () => {
  const word = { selected_text: "laconic", context_text: "Dune — Book One, p. 12" };
  assert.equal((await save({ authorization: "Bearer fc_tok" }, word)).status, 201);
  assert.deepEqual(owners("laconic"), ["u1"]);
  assert.equal((await save({ authorization: "Bearer fc_tok" }, word)).status, 409);
});

test("a wrong token, or the worker's lease, saves nothing", async () => {
  assert.equal((await save({ authorization: "Bearer nope" }, { selected_text: "vex" })).status, 401);
  assert.equal((await save({ authorization: "Bearer fc_tok", "x-knowledge-lease": "l" }, { selected_text: "vex" })).status, 401);
  assert.deepEqual(owners("vex"), []);
});

test("the session still saves, and another user's word is not a duplicate", async () => {
  assert.equal((await save({ "x-user": "u2" }, { selected_text: "laconic", context_text: "Dune — Book One, p. 12" })).status, 201);
  assert.deepEqual(owners("laconic").sort(), ["u1", "u2"]);
});

test("CrossPoint's My Clippings.txt becomes word + book, chapter and page", () => {
  const raw = "﻿Dune (Frank Herbert)\n- Your Highlight on Page 12 | Book One | Added on Monday, March 2, 2026, 09:15 PM\n\nlaconic\n==========\n" +
    "Notes (Me)\r\n- Your Highlight on Page 3\r\n\r\nquiet  word\r\n==========";
  const clips = parseClippings(raw);
  assert.deepEqual(clips.map(c => [c.selected_text, c.context_text]),
    [["laconic", "Dune — Book One, p. 12"], ["quiet  word", "Notes — p. 3"]]);
  assert.notEqual(clips[0].key, clips[1].key);
  assert.deepEqual(parseClippings(""), []);
});
