#!/usr/bin/env node
"use strict";
// Sends words clipped on a BOOX Picco running patched CrossPoint to Saved words (POST /api/vocabulary).
// Usage: FLASHCARD_URL=https://… FLASHCARD_TOKEN=… node scripts/picco-vocab.js
// Optional: PICCO_URL (default http://crosspoint.local), PICCO_STATE (default ~/.picco-vocab-sent.json)

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

// The patched CrossPoint (branch clip-context) appends one JSON object per clip to
// "/Clip Context.jsonl": {title, author, chapter, page, text, before, after}, where before and
// after are up to 10 words on each side of the selection.
function parseClipContext(raw) {
  return raw.split("\n").map(line => {
    let c;
    try { c = JSON.parse(line); } catch (_) { return null; }
    const text = typeof c?.text === "string" ? c.text.trim() : "";
    if (!text) return null;
    const words = [c.before, text, c.after].filter(w => typeof w === "string" && w.trim()).join(" ");
    return {
      key: crypto.createHash("sha256").update(line).digest("hex"),
      selected_text: text,
      context_text: typeof c.title === "string" && c.title.trim() ? words + "\n— " + c.title.trim() : words,
    };
  }).filter(Boolean);
}

async function main() {
  const { FLASHCARD_URL, FLASHCARD_TOKEN } = process.env;
  if (!FLASHCARD_URL || !FLASHCARD_TOKEN) throw new Error("Set FLASHCARD_URL and FLASHCARD_TOKEN");
  const picco = process.env.PICCO_URL || "http://crosspoint.local";
  const stateFile = process.env.PICCO_STATE || path.join(os.homedir(), ".picco-vocab-sent.json");
  const sent = new Set(fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : []);

  const r = await fetch(picco + "/download?path=" + encodeURIComponent("/Clip Context.jsonl"));
  if (r.status === 404) return console.log("No clippings on the Picco yet.");
  if (!r.ok) throw new Error("Picco answered HTTP " + r.status);
  const clips = parseClipContext(await r.text()).filter(c => !sent.has(c.key));

  let added = 0, skipped = 0;
  try {
    for (const c of clips) {
      const res = await fetch(FLASHCARD_URL.replace(/\/$/, "") + "/api/vocabulary", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + FLASHCARD_TOKEN },
        body: JSON.stringify({ selected_text: c.selected_text, context_text: c.context_text }),
      });
      if (res.status === 201) added++;
      else if (res.status === 409 || res.status === 400) {
        skipped++;
        if (res.status === 400) console.warn("Skipped:", c.selected_text.slice(0, 60), "-", (await res.json()).error);
      } else throw new Error("FlashcardApp answered HTTP " + res.status + " on \"" + c.selected_text.slice(0, 60) + "\"");
      sent.add(c.key);
    }
  } finally {
    fs.writeFileSync(stateFile, JSON.stringify([...sent]));
    console.log(`Added ${added}, skipped ${skipped}, ${clips.length - added - skipped} left for next run.`);
  }
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { parseClipContext };
