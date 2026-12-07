// Read aloud: which language a card is read in, the trimmed voice list and the per-device
// choice, in a real browser with a stubbed voice list shaped like a Mac's.
const assert = require("node:assert/strict");
const { test } = require("node:test");
const path = require("node:path");
const express = require("express");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
let base, listener, browser;
test.before(async () => {
  await new Promise((ok) => {
    const server = express();
    server.use(express.static(path.join(root, "client")));
    listener = server.listen(0, "127.0.0.1", () => { base = "http://127.0.0.1:" + listener.address().port; ok(); });
  });
  browser = await chromium.launch({ headless: true });
});
test.after(async () => { if (browser) await browser.close(); listener.close(); });

const MAC = [
  ["Samantha", "en-US"], ["Bubbles", "en-US"], ["Zarvox", "en-US"], ["Eddy (English (US))", "en-US"], ["Fred", "en-US"],
  ["Daniel (Enhanced)", "en-GB"], ["Grandpa (English (UK))", "en-GB"], ["Karen", "en-AU"], ["Moira", "en-IE"],
  ["Rishi", "en-IN"], ["Aman", "en-IN"], ["Tessa", "en-ZA"], ["Google US English", "en-US", false],
  ["Linh", "vi-VN"], ["Thomas", "fr-FR"], ["Amélie", "fr-CA"],
];

async function open(voices, viewport) {
  const page = await browser.newPage({ viewport: viewport || { width: 1280, height: 900 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((list) => {
    const voices = list.map(([name, lang, local]) => ({ name, lang, voiceURI: name, localService: local !== false }));
    window.__spoken = [];
    Object.defineProperty(window, "speechSynthesis", { configurable: true, value: {
      getVoices: () => voices, cancel() {}, resume() {}, paused: false, speaking: false, pending: false,
      addEventListener() {}, speak(u) { window.__spoken.push({ text: u.text, voice: u.voice && u.voice.name, lang: u.lang }); },
    } });
    window.SpeechSynthesisUtterance = function(text) { this.text = text; };
    try { localStorage.clear(); } catch (_) {}
  }, voices);
  await page.goto(base + "/");
  await page.waitForFunction(() => typeof window.renderVoicePicker === "function");
  return { page, errors };
}
const spoken = (page) => page.waitForTimeout(120).then(() => page.evaluate(() => window.__spoken.splice(0)));

test("the writing picks the language, and a language with no voice is not read in another one", async () => {
  const { page, errors } = await open(MAC);
  try {
    const langs = await page.evaluate(() => ["こんにちは", "漢字", "한국어", "Tiếng Việt", "resilient"].map(_detectSpeechLang));
    assert.deepEqual(langs, ["ja", "zh", "ko", "vi", "en"]);
    assert.equal(await page.evaluate(() => { state.language = "vi"; return _detectSpeechLang("resilient"); }), "vi",
      "plain Latin follows a Vietnamese app when the device has a Vietnamese voice, as before");

    await page.evaluate(() => speakWith("こんにちは", 0.9));
    assert.deepEqual(await spoken(page), [], "no Japanese voice: nothing is read");
    assert.match(await page.locator("#toast").textContent(), /(Japanese|Nhật)/);

    await page.evaluate(() => speakWith("Bonjour", 0.9, "fr"));
    assert.deepEqual(await spoken(page), [{ text: "Bonjour", voice: "Thomas", lang: "fr-FR" }], "home accent first");
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});

test("the list hides joke and robotic voices, keeps one per accent, and Automatic takes the best tier", async () => {
  const { page, errors } = await open(MAC);
  try {
    const out = await page.evaluate(() => {
      const s = voiceShortlist("en");
      return { top: s.top.map((v) => v.name), rest: s.rest.map((v) => v.name), auto: autoVoice("en").name };
    });
    assert.deepEqual(out.top, ["Google US English", "Daniel (Enhanced)", "Karen", "Aman"]);
    assert.deepEqual(out.rest, ["Samantha", "Rishi", "Moira", "Tessa"]);
    assert.equal(out.auto, "Daniel (Enhanced)");
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});

test("Preferences: a tapped voice plays a sample, is kept on this device and reads the cards", async () => {
  const { page, errors } = await open(MAC);
  try {
    await page.evaluate(() => { applyLanguage("en"); rememberSpeechLang("fr"); document.getElementById("btn-open-preferences").click(); showPrefsPage("sound"); });
    const groups = await page.$$eval("#pref-voices .voice-lang", (gs) => gs.map((g) => ({
      lang: g.querySelector(".form-label").textContent,
      chips: [...g.querySelectorAll(".voice-chips > .voice-chip")].map((c) => c.querySelector("b").textContent),
      more: g.querySelector(".voice-more") && g.querySelector(".voice-more").textContent,
    })));
    assert.deepEqual(groups, [
      { lang: "English", chips: ["Automatic", "Google US English", "Daniel", "Karen", "Aman"], more: "More voices (4)" },
      { lang: "French", chips: ["Automatic", "Thomas", "Amélie"], more: null },
    ]);

    await page.click("#pref-voices .voice-more");
    await page.click('#pref-voices .voice-chip[data-voice="Moira"]');
    assert.equal(await page.getAttribute('.voice-chip[data-voice="Moira"]', "aria-pressed"), "true");
    assert.equal(await page.getAttribute('.voice-chip[data-lang="en"][data-voice=""]', "aria-pressed"), "false");
    assert.deepEqual((await spoken(page)).map((s) => s.voice), ["Moira"]);
    assert.equal(await page.evaluate(() => localStorage.getItem("fc-tts-voice")), '{"en":"Moira"}');

    await page.evaluate(() => speakText("resilient"));
    assert.deepEqual((await spoken(page)).map((s) => s.voice), ["Moira"]);

    await page.evaluate(() => renderVoicePicker());
    assert.equal(await page.isVisible('.voice-chip[data-voice="Moira"]'), true, "a chosen voice under More stays shown");

    await page.click('#pref-voices .voice-chip[data-lang="en"][data-voice=""]');
    assert.equal(await page.evaluate(() => localStorage.getItem("fc-tts-voice")), "{}");
    assert.deepEqual((await spoken(page)).map((s) => s.voice), ["Daniel (Enhanced)"]);
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});

test("a language with one voice shows it alone, and the chips fit a phone", async () => {
  const { page, errors } = await open(MAC, { width: 390, height: 844 });
  try {
    await page.evaluate(() => { applyLanguage("vi"); document.getElementById("btn-open-preferences").click(); showPrefsPage("sound"); });
    const vi = await page.$$eval('.voice-chip[data-lang="vi"]', (cs) => cs.map((c) => [c.textContent.trim(), c.getAttribute("aria-pressed")]));
    assert.deepEqual(vi, [["LinhViệt Nam", "true"]]);
    const wide = await page.$$eval("#pref-voices .voice-chip", (cs) => cs.some((c) => c.scrollWidth > c.clientWidth + 1 && !c.querySelector("b").textContent));
    assert.equal(wide, false);
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
});
