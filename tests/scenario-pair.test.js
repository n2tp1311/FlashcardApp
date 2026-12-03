"use strict";
// A scenario answered wrong sets the two concept cards side by side (Tell them apart).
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
  INSERT INTO classes (id, user_id, name) VALUES ('k1', 'u1', 'Cloud'), ('k2', 'u1', 'Other'), ('k3', 'u2', 'Theirs');
  INSERT INTO lessons (id, class_id, title, format, sort_order) VALUES ('l1', 'k1', 'Ch 1', 'term-def', 0),
    ('ls', 'k1', 'Scenarios', 'mcq', 9), ('l2', 'k2', 'Ch 1', 'term-def', 0), ('l3', 'k3', 'Ch 1', 'term-def', 0);
  INSERT INTO cards (id, lesson_id, format, data, external_id, sort_order) VALUES
    ('wi', 'l1', 'term-def', '{"term":"Workload identity","def":"what a job runs as"}', 'b:1', 0),
    ('ci', 'l1', 'term-def', '{"term":"CI/CD workflow identity — scope","def":"the facet"}', 'b:2', 1),
    ('ci0', 'l1', 'term-def', '{"term":"CI/CD workflow identity","def":"the plain one"}', 'b:3', 2),
    ('x50', 'l1', 'term-def', '{"term":"50% rule","def":"a percent"}', 'b:4', 3),
    ('far', 'l2', 'term-def', '{"term":"Bicep","def":"another class"}', 'c:1', 0),
    ('thr', 'l3', 'term-def', '{"term":"Bicep","def":"another user"}', 'd:1', 0),
    ('s1', 'ls', 'mcq', '{"question":"q","correct":"Workload identity","distractors":["CI/CD workflow identity","Bicep","50% rule"]}', 'b:s1', 0);
  UPDATE cards SET sibling_of = 'b:1' WHERE id = 's1';
`);

let base, listener;
test.before(() => new Promise((ok) => { listener = server.listen(0, "127.0.0.1", () => { base = "http://127.0.0.1:" + listener.address().port; ok(); }); }));
test.after(() => listener.close());
const pair = async (id, picked, user = "u1") => {
  const r = await fetch(base + "/api/cards/" + id + "/scenario-pair?picked=" + encodeURIComponent(picked), { headers: { "x-user": user } });
  const body = await r.json();
  return r.status === 200 ? [body.own && body.own.id, body.other && body.other.id] : r.status;
};

test("the concept asked about and the one the picked name heads, plain card before its facets", async () => {
  assert.deepEqual(await pair("s1", "CI/CD workflow identity"), ["wi", "ci0"]);
  assert.deepEqual(await pair("s1", "50% rule"), ["wi", "x50"], "a % in the name is not a wildcard");
  const full = await (await fetch(base + "/api/cards/s1/scenario-pair?picked=50%25%20rule", { headers: { "x-user": "u1" } })).json();
  assert.equal(full.other.data.def, "a percent");
  assert.equal(full.own.external_id, "b:1", "cards come whole, so the panel's menu can edit, report and delete them");
});

test("nothing for a name from another class, the right answer, a term card, or another user", async () => {
  assert.deepEqual(await pair("s1", "Bicep"), [null, null]);
  assert.deepEqual(await pair("s1", "Workload identity"), [null, null]);
  assert.deepEqual(await pair("wi", "CI/CD workflow identity"), [null, null]);
  assert.equal(await pair("s1", "CI/CD workflow identity", "u2"), 404);
});

test("without sibling_of the asked concept is found by the right answer's name", async () => {
  db.exec("UPDATE cards SET sibling_of = NULL WHERE id = 's1'");
  assert.deepEqual(await pair("s1", "CI/CD workflow identity"), ["wi", "ci0"]);
});

test("the quiz asks for the pair after a wrong scenario answer and shows it only on that answer", () => {
  const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
  assert.match(app, /if \(!isCorrect && !dontKnow\) quizScenarioPair\(card, selectedVal, resultEntry\);/);
  assert.match(app, /if \(state\.quizCards\[state\.quizIndex\] === card && state\.quizResults\.indexOf\(resultEntry\) !== -1\)\s*showQuizPickedNote\(resultEntry\.picked\);/);
});
