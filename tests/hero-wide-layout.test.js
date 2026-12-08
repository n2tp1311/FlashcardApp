"use strict";
// Home's top card from 480px: Today is a band across the top (from 760px the goal on the left,
// Study now and its settings beside it) and the other tiles share the rows below, three to a
// row from 760px (streak, the study-time window, the library), two below that, with a tile
// left alone taking its row. Today was a left column beside the others, stretched to their
// height with 300px of empty card. A phone stacks in the DOM's order. The real stylesheet,
// measured in a browser.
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
  '<div class="dash-today-main"><div class="dash-goal" style="height:50px">goal</div>' +
  '<div class="dash-today-act"><div style="height:200px">button and settings</div></div></div></section>';
const library = tile(" dash-hero-library", 120);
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
    const goal = el.querySelector(".dash-goal"), act = el.querySelector(".dash-today-act");
    return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width),
      side: goal && act ? Math.round(act.getBoundingClientRect().left) > Math.round(goal.getBoundingClientRect().right) : null };
  }));
  await p.close();
  return r;
}

test("wide: Today is a band, goal beside Study now; streak, window and library share the row below", async () => {
  const [streak, t, time, lib] = await layout(1240, card(tile("", 120) + today + tile("", 120) + library));
  assert.ok(t.y < streak.y, "Today first");
  assert.ok(t.w > 1100, "Today spans the card");
  assert.equal(t.side, true, "Study now to the right of the goal");
  assert.ok(streak.y === time.y && time.y === lib.y, "three in one row");
  assert.ok(streak.x < time.x && time.x < lib.x);
  assert.ok(Math.abs(streak.w - lib.w) <= 1, "equal tiles");
});

test("a tablet width puts Today on top, stacked inside, two tiles to a row and the library alone", async () => {
  const [streak, t, time, lib] = await layout(600, card(tile("", 120) + today + tile("", 120) + library));
  assert.ok(t.y < streak.y);
  assert.equal(t.side, false, "too narrow for the band");
  assert.equal(streak.y, time.y);
  assert.ok(lib.y > streak.y);
  assert.equal(lib.w, t.w, "the odd one out spans the card");
});

test("a phone keeps the stack in the DOM's order", async () => {
  const [streak, t, time] = await layout(390, card(tile("", 120) + today + tile("", 120)));
  assert.ok(streak.y < t.y && t.y < time.y);
  assert.equal(streak.w, t.w);
});

test("with tiles hidden from the gear the rest share the row evenly; without Today the Dashboard row is untouched", async () => {
  const [a, t, b] = await layout(1240, card(tile("", 120) + today + library));
  assert.ok(t.y < a.y);
  assert.equal(a.y, b.y);
  assert.ok(Math.abs(a.w - b.w) <= 1 && a.w > 500, "two halves, not two thirds and a gap");
  const [one, t2] = await layout(1240, card(today + library));
  assert.equal(one.w, t2.w, "one tile left takes the row");
  const three = await layout(1240, card(tile("", 200) + tile("", 200) + tile("", 200)));
  assert.equal(new Set(three.map((x) => x.y)).size, 1, "the Dashboard-style row of equals is untouched");
});

test("Today's tile is the goal and Study now as the band's two groups, and the placeholder has its shape", () => {
  assert.match(fn("heroTodayTile"), /'<section class="dash-tile is-today">' \+\n    '<h3 class="dash-tile-h">' \+ escHtml\(t\("hero\.today"\)\) \+ '<\/h3>' \+\n    '<div class="dash-today-main">' \+ head \+\n      '<div class="dash-today-act">' \+/);
  assert.match(fn("homeHeroSkeleton"), /tile \+ '<section class="dash-tile is-today">' \+ bars \+ '<\/section>' \+ tile \+ tile \+/);
});

// The settings as the builders write them: a two-way switch, the Which cards group of two rows,
// and the Learn priority chip.
const menu = '<div class="study-now-menu">' +
  '<div class="study-now-menu-grp study-now-seg" role="radiogroup"><div class="study-now-menu-h">Review with</div>' +
  '<button type="button" role="radio" aria-checked="false">Flashcards</button><button type="button" role="radio" aria-checked="true">Quiz</button></div>' +
  '<div class="study-now-menu-grp" role="group"><div class="study-now-menu-h">Which cards</div>' +
  '<button type="button" class="study-now-menu-link"><span>Kinds of card</span><span class="study-now-menu-val">skip 3 kinds ›</span></button>' +
  '<button type="button" class="study-now-menu-link"><span>Written as</span><span class="study-now-menu-val">Intuitive ›</span></button></div>' +
  '<div class="study-now-classes"><button type="button" class="study-now-classes-btn"><span class="sn-chip-lbl">Learn priority</span><span class="sn-chip-val">English Vocabulary</span></button></div></div>';
const todayWithMenu = '<section class="dash-tile is-today"><h3 class="dash-tile-h">Today</h3><div class="dash-today-main">' +
  '<div class="dash-goal">goal</div><div class="dash-today-act"><div class="study-now-box">' + menu + '</div></div></div></section>';

async function chips(width) {
  const p = await browser.newPage({ viewport: { width, height: 900 } });
  await p.setContent("<!doctype html><body style='margin:0;padding:16px'>" + card(tile("", 120) + todayWithMenu + tile("", 120)) + "</body>");
  await p.addStyleTag({ path: path.join(root, "client", "style.css") });
  const r = await p.evaluate(() => [".study-now-seg", ".study-now-menu-link", ".study-now-menu-link:last-child", ".study-now-classes-btn"].map((s) => {
    const el = document.querySelector(s), b = el.getBoundingClientRect(), label = el.firstElementChild.getBoundingClientRect();
    return { y: Math.round(b.top), w: Math.round(b.width), labelOnTop: Math.round(label.bottom) <= Math.round(el.lastElementChild.getBoundingClientRect().top) + 1 };
  }));
  await p.close();
  return r;
}

test("in the band the settings are a row of chips, label over value; a phone keeps the rows", async () => {
  const wide = await chips(1240);
  assert.equal(new Set(wide.map((c) => c.y)).size, 1, "one row: " + JSON.stringify(wide));
  assert.ok(wide.every((c) => c.w < 400), "each chip is as wide as its words");
  assert.ok(wide.slice(1).every((c) => c.labelOnTop), "the label sits above the value");
  const phone = await chips(390);
  assert.ok(phone[1].y > phone[0].y && phone[2].y > phone[1].y, "rows on a phone");
  assert.ok(phone[1].w > 300, "a phone row spans the tile");
});
