"use strict";
// Home's top card on a wide screen is two columns: Today (goal, Study now and its settings) on
// the left, the streak, the study-time window and the library stacked on the right. Today used
// to be a band on top, which left a tall empty half beside the button once the settings showed.
// A tablet width puts Today on top and the others side by side; a phone stacks in the DOM's
// order. The real stylesheet, measured in a browser.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const app = fs.readFileSync(path.join(root, "client", "app.js"), "utf8");
function fn(name) {
  const start = app.indexOf("\nfunction " + name + "(");
  assert.ok(start >= 0, name);
  return app.slice(start, app.indexOf("\n}\n", start) + 3);
}

const tile = (cls, h) => '<section class="dash-tile' + cls + '" style="min-height:' + h + 'px"><h3 class="dash-tile-h">t</h3></section>';
const today = '<section class="dash-tile is-today"><h3 class="dash-tile-h">Today</h3>' +
  '<div class="dash-today-main"><div style="height:360px">goal, button and settings</div></div></section>';
const library = '<div class="dash-hero-library"><div style="height:30px">library</div></div>';
function card(tiles) { return '<div class="dash-hero-card"><div class="dash-hero-tiles">' + tiles + '</div></div>'; }

let browser;
test.before(async () => { browser = await chromium.launch({ headless: true }); });
test.after(async () => { if (browser) await browser.close(); });

async function layout(width, html) {
  const p = await browser.newPage({ viewport: { width, height: 900 } });
  await p.setContent("<!doctype html><body style='margin:0;padding:16px'>" + html + "</body>");
  await p.addStyleTag({ path: path.join(root, "client", "style.css") });
  const r = await p.evaluate(() => [...document.querySelectorAll(".dash-hero-tiles > *")].map((el) => {
    const b = el.getBoundingClientRect();
    return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width) };
  }));
  await p.close();
  return r;
}

test("wide: Today is the left column; streak, window and library stack on the right", async () => {
  const [streak, t, time, lib] = await layout(1240, card(tile("", 120) + today + tile("", 120) + library));
  assert.ok(t.x < streak.x, "Today on the left");
  assert.equal(t.y, streak.y, "both columns start at the top");
  assert.equal(streak.x, time.x);
  assert.equal(time.x, lib.x, "the library sits in the right column");
  assert.ok(streak.y < time.y && time.y < lib.y, "streak, then window, then library");
  assert.ok(t.w > 500 && streak.w > 450, "two real columns, not a sidebar");
});

test("a tablet width puts Today on top and the other two side by side, the library under them", async () => {
  const [streak, t, time, lib] = await layout(600, card(tile("", 120) + today + tile("", 120) + library));
  assert.ok(t.y < streak.y);
  assert.equal(streak.y, time.y);
  assert.ok(lib.y > streak.y);
  assert.equal(lib.w, t.w, "the library spans the card");
});

test("a phone keeps the stack in the DOM's order", async () => {
  const [streak, t, time] = await layout(390, card(tile("", 120) + today + tile("", 120)));
  assert.ok(streak.y < t.y && t.y < time.y);
  assert.equal(streak.w, t.w);
});

test("with a tile hidden from the gear the columns stay; without Today the Dashboard row is untouched", async () => {
  const [other, t] = await layout(1240, card(tile("", 120) + today));
  assert.ok(t.x < other.x);
  assert.equal(t.y, other.y);
  const three = await layout(1240, card(tile("", 200) + tile("", 200) + tile("", 200)));
  assert.equal(new Set(three.map((x) => x.y)).size, 1, "the Dashboard-style row of equals is untouched");
});

test("Today's tile is the goal and Study now in one group, and the placeholder has its shape", () => {
  assert.match(fn("heroTodayTile"), /'<section class="dash-tile is-today">' \+\n    '<h3 class="dash-tile-h">' \+ escHtml\(t\("hero\.today"\)\) \+ '<\/h3>' \+\n    '<div class="dash-today-main">' \+ head \+/);
  assert.match(fn("homeHeroSkeleton"), /tile \+ '<section class="dash-tile is-today">' \+ bars \+ '<\/section>' \+ tile/);
});
