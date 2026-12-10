"use strict";
// The knowledge map: KnowledgeApp sends each card's place (POST .../knowledge/map), GET
// /api/stats/map rings each class (or each chapter of one class) at its cards' mean, as KnowledgeApp does, and
// the client draws the rings without overlap on Home's map view and a class screen's Map.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const Module = require("module");
const express = require("express");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const dbFile = path.join(root, "server", "db.js");

// The real schema in memory, as tests/labels.test.js does: db.js must not open data/.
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
stub("server/middleware/auth.js", { requireAuth(req, res, next) { req.session = { userId: req.get("x-user") }; next(); } });
stub("server/middleware/apiToken.js", { requireApiToken(req, res, next) { req.userId = req.get("x-user"); next(); }, hashToken: (t) => t });

const server = express();
server.use(express.json());
server.use("/api/integrations/knowledge", require(path.join(root, "server/routes/integrations.js")));
server.use("/api/stats", require(path.join(root, "server/routes/stats.js")));

db.exec(`
  INSERT INTO users (id, email, name) VALUES ('u1', 'a@x', 'A'), ('u2', 'b@x', 'B');
  INSERT INTO classes (id, user_id, name) VALUES ('k1', 'u1', 'Deep Learning'), ('k2', 'u1', 'Hand made'), ('k3', 'u2', 'Theirs');
  INSERT INTO lessons (id, class_id, title, format) VALUES
    ('l1', 'k1', '2. Linear Algebra — Vectors', 'term-def'), ('l2', 'k1', '2. Linear Algebra — Norms', 'term-def'),
    ('l3', 'k1', '6. Feedforward Networks — Units', 'term-def'), ('l4', 'k2', 'Mine', 'term-def'), ('l5', 'k3', 'X — Y', 'term-def');
  INSERT INTO cards (id, lesson_id, format, data, external_id) VALUES
    ('a', 'l1', 'term-def', '{}', 's:1'), ('b', 'l2', 'term-def', '{}', 's:2'), ('c', 'l2', 'term-def', '{}', 's:3'),
    ('d', 'l3', 'term-def', '{}', 's:4'), ('e', 'l4', 'term-def', '{}', NULL), ('t', 'l5', 'term-def', '{}', 's:1');
`);
const now = Math.floor(Date.now() / 1000);
db.prepare("INSERT INTO card_states (card_id, user_id, srs_due_at, fsrs_state) VALUES (?, 'u1', ?, ?)").run(["b", now + 86400, 2]);
db.prepare("INSERT INTO card_states (card_id, user_id, srs_due_at, fsrs_state) VALUES (?, 'u1', ?, ?)").run(["c", now - 60, 2]);

let base, listener;
test.before(() => new Promise((ok) => { listener = server.listen(0, "127.0.0.1", () => { base = "http://127.0.0.1:" + listener.address().port; ok(); }); }));
test.after(() => listener.close());
const post = (body, user = "u1") => fetch(base + "/api/integrations/knowledge/map", {
  method: "POST", headers: { "content-type": "application/json", "x-user": user }, body: JSON.stringify(body) });
const get = async (q = "") => (await fetch(base + "/api/stats/map" + q, { headers: { "x-user": "u1" } })).json();

test("positions are stored on the sender's own cards; a bad shape is refused", async () => {
  const r = await (await post({ map: [
    { external_id: "s:1", x: 0.1, y: 0.2 }, { external_id: "s:2", x: 0.3, y: 0.4 },
    { external_id: "s:3", x: 0.5, y: 0.6 }, { external_id: "s:4", x: 0.9, y: 0.9 }, { external_id: "s:9", x: 0, y: 0 }] })).json();
  assert.deepEqual(r, { updated: 4, not_found: 1 });
  assert.equal(db.prepare("SELECT map_x FROM cards WHERE id = 't'").get().map_x, null, "another user's card with the same id is untouched");
  for (const bad of [{ map: [] }, { map: [{ external_id: "s:1", x: "1", y: 0 }] }, { map: [{ external_id: "s:1", x: null, y: 0 }] }]) {
    assert.equal((await post(bad)).status, 400, JSON.stringify(bad));
  }
});

test("one ring per class at its cards' mean, with new / weak / known counts", async () => {
  const r = await get();
  assert.equal(r.groups.length, 1, "a class with no placed card is left out");
  const g = r.groups[0];
  assert.equal(g.key, "k1");
  assert.deepEqual([g.x, g.y].map((v) => +v.toFixed(4)), [0.45, 0.525]);
  assert.equal(JSON.stringify(g.n), "[2,1,1]", "a, d new; c due now is weak; b known");
});

