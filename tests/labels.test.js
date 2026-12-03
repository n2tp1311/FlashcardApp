"use strict";
// KnowledgeApp sends each linked card's labels (kind and style); they are stored per card.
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
  requireAuth(req, res, next) { req.session = { userId: req.get("x-user") }; next(); }
});
stub("server/middleware/apiToken.js", {
  requireApiToken(req, res, next) { req.userId = req.get("x-user"); next(); },
  hashToken: (t) => t
});

const server = express();
server.use(express.json());
server.use("/api/integrations/knowledge", require(path.join(root, "server/routes/integrations.js")));
server.use("/api", require(path.join(root, "server/routes/cards.js")));


db.exec(`
  INSERT INTO users (id, email, name) VALUES ('u1', 'a@x', 'A'), ('u2', 'b@x', 'B');
  INSERT INTO classes (id, user_id, name) VALUES ('k1', 'u1', 'Convex'), ('k3', 'u2', 'Theirs');
  INSERT INTO lessons (id, class_id, title, format) VALUES ('l1', 'k1', 'Ch 1', 'term-def'), ('l3', 'k3', 'Ch 1', 'term-def');
  INSERT INTO cards (id, lesson_id, format, data, external_id) VALUES
    ('a', 'l1', 'term-def', '{"term":"Duality","def":"d"}', 's:1'),
    ('t', 'l3', 'term-def', '{"term":"Theirs","def":"d"}', 's:1');
`);

let base, listener;
test.before(() => new Promise((ok) => { listener = server.listen(0, "127.0.0.1", () => { base = "http://127.0.0.1:" + listener.address().port; ok(); }); }));
test.after(() => listener.close());
const send = async (labels) => {
  const r = await fetch(base + "/api/integrations/knowledge/labels", { method: "POST",
    headers: { "content-type": "application/json", "x-user": "u1" }, body: JSON.stringify({ labels }) });
  return { status: r.status, body: await r.json() };
};
const stored = (id) => db.prepare("SELECT labels FROM cards WHERE id = ?").get(id).labels;

test("labels are stored on the learner's own linked card, any names KnowledgeApp uses", async () => {
  assert.deepEqual((await send([{ external_id: "s:1", kinds: ["Result", "A label added later"], style: "Formal" },
    { external_id: "s:404", kinds: ["Proof"], style: "Formal" }])).body, { updated: 1, not_found: 1 });
  assert.deepEqual(JSON.parse(stored("a")), { kinds: ["Result", "A label added later"], style: "Formal" });
  assert.equal(stored("t"), null, "another user's card with the same external id is left alone");
  await send([{ external_id: "s:1", kinds: ["Definition"], style: "Intuitive" }]);
  assert.deepEqual(JSON.parse(stored("a")), { kinds: ["Definition"], style: "Intuitive" }, "a later send replaces");
});

test("a malformed label is refused before anything is written", async () => {
  for (const bad of [[], [{ external_id: "s:1", kinds: [], style: "Formal" }], [{ external_id: "s:1", kinds: ["x"], style: "" }],
    [{ external_id: "s:1", kinds: ["x".repeat(41)], style: "Formal" }], [{ external_id: "s:1", kinds: ["a", "b", "c", "d", "e", "f"], style: "Formal" }]])
    assert.equal((await send(bad)).status, 400);
  assert.deepEqual(JSON.parse(stored("a")), { kinds: ["Definition"], style: "Intuitive" });
});
