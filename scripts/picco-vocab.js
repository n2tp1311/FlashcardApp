#!/usr/bin/env node
"use strict";
// Sends words clipped on a BOOX Picco running CrossPoint to Saved words (POST /api/vocabulary).
// Usage: FLASHCARD_URL=https://… FLASHCARD_TOKEN=… node scripts/picco-vocab.js
// Optional: PICCO_URL (default http://crosspoint.local), PICCO_STATE (default ~/.picco-vocab-sent.json)

const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

// CrossPoint's "/My Clippings.txt" is Kindle's format:
// "Title (Author)\n- Your Highlight on Page N | Chapter | Added on …\n\n<text>\n==========\n"
function parseClippings(raw) {
  return raw.replace(/\r\n/g, "\n").split(/\n==========[ \t]*(?:\n|$)/).map(block => {
    const lines = block.replace(/^\n+/, "").split("\n");
    if (lines.length < 4 || !lines[1].startsWith("- ")) return null;
    const text = lines.slice(3).join("\n").trim();
    if (!text) return null;
    const book = lines[0].replace(/^\uFEFF/, "").replace(/\s*\([^()]*\)\s*$/, "").trim();
    const parts = lines[1].split(" | ");
    const page = (/Page (\d+)/.exec(parts[0]) || [])[1];
    const chapter = parts[1] && !parts[1].startsWith("Added on") ? parts[1] : "";
    const where = [chapter, page && "p. " + page].filter(Boolean).join(", ");
    return {
      key: crypto.createHash("sha256").update(block.trim()).digest("hex"),
      selected_text: text,
      context_text: [book, where].filter(Boolean).join(" — "),
    };
  }).filter(Boolean);
}

async function main() {
  const { FLASHCARD_URL, FLASHCARD_TOKEN } = process.env;
  if (!FLASHCARD_URL || !FLASHCARD_TOKEN) throw new Error("Set FLASHCARD_URL and FLASHCARD_TOKEN");
  const picco = process.env.PICCO_URL || "http://crosspoint.local";
  const stateFile = process.env.PICCO_STATE || path.join(os.homedir(), ".picco-vocab-sent.json");
  const sent = new Set(fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, "utf8")) : []);

  const r = await fetch(picco + "/download?path=" + encodeURIComponent("/My Clippings.txt"));
  if (r.status === 404) return console.log("No clippings on the Picco yet.");
  if (!r.ok) throw new Error("Picco answered HTTP " + r.status);
  const clips = parseClippings(await r.text()).filter(c => !sent.has(c.key));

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
module.exports = { parseClippings };