test("with class_id, one ring per chapter (the title before the dash) with its lessons", async () => {
  const r = await get("?class_id=k1");
  const by = Object.fromEntries(r.groups.map((g) => [g.key, g]));
  assert.deepEqual(Object.keys(by).sort(), ["2. Linear Algebra", "6. Feedforward Networks"]);
  assert.equal(JSON.stringify(by["2. Linear Algebra"].lessons), '["l1","l2"]');
  assert.equal(JSON.stringify(by["2. Linear Algebra"].n), "[1,1,1]");
  assert.equal((await get("?class_id=k3")).groups.length, 0, "not someone else's class");
});

const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "client", "index.html"), "utf8");
function fn(name) {
  const start = app.indexOf("\nfunction " + name + "(");
  assert.ok(start >= 0, name);
  return app.slice(start, app.indexOf("\n}\n", start) + 3);
}
function load() {
  const ctx = {
    t: (k, v) => k + (v ? "|" + Object.keys(v).map((x) => x + "=" + v[x]).join(",") : ""),
    escHtml: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;")
  };
  vm.createContext(ctx);
  vm.runInContext("var MAP_W = 1000, MAP_H = 680, MAP_LABEL = 26, MAP_NEAR = 3;" +
    ["mapTotal", "mapShort", "mapPlace", "mapArc", "mapNodeSvg", "mapBar", "mapNearest", "mapSideHtml", "mapChapterItem"].map(fn).join(""), ctx);
  return ctx;
}
// 47 classes crowded the way KnowledgeApp's centroids are: most near the middle.
function crowd() {
  const out = [];
  for (let i = 0; i < 47; i++) {
    const a = i * 2.4, r = 0.05 + 0.2 * ((i * 37) % 47) / 47;
    out.push({ key: "k" + i, name: "A class called number " + i, x: 0.5 + r * Math.cos(a), y: 0.5 + r * Math.sin(a), n: [i * 30 + 10, i % 3, i * 5] });
  }
  return out;
}

test("rings and their labels do not overlap and stay inside the map", () => {
  const c = load();
  const list = crowd(), h = c.mapPlace(list, 1000, 680);
  assert.ok(h > 680, "47 long names need a taller map: " + h);
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    assert.ok(a.px - a.lw / 2 >= 0 && a.px + a.lw / 2 <= 1000 && a.py - a.r >= 0 && a.py + a.r + 16 <= h, "inside: " + a.key);
    for (let j = i + 1; j < list.length; j++) {
      const b = list[j];
      const overlap = Math.abs(a.px - b.px) < (a.lw + b.lw) / 2 && Math.abs(a.py - b.py) < a.r + b.r + 16;
      assert.ok(!overlap, a.key + " overlaps " + b.key);
    }
  }
});

test("the side panel: totals before a pick; then the name, counts, action and nearest three", () => {
  const c = load();
  const list = [
    { key: "a", name: "Alpha", x: 0.1, y: 0.1, n: [1, 1, 2] }, { key: "b", name: "Beta", x: 0.12, y: 0.1, n: [3, 0, 0] },
    { key: "c", name: "Gamma", x: 0.9, y: 0.9, n: [0, 0, 4] }];
  assert.equal(c.mapPlace(list, 1000, 680), 680, "a few rings keep the usual height");
  assert.match(c.mapSideHtml(null, list, "class"), /map\.classes\|n=3[\s\S]*map\.line\|known=6,weak=1,new=4/);
  const out = c.mapSideHtml(list[0], list, "class");
  assert.match(out, /<h3 class="kmap-title">Alpha<\/h3>/);
  assert.match(out, /data-kmap-go>map\.openClass</);
  assert.match(out, /map\.near\|names=Beta · Gamma/);
  assert.match(c.mapNodeSvg(list[0], true, "class"), /class="kmap-node is-sel"[\s\S]*map\.remembered\|pct=50/);
  const ch = c.mapChapterItem({ key: "12. Applications", x: 0, y: 0, n: [1, 0, 0], lessons: ["l1", "gone"] }, { l1: {} });
  assert.equal(JSON.stringify([ch.num, ch.name, ch.lessons]), '["12","Applications",["l1"]]');
  assert.match(c.mapNodeSvg(Object.assign(ch, { px: 50, py: 50, r: 30 }), false, "chapter"), /class="kmap-mid"[^>]*>12</);
});

test("both languages; wired into Home's view toggle and the class screen", () => {
  for (const k of ["map.view", "map.list", "map.map", "map.label", "map.line", "map.remembered", "map.classes", "map.chapters", "map.chapter",
    "map.pickClass", "map.pickChapter", "map.openClass", "map.studyChapter", "map.near", "map.none", "map.unplaced", "map.failed"]) {
    assert.equal(app.split('"' + k + '":').length - 1, 2, k);
  }
  assert.match(html, /id="home-view-toggle"[\s\S]*?data-view="map"/);
  assert.match(html, /id="class-view-toggle"[\s\S]*?data-class-view="map"[\s\S]*?<div id="class-map" class="kmap-class hidden"><\/div>\n  <div id="lesson-list"/);
  assert.match(fn("_renderClassItems"), /state\.homeView === "map" && IS_SERVER && store\.getMap[\s\S]*renderHomeMap\(classes, container\);\n    return;/);
  assert.match(fn("renderLessons"), /_renderClassMap\(lessons\);/);
  assert.match(fn("_updateHomeViewToggle"), /"map"\) btn\.classList\.toggle\("hidden", !IS_SERVER\)/);
  assert.match(app, /getMap: function\(classId\) \{ return req\("GET", "\/stats\/map"/);
});

test("a phone-wide map still keeps every ring and name inside, none overlapping", () => {
  const c = load();
  for (const w of [336, 600]) {
    const list = crowd(), h = c.mapPlace(list, w, 320);
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      assert.ok(a.px - a.lw / 2 >= 0 && a.px + a.lw / 2 <= w && a.py - a.r >= 0 && a.py + a.r + 16 <= h, w + " inside: " + a.key);
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        assert.ok(!(Math.abs(a.px - b.px) < (a.lw + b.lw) / 2 && Math.abs(a.py - b.py) < a.r + b.r + 16), w + ": " + a.key + " overlaps " + b.key);
      }
    }
  }
  assert.match(fn("renderKnowledgeMap"), /querySelector\(".kmap-box"\)\.clientWidth/);
});

test("the map and its panel fit a phone and a desktop without sideways scroll; names stay 12px", async () => {
  const c = load();
  const browser = await chromium.launch({ headless: true });
  try {
    for (const width of [1200, 360]) {
      // As renderKnowledgeMap does: laid out at the box's width (336 inside a 360 phone's padding).
      const w = width < 860 ? width - 24 : 680, list = crowd(), h = c.mapPlace(list, w, 320);
      const body = '<div class="kmap-wrap"><div class="kmap-box"><svg viewBox="0 0 ' + w + " " + h + '">' + list.map((o, i) => c.mapNodeSvg(o, i === 3, "class")).join("") +
        '</svg></div><div class="kmap-side">' + c.mapSideHtml(list[3], list, "class") + "</div></div>";
      const p = await browser.newPage({ viewport: { width, height: 900 } });
      await p.setContent("<!doctype html><body style='margin:0;padding:12px'>" + body + "</body>");
      await p.addStyleTag({ path: path.join(root, "client", "style.css") });
      const r = await p.evaluate(() => ({ wide: document.documentElement.scrollWidth > innerWidth,
        boxScroll: document.querySelector(".kmap-box").scrollWidth > document.querySelector(".kmap-box").clientWidth + 1,
        name: document.querySelector(".kmap-name").getBoundingClientRect().height,
        btn: document.querySelector(".kmap-actions .btn").getBoundingClientRect().height,
        side: document.querySelector(".kmap-side").getBoundingClientRect().top > document.querySelector(".kmap-box").getBoundingClientRect().bottom - 1 }));
      await p.close();
      assert.equal(r.wide, false, width + "px: no sideways scroll");
      assert.equal(r.boxScroll, false, width + "px: the map is not cut off inside its box");
      assert.ok(r.name >= 10, width + "px: a name is readable, " + r.name + "px tall");
      assert.ok(r.btn >= 44, width + "px: touch target");
      assert.equal(r.side, width < 860, width + "px: panel " + (width < 860 ? "under" : "beside") + " the map");
    }
  } finally { await browser.close(); }
});

test("positions are linear in KnowledgeApp's coordinates: equal gaps stay equal", () => {
  const c = load();
  // A tight pair and one far ring: a rank spread put the middle ring halfway; linear keeps it near.
  const list = [{ key: "a", name: "A", x: 0, y: 0.5, n: [1, 0, 0] }, { key: "b", name: "B", x: 0.1, y: 0.5, n: [1, 0, 0] },
    { key: "c", name: "C", x: 1, y: 0.5, n: [1, 0, 0] }];
  c.mapPlace(list, 1000, 680);
  const [a, b, cc] = list.map((o) => o.px);
  assert.ok((b - a) / (cc - a) < 0.2, "b stays close to a: " + ((b - a) / (cc - a)).toFixed(2));
});
