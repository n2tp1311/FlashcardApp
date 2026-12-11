/* ============================================================
   FLASHCARD APP — Phase 1+2 (localStorage / SQLite server)
   ============================================================ */

"use strict";

/* ============================
   ICONS (minimalist SVG, feather-style)
   Used inside dynamically-generated template strings; static HTML
   inlines the same paths directly.
   ============================ */

function svgIcon(pathInner, size) {
  size = size || 14;
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + pathInner + '</svg>';
}

// Reused by every "bar fills in to show a percentage" widget (study/quiz progress, class/
// lesson mini progress, dashboard/stats/analytics fill bars — ~15 call sites) instead of each
// hand-building its own "scaleX(" + ... + ")" string. Takes a raw 0-1 scale factor, not a
// 0-100 percentage — callers with a percentage pass pct/100, since some (e.g. the flashcard/
// quiz progress bars) already have the 0-1 fraction on hand and dividing a percentage back
// down would be a pointless round-trip.
function scaleXStyle(scale) {
  return "scaleX(" + scale + ")";
}

var ICON_EDIT     = svgIcon('<path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>');
var ICON_DELETE   = svgIcon('<polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/>');
var ICON_MORE     = svgIcon('<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>');
var ICON_ARCHIVE  = svgIcon('<polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="10" y1="12" x2="14" y2="12"/>');
var ICON_PIN_INNER = '<line x1="12" y1="17" x2="12" y2="22"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/>';
var ICON_PIN = svgIcon(ICON_PIN_INNER);
var ICON_UNPIN = svgIcon(ICON_PIN_INNER + '<line x1="2" y1="2" x2="22" y2="22"/>');
var ICON_UNARCHIVE = svgIcon('<polyline points="21 8 21 21 3 21 3 8"/><rect x="1" y="3" width="22" height="5"/><line x1="12" y1="17" x2="12" y2="11"/><polyline points="9 14 12 11 15 14"/>');
var ICON_CHECK    = svgIcon('<polyline points="20 6 9 17 4 12"/>');
var ICON_LAYOUT_LIST = svgIcon('<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>', 16);
var ICON_LAYOUT_GRID = svgIcon('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>', 16);
var ICON_X        = svgIcon('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>');
var ICON_FLAME     = svgIcon('<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>');
var ICON_CLOCK     = svgIcon('<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>');
var ICON_PLUS_CIRCLE = svgIcon('<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>');
var ICON_SETTINGS  = svgIcon('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>', 15);
var ICON_COPY     = svgIcon('<path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/>');
var ICON_SAVE     = svgIcon('<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>');
var ICON_CHEVRON_UP   = svgIcon('<polyline points="18 15 12 9 6 15"/>');
var ICON_CHEVRON_DOWN = svgIcon('<polyline points="6 9 12 15 18 9"/>');
var ICON_ARROW_LEFT   = svgIcon('<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>');
var ICON_ARROW_RIGHT  = svgIcon('<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>');
var ICON_ARROW_RIGHT_LG = svgIcon('<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>', 18);
var ICON_CHECK_LG = svgIcon('<polyline points="20 6 9 17 4 12"/>', 18);
var ICON_TO_TOP = svgIcon('<path d="M5 4h14"/><path d="M12 20V9"/><path d="M7 13l5-5 5 5"/>', 18);
var ICON_GRIP = svgIcon('<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>', 18);
var ICON_LIGHTBULB    = svgIcon('<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2Z"/>');

/* ============================
   CLASS ICONS (minimalist line-art, one fixed accent color per icon —
   keeps classes visually distinguishable on Home without going back to
   full-color emoji; see docs/decisions.md)
   ============================ */
// stroke is a real hex color per icon, not currentColor — svgIcon() hardcodes
// currentColor for chrome icons, so class icons get their own tiny builder.
function classSvgIcon(pathInner, color, size) {
  size = size || 20;
  return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="' + color + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + pathInner + '</svg>';
}

var CLASS_ICON_DEFS = [
  { key: "book",           color: "#2563eb", path: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>' },
  { key: "hash",            color: "#d97706", path: '<line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/>' },
  { key: "microscope",      color: "#7c3aed", path: '<path d="M6 18h8"/><path d="M3 22h18"/><path d="M14 22a7 7 0 1 0 0-14h-1"/><path d="M9 14h2"/><path d="M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z"/><path d="M12 6V3a1 1 0 0 0-1-1H9.5"/>' },
  { key: "flask",           color: "#0891b2", path: '<path d="M10 2v7.31"/><path d="M14 9.31V2"/><path d="M8.5 2h7"/><path d="M14 9.3a6.5 6.5 0 1 1-4 0"/><path d="M5.5 16h13"/>' },
  { key: "dna",             color: "#db2777", path: '<path d="M7 3c0 6 10 6 10 12"/><path d="M17 21c0-6-10-6-10-12"/><line x1="8" y1="7" x2="16" y2="7"/><line x1="9" y1="11" x2="15" y2="11"/><line x1="8" y1="17" x2="16" y2="17"/>' },
  { key: "target",          color: "#dc2626", path: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>' },
  { key: "lightbulb",       color: "#eab308", path: '<path d="M9 18h6"/><path d="M10 22h4"/><path d="M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2Z"/>' },
  { key: "monitor",         color: "#64748b", path: '<rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/>' },
  { key: "bar-chart",       color: "#16a34a", path: '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>' },
  { key: "globe",           color: "#0ea5e9", path: '<circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>' },
  { key: "zap",             color: "#f97316", path: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>' },
  { key: "graduation-cap",  color: "#4f46e5", path: '<path d="M22 10 12 5 2 10l10 5 10-5Z"/><path d="M6 12v5c0 1.5 3 3 6 3s6-1.5 6-3v-5"/>' },
  { key: "landmark",        color: "#78716c", path: '<line x1="3" y1="22" x2="21" y2="22"/><line x1="6" y1="18" x2="6" y2="11"/><line x1="10" y1="18" x2="10" y2="11"/><line x1="14" y1="18" x2="14" y2="11"/><line x1="18" y1="18" x2="18" y2="11"/><polygon points="12 2 21 8 3 8"/>' },
  { key: "test-tube",       color: "#059669", path: '<path d="M9 2v17a3 3 0 0 0 6 0V2"/><line x1="7" y1="2" x2="17" y2="2"/><line x1="9" y1="14" x2="15" y2="14"/>' },
  { key: "triangle-ruler",  color: "#c026d3", path: '<path d="M4 20 13 4h2l5 16z"/><line x1="8" y1="20" x2="8" y2="17"/><line x1="11" y1="20" x2="11" y2="16"/><line x1="14" y1="20" x2="14" y2="15"/>' },
  { key: "telescope",       color: "#1e3a8a", path: '<path d="M6 19 16 4"/><path d="M6 19 20 8"/><path d="M16 4 20 8"/><path d="M6 19 3 22"/><path d="M6 19 9 22"/><line x1="6" y1="19" x2="6" y2="23"/>' }
];
var CLASS_ICON_BY_KEY = Object.create(null);
CLASS_ICON_DEFS.forEach(function(d) { CLASS_ICON_BY_KEY[d.key] = d; });
var CLASS_ICON_DEFAULT_KEY = "book";
// Old classes have icon = a raw emoji from the previous picker; render-time fallback
// (not a DB migration) resolves those to the matching new key, positionally by the old
// CLASS_ICONS order, so nobody's existing choice silently reverts to the default.
var LEGACY_CLASS_ICON_EMOJI_TO_KEY = Object.assign(Object.create(null), {
  "📚": "book", "🧮": "hash", "🔬": "microscope", "⚗️": "flask",
  "🧬": "dna", "🎯": "target", "💡": "lightbulb", "🖥️": "monitor",
  "📊": "bar-chart", "🌍": "globe", "⚡": "zap", "🎓": "graduation-cap",
  "🏛️": "landmark", "🧪": "test-tube", "📐": "triangle-ruler", "🔭": "telescope"
});
function classIconKey(icon) {
  if (typeof icon === "string" && CLASS_ICON_BY_KEY[icon]) return icon;
  if (typeof icon === "string" && LEGACY_CLASS_ICON_EMOJI_TO_KEY[icon]) return LEGACY_CLASS_ICON_EMOJI_TO_KEY[icon];
  return CLASS_ICON_DEFAULT_KEY;
}
function classIconHtml(icon, size) {
  var def = CLASS_ICON_BY_KEY[classIconKey(icon)];
  return classSvgIcon(def.path, def.color, size);
}

/* ============================
   I18N (English / Vietnamese)
   TRANSLATIONS is populated screen-by-screen below; t() falls back
   EN -> raw key so a missing entry degrades instead of crashing.
   ============================ */

var TRANSLATIONS = { en: {}, vi: {} };

Object.assign(TRANSLATIONS.en, {
  "common.close": "Close",
  "common.cancel": "Cancel",
  "common.save": "Save",
  "common.saving": "Saving…",
  "toast.saveFailed": "Couldn't save: {message}",
  "toast.offlineQueued": "You're offline. Your answers are kept on this device and will sync when you reconnect.",
  "toast.synced": "{n} saved answers synced.",
  "toast.synced_one": "{n} saved answer synced.",
  "pref.title": "Preferences",
  "pref.saved": "Saved",
  "pref.groupPlan": "Daily plan",
  "pref.groupMemory": "Memory",
  "pref.groupReminders": "Reminders",
  "tutorial.title": "Quick tour",
  "tutorial.preferenceLabel": "Getting started",
  "tutorial.replay": "Show tutorial",
  "tutorial.skip": "Skip",
  "tutorial.back": "Back",
  "tutorial.next": "Next",
  "tutorial.finish": "Finish",
  "tutorial.stepCount": "Step {step} of {total}",
  "tutorial.step1Title": "Organize your subjects",
  "tutorial.step1Body": "Create a class for a subject, then open it to add lessons. You can also start with a shared class.",
  "tutorial.step2Title": "Add what you want to learn",
  "tutorial.step2Body": "Inside a lesson, add cards one by one or paste many at once. Choose the format that fits your material.",
  "tutorial.step3Title": "Study your cards",
  "tutorial.step3Body": "Open a lesson and choose Study. Flip cards to recall answers, or use Quiz to practice recognition.",
  "tutorial.step4Title": "Keep your progress",
  "tutorial.step4Body": "Mark how well you remembered each card. Spaced repetition schedules reviews, and Stats shows your progress. By default only flashcard answers count as progress — turn on Quiz answers count as Know It in Preferences to let quiz answers count too.",
  "tutorial.step5Title": "Save new English words",
  "tutorial.step5Body": "While studying in server mode, select a word or phrase on either side of a card, or in a quiz question, explanation or answer option once you have answered, and choose Save as English word. Open Vocabulary in FlashcardApp to add or remove pending words. In KnowledgeApp, choose Fetch words to create definitions and examples.",
  "pref.textSize": "Text size",
  "pref.theme": "Theme",
  "pref.themeLight": "Light",
  "pref.themeDark": "Dark",
  "pref.themeSystem": "Match device",
  "pref.palette": "Colour theme",
  "pref.style": "Style",
  "pref.styleClassic": "Classic",
  "pref.stylePlayful": "Playful",
  "pref.styleBrutal": "Neo-brutalism",
  "pref.palette.own": "Style colours",
  "pref.highContrast": "High contrast",
  "pref.highContrastHint": "Brighter text and vivid colours on the page and both sides of the card.",
  "pref.styleHint": "The shape of buttons, cards and corners.",
  "pref.capStudy": "Study",
  "pref.capApp": "App",
  "pref.capAccount": "Account",
  "pref.secDisplay": "Display",
  "pref.secWorkload": "Busy days",
  "pref.secAnswerFeedback": "When you answer",
  "pref.secReadAloud": "Read aloud",
  "pref.paletteMore": "More colours ({n})",
  "pref.valGoal": "{n} a day",
  "pref.palette.parchment": "Parchment",
  "pref.palette.sage": "Sage",
  "pref.palette.slate": "Slate",
  "pref.palette.sepia": "Sepia",
  "pref.palette.plum": "Plum",
  "pref.palette.harbour": "Harbour",
  "pref.palette.serika": "Serika",
  "pref.palette.nord": "Nord",
  "pref.palette.gruvbox": "Gruvbox",
  "pref.palette.solarized": "Solarized",
  "pref.palette.catppuccin": "Catppuccin",
  "pref.palette.rosepine": "Rosé Pine",
  "pref.palette.everforest": "Everforest",
  "pref.palette.tokyonight": "Tokyo Night",
  "pref.palette.dracula": "Dracula",
  "pref.palette.candy": "Candy",
  "pref.palette.bubblegum": "Bubblegum",
  "pref.palette.meadow": "Meadow",
  "pref.palette.indigo": "Indigo",
  "pref.palette.pulse": "Pulse",
  "pref.haptics": "Vibration feedback",
  "pref.sounds": "Sound effects",
  "pref.soundsHint": "A marimba note when a quiz answer or a retyped answer is right, a low knock when it is wrong.",
  "pref.hapticsUnsupported": "This browser can't vibrate. iPhone ticks on iOS 18 and later, Android vibrates; the setting syncs to both.",
  "pref.language": "Language",
  "pref.speed": "Speed",
  "pref.testSpeed": "Test speed",
  "pref.voiceAuto": "Automatic",
  "pref.voiceBetter": "better quality",
  "pref.voiceOnline": "online",
  "pref.voiceMore": "More voices ({n})",
  "pref.voiceHint": "Tap a voice to hear it and use it. Voices belong to this device, so the choice is kept here.",
  "pref.voiceBetterTip": "Better voices can be downloaded: on iPhone in Settings › Accessibility › Spoken Content › Voices, on a Mac in System Settings › Accessibility › Spoken Content.",
  "tts.noVoice": "This device has no {lang} voice to read this card.",
  "pref.maxReviewsPerDay": "Max reviews per day",
  "pref.loadBalance": "Spread reviews evenly",
  "pref.loadBalanceHint": "Moves each due date by a day or two toward a quieter day. Your memory of the card is barely affected.",
  "pref.easyDays": "Easy days",
  "pref.easyDaysHint": "Tap a day to cycle Normal, Light and Minimum. Light gets about half the usual reviews; Minimum only cards that cannot move to another day.",
  "pref.easyNormal": "Normal",
  "pref.easyLight": "Light",
  "pref.easyMinimum": "Min",
  "pref.easyDayLabel": "{day}: {level}",
  "pref.forecastTitle": "Due in the next 14 days",
  "pref.forecastBar": "{date}: {n} due",
  "pref.memoryQuestion": "How much do you want to remember?",
  "pref.memoryFewer": "Fewer reviews",
  "pref.memoryBalanced": "Balanced",
  "pref.memoryMore": "Remember more",
  "pref.memoryRecommended": "Recommended",
  "pref.memoryForget": "You will forget about 1 card in {n}.",
  "pref.memoryExam": "Good before an exam.",
  "pref.memoryPerDay": "≈ {n} / day",
  "pref.adaptMemory": "Adapt to my memory",
  "pref.adaptHint": "Learns how fast you forget from your answers, and times reviews to match.",
  "pref.adaptOff": "Off: the standard schedule everyone starts with is used.",
  "pref.adaptWaiting": "Starts after {n} more answers.",
  "pref.adaptSoon": "Adapting after your next answer.",
  "pref.adaptDone": "Adapted to you on {date}, from {n} answers.",
  "pref.reminders": "Remind me to study",
  "pref.reminderTime": "Every day at",
  "pref.reminderHint": "Only on days with cards to review, and not if you have already studied.",
  "pref.reminderStreak": "Save my streak in the evening",
  "pref.reminderStreakHint": "One more nudge in the evening, only if you have not studied today and your streak would end.",
  "pref.reminderTest": "Send a test reminder",
  "pref.reminderSent": "Sent. It should arrive in a few seconds.",
  "pref.reminderNoDevice": "This device is not set up yet. Turn reminders off and on again.",
  "pref.reminderFailed": "Could not set up reminders on this device. Try again later.",
  "pref.reminderBlocked": "Notifications are blocked for this site. Allow them in your browser settings, then try again.",
  "pref.reminderUnsupported": "This browser cannot show reminders.",
  "pref.reminderIphone": "To get reminders on iPhone, add the app to your Home Screen first: tap Share, then \"Add to Home Screen\", and open it from there.",
  "pref.adaptStandard": "Checked on {date}: the standard schedule already fits you, so it is kept.",
  "pref.adaptRetry": "Tries again after {n} more answers.",
  "pref.noLimit": "No limit",
  "pref.maxReviewsInvalid": "Enter a whole number (0 or more), or leave it empty for no limit.",
  "pref.apiTokens": "API tokens",
  "pref.apiTokensHint": "Lets KnowledgeApp send card updates to your account.",
  "pref.tokenName": "Token name",
  "pref.createToken": "Create token",
  "pref.tokenCopyOnce": "Copy this token now — it won't be shown again.",
  "pref.copy": "Copy",
  "pref.copied": "Copied",
  "pref.revoke": "Revoke",
  "pref.lastUsed": "Last used {date}",
  "pref.neverUsed": "Never used",
  "pref.noTokens": "No tokens",
  "upstream.updated": "Updated — needs review",
  "upstream.deleted": "Removed from source",
  "upstream.showPrevious": "Show previous",
  "upstream.hidePrevious": "Hide previous",
  "upstream.previous": "Previous",
  "upstream.markReviewed": "Mark reviewed",
  "upstream.navTitle": "Updates",
  "upstream.screenTitle": "Updates",
  "upstream.bannerText": "{n} cards changed by KnowledgeApp",
  "upstream.bannerText_one": "{n} card changed by KnowledgeApp",
  "upstream.review": "Review",
  "upstream.summary": "{n} cards need review · {updated} updated · {deleted} removed",
  "upstream.summary_one": "{n} card needs review · {updated} updated · {deleted} removed",
  "upstream.empty": "You are up to date",
  "upstream.emptyHow": "When KnowledgeApp rewords, adds or removes cards in your classes, they appear here for you to review.",
  "upstream.noneInFilter": "No cards in this filter.",
  "upstream.filterAll": "All",
  "upstream.filterUpdated": "Updated",
  "upstream.filterDeleted": "Removed",
  "upstream.byClass": "By class",
  "upstream.classUpdated": "{n} updated",
  "upstream.classRemoved": "{n} removed",
  "upstream.current": "Current",
  "upstream.openInLesson": "Open in lesson",
  "upstream.markAllShown": "Mark all shown as reviewed",
  "upstream.deleteRemoved": "Delete removed cards",
  "upstream.confirmDeleteRemoved": "Delete {n} cards removed from the source? Your study history and stats are kept.",
  "upstream.confirmDeleteRemoved_one": "Delete {n} card removed from the source? Your study history and stats are kept.",
  "upstream.confirmAckAll": "Mark {n} cards as reviewed?",
  "upstream.confirmAckAll_one": "Mark {n} card as reviewed?",
  "upstream.studyUpdated": "Study updated cards",
  "upstream.markedOne": "“{name}” marked as reviewed.",
  "upstream.markedMany": "{n} cards marked as reviewed: {names}",
  "vocabulary.nav": "Vocabulary",
  "vocabulary.screenTitle": "Vocabulary",
  "vocabulary.loading": "Loading vocabulary queue…",
  "vocabulary.noPending": "No saved words yet",
  "vocabulary.emptyHow": "While studying, select a word on a card and choose \"Save as English word\", or use Add word above. KnowledgeApp makes cards from the words saved here.",
  "vocabulary.pendingCount": "{n} words waiting for KnowledgeApp",
  "vocabulary.pendingCount_one": "{n} word waiting for KnowledgeApp",
  "vocabulary.add": "Add word",
  "vocabulary.addTitle": "Add a word to the queue",
  "vocabulary.wordLabel": "Word or phrase",
  "vocabulary.wordPlaceholder": "e.g. resilient",
  "vocabulary.contextLabel": "Context (optional)",
  "vocabulary.contextPlaceholder": "Sentence or note to clarify the meaning",
  "vocabulary.source": "From {class} › {lesson}",
  "vocabulary.waiting": "{n} words waiting to be defined",
  "vocabulary.waiting_one": "{n} word waiting to be defined",
  "vocabulary.waitingWhere": "KnowledgeApp adds them to English Vocabulary › Saved Words.",
  "vocabulary.deleteWord": "Delete ‘{word}’",
  "vocabulary.removed": "Removed ‘{word}’",
  "vocabulary.enterWord": "Enter a word or phrase.",
  "vocabulary.addError": "Couldn't add the word: {message}",
  "vocabulary.deleteError": "Couldn't remove the word: {message}",
  "vocabulary.alreadyFetched": "This word has already been fetched by KnowledgeApp.",
  "vocabulary.duplicatePending": "‘{word}’ is already in the queue with the same context. Add a different context to save another meaning.",
  "vocabulary.duplicateFetched": "‘{word}’ is already in your vocabulary deck with the same context. Add a different context to save another meaning.",
  "setup.updated": "Updated",
  "setup.hintUpdated": "Cards KnowledgeApp changed since you last reviewed them",
  "setup.leeches": "Leeches",
  "setup.hintLeeches": "Cards you have forgotten 8 or more times since they were last edited. Edit them, or study them on their own.",
  "setup.mixedUp": "Mixed up",
  "setup.hintMixedUp": "Pairs of cards you have mixed up. Each question offers just the two, so you learn to tell them apart.",
  "leech.tag": "Leech",
  "leech.tagCount": "Leech · forgot {n}×",
  "leech.tooltip": "Forgotten {n} times since this card was last edited. Click for options.",
  "leech.rewriteRequested": "Rewrite requested",
  "leech.rewriteRequestedTooltip": "KnowledgeApp will rewrite this card on its next run. Editing it yourself cancels the request.",
  "leech.title": "This card isn't sticking",
  "leech.body": "You've forgotten it {n} times. Reviewing it again rarely helps. Shortening it, splitting it, or adding an example usually does.",
  "leech.editCard": "Edit card",
  "leech.askRewrite": "Ask KnowledgeApp to rewrite",
  "leech.rewriteAlreadyRequested": "Rewrite requested",
  "leech.keepStudying": "Keep studying",
  "leech.bodyShort": "You've forgotten it {n} times. Reviewing it again rarely helps.",
  "leech.causeKind": "Likely cause",
  "leech.causeMixed": "You mix it up with {term}",
  "leech.causeMixedBody": "You picked {term} for it {n} times. Seeing the two side by side usually fixes this.",
  "leech.causeMixedBody_one": "You picked {term} for it once. Seeing the two side by side usually fixes this.",
  "leech.causeNeeds": "It builds on {n} cards you're not sure of",
  "leech.causeNeeds_one": "It builds on a card you're not sure of",
  "leech.causeNeedsBody": "{terms}: learn these first, then this card.",
  "leech.causeNeedsBody_one": "{terms}: learn it first, then this card.",
  "leech.causeLong": "The answer is long",
  "leech.causeLongBody": "{n} words. A long answer is hard to recall whole. Keeping only what the front asks for usually helps.",
  "leech.causeUnclear": "No clear cause found",
  "leech.causeUnclearBody": "It isn't mixed up with another card, doesn't rest on shaky cards, and isn't long. The wording may be unclear: an example often helps.",
  "leech.tellApart": "Tell them apart",
  "leech.reviewNeeds": "Review {n} first",
  "leech.reviewNeeds_one": "Review it first",
  "leech.askShorten": "Ask KnowledgeApp to shorten it",
  "toast.rewriteRequested": "KnowledgeApp will rewrite this card on its next run.",
  "flag.button": "Report this card",
  "flag.pending": "Problem reported — KnowledgeApp will look at it on its next run",
  "flag.title": "What's wrong with this card?",
  "flag.wrong": "The fact is wrong",
  "flag.front": "The front is unclear",
  "flag.back": "The back is too long or muddled",
  "flag.typo": "A typo or broken formula",
  "flag.other": "Something else",
  "flag.noteLabel": "Note (optional)",
  "flag.notePlaceholder": "What should it say?",
  "flag.noteRequired": "Say what is wrong with the card.",
  "flag.pickIssue": "Tick what is wrong with the card.",
  "flag.hint": "Tick all that apply.",
  "flag.send": "Send to KnowledgeApp",
  "flag.update": "Update report",
  "flag.waiting": "Already sent. KnowledgeApp will look at it on its next run; sending again replaces your report.",
  "flag.lastUnchanged": "Last time, KnowledgeApp left this card as it was",
  "flag.lastRewritten": "Last time, KnowledgeApp rewrote this card.",
  "flag.lastMissing": "Last time, KnowledgeApp could not find this card.",
  "flag.front_side": "Front",
  "flag.back_side": "Back",
  "feedback.title": "Your feedback",
  "feedback.hint": "Every card you flagged or asked to rewrite, and what KnowledgeApp decided.",
  "feedback.none": "Nothing sent yet",
  "feedback.leech": "Rewrite requested",
  "feedback.you": "You: “{note}”",
  "feedback.waiting": "Waiting for KnowledgeApp's next run.",
  "feedback.outcomeRewritten": "Rewritten.",
  "feedback.outcomeUnchanged": "Left as it was.",
  "feedback.outcomeMissing": "KnowledgeApp could not find this card.",
  "toast.flagSent": "Sent. KnowledgeApp will fix this card on its next run.",

  "nav.home": "Home",
  "nav.dashboard": "Dashboard",
  "dashboard.dueLater": "{n} more due in the next {days} days",
  "dashboard.dueLaterNone": "Nothing more due in the next {days} days",
  "ach.nav": "Achievements",
  "ach.filterAll": "All",
  "ach.earnedCount": "{n} of {total} earned",
  "ach.earnedOn": "Earned {date}",
  "ach.wasEarned": "was earned",
  "ach.waiting": "{n} waiting",
  "ach.notYet": "Not yet",
  "ach.goalOff": "Daily goal is off",
  "ach.allLink": "All achievements →",
  "ach.tier1": "bronze",
  "ach.tier2": "silver",
  "ach.tier3": "gold",
  "ach.tier4": "platinum",
  "ach.tier5": "diamond",
  "ach.earnedLine": "{name} earned",
  "ach.earnedTierLine": "{name} · {tier}, {threshold}",
  "ach.newCount": "{n} new",
  "ach.loadFailed": "Couldn't load achievements.",
  "ach.progress": "{cur} / {target} {unit}",
  "ach.progressPct": "{cur}% of {target}%",
  "ach.bestClass": "Best class: {pct}% mastered",
  "ach.count": "{n} {unit}",
  "ach.unit.days": "days",
  "ach.unit.days_one": "day",
  "ach.unit.lessons": "lessons",
  "ach.unit.lessons_one": "lesson",
  "ach.unit.cards": "cards",
  "ach.unit.cards_one": "card",
  "ach.unit.words": "words",
  "ach.unit.words_one": "word",
  "ach.unit.typed": "typed",
  "ach.unit.hours": "hours",
  "ach.unit.hours_one": "hour",
  "ach.unit.fixes": "fixes",
  "ach.unit.fixes_one": "fix",
  "ach.unit.weeks": "weeks",
  "ach.unit.weeks_one": "week",
  "ach.unit.reviews": "reviews",
  "ach.unit.reviews_one": "review",
  "ach.unit.min": "min",
  "ach.unit.classes": "classes",
  "ach.unit.classes_one": "class",
  "ach.unit.times": "times",
  "ach.unit.times_one": "time",
  "ach.unit.months": "months",
  "ach.unit.months_one": "month",
  "ach.unit.books": "books",
  "ach.unit.books_one": "book",
  "ach.unit.sessions": "sessions",
  "ach.unit.sessions_one": "session",
  "ach.unit.passages": "passages",
  "ach.unit.passages_one": "passage",
  "ach.group.showingUp": "Showing up",
  "ach.group.mastery": "Mastery",
  "ach.group.effort": "Effort",
  "ach.group.method": "How you study",
  "ach.group.curiosity": "Curiosity",
  "ach.dayStreak.name": "Day streak",
  "ach.dayStreak.desc": "Study on consecutive days. Your best streak counts.",
  "ach.daysStudied.name": "Days studied",
  "ach.daysStudied.desc": "Every day you studied, in total.",
  "ach.goalKeeper.name": "Goal keeper",
  "ach.goalKeeper.desc": "Reach your daily goal on consecutive days.",
  "ach.aboveAverage.name": "Above your average",
  "ach.aboveAverage.desc": "Study longer than your 30-day average, day after day.",
  "ach.comeback.name": "Comeback",
  "ach.comeback.desc": "Times you came back after a week or more away and studied three days running.",
  "ach.steadyRhythm.name": "Steady rhythm",
  "ach.steadyRhythm.desc": "Weeks in a row with five or more study days.",
  "ach.dueZero.name": "Due zero",
  "ach.dueZero.desc": "Clear every due card, on consecutive days.",
  "ach.classMastered.name": "Class mastered",
  "ach.classMastered.desc": "Classes with every card mastered: due 21 days or more out.",
  "ach.lessonMastered.name": "Lesson mastered",
  "ach.lessonMastered.desc": "Lessons with every card mastered.",
  "ach.longTermCards.name": "Cards in long-term memory",
  "ach.longTermCards.desc": "Cards mastered: due 21 days or more out.",
  "ach.longMemory.name": "Long memory",
  "ach.longMemory.desc": "Reviews of cards unseen for a month, while your last 50 of them hold 90% right.",
  "ach.vocabInUse.name": "Vocabulary in use",
  "ach.vocabInUse.desc": "Words you saved, now mastered.",
  "ach.toughOne.name": "Tough one tamed",
  "ach.toughOne.desc": "Cards marked Learning three times, later answered Confident.",
  "ach.leechCleared.name": "Leech cleared",
  "ach.leechCleared.desc": "Cards forgotten eight times, now back in review.",
  "ach.recallCleared.name": "Recall cleared",
  "ach.recallCleared.desc": "Days you emptied Needs Recall: no card known only from quizzes was due.",
  "ach.writer.name": "Writer",
  "ach.writer.desc": "Answers typed in Write mode.",
  "ach.deepSession.name": "Deep session",
  "ach.deepSession.desc": "Sessions of 25 minutes or more, with no break over 10 minutes.",
  "ach.hoursStudied.name": "Hours studied",
  "ach.hoursStudied.desc": "Time spent answering cards.",
  "ach.recallFirst.name": "Recall over recognition",
  "ach.recallFirst.desc": "Weeks of 30+ answers, 70% of them flashcards rather than quizzes.",
  "ach.mixedPractice.name": "Mixed practice",
  "ach.mixedPractice.desc": "Sessions that mix three or more classes.",
  "ach.secondLook.name": "Second look",
  "ach.secondLook.desc": "Quiz questions you went back to after getting them wrong.",
  "ach.cardFixer.name": "Card fixer",
  "ach.cardFixer.desc": "Cards edited while studying them.",
  "ach.wordCollector.name": "Word collector",
  "ach.wordCollector.desc": "Words saved to your vocabulary inbox.",
  "ach.explorer.name": "Explorer",
  "ach.explorer.desc": "Weeks in which you studied three or more classes.",
  "ach.builder.name": "Builder",
  "ach.builder.desc": "Cards you made yourself.",
  "ach.fromTheBook.name": "From the book",
  "ach.fromTheBook.desc": "Books from KnowledgeApp you have studied cards from.",
  "ach.freshStart.name": "Fresh start",
  "ach.freshStart.desc": "Cards you made that graduated to review.",
  "ach.fullMonth.name": "Full month",
  "ach.fullMonth.desc": "Study every day of a calendar month.",
  "ach.deepMemory.name": "Deep memory",
  "ach.deepMemory.desc": "Cards whose next review is three months or more away.",
  "ach.cardsLearned.name": "Cards learned",
  "ach.cardsLearned.desc": "New cards you have learned, in total.",
  "ach.chapterDone.name": "Chapter done",
  "ach.chapterDone.desc": "Lessons with every card learned at least once.",
  "ach.bookDone.name": "Book done",
  "ach.bookDone.desc": "Books from KnowledgeApp with every card learned at least once.",
  "ach.sharpSession.name": "Sharp session",
  "ach.sharpSession.desc": "Sessions of 20+ quiz answers, 90% of them right.",
  "ach.secondChance.name": "Second chance",
  "ach.secondChance.desc": "Cards missed, then answered right later in the same session.",
  "ach.passageSolved.name": "Passage solved",
  "ach.passageSolved.desc": "Fill-the-gaps passages with every gap right.",
  "sidebar.yourClasses": "Your Classes",
  "sidebar.newClass": "New Class",
  "home.add": "New",
  "sidebar.toggle": "Toggle sidebar",
  "common.pullToRefresh": "Pull to refresh",
  "common.select": "Select",
  "common.selectAll": "Select all",
  "common.study": "Study",
  "search.titleHint": "Search (Ctrl+K)",
  "search.label": "Search",
  "search.placeholder": "Search flashcards",
  "user.account": "Account",
  "user.linkGoogle": "Link Google Account",
  "user.signOut": "Sign Out",
  "home.selectClasses": "Select Classes",
  "home.classesSelectedCount": "{n} classes selected",
  "home.classesSelectedCount_one": "{n} class selected",
  "home.emptyDefault": "No classes yet. Create your first class to get started.",
  "home.loadFailed": "Couldn't load your classes.",
  "home.loadFailedOffline": "You're offline. Your classes will show when you're back online.",
  "home.tryAgain": "Try again",
  "home.emptyFiltered": "No classes match these filters.",
  "studyNow.noCardsTitle": "No cards yet",
  "studyNow.noCardsSub": "Create a class and add cards to start studying.",
  "studyNow.nothingLeft": "Nothing to study right now.",
  "nav.main": "Main navigation",
  "form.imagePreview": "Preview",
  "sort.sortBy": "Sort by",
  "sort.level": "Level",
  "sort.nameAZ": "Name (A–Z)",
  "sort.bookOrder": "Book order",
  "sort.dueCount": "Due count",
  "sort.dateAdded": "Date added",
  "sort.lastActivity": "Last activity",
  "sort.studyOrder": "Study order",
  "sort.toggleDirection": "Toggle sort direction",
  "layout.label": "Lessons",
  "layout.chapters": "Chapters",
  "layout.concepts": "Concepts",
  "layout.confirmTitle": "Change how lessons are cut?",
  "layout.switch": "Switch",
  "layout.confirmConcept": "Cards move into lessons that each hold one concept and everything under it. Every card keeps its progress, and you can switch back at any time.",
  "layout.confirmChapter": "Cards move back into the book's reading order, up to 25 cards a lesson. Every card keeps its progress, and you can switch back at any time.",
  "layout.nowConcept": "{n} lessons, by concept",
  "layout.nowChapter": "{n} lessons, by chapter",
  "home.tagFilterToggle": "Filter by tag",
  "archive.showArchived": "Show archived classes",
  "archive.archived": "Archived",
  "view.grid": "Grid view",
  "view.list": "List view",
  "share.sharedWithMe": "Shared with me",

  "common.loading": "Loading...",
  "common.archive": "Archive",
  "common.unarchive": "Unarchive",
  "common.pin": "Pin to top",
  "common.unpin": "Unpin",
  "class.pinned": "Pinned: stays at the top whatever the sort",
  "class.pinClass": "Pin Class",
  "class.unpinClass": "Unpin Class",
  "toast.pinned": "Pinned \"{name}\".",
  "toast.unpinned": "Unpinned \"{name}\".",
  "common.edit": "Edit",
  "common.delete": "Delete",
  "home.emptyArchived": "No archived classes.",
  "count.due": "{n} due",
  "count.lessons": "{n} lessons",
  "count.lessons_one": "{n} lesson",
  "count.knownProgress": "{known} / {total} known ({pct}%)",
  "mastery.text": "{pct}% mastered",
  "classHead.where": "Lesson {n} of {total}",
  "classHead.due_one": "You're in {lesson}. 1 card there is due.",
  "classHead.due": "You're in {lesson}. {n} cards there are due.",
  "classHead.new_one": "You're in {lesson}. 1 new card there.",
  "classHead.new": "You're in {lesson}. {n} new cards there.",
  "classHead.learning_one": "You're in {lesson}. 1 card there is still being learned.",
  "classHead.learning": "You're in {lesson}. {n} cards there are still being learned.",
  "classHead.done": "You've been through the whole book. Nothing is due here.",
  "map.view": "Map view",
  "map.list": "List",
  "map.map": "Map",
  "map.label": "Knowledge map",
  "map.line": "{known} remembered · {weak} to review · {new} not started",
  "map.remembered": "{pct}% remembered",
  "map.classes": "{n} classes",
  "map.classes_one": "{n} class",
  "map.chapters": "{n} chapters",
  "map.chapters_one": "{n} chapter",
  "map.chapter": "Chapter {n}",
  "map.pickClass": "Tap a class to see how much of it you remember. Classes close together are close in meaning.",
  "map.pickChapter": "Tap a chapter to see how much of it you remember. Chapters close together are close in meaning.",
  "map.openClass": "Open class",
  "map.studyChapter": "Study this chapter",
  "map.near": "Closest in meaning: {names}",
  "map.none": "No class here is on the map yet. Classes made by KnowledgeApp get a place when they sync.",
  "map.unplaced": "{n} classes are not on the map: only classes made by KnowledgeApp have a place.",
  "map.unplaced_one": "{n} class is not on the map: only classes made by KnowledgeApp have a place.",
  "map.failed": "Couldn't load the map.",
  "classHead.continue": "Continue the book",
  "lesson.wholeChapter": "Whole chapter",
  "mastery.tooltip": "Mastered {mastered} · Known {remembered} · Learning {learning} · New {fresh}. Mastered: the next review is 21 or more days away. Marked Know It: {flagged} / {total}.",
  "class.levelMeta": "Lv {level} · {lessons}",
  "class.knownTooltip": "Cards you've manually marked \"Know It\" in Flashcard mode",
  "class.learnedTooltip": "Every card in this class is learned: none are New or Learning",
  "class.goalLearning": "To earn the ✓, get every card in Learning right ({l} left)",
  "class.goalNew": "To earn the ✓, study every new card ({n} left)",
  "class.goalNewLearning": "To earn the ✓, study every new card ({n} left) and get every card in Learning right ({l} left)",
  "class.goalKnown": "To earn the ✓, mark every card Know It ({n} left)",
  "class.completeTooltip": "Every card in this class is marked Know It",
  "class.masteredTooltip": "Every card in this class is mastered: the next review is 21 or more days away",
  "class.accuracyTooltip": "Accuracy across all recorded attempts (Flashcard + Quiz)",
  "confirm.deleteClass": "Delete class \"{name}\" and all its lessons and cards? Your study history and stats are kept.",
  "confirm.archiveClasses": "Archive {n} selected classes?",
  "confirm.archiveClasses_one": "Archive {n} selected class?",
  "alert.archiveClassesFailed": "Some classes could not be archived. Your selection is still active.",

  "stat.dayStreak": "Day Streak",
  "stat.streakResetsIn": "Resets in {time}",
  "goal.progress": "{done} of {goal} cards today",
  "goal.left": "{n} more to reach your daily goal",
  "goal.left_one": "1 more to reach your daily goal",
  "goal.met": "Goal of {goal} met. Anything more is a bonus.",
  "week.done": "Studied",
  "week.rest": "Rest day: the streak carried over",
  "week.missed": "Missed",
  "week.today": "Today",
  "week.future": "Coming up",
  "pref.dailyGoal": "Daily goal",
  "pref.dailyGoalOff": "Off",
  "pref.dailyGoalHint": "Cards to answer each day, shown as a ring on Home. Counts flashcards and quiz answers.",
  "stat.classes": "Classes",
  "stat.lessons": "Lessons",
  "stat.cards": "Cards",
  "stat.libraryProgress": "Cards mastered",
  "stat.libraryTooltip": "Mastered {mastered} · Known {known} · Learning {learning} · New {fresh}. Mastered: the next review is 21 or more days away.",
  "stat.avgDailyLabel": "Avg/day",
  "stat.minDailyLabel": "Min",
  "stat.maxDailyLabel": "Max",
  "stat.studyTimeTrackedHint": "Based on the {n} days with tracked study time — days studied before time tracking shipped aren't counted here",
  "stat.studyTimeTrackedHint_one": "Based on the {n} day with tracked study time — days studied before time tracking shipped aren't counted here",
  "stat.studyTimeWindowHint": "last {n} days",
  "stat.allTime": "All time",

  "auth.signIn": "Sign In",
  "auth.createAccount": "Create Account",
  "auth.continueWithGoogle": "Continue with Google",
  "common.or": "or",
  "auth.email": "Email",
  "auth.emailPlaceholder": "you@example.com",
  "auth.password": "Password",
  "auth.forgotPassword": "Forgot password?",
  "auth.name": "Name",
  "auth.namePlaceholder": "Your name",
  "auth.minChars": "Min. 6 characters",
  "auth.forgotHint": "Enter your email and we'll send a reset link.",
  "auth.sendResetLink": "Send Reset Link",
  "auth.resetHint": "Choose a new password for your account.",
  "auth.newPassword": "New Password",
  "auth.confirmPassword": "Confirm Password",
  "auth.repeatPassword": "Repeat password",
  "auth.setNewPassword": "Set New Password",
  "auth.backToSignIn": "Back to sign in",
  "auth.loginFailed": "Login failed",
  "common.networkError": "Network error",
  "common.refreshing": "Refreshing…",
  "auth.registrationFailed": "Registration failed",
  "auth.enterEmail": "Please enter your email",
  "auth.devResetLink": "Dev mode — reset link: {url}",
  "auth.resetLinkSent": "If that email exists, a reset link has been sent. Check your inbox.",
  "auth.minCharsError": "Password must be at least 6 characters",
  "auth.passwordsNoMatch": "Passwords do not match",
  "auth.resetFailed": "Reset failed",
  "auth.googleCancelled": "Google sign-in was cancelled.",
  "auth.googleLinked": "Google account linked. You can now sign in with Google.",
  "auth.googleFailed": "Google sign-in failed. Please try again.",
  "auth.googleAlreadyLinked": "This Google account is already linked to another user.",
  "auth.googleEmailHasPassword": "An account with this email already signs in with a password. Sign in with it (or reset it with Forgot password), then link Google in Preferences.",
  "auth.googleUnverified": "Google has not verified this account's email, so it can't be used to sign in.",
  "auth.genericError": "Authentication error.",

  "common.back": "Back",
  "common.moreOptions": "More options",
  "common.stats": "Stats",
  "common.share": "Share",
  "common.export": "Export",
  "import.invalidJson": "That file isn't valid JSON.",
  "import.success": "Imported {classes}, {lessons}, {cards}.",
  "import.importing": "Importing…",
  "import.importFile": "Import file",
  "import.open": "Open",
  "pref.groupAppearance": "Appearance",
  "pref.groupSound": "Sound & speech",
  "pref.groupData": "Account & data",
  "study.reviewDueShort": "Quiz · {n}",
  "count.classes": "{n} classes",
  "count.classes_one": "{n} class",
  "common.zeroSelected": "0 selected",
  "common.nSelected": "{n} selected",
  "common.deleteSelected": "Delete selected",
  "move.open": "Move to…",
  "move.title_one": "Move {n} card",
  "move.title": "Move {n} cards",
  "move.class": "Class",
  "move.lesson": "Lesson",
  "move.hint": "Review history and due dates move with the cards.",
  "move.noLesson": "This class has no lesson of this kind.",
  "move.go": "Move",
  "move.done_one": "Moved {n} card to {lesson}.",
  "move.done": "Moved {n} cards to {lesson}.",
  "move.linkedStay_one": "{n} card from KnowledgeApp stays where it put it.",
  "move.linkedStay": "{n} cards from KnowledgeApp stay where it put them.",
  "move.failed": "Couldn't move the cards. Try again.",
  "common.shuffle": "Shuffle",
  "class.editClass": "Edit Class",
  "class.archiveClass": "Archive Class",
  "class.aiPromptGuide": "AI Prompt Guide",
  "class.bulkImport": "Paste lessons",
  "class.newLesson": "+ Lesson",
  "class.studyClass": "Study class",
  "class.emptyLessons": "No lessons yet. Add a lesson to this class.",
  "lesson.studySelected": "Study selected",
  "lesson.editLesson": "Edit Lesson",
  "lesson.addCard": "+ Add Card",
  "lesson.bulkAdd": "+ Paste cards",
  "lesson.reviewDueZero": "Quick quiz · 0 due",
  "lesson.emptyCards": "No cards yet. Add cards to start studying.",
  "sort.lastStudied": "Last studied",
  "sort.lastCardAdded": "Last card added",
  "setup.title": "Study Setup",
  "setup.cardCount": "Card Count",
  "setup.all": "All",
  "setup.filter": "Filter",
  "setup.allCards": "All Cards",
  "setup.dueOnly": "Due Only",
  "setup.needsRecall": "Needs Recall",
  "setup.stillLearning": "Learning",
  "setup.mode": "Mode",
  "setup.flashcards": "Flashcards",
  "setup.flashcardWrite": "Flashcard & Write",
  "setup.quiz": "Quiz",
  "setup.cardOrder": "Card Order",
  "setup.inOrder": "In Order",
  "setup.startStudying": "Start Studying",
  "setup.studyCount": "Study {n} cards",
  "setup.studyCount_one": "Study {n} card",
  "setup.studyCountOf": "Study {n} of {total} matching cards",
  "setup.loadFailed": "Couldn't load cards — try again.",
  "setup.studyingTogether": "Studying {n} lessons together",
  "setup.hintAll": "Study all cards",
  "setup.hintDue": "Only cards due for review (SRS)",
  "setup.hintNeedsRecall": "Cards you've only confirmed by recognizing them in a quiz, not by recalling them — answer in Flashcard mode to confirm you really know them",
  "setup.hintLearning": "Cards not yet known / still learning",
  "setup.hintFlashcardMode": "Recall it yourself first — the strongest signal for spaced repetition.",
  "setup.hintFlashcardWriteMode": "Type your answer before flipping, then flip to compare — an extra production step on top of recall.",
  "setup.cram": "Cram",
  "setup.hintCram": "For a test: a card you miss comes back a few cards later, and each card leaves the round after 3 correct answers.",
  "summary.cramNote": "{done} of {n} cards reached their goal · misses: {misses}",
  "setup.hintQuizMode": "Faster. A right answer counts as Know It, a wrong one as Learning.",
  "setup.newCardEstimateLabel": "New cards recommended today",
  "dashboard.newCardsShortLabel": "Suggested new cards",
  "dashboard.futureDueTodayHint": "Includes cards already due or overdue",
  "setup.newCardEstimateDefaultNote": "Default estimate — not personalized yet. Keep studying and this will adapt to your pace.",
  "setup.newCardEstimateZeroNote": "Your accuracy dipped over the last week — focus on reviewing what you've already started before adding new cards.",
  "setup.newCardEstimatePersonalizedNote": "Based on your study history and recent accuracy.",
  "setup.newCardEstimateNoneLeft": "No new cards left — you've introduced everything!",
  "setup.presets": "Presets",
  "setup.presetNamePlaceholder": "Preset name",
  "setup.savePreset": "+ Save these settings as a preset",
  "setup.deletePresetConfirm": "Delete preset \"{name}\"?",
  "setup.managePresets": "Manage presets",
  "setup.managePresetsTitle": "Manage Presets",
  "setup.noPresetsYet": "No presets saved yet.",
  "setup.moveUp": "Move up",
  "setup.moveDown": "Move down",
  "setup.renamePreset": "Rename",
  "setup.updatePresetHint": "Update to current setup",
  "setup.presetUpdated": "Updated!",
  "setup.interleaved": "Interleaved",


  "lesson.nextReviewIn": "Next review in {time}",
  "format.termDef": "Term↔Def",
  "format.mcq": "MCQ",
  "format.trueFalse": "True/False",
  "format.imageDef": "Image↔Def",
  "format.cloze": "Fill the gap",
  "format.gapfill": "Fill the gaps",
  "gapfill.title": "Fill the gaps",
  "gapfill.gaps": "{n} gaps",
  "gapfill.check": "Check",
  "gapfill.progress": "{n} of {total} filled · tap a word to place it, tap a gap to clear it",
  "gapfill.result": "{n} of {total} right",
  "gapfill.suggested": "Suggested: {grade}",
  "gapfill.empty": "Gap {n}, empty",
  "gapfill.filled": "Gap {n}: {word}. Tap to clear",
  "gapfill.right": "Gap {n}: {word}, right",
  "gapfill.wrong": "Gap {n}: wrong, the answer is {word}",
  "gapfill.passage": "Passage",
  "gapfill.wrongWords": "Wrong words in the bank",
  "gapfill.wrongWordsHint": "One per line, up to 6.",
  "validate.gapfillWrong": "Up to 6 wrong words, each under 100 characters.",
  "gapfill.help": "Each gap is written {{c1::word}}, {{c2::word}} and so on; every gap is hidden at once and filled from the word bank.",
  "card.editGapfill": "Edit passage",
  "cloze.blank": "blank",
  "cloze.blankHint": "blank, hint: {hint}",
  "cloze.sentence": "Sentence",
  "cloze.help": "Hidden words are written {{c1::word}}. Every c1 is hidden together on this card.",
  "card.editCloze": "Edit gap card",
  "count.cards": "{n} cards",
  "count.notStudying": "{n} filtered out",
  "card.notStudying": "Filtered out · {names}",
  "card.notStudyingWhy": "You are skipping {names} in Study now ⚙",
  "count.cards_one": "{n} card",
  "confirm.deleteLesson": "Delete lesson \"{title}\" and all its cards? Your study history and stats are kept.",
  "alert.noCardsDue": "No cards are due for review right now.",
  "alert.dailyReviewCapReached": "You've hit your daily review cap — come back tomorrow!",
  "bulk.andMore": "... and {n} more",
  "bulk.summary": "{lessons}, {cards} total",
  "class.unarchiveClass": "Unarchive Class",

  "time.never": "never",
  "time.justNow": "just now",
  "time.minutesAgo": "{n} min ago",
  "time.hoursAgo": "{n}h ago",
  "time.daysAgo": "{n}d ago",
  "time.weeksAgo": "{n}w ago",
  "time.notScheduled": "not scheduled",
  "time.now": "now",
  "time.today": "Today",
  "time.inMinutes": "in {n} min",
  "unit.s": "{n}s",
  "unit.min": "{n} min",
  "unit.lessThanMin": "<1 min",
  "unit.h": "{n}h",
  "unit.hMin": "{h}h {m}m",
  "unit.d": "{n}d",
  "unit.mo": "{n} mo",
  "unit.y": "{n} yr",
  "time.inHours": "in {n}h",
  "time.inDays": "in {n}d",
  "card.metaBoth": "Next review {next} · studied {ago}",
  "card.metaNext": "Next review {next}",
  "card.metaStudied": "Studied {ago}",

  "study.exitSession": "Exit study session",
  "study.exit": "Exit",
  "study.editCard": "Edit card",
  "study.deleteCard": "Delete card",
  "study.clickToFlip": "Tap or click to flip",
  "study.showAnswer": "Show answer",
  "study.typeYourGuessPlaceholder": "Type your answer...",
  "study.yourGuess": "Your answer: {text}",
  "hero.streak": "Streak",
  "hero.today": "Today",
  "hero.cardsToday": "{n} cards today",
  "hero.streakDays": "{n} day streak",
  "hero.perDayLast": "{time} a day, last {n} days",
  "hero.masteredOf": "{n} of {total} mastered",
  "hero.first": "First",
  "hero.then": "Then",
  "hero.studied": "Studied",
  "hero.studiedToday": "Today {time}",
  "hero.studiedHint": "Bar fills at your average day ({time})",
  "hero.newCards": "New cards",
  "hero.reviews": "Reviews",
  "hero.reviewsHint": "Against Max reviews per day (Preferences)",
  "hero.lastDays": "Last {n} days",
  "hero.perDay": "a day",
  "hero.total": "total",
  "hero.shortest": "shortest",
  "hero.longest": "longest",
  "hero.sparkLabel": "Daily study time, last {n} days",
  "hero.aboveAvgRun1": "1 day above average",
  "hero.aboveAvgKeep": "{time} more today keeps it going.",
  "hero.aboveAvgStart": "{time} more today starts a run.",
  "stat.aboveAvgLabel": "Above-average run",
  "undo.button": "Undo",
  "undo.graded": "Marked {grade}",
  "undo.failed": "That grade can no longer be undone",
  "hint.button": "Show first word",
  "hint.more": "Show next word",
  "hint.cap": "Hint used · best grade is Hard",
  "hint.moreWords": "+{n} words",
  "hint.moreWords_one": "+{n} word",
  "hint.usedTitle": "You used a hint, so this card counts as Hard at best",
  "study.retypeLabel": "Type the answer to continue",
  "study.retypeRequiredHint": "Type (or confirm) the answer above to continue",
  "study.retypePlaceholder": "Type the answer...",
  "study.retypeMismatch": "Not quite — try again.",
  "enc.right1": "Nice!",
  "enc.right2": "Spot on!",
  "enc.right3": "Great recall!",
  "enc.right4": "Correct!",
  "enc.right5": "You've got it!",
  "enc.right6": "Well done!",
  "enc.rightSub1": "That one's sticking.",
  "enc.rightSub2": "Your memory is doing the work.",
  "enc.rightSub3": "Keep this pace.",
  "enc.wrong1": "Not quite",
  "enc.wrong2": "Almost",
  "enc.wrong3": "Good try",
  "enc.wrongSub": "The right answer is marked. Mistakes now make it stick later.",
  "enc.combo3": "3 in a row!",
  "enc.combo5": "5 in a row! On fire",
  "enc.combo10": "{n} in a row! Unstoppable",
  "enc.comboSub": "Your streak of right answers is growing.",
  "enc.half": "Halfway there.",
  "enc.oneLeft": "One more to go.",
  "study.retypeCorrect": "Correct!",
  "study.retypeCloseEnough": "Close enough!",
  "study.latexConfirmLabel": "Review the answer above, then continue when you've got it",
  "study.latexContinue": "I recalled it — Continue",
  "study.speakP": "Speak (P)",
  "study.speakFront": "Speak front",
  "study.speakBack": "Speak back",
  "study.speakTerm": "Speak term",
  "study.translate": "Translate visible side (Alt+T)",
  "study.translating": "Translating…",
  "study.translationUnavailable": "Translation is available in server mode only.",
  "study.translationFailed": "Couldn't translate this side. Try again.",
  "study.translationEmpty": "There is no text on this side to translate.",
  "study.translationResult": "Translation",
  "keymap.translate": "Translate visible side into your preferred language",
  "study.saveWord": "Save as English word",
  "study.savingWord": "Saving word…",
  "study.wordQueued": "Saved — fetch in KnowledgeApp",
  "study.wordSaveFailed": "Couldn't save the word. Try again.",
  "study.wordAlreadyQueued": "Already saved with this context",
  "study.wordAlreadyFetched": "Already in your vocabulary deck",
  "study.prev": "Prev",
  "study.prevCard": "Previous card (←)",
  "study.nextCard": "Next card (→)",
  "study.stillLearningHint": "Learning (1)",
  "study.learning": "Learning",
  "study.hardHint": "Hard (2) — recalled it, but it took some effort",
  "study.hard": "Hard",
  "study.knowItHint": "Know It (3)",
  "study.knowIt": "Know It",
  "study.confidentHint": "Confident (4)",
  "study.confident": "Confident",
  "study.next": "Next",
  "results.title": "Results",
  "results.retry": "Retry",
  "results.retryMissed": "Retry the {n} you missed",
  "results.retryMissed_one": "Retry the one you missed",
  "results.changeSetup": "Change Setup",
  "results.backToLesson": "Back to Lesson",
  "results.backToHome": "Back to Home",
  "results.backToClass": "Back to Class",
  "results.backToUpdates": "Back to Updates",
  "results.backToDashboard": "Back to Dashboard",
  "cram.forTest": "Cram for a test",
  "cram.nameLabel": "Test name",
  "cram.namePlaceholder": "e.g. Statistics midterm",
  "cram.dateLabel": "Test date and time",
  "cram.lessons": "{n} lessons",
  "cram.lessons_one": "1 lesson",
  "cram.create": "Start cramming",
  "cram.nameRequired": "Give the test a name.",
  "cram.invalidDate": "Pick a time within the next year.",
  "cram.inDays": "Test in {d} d {h} h",
  "cram.inHours": "Test in {h} h {m} min",
  "cram.inMinutes": "Test in {m} min",
  "cram.over": "The test time has passed",
  "cram.ready": "{pct}% ready · {n} of {total} cards recalled in the last round without a miss",
  "cram.roundReady": "Round {n} is ready.",
  "cram.nextAt": "Next round at {time}. Spacing rounds out makes them stick; you can start early.",
  "cram.startRound": "Start round {n}",
  "cram.finalStatus": "Final review: {n} cards you have seen, the ones you missed most first. Nothing new now.",
  "cram.startFinal": "Start final review",
  "cram.sleep": "It's late and the test is tomorrow. Sleep will do more for these cards than another round.",
  "cram.overNote": "Your cards stay in normal review, so what you crammed is kept.",
  "cram.changeDate": "Change date",
  "cram.end": "End cram",
  "cram.confirmEndTitle": "End this cram?",
  "cram.confirmEnd": "Your cards and their progress stay as they are.",
  "cram.rounds": "{n} rounds done",
  "cram.rounds_one": "1 round done",
  "cram.homeTitle": "Cramming",
  "cram.noCards": "These lessons have no flashcards to cram.",
  "results.backToCram": "Back to Cram",
  "summary.title": "Session Complete",
  "summary.cardsStudied": "cards studied",
  "done.perfect": "Perfect session!",
  "done.great": "Great session!",
  "done.complete": "Session complete",
  "done.cards": "Cards",
  "done.questions": "Questions",
  "done.known": "Known",
  "done.bestRun": "Best run",
  "done.time": "Time",
  "done.streak": "Day streak {from} → {to}",
  "done.streakMilestone": "{n}-day streak!",
  "done.goalMet": "Daily goal reached: {n} cards today",
  "done.newBadge": "New badge",
  "done.seeBadges": "See badges",
  "done.near": "Almost there: {name}",
  "done.nearGain": "this session +{n}",
  "done.lessonDone": "Lesson finished: {title}",
  "done.classDone": "No new cards left in {name}",
  "done.classDoneNext": "New cards now come from {name}.",
  "done.classDoneAll": "Every class is through its new cards: Study now is reviews only.",
  "done.lessonDoneSub": "All {n} of its cards learned",
  "done.lessonDoneSub_one": "Its one card learned",
  "done.lessonsDone": "{n} lessons finished",
  "done.record": "New record: {n} answers in a day",
  "done.recordSub": "Old record {old}, {date}",
  "eta.minutes": "~{n} min left",
  "eta.underMinute": "<1 min left",
  "studyNow.modeLabel": "Review with",
  "studyNow.learnNew": "Learn {n} new cards",
  "studyNow.reviewNext": "Review {n} cards",
  "studyNow.orderLabel": "Study order",
  "studyNow.whichCards": "Which cards",
  "studyNow.kinds": "Kinds of card",
  "studyNow.style": "Written as",
  "studyNow.settings": "Study settings",
  "studyNow.settingsTitle": "Study now settings",
  "studyNow.secHow": "How you study",
  "studyNow.modeHint": "For reviews. New cards are always learnt as flashcards.",
  "studyNow.firstHint": "Which half of the session comes first: due reviews or new cards.",
  "studyNow.styleHint": "Which wording of each card you study.",
  "studyNow.kindsHint": "Untick a kind to leave its cards out of Study now.",
  "studyNow.allKinds": "All",
  "studyNow.bothStyles": "Both",
  "studyNow.skipKinds": "skip {names}",
  "studyNow.skipCount": "skip {n} kinds",
  "studyNow.hidden": "{n} hidden",
  "studyNow.clearFilter": "Show all kinds of card",
  "studyNow.reviewFirst": "Review first",
  "studyNow.newFirst": "Learn first",
  "studyNow.barNewDone": "Learned ✓",
  "quiz.ifRight": "If right: back in {time}",
  "memstrip.empty": "Each card you answer lands here as a dot",
  "memstrip.first": "Back in {now}",
  "memstrip.moved": "Back in {now}, was {prev}",
  "memstrip.notDue": "Not due yet, so its schedule stays as it was.",
  "memstrip.pastMonth": "{n} past a month",
  "memstrip.label": "When the cards you answered come back",
  "memend.pastMonth": "{n} cards will now stay with you past a month",
  "memend.pastMonth_one": "1 card will now stay with you past a month",
  "memend.before": "Before this session: {n}.",
  "memend.further": "{n} cards pushed further out",
  "memend.further_one": "1 card pushed further out",
  "memend.none": "These cards need a few more goes",
  "memend.fresh": "{n} new cards had no place before this session.",
  "memend.fresh_one": "1 new card had no place before this session.",
  "memend.rowBefore": "Before",
  "memend.rowNow": "Now",
  "hard.title": "The cards that fought back",
  "hard.missed": "missed {n} times",
  "hard.missedOnce": "missed once",
  "hard.slow": "slow, {n} s",
  "quiz.ifWrong": "If wrong: back in {time}",
  "studyNow.barReview": "Review {n}",
  "studyNow.barReviewDone": "Reviewed ✓",
  "studyNow.barNew": "New {n}",
  "studyNow.barNewAt": "New {i}/{n}",
  "studyNow.barTextReview": "Review {i} / {n}",
  "studyNow.barTextNew": "New {i} / {n}",
  "studyNow.orderTitle": "Learn priority",
  "studyNow.classesDone": "Done",
  "studyNow.orderHint": "Drag to set the order: new cards come from the top class first. Each move is saved.",
  "studyNow.move": "Move {name}",
  "studyNow.toTop": "Move {name} to the top",
  "studyNow.completed": "Completed",
  "studyNow.newLeft": "{n} new left",
  "studyNow.etaDone": "done {date}",
  "studyNow.colNew": "New left",
  "studyNow.colDone": "Done",
  "studyNow.colMastered": "Mastered",
  "studyNow.etaMastered": "mastered {date}",
  "studyNow.mastered": "Mastered",
  "studyNow.orderFailed": "Couldn't save the class order",
  "studyNow.flashcard": "Flashcards",
  "studyNow.quiz": "Quiz",
  "studyNow.reviews": "{n} to review",
  "studyNow.new": "{n} new",
  "studyNow.minutes": "~{n} min",
  "studyNow.underMinute": "<1 min",
  "studyNow.title": "Study now",
  "resume.go": "Continue · {n} cards left",
  "resume.go_one": "Continue · 1 card left",
  "resume.lessons": "{n} lessons",
  "resume.drop": "Drop it and start a new session",
  "resume.gone": "That session's cards are no longer there",
  "studyNow.doneTitle": "All done for today",
  "studyNow.doneSub": "Nothing is due",
  "studyNow.capTitle": "Today's review limit reached",
  "studyNow.capSub": "{n} more due, left for tomorrow",
  "studyNow.more": "Learn {n} more new cards",
  "recap.title": "Last week you studied {n} days",
  "recap.title_one": "Last week you studied 1 day",
  "recap.days": "days studied",
  "recap.answers": "answers",
  "recap.newCards": "new cards",
  "recap.same": "same",
  "recap.vs": "Against the week before.",
  "recap.top": "Most studied: {name}",
  "recap.topSub": "{answers} answers · {newCards} new cards",
  "recap.start": "Start the new week",
  "summary.new": "New",
  "summary.review": "Review",
  "summary.skippedNote": "{n} cards skipped (not graded)",
  "summary.skippedNote_one": "{n} card skipped (not graded)",
  "summary.reviewAction": "Go through cards again",

  "confirm.deleteCard": "Delete this card? Your study history and stats are kept.",
  "common.true": "True",
  "common.false": "False",
  "study.finish": "Finish",
  "results.correctOutOf": "{score} correct out of {total} questions",
  "results.hintGreat": "Great job! Cards scheduled for spaced repetition.",
  "results.hintOk": "Cards scheduled — focus on the ones you missed.",
  "results.hintKeepPracticing": "Keep practicing — missed cards are due again soon.",

  "difficulty.new": "New",
  "difficulty.easy": "Strong",
  "difficulty.medium": "OK",
  "difficulty.hard": "Weak",

  "stats.titlePrefix": "Stats: {title}",
  "stats.overview": "Overview",
  "stats.hardestCards": "Hardest Cards",
  "stats.allAttempted": "All Attempted",
  "stats.totalCards": "Total Cards",
  "stats.attempted": "Attempted",
  "stats.accuracy": "Accuracy",
  "stats.noDataYet": "No data yet",
  "stats.totalAttempts": "Total Attempts",
  "stats.difficultyBreakdown": "Difficulty Breakdown",
  "stats.accuracyTrend": "Accuracy Trend",
  "stats.noAttemptedCards": "No attempted cards yet.",
  "stats.noRecentAnswers": "No answers in the last {n} weeks.",
  "stats.reviewHistory": "Review history",
  "stats.historyOlderOmitted": "Showing the latest {n} attempts; older history is omitted.",
  "stats.notApplicable": "Not applicable",
  "stats.noReviewHistory": "No review history yet.",
  "stats.correct": "Correct",
  "stats.incorrect": "Incorrect",
  "stats.mode.quiz": "Quiz",
  "stats.mode.flashcard": "Flashcard",
  "stats.mode.recall": "Recall",
  "card.imagePlaceholder": "[image]",
  "stats.correctOutOfPct": "{correct} / {total} correct ({pct}%)",

  "common.loadingEllipsis": "Loading…",
  "dashboard.loadFailed": "Failed to load dashboard.",
  "dashboard.studyCharts": "Study Charts",
  "skim.title": "Skim the chapter first",
  "skim.lead": "{n} new cards, in the book's order. Read the terms once, then start.",
  "skim.start": "Start",
  "skim.skip": "Skip",
  "skim.off": "Don't skim first in this class",
  "skim.more": "and {n} more",
  "year.title": "A year of study",
  "year.studied": "{n} days studied",
  "year.studied_one": "1 day studied",
  "year.longest": "longest run {n} days",
  "year.longest_one": "longest run 1 day",
  "year.restDays": "{n} rest days",
  "year.restDays_one": "1 rest day",
  "year.rest": "rest day",
  "year.dayStudied": "{duration} studied, {n} answers",
  "year.dayStudied_one": "{duration} studied, 1 answer",
  "year.less": "Less",
  "year.more": "More",
  "year.label": "The last year: {studied} days studied, {rest} rest days",
  "dashboard.days7": "7 days",
  "dashboard.days30": "30 days",
  "dashboard.days60": "60 days",
  "dashboard.days90": "90 days",
  "dashboard.weeklyTrend": "Answers",
  "dashboard.retentionTrend": "Accuracy",
  "dashboard.gradeDistribution": "How you answered",
  "dashboard.reviewTimeTrend": "Answer time",
  "dashboard.newCardsTrend": "New cards",
  "dashboard.srsDistribution": "Memory intervals",
  "dashboard.studyTime": "Study Time",
  "dashboard.configureMetrics": "Customize metrics",
  "dashboard.configureMetricsHint": "Choose what to show on your summary board. Hiding every study-time number hides that tile.",
  "dashboard.studyTimeWindowLabel": "Study Time window",
  "dashboard.metricHidden": "Hidden",
  "dashboard.metricShow": "Show",
  "dashboard.metricHighlight": "Highlight",
  "common.due": "Due",
  "dashboard.thisWeek": "This week",
  "dashboard.lastWeek": "Last week",
  "dashboard.cardsInSrs": "{n} cards in SRS",
  "dashboard.cardsInSrs_one": "{n} card in SRS",
  "srsBucket.learning": "Learning",
  "dashboard.futureDue": "Upcoming Reviews (Next {n} Days)",
  "chart.perWeek": "per week",
  "chart.thisWeekShort": "This",
  "chart.lastWeekShort": "Last",
  "chart.weeksAgoShort": "{n}w",
  "chart.dayMonth": "{month} {day}",
  "chart.dayShort": "{n}d",
  "chart.howYouAnswered": "How you answered",
  "chart.answersTitle": "{n} answers ({pct}% correct)",
  "chart.kpiAnswers": "Answers this week",
  "chart.kpiAccuracy": "Accuracy this week",
  "chart.kpiNewCards": "New cards this week",
  "chart.kpiAnswerTime": "Answer time",
  "chart.kpiDue": "Due in {n} days",
  "chart.vsLastWeek": "vs last week",
  "chart.noLastWeek": "nothing last week to compare",
  "chart.same": "same",
  "chart.points": "{n} pts",
  "chart.point": "1 pt",
  "chart.busiest": "{n} on the busiest day ({when})",
  "dashboard.noCardsDueSoon": "No cards due in the next {n} days.",
  "dashboard.noAnswersIn": "No answers in the last {n} days.",
  "dashboard.noNewCardsIn": "No new cards in the last {n} days.",
  "dashboard.noTimedIn": "No timed answers in the last {n} days.",
  "dashboard.noReviewedIn": "No cards reviewed in the last {n} days.",
  "dashboard.noGradedIn": "No graded answers in the last {n} days.",
  "dashboard.gradeAgain": "Learning / incorrect",
  "dashboard.gradeHard": "Hard",
  "dashboard.gradeMedium": "Know It",
  "dashboard.gradeEasy": "Confident",
  "dashboard.gradeQuiz": "Quiz",
  "dashboard.gradeUngraded": "Ungraded",
  "dashboard.avgReviewDuration": "{duration} avg · {n} reviews",
  "dashboard.monthAbbrevs": "Jan,Feb,Mar,Apr,May,Jun,Jul,Aug,Sep,Oct,Nov,Dec",
  "dashboard.dayAbbrevs": "Sun,Mon,Tue,Wed,Thu,Fri,Sat",

  "form.name": "Name",
  "class.namePlaceholder": "e.g. Machine Learning",
  "class.level": "Level",
  "class.levelHint": "(optional — for sorting)",
  "class.levelPlaceholder": "Sort order (e.g. 1, 2, 3)",
  "form.color": "Color",
  "form.icon": "Icon",
  "form.title": "Title",
  "lesson.titlePlaceholder": "e.g. Week 1: Linear Regression",
  "lesson.format": "Format",
  "format.mcqPickerLabel": "Multiple Choice",
  "lesson.trueFalseSlash": "True / False",
  "card.term": "Term",
  "card.termPlaceholder": "e.g. Ridge regression",
  "form.previewColon": "Preview:",
  "card.definition": "Definition",
  "card.defPlaceholder": "e.g. $\\hat{\\beta} = (X^TX + \\lambda I)^{-1}X^Ty$",
  "mcq.question": "Question",
  "mcq.questionPlaceholder": "e.g. What loss does AdaBoost minimize?",
  "mcq.correctAnswer": "Correct Answer",
  "mcq.correctAnswerPlaceholder": "e.g. Exponential loss",
  "mcq.wrongAnswers": "Wrong Answers",
  "mcq.addChoice": "+ Add choice",
  "card.explanationOptional": "Explanation (optional)",
  "mcq.explanationPlaceholder": "Why is this answer correct? Why are the distractors wrong?",
  "tf.statement": "Statement",
  "tf.statementPlaceholder": "e.g. The Earth revolves around the Sun.",
  "tf.answer": "Answer",
  "tf.explanationPlaceholder": "Why is this true or false?",
  "imagedef.imageFront": "Image (front)",
  "imagedef.dropLabel": "Click or drag image here (JPEG, PNG, GIF, WebP · max 5 MB)",
  "imagedef.chooseImage": "Choose Image",
  "imagedef.definitionBack": "Definition (back)",
  "imagedef.defPlaceholder": "e.g. The Eiffel Tower, built 1889, Paris.",
  "bulk.pasteHere": "Paste cards here...",
  "bulk.addCards": "Add Cards",
  "bulkImport.title": "Paste lessons and cards",
  "common.import": "Import",
  "delete.confirmTitle": "Confirm Delete",
  "confirm.archiveTitle": "Confirm Archive",
  "delete.areYouSure": "Are you sure?",
  "share.signInHint": "Sign in or create an account to save this class to your library.",
  "share.signInRegister": "Sign In / Register",
  "share.shareClass": "Share Class",
  "share.shareLink": "Share Link",
  "share.shareLinkDesc": "Anyone with this link can study and save a copy of this class.",
  "share.generateLink": "Generate Link",
  "share.inviteByNameEmail": "Invite by Name or Email",
  "share.inviteHint": "They'll see this class in their \"Shared with me\" section.",
  "common.copy": "Copy",
  "share.disableLink": "Disable link",
  "share.saveToMyClasses": "Save to My Classes",
  "share.usernameOrEmail": "Username or email...",
  "share.invite": "Invite",
  "share.peopleWithAccess": "People with Access",
  "share.noOneInvited": "No one invited yet.",
  "promptGuide.title": "AI Extraction Prompt",
  "promptGuide.desc": "Paste this prompt into any AI (ChatGPT, Claude, Gemini…) followed by your text to generate flashcards.",
  "keymap.title": "Keyboard Shortcuts",
  "keymap.sectionGlobal": "Global",
  "keymap.search": "Search",
  "keymap.saveCardModal": "Save (Add/Edit Card)",
  "keymap.toggleHelp": "Toggle this help",
  "keymap.goHome": "Go to Home (not while studying)",
  "keymap.closeGoBack": "Close / Go back",
  "keymap.navigateClasses": "Navigate classes",
  "keymap.openClassToggle": "Open class / toggle selection",
  "keymap.newClass": "New class",
  "keymap.dashboardOutsideSelect": "Dashboard (outside select mode)",
  "keymap.sectionClass": "Class",
  "keymap.navigateLessons": "Navigate lessons",
  "keymap.openLessonToggle": "Open lesson / toggle selection",
  "keymap.newLesson": "New lesson",
  "keymap.sectionLesson": "Lesson",
  "keymap.newCard": "New card",
  "keymap.bulkPaste": "Bulk paste",
  "keymap.startStudy": "Start study",
  "keymap.sectionSetup": "Study Setup",
  "keymap.selectPreset": "Select preset",
  "keymap.sectionFlashcards": "Flashcards",
  "keymap.prevNext": "Prev / Next",
  "keymap.flipCard": "Flip card",
  "keymap.pronounce": "Pronounce",
  "keymap.pronounceTerm": "Pronounce the term",
  "keymap.quizVoice": "Hands-free answers on / off",
  "keymap.fromTheBook": "Open / close From the book (after answering)",
  "keymap.undoGrade": "Undo the last grade",
  "keymap.selectOption": "Select option",
  "keymap.sectionResultsEtc": "Results / Stats / Dashboard / Analytics",
  "keymap.retryResultsOnly": "Retry (Results only)",
  "keymap.retryMissed": "Retry the cards you missed (session end)",
  "keymap.toggleSelectMode": "Toggle select mode",
  "keymap.toggleSelectionSelectMode": "Toggle selection (select mode)",
  "keymap.selectAllSelectMode": "Select all (select mode)",
  "keymap.studySelectedSelectMode": "Study selected (select mode)",
  "keymap.deleteSelectedSelectMode": "Delete selected (select mode)",
  "search.noResults": "No results",
  "search.failed": "Search failed. Check your connection.",

  "bulkImport.hint": "Use <strong>#</strong> to start a lesson. Optionally add <code>| mcq</code> after the title for MCQ format (default is term→def).<br>Then list cards below it, one per line.<br><br><strong>Term→Def:</strong> <code>term | definition</code><br><strong>MCQ:</strong> <code>question | correct | wrong1 | wrong2 | wrong3</code><br><strong>MCQ + explanation:</strong> <code>question | correct | wrong1 ;; Why the correct answer is right.</code>",

  "class.newClass": "New Class",
  "lesson.newLesson": "New Lesson",
  "bulk.addCardsTitle": "Paste cards",
  "card.addCard": "Add Card",
  "card.editCard": "Edit Card",
  "lesson.hintTermDef": "Best for vocabulary, concepts, formulas. Bulk: term | definition",
  "lesson.hintMcq": "Best for exam prep. Bulk: question | correct | wrong1 [| wrong2…] [;; explanation]",
  "lesson.hintTrueFalse": "Best for T/F statements. Bulk: statement | true  or  statement | false [;; explanation]",
  "class.tags": "Tags",
  "class.tagsPlaceholder": "e.g. linear-algebra, exam-prep",
  "class.tagsHint": "Comma-separated",
  "class.suggestTags": "Suggest tags",
  "class.suggestingTags": "Suggesting…",
  "lesson.hintImageDef": "Image on front, text definition on back. Cards added one at a time (no bulk import).",
  "validate.enterClassName": "Please enter a class name.",
  "validate.enterLessonTitle": "Please enter a lesson title.",
  "validate.fillTermDef": "Please fill in both term and definition.",
  "validate.clozeGap": "Hide at least one word with {{c1::word}}.",
  "validate.gapfillGaps": "A passage needs 2 to 8 gaps, written {{c1::word}}, {{c2::word}}…",
  "validate.fillMcq": "Please fill in the question, correct answer, and 1–4 wrong answers.",
  "validate.enterStatement": "Please enter a statement.",
  "validate.selectTrueFalse": "Please select True or False.",
  "validate.unsupportedFileType": "Unsupported file type. Please use JPEG, PNG, GIF, or WebP.",
  "validate.chooseImageFirst": "Please choose an image first.",
  "validate.enterDefinition": "Please enter a definition.",
  "validate.levelMustBeNumber": "Level must be a number.",
  "share.savedToClasses": "\"{name}\" saved to your classes!",
  "common.failedToSave": "Failed to save",
  "lesson.pickerTermDef": "Term → Definition",
  "lesson.pickerImageDef": "Image → Definition",
  "bulk.hintTermDef": "One card per line: term | definition (or paste two spreadsheet columns)\nSupports LaTeX: $\\hat{\\beta}$ or $$\\sum_{i=1}^n x_i$$",
  "bulk.hintTrueFalse": "One card per line: statement | true  or  statement | false [;; explanation]",
  "bulk.hintMcq": "One card per line: question | correct | wrong1 [| wrong2 | wrong3 | wrong4]",

  "common.remove": "Remove",
  "share.failedToInvite": "Failed to invite",
  "common.classSingular": "Class",
  "common.lessonSingular": "Lesson",
  "common.cardSingular": "Card",
  "share.byOwner": "by {name}",
  "confirm.deleteSelectedCards": "Delete {n} cards? Your study history and stats are kept.",
  "confirm.deleteSelectedCards_one": "Delete {n} card? Your study history and stats are kept.",
  "confirm.deleteSelectedLessons": "Delete {n} lessons and all their cards? Your study history and stats are kept.",
  "confirm.deleteSelectedLessons_one": "Delete {n} lesson and all its cards? Your study history and stats are kept.",
  "card.imageAlt": "Card image",
  "study.reviewDue": "Quick quiz · {n} due",
  "study.reviewDueTitle": "Multiple-choice quiz on the cards due now (respects Max reviews per day)",
  "confirm.leaveTitle": "Leave this session?",
  "confirm.discardTitle": "Discard changes?",
  "confirm.discardChanges": "Your changes haven't been saved.",
  "confirm.discard": "Discard",
  "confirm.reviewTitle": "Mark as reviewed?",
  "validate.noLessonsFound": "No valid lessons found. Start each lesson with a # heading.",
  "bulk.noValidCards": "No valid cards found. Check the format.",
  "bulk.cardsDetected": "{n} cards detected",
  "bulk.cardsDetected_one": "{n} card detected",
  "bulk.linesSkipped": "{n} lines will be skipped:",
  "bulk.linesSkipped_one": "{n} line will be skipped:",
  "bulk.lineReason": "Line {n}: {reason}",
  "bulk.errNoSeparator": "no | or tab between the parts",
  "bulk.errEmptyPart": "one side is empty",
  "bulk.errMcqParts": "needs question | correct answer | at least one wrong answer",
  "bulk.errTfAnswer": "the answer must be true or false",
  "bulk.errNoLesson": "comes before any # lesson heading",
  "toast.archived": "Archived \"{name}\".",
  "toast.unarchived": "Unarchived \"{name}\".",
  "toast.archivedMany": "Archived {n} classes.",
  "toast.archivedMany_one": "Archived {n} class.",
  "toast.cardsAdded": "{n} cards added.",
  "toast.cardsAdded_one": "{n} card added.",
  "toast.lessonsImported": "Added {lessons} and {cards}.",
  "toast.signingOut": "Signing out…",
  "pref.backup": "Backup",
  "import.isFullBackup": "That's a full account backup, not a class export. Import here takes class exports (Export on a class or lesson).",
  "pref.backupHint": "Everything in your account, including study progress. To share one class, use Export on the class instead.",
  "pref.downloadBackup": "Download full backup",
  "share.disableLinkTitle": "Disable share link?",
  "share.disableLinkConfirm": "Anyone with the current link loses access. You can generate a new link later, but it will be a different one.",
  "search.inputPlaceholder": "Search classes, lessons, cards…",
  "search.queryLabel": "Search query",
  "search.resultsLabel": "Search results",
  "error.requestFailed": "Something went wrong ({status}). Try again.",
  "error.cramTestAt": "Choose a test time within the next year.",
  "error.cramName": "Give the cram a name, up to 80 characters.",
  "error.vocabSelection": "Select between 1 and 1000 characters to save.",
  "error.vocabContext": "The text around the selection is too long to save.",
  "error.rateLimited": "Too many requests. Try again later.",
  "error.missingFields": "Please fill in all fields.",
  "error.passwordTooShort": "Password must be at least 6 characters.",
  "error.emailTaken": "That email is already registered.",
  "error.invalidCredentials": "Invalid email or password.",
  "error.googleAccount": "This account uses Google sign-in. Use \"Sign in with Google\" instead.",
  "error.resetInvalid": "This reset link is invalid or has expired.",
  "error.linkInvalid": "This link is invalid or has expired.",
  "error.alreadyOwned": "You already own this class.",
  "error.userNotFound": "No user with that name or email.",
  "error.cannotInviteSelf": "You can't invite yourself.",
  "error.alreadyShared": "That user already has access.",
  "error.tokenLimit": "Token limit reached. Revoke one first.",
  "error.alreadyFetched": "This word has already been fetched.",
  "error.noCardsToAnalyze": "This class has no cards to analyze yet.",
  "error.aiNotConfigured": "AI tag suggestions aren't set up on this server.",
  "error.aiFailed": "AI tag suggestion failed. Try again.",
  "confirm.leaveSession": "You've answered {n} so far, and those are saved. Leave now?",
  "keymap.quizNext": "Next question (after answering)",
  "keymap.exitStudy": "Exit (asks first mid-session)",
  "mcq.wrongAnswerPlaceholder": "Wrong answer",
  "mcq.removeWrongAnswer": "Remove wrong answer",
  "validate.imageUploadRequiresServer": "Image upload requires server mode.",
  "validate.fileTooLarge": "File exceeds 5 MB limit.",
  "error.uploadFailed": "Upload failed",
  "error.uploadFailedWithMessage": "Upload failed: {message}",
  "error.aiSuggestFailedWithMessage": "Couldn't suggest tags: {message}",
  "study.noCardsMatchFilter": "No cards match the selected filter.",
  "setup.reviewCapReached": "{due} cards are due, but today's review limit is used up ({done}/{cap}). Raise Max reviews per day in Preferences to keep going.",
  "common.copied": "Copied!",
  "promptGuide.copyPrompt": "Copy Prompt",
  "tts.testPhrase": "This is a test of the speed setting.",
  "common.releaseToRefresh": "Release to refresh",
  "alert.noLessonsInSelectedClasses": "The selected classes have no lessons.",
  "quiz.exit": "Exit quiz",
  "quiz.scoreTitle": "{n} correct of {total} answered",
  "quiz.layoutGrid": "Show answers side by side",
  "quiz.direction": "Ask",
  "quiz.dirForward": "Term → definition",
  "quiz.dirReverse": "Definition → term",
  "quiz.dirMixed": "Mix both",
  "quiz.width": "Width",
  "quiz.widthNarrow": "Narrow",
  "quiz.widthMedium": "Medium",
  "quiz.widthWide": "Wide",
  "quiz.whichTerm": "Which term?",
  "quiz.pickedTerm": "You picked {term}.",
  "quiz.layoutList": "Show answers in a list",
  "quiz.voiceOn": "Turn on hands-free answers (V)",
  "quiz.voiceOff": "Turn off hands-free answers (V)",
  "quiz.musicOn": "Turn on music (M)",
  "quiz.musicOff": "Turn off music (M)",
  "quiz.musicVolume": "Music volume",
  "quiz.musicVolumeLabel": "Volume",
  "quiz.musicReset": "Reset",
  "quiz.settings": "Study settings",
  "quiz.cardMenu": "Card actions",
  "quiz.voiceListening": "Listening · say {nums} or {letters}",
  "quiz.voiceListeningTf": "Listening · say “{yes}” or “{no}”, or 1–2",
  "quiz.voiceHeard": "Heard “{text}” → {n}",
  "quiz.voiceMissed": "Didn't catch “{text}” · say a number or a letter",
  "quiz.voiceSayNext": "Say “next” to continue",
  "quiz.voicePaused": "Hands-free paused after 2 minutes of silence · tap the mic to resume",
  "quiz.voiceResume": "Hands-free paused · tap the mic to resume",
  "quiz.voiceBlocked": "Microphone blocked.",
  "quiz.voiceBlockedSub": "Allow it for this site in the browser's settings, or answer by tapping.",
  "quiz.voiceUnavailable": "Voice answers aren't available right now · answer by tapping",
  "quiz.idk": "I don't know",
  "quiz.idkTitle": "Here's the answer",
  "quiz.idkSub": "This card comes back soon for another look.",
  "quiz.pickedOf": "You picked the definition of {term}.",
  "quiz.pickedMarked": "That card is back in today's reviews too.",
  "quiz.mixTitle": "Tell them apart",
  "quiz.mixTitleN": "Mixed up {n} times",
  "quiz.mixAnswer": "The answer",
  "quiz.mixPicked": "You picked",
  "quiz.mixDrill": "Tell them apart · mixed up {n} times",
  "quiz.mixDrillOnce": "Tell them apart · mixed up once",
  "quiz.rivalTag": "Mixed up before · {term}",
  "quiz.rivalTagShort": "Mixed up before",
  "study.notDueHint": "This card isn't due yet, so your answer didn't change its schedule.",
  "study.explanation": "Explanation",
  "study.source": "From the book",
  "study.sourceAsk": "Did this passage help?",
  "study.sourceYes": "Yes",
  "study.sourceNo": "Doesn't match",
  "study.sourceThanks": "Thanks, noted.",
  "study.sourceRemoved": "Passage removed. The next sync will look for a better one.",
  "study.sourceUndo": "Undo",
  "study.sourceNoteAsk": "What should it show? (optional)",
  "study.sourceNoteSend": "Send",
  "study.sourceNoteThanks": "Passage removed. The next sync will look for what you described.",
  "study.sourceFailed": "Couldn't save that. Try again.",
  "study.sourceMore": "Read more",
  "study.sourceLess": "Show less",
  "study.sourceThisBook": "This book",
  "study.related": "Related cards · {n}",
  "study.chipsBuildsOn": "Builds on",
  "study.chipsAlsoIn": "Also in",
  "study.chipState.new": "Not studied yet",
  "study.chipState.weak": "Still learning or due",
  "study.chipState.known": "Remembered",
  "study.relatedHide": "Hide related cards",
  "study.knownFrom": "You already remember this from {book}",
  "study.knownHint": "If it is the same idea, rate it Confident.",
  "study.relatedBuildsOn": "builds on",
  "study.relatedUsedIn": "used in",
  "study.relatedWeak": "still learning",
  "study.relatedMore": "and {n} more cards use this one",
  "study.needsTitle": "You keep forgetting this card",
  "study.needsBody": "It builds on {n} cards you are not sure of yet: {names}. Review those first, then this card again?",
  "study.needsBody_one": "It builds on a card you are not sure of yet: {names}. Review it first, then this card again?",
  "study.needsSkip": "Skip",
  "study.needsStudy": "Review {n} first",
  "study.needsStudy_one": "Review it first",
  "keymap.reviewPrevNext": "Review prev / next answered question"
});
Object.assign(TRANSLATIONS.vi, {
  "common.close": "Đóng",
  "common.cancel": "Hủy",
  "common.save": "Lưu",
  "common.saving": "Đang lưu…",
  "toast.saveFailed": "Không lưu được: {message}",
  "toast.offlineQueued": "Bạn đang ngoại tuyến. Câu trả lời được giữ trên thiết bị này và sẽ đồng bộ khi có kết nối lại.",
  "toast.synced": "Đã đồng bộ {n} câu trả lời đã lưu.",
  "pref.title": "Tùy chọn",
  "pref.saved": "Đã lưu",
  "pref.groupPlan": "Kế hoạch mỗi ngày",
  "pref.groupMemory": "Trí nhớ",
  "pref.groupReminders": "Nhắc nhở",
  "tutorial.title": "Hướng dẫn nhanh",
  "tutorial.preferenceLabel": "Bắt đầu sử dụng",
  "tutorial.replay": "Xem hướng dẫn",
  "tutorial.skip": "Bỏ qua",
  "tutorial.back": "Trước",
  "tutorial.next": "Tiếp",
  "tutorial.finish": "Hoàn tất",
  "tutorial.stepCount": "Bước {step}/{total}",
  "tutorial.step1Title": "Sắp xếp các môn học",
  "tutorial.step1Body": "Tạo một lớp cho môn học, sau đó mở lớp để thêm bài học. Bạn cũng có thể bắt đầu từ một lớp được chia sẻ.",
  "tutorial.step2Title": "Thêm nội dung cần học",
  "tutorial.step2Body": "Trong bài học, thêm từng thẻ hoặc dán nhiều thẻ cùng lúc. Chọn định dạng phù hợp với tài liệu của bạn.",
  "tutorial.step3Title": "Học với thẻ ghi nhớ",
  "tutorial.step3Body": "Mở bài học và chọn Học. Lật thẻ để tự nhớ đáp án hoặc dùng Trắc nghiệm để luyện nhận diện.",
  "tutorial.step4Title": "Theo dõi tiến độ",
  "tutorial.step4Body": "Đánh giá mức độ nhớ của bạn. Hệ thống sẽ lên lịch ôn tập, còn mục Thống kê giúp bạn xem tiến độ. Mặc định chỉ câu trả lời ở chế độ Thẻ ghi nhớ mới được tính vào tiến độ — bật Trả lời Trắc nghiệm được tính là Đã thuộc trong Tùy chọn để tính cả câu trả lời Trắc nghiệm.",
  "tutorial.step5Title": "Lưu từ tiếng Anh mới",
  "tutorial.step5Body": "Khi học ở chế độ máy chủ, chọn một từ hoặc cụm từ ở một trong hai mặt thẻ, hoặc trong câu hỏi, phần giải thích hay đáp án Trắc nghiệm sau khi đã trả lời, rồi chọn Lưu làm từ vựng tiếng Anh. Mở mục Từ vựng trong FlashcardApp để thêm hoặc xoá từ đang chờ. Trong KnowledgeApp, chọn Fetch words để tạo định nghĩa và câu ví dụ.",
  "pref.textSize": "Cỡ chữ",
  "pref.theme": "Giao diện",
  "pref.themeLight": "Sáng",
  "pref.themeDark": "Tối",
  "pref.themeSystem": "Theo thiết bị",
  "pref.palette": "Màu giao diện",
  "pref.style": "Phong cách",
  "pref.styleClassic": "Cổ điển",
  "pref.stylePlayful": "Vui nhộn",
  "pref.styleBrutal": "Neo-brutalism",
  "pref.palette.own": "Màu của phong cách",
  "pref.highContrast": "Độ tương phản cao",
  "pref.highContrastHint": "Chữ sáng hơn và màu rực hơn trên trang và cả hai mặt thẻ.",
  "pref.styleHint": "Hình dáng của nút, thẻ và góc bo.",
  "pref.capStudy": "Học",
  "pref.capApp": "Ứng dụng",
  "pref.capAccount": "Tài khoản",
  "pref.secDisplay": "Hiển thị",
  "pref.secWorkload": "Ngày bận",
  "pref.secAnswerFeedback": "Khi trả lời",
  "pref.secReadAloud": "Đọc to",
  "pref.paletteMore": "Thêm màu ({n})",
  "pref.valGoal": "{n} / ngày",
  "pref.palette.parchment": "Giấy ngà",
  "pref.palette.sage": "Xanh xô thơm",
  "pref.palette.slate": "Xám đá",
  "pref.palette.sepia": "Nâu sepia",
  "pref.palette.plum": "Tím mận",
  "pref.palette.harbour": "Xanh cảng biển",
  "pref.palette.serika": "Serika",
  "pref.palette.nord": "Nord",
  "pref.palette.gruvbox": "Gruvbox",
  "pref.palette.solarized": "Solarized",
  "pref.palette.catppuccin": "Catppuccin",
  "pref.palette.rosepine": "Rosé Pine",
  "pref.palette.everforest": "Everforest",
  "pref.palette.tokyonight": "Tokyo Night",
  "pref.palette.dracula": "Dracula",
  "pref.palette.candy": "Kẹo ngọt",
  "pref.palette.bubblegum": "Kẹo cao su",
  "pref.palette.meadow": "Đồng cỏ",
  "pref.palette.indigo": "Chàm",
  "pref.palette.pulse": "Nhịp xanh",
  "pref.haptics": "Phản hồi rung",
  "pref.sounds": "Hiệu ứng âm thanh",
  "pref.soundsHint": "Tiếng marimba khi câu trả lời trắc nghiệm hoặc câu gõ lại đúng, tiếng gõ trầm khi sai.",
  "pref.hapticsUnsupported": "Trình duyệt này không rung được. iPhone rung nhẹ từ iOS 18 trở lên, Android thì rung; tùy chọn được đồng bộ sang cả hai.",
  "pref.language": "Ngôn ngữ",
  "pref.speed": "Tốc độ",
  "pref.testSpeed": "Nghe thử tốc độ",
  "pref.voiceAuto": "Tự động",
  "pref.voiceBetter": "chất lượng cao",
  "pref.voiceOnline": "cần mạng",
  "pref.voiceMore": "Thêm giọng ({n})",
  "pref.voiceHint": "Chạm vào một giọng để nghe thử và dùng giọng đó. Giọng đọc là của thiết bị này nên lựa chọn được lưu tại đây.",
  "pref.voiceBetterTip": "Có thể tải giọng tốt hơn: trên iPhone ở Cài đặt › Trợ năng › Nội dung được đọc › Giọng nói, trên Mac ở Cài đặt hệ thống › Trợ năng › Nội dung được đọc.",
  "tts.noVoice": "Thiết bị này không có giọng {lang} để đọc thẻ này.",
  "pref.maxReviewsPerDay": "Số lượt ôn tối đa mỗi ngày",
  "pref.loadBalance": "Dàn đều lượt ôn",
  "pref.loadBalanceHint": "Dời mỗi ngày đến hạn một hoặc hai ngày sang ngày vắng hơn. Gần như không ảnh hưởng đến việc bạn nhớ thẻ.",
  "pref.easyDays": "Ngày nhẹ",
  "pref.easyDaysHint": "Chạm vào một ngày để đổi giữa Bình thường, Nhẹ và Tối thiểu. Ngày Nhẹ có khoảng một nửa lượt ôn thường lệ; Tối thiểu chỉ có những thẻ không dời sang ngày khác được.",
  "pref.easyNormal": "Thường",
  "pref.easyLight": "Nhẹ",
  "pref.easyMinimum": "Tối thiểu",
  "pref.easyDayLabel": "{day}: {level}",
  "pref.forecastTitle": "Đến hạn trong 14 ngày tới",
  "pref.forecastBar": "{date}: {n} thẻ đến hạn",
  "pref.memoryQuestion": "Bạn muốn nhớ đến mức nào?",
  "pref.memoryFewer": "Ít lượt ôn hơn",
  "pref.memoryBalanced": "Cân bằng",
  "pref.memoryMore": "Nhớ nhiều hơn",
  "pref.memoryRecommended": "Khuyên dùng",
  "pref.memoryForget": "Bạn sẽ quên khoảng 1 trong {n} thẻ.",
  "pref.memoryExam": "Hợp khi sắp thi.",
  "pref.memoryPerDay": "≈ {n} / ngày",
  "pref.adaptMemory": "Thích ứng với trí nhớ của tôi",
  "pref.adaptHint": "Học tốc độ quên của bạn từ các câu trả lời và hẹn lịch ôn cho phù hợp.",
  "pref.adaptOff": "Đang tắt: dùng lịch chuẩn mà ai cũng bắt đầu với.",
  "pref.adaptWaiting": "Bắt đầu sau {n} câu trả lời nữa.",
  "pref.adaptSoon": "Sẽ thích ứng sau câu trả lời tiếp theo.",
  "pref.adaptDone": "Đã thích ứng với bạn ngày {date}, từ {n} câu trả lời.",
  "pref.reminders": "Nhắc tôi học",
  "pref.reminderTime": "Mỗi ngày lúc",
  "pref.reminderHint": "Chỉ vào những ngày có thẻ đến hạn, và không nhắc nếu bạn đã học.",
  "pref.reminderStreak": "Giữ chuỗi ngày học vào buổi tối",
  "pref.reminderStreakHint": "Thêm một lời nhắc buổi tối, chỉ khi hôm nay bạn chưa học và chuỗi ngày học sắp mất.",
  "pref.reminderTest": "Gửi thử một lời nhắc",
  "pref.reminderSent": "Đã gửi. Lời nhắc sẽ đến sau vài giây.",
  "pref.reminderNoDevice": "Thiết bị này chưa được thiết lập. Hãy tắt rồi bật lại nhắc nhở.",
  "pref.reminderFailed": "Không thể thiết lập nhắc nhở trên thiết bị này. Hãy thử lại sau.",
  "pref.reminderBlocked": "Thông báo đang bị chặn cho trang này. Hãy cho phép trong cài đặt trình duyệt rồi thử lại.",
  "pref.reminderUnsupported": "Trình duyệt này không hiển thị được lời nhắc.",
  "pref.reminderIphone": "Để nhận nhắc nhở trên iPhone, hãy thêm ứng dụng vào Màn hình chính trước: chạm Chia sẻ, chọn \"Thêm vào MH chính\", rồi mở ứng dụng từ đó.",
  "pref.adaptStandard": "Đã kiểm tra ngày {date}: lịch chuẩn đã hợp với bạn nên được giữ nguyên.",
  "pref.adaptRetry": "Sẽ thử lại sau {n} câu trả lời nữa.",
  "pref.noLimit": "Không giới hạn",
  "pref.maxReviewsInvalid": "Nhập số nguyên từ 0 trở lên, hoặc để trống nếu không giới hạn.",
  "pref.apiTokens": "Mã API",
  "pref.apiTokensHint": "Cho phép KnowledgeApp gửi cập nhật thẻ vào tài khoản của bạn.",
  "pref.tokenName": "Tên mã",
  "pref.createToken": "Tạo mã",
  "pref.tokenCopyOnce": "Hãy sao chép mã này ngay — mã sẽ không hiển thị lại.",
  "pref.copy": "Sao chép",
  "pref.copied": "Đã sao chép",
  "pref.revoke": "Thu hồi",
  "pref.lastUsed": "Dùng lần cuối {date}",
  "pref.neverUsed": "Chưa dùng",
  "pref.noTokens": "Chưa có mã",
  "upstream.updated": "Đã cập nhật — cần xem lại",
  "upstream.deleted": "Đã bị xoá ở nguồn",
  "upstream.showPrevious": "Xem bản trước",
  "upstream.hidePrevious": "Ẩn bản trước",
  "upstream.previous": "Bản trước",
  "upstream.markReviewed": "Đánh dấu đã xem",
  "upstream.navTitle": "Cập nhật",
  "upstream.screenTitle": "Cập nhật",
  "upstream.bannerText": "{n} thẻ đã bị KnowledgeApp thay đổi",
  "upstream.review": "Xem lại",
  "upstream.summary": "{n} thẻ cần xem lại · {updated} đã cập nhật · {deleted} đã xoá ở nguồn",
  "upstream.empty": "Bạn đã cập nhật đủ",
  "upstream.emptyHow": "Khi KnowledgeApp sửa câu chữ, thêm hoặc xoá thẻ trong các lớp của bạn, các thẻ đó sẽ hiện ở đây để bạn xem lại.",
  "upstream.noneInFilter": "Không có thẻ nào trong bộ lọc này.",
  "upstream.filterAll": "Tất cả",
  "upstream.filterUpdated": "Đã cập nhật",
  "upstream.filterDeleted": "Đã xoá ở nguồn",
  "upstream.byClass": "Theo lớp",
  "upstream.classUpdated": "{n} đã cập nhật",
  "upstream.classRemoved": "{n} đã xoá",
  "upstream.current": "Hiện tại",
  "upstream.openInLesson": "Mở trong bài học",
  "upstream.markAllShown": "Đánh dấu tất cả đang hiện là đã xem",
  "upstream.deleteRemoved": "Xoá các thẻ đã xoá ở nguồn",
  "upstream.confirmDeleteRemoved": "Xoá {n} thẻ đã bị xoá ở nguồn? Lịch sử và thống kê học tập vẫn được giữ lại.",
  "upstream.confirmAckAll": "Đánh dấu {n} thẻ là đã xem?",
  "upstream.studyUpdated": "Học các thẻ đã cập nhật",
  "upstream.markedOne": "Đã đánh dấu “{name}” là đã xem.",
  "upstream.markedMany": "Đã đánh dấu {n} thẻ là đã xem: {names}",
  "vocabulary.nav": "Từ vựng",
  "vocabulary.screenTitle": "Từ vựng",
  "vocabulary.loading": "Đang tải hàng chờ từ vựng…",
  "vocabulary.noPending": "Chưa lưu từ nào",
  "vocabulary.emptyHow": "Khi học, chọn một từ trên thẻ rồi bấm \"Lưu làm từ vựng tiếng Anh\", hoặc dùng nút Thêm từ ở trên. KnowledgeApp sẽ tạo thẻ từ các từ được lưu ở đây.",
  "vocabulary.pendingCount": "{n} từ đang chờ KnowledgeApp",
  "vocabulary.add": "Thêm từ",
  "vocabulary.addTitle": "Thêm từ vào hàng chờ",
  "vocabulary.wordLabel": "Từ hoặc cụm từ",
  "vocabulary.wordPlaceholder": "vd: resilient",
  "vocabulary.contextLabel": "Ngữ cảnh (không bắt buộc)",
  "vocabulary.contextPlaceholder": "Câu hoặc ghi chú giúp làm rõ nghĩa",
  "vocabulary.source": "Từ {class} › {lesson}",
  "vocabulary.waiting": "{n} từ đang chờ định nghĩa",
  "vocabulary.waitingWhere": "KnowledgeApp thêm chúng vào English Vocabulary › Saved Words.",
  "vocabulary.deleteWord": "Xóa ‘{word}’",
  "vocabulary.removed": "Đã xóa ‘{word}’",
  "vocabulary.enterWord": "Hãy nhập một từ hoặc cụm từ.",
  "vocabulary.addError": "Không thể thêm từ: {message}",
  "vocabulary.deleteError": "Không thể xóa từ: {message}",
  "vocabulary.alreadyFetched": "Từ này đã được KnowledgeApp tải.",
  "vocabulary.duplicatePending": "‘{word}’ đã có trong hàng chờ với cùng ngữ cảnh. Thêm ngữ cảnh khác để lưu nghĩa khác.",
  "vocabulary.duplicateFetched": "‘{word}’ đã có trong bộ từ vựng với cùng ngữ cảnh. Thêm ngữ cảnh khác để lưu nghĩa khác.",
  "setup.updated": "Đã cập nhật",
  "setup.hintUpdated": "Thẻ KnowledgeApp đã thay đổi kể từ lần bạn xem lại gần nhất",
  "setup.leeches": "Thẻ khó nhớ",
  "setup.hintLeeches": "Thẻ bạn đã quên từ 8 lần trở lên kể từ lần sửa gần nhất. Hãy sửa chúng, hoặc học riêng.",
  "setup.mixedUp": "Hay nhầm",
  "setup.hintMixedUp": "Các cặp thẻ bạn từng nhầm với nhau. Mỗi câu chỉ có hai đáp án là hai thẻ đó, để bạn tập phân biệt.",
  "leech.tag": "Thẻ khó nhớ",
  "leech.tagCount": "Thẻ khó nhớ · quên {n} lần",
  "leech.tooltip": "Đã quên {n} lần kể từ lần sửa thẻ gần nhất. Bấm để xem lựa chọn.",
  "leech.rewriteRequested": "Đã yêu cầu viết lại",
  "leech.rewriteRequestedTooltip": "KnowledgeApp sẽ viết lại thẻ này ở lần chạy tới. Tự sửa thẻ sẽ huỷ yêu cầu.",
  "leech.title": "Thẻ này chưa vào đầu",
  "leech.body": "Bạn đã quên thẻ này {n} lần. Ôn thêm hiếm khi giúp được. Rút gọn, tách nhỏ hoặc thêm ví dụ thường hiệu quả hơn.",
  "leech.editCard": "Sửa thẻ",
  "leech.askRewrite": "Nhờ KnowledgeApp viết lại",
  "leech.rewriteAlreadyRequested": "Đã yêu cầu viết lại",
  "leech.keepStudying": "Tiếp tục học",
  "leech.bodyShort": "Bạn đã quên thẻ này {n} lần. Ôn lại thêm hiếm khi giúp được.",
  "leech.causeKind": "Nguyên nhân có thể",
  "leech.causeMixed": "Bạn hay nhầm với {term}",
  "leech.causeMixedBody": "Bạn đã chọn {term} cho thẻ này {n} lần. Đặt hai thẻ cạnh nhau thường giúp phân biệt.",
  "leech.causeMixedBody_one": "Bạn đã chọn {term} cho thẻ này một lần. Đặt hai thẻ cạnh nhau thường giúp phân biệt.",
  "leech.causeNeeds": "Thẻ này dựa trên {n} thẻ bạn chưa vững",
  "leech.causeNeeds_one": "Thẻ này dựa trên một thẻ bạn chưa vững",
  "leech.causeNeedsBody": "{terms}: học những thẻ này trước, rồi đến thẻ này.",
  "leech.causeNeedsBody_one": "{terms}: học thẻ này trước, rồi đến thẻ đang học.",
  "leech.causeLong": "Đáp án dài",
  "leech.causeLongBody": "{n} chữ. Đáp án dài khó nhớ trọn. Chỉ giữ phần mặt trước hỏi thường giúp được.",
  "leech.causeUnclear": "Không thấy nguyên nhân rõ",
  "leech.causeUnclearBody": "Thẻ không bị nhầm với thẻ khác, không dựa trên thẻ chưa vững, và không dài. Có thể cách viết chưa rõ: thêm một ví dụ thường giúp được.",
  "leech.tellApart": "Phân biệt hai thẻ",
  "leech.reviewNeeds": "Ôn {n} thẻ nền trước",
  "leech.reviewNeeds_one": "Ôn thẻ nền trước",
  "leech.askShorten": "Nhờ KnowledgeApp rút gọn",
  "toast.rewriteRequested": "KnowledgeApp sẽ viết lại thẻ này ở lần chạy tới.",
  "flag.button": "Báo lỗi thẻ",
  "flag.pending": "Đã báo lỗi — KnowledgeApp sẽ xem ở lần chạy tới",
  "flag.title": "Thẻ này sai ở đâu?",
  "flag.wrong": "Thông tin sai",
  "flag.front": "Mặt trước không rõ",
  "flag.back": "Mặt sau quá dài hoặc rối",
  "flag.typo": "Lỗi chính tả hoặc công thức hỏng",
  "flag.other": "Lý do khác",
  "flag.noteLabel": "Ghi chú (không bắt buộc)",
  "flag.notePlaceholder": "Thẻ nên ghi gì?",
  "flag.noteRequired": "Hãy nói thẻ sai ở đâu.",
  "flag.pickIssue": "Hãy đánh dấu thẻ sai ở đâu.",
  "flag.hint": "Chọn tất cả các mục đúng.",
  "flag.send": "Gửi cho KnowledgeApp",
  "flag.update": "Cập nhật báo lỗi",
  "flag.waiting": "Đã gửi. KnowledgeApp sẽ xem ở lần chạy tới; gửi lại sẽ thay báo lỗi cũ.",
  "flag.lastUnchanged": "Lần trước, KnowledgeApp giữ nguyên thẻ này",
  "flag.lastRewritten": "Lần trước, KnowledgeApp đã viết lại thẻ này.",
  "flag.lastMissing": "Lần trước, KnowledgeApp không tìm thấy thẻ này.",
  "flag.front_side": "Mặt trước",
  "flag.back_side": "Mặt sau",
  "feedback.title": "Phản hồi của bạn",
  "feedback.hint": "Mọi thẻ bạn đã báo lỗi hoặc yêu cầu viết lại, và KnowledgeApp đã quyết định gì.",
  "feedback.none": "Chưa gửi gì",
  "feedback.leech": "Yêu cầu viết lại",
  "feedback.you": "Bạn: “{note}”",
  "feedback.waiting": "Đang chờ KnowledgeApp chạy lần tới.",
  "feedback.outcomeRewritten": "Đã viết lại.",
  "feedback.outcomeUnchanged": "Giữ nguyên.",
  "feedback.outcomeMissing": "KnowledgeApp không tìm thấy thẻ này.",
  "toast.flagSent": "Đã gửi. KnowledgeApp sẽ sửa thẻ này ở lần chạy tới.",

  "nav.home": "Trang chủ",
  "nav.dashboard": "Bảng điều khiển",
  "dashboard.dueLater": "{n} thẻ nữa đến hạn trong {days} ngày tới",
  "dashboard.dueLaterNone": "Không còn thẻ nào đến hạn trong {days} ngày tới",
  "ach.nav": "Thành tích",
  "ach.filterAll": "Tất cả",
  "ach.earnedCount": "Đã đạt {n} / {total}",
  "ach.earnedOn": "Đạt ngày {date}",
  "ach.wasEarned": "từng đạt",
  "ach.waiting": "{n} thẻ đang chờ",
  "ach.notYet": "Chưa có",
  "ach.goalOff": "Mục tiêu ngày đang tắt",
  "ach.allLink": "Tất cả thành tích →",
  "ach.tier1": "đồng",
  "ach.tier2": "bạc",
  "ach.tier3": "vàng",
  "ach.tier4": "bạch kim",
  "ach.tier5": "kim cương",
  "ach.earnedLine": "Đạt {name}",
  "ach.earnedTierLine": "{name} · {tier}, {threshold}",
  "ach.newCount": "{n} mới",
  "ach.loadFailed": "Không tải được thành tích.",
  "ach.progress": "{cur} / {target} {unit}",
  "ach.progressPct": "{cur}% / {target}%",
  "ach.bestClass": "Lớp tốt nhất: {pct}% thành thạo",
  "ach.count": "{n} {unit}",
  "ach.unit.days": "ngày",
  "ach.unit.lessons": "bài",
  "ach.unit.cards": "thẻ",
  "ach.unit.words": "từ",
  "ach.unit.typed": "lần gõ",
  "ach.unit.hours": "giờ",
  "ach.unit.fixes": "lần sửa",
  "ach.unit.weeks": "tuần",
  "ach.unit.reviews": "lượt ôn",
  "ach.unit.min": "phút",
  "ach.unit.classes": "lớp",
  "ach.unit.times": "lần",
  "ach.unit.months": "tháng",
  "ach.unit.books": "cuốn",
  "ach.unit.sessions": "phiên",
  "ach.unit.passages": "đoạn",
  "ach.group.showingUp": "Chuyên cần",
  "ach.group.mastery": "Thành thạo",
  "ach.group.effort": "Nỗ lực",
  "ach.group.method": "Cách học",
  "ach.group.curiosity": "Khám phá",
  "ach.dayStreak.name": "Chuỗi ngày",
  "ach.dayStreak.desc": "Học liên tục nhiều ngày. Tính chuỗi dài nhất của bạn.",
  "ach.daysStudied.name": "Số ngày học",
  "ach.daysStudied.desc": "Tổng số ngày bạn đã học.",
  "ach.goalKeeper.name": "Giữ mục tiêu",
  "ach.goalKeeper.desc": "Đạt mục tiêu ngày nhiều ngày liên tiếp.",
  "ach.aboveAverage.name": "Vượt mức trung bình",
  "ach.aboveAverage.desc": "Học lâu hơn mức trung bình 30 ngày, ngày này qua ngày khác.",
  "ach.comeback.name": "Trở lại",
  "ach.comeback.desc": "Số lần quay lại sau một tuần trở lên rồi học ba ngày liền.",
  "ach.steadyRhythm.name": "Nhịp đều đặn",
  "ach.steadyRhythm.desc": "Số tuần liền học từ năm ngày mỗi tuần.",
  "ach.dueZero.name": "Không còn thẻ đến hạn",
  "ach.dueZero.desc": "Ôn hết thẻ đến hạn, nhiều ngày liên tiếp.",
  "ach.classMastered.name": "Thành thạo một lớp",
  "ach.classMastered.desc": "Số lớp có mọi thẻ đều thành thạo: hạn ôn từ 21 ngày trở lên.",
  "ach.lessonMastered.name": "Thành thạo bài học",
  "ach.lessonMastered.desc": "Số bài có mọi thẻ đều thành thạo.",
  "ach.longTermCards.name": "Thẻ trong trí nhớ dài hạn",
  "ach.longTermCards.desc": "Số thẻ thành thạo: hạn ôn từ 21 ngày trở lên.",
  "ach.longMemory.name": "Trí nhớ bền",
  "ach.longMemory.desc": "Số lượt ôn thẻ đã một tháng không gặp, khi 50 lượt gần nhất đúng từ 90%.",
  "ach.vocabInUse.name": "Từ vựng đã thuộc",
  "ach.vocabInUse.desc": "Số từ bạn đã lưu và nay đã thành thạo.",
  "ach.toughOne.name": "Chinh phục thẻ khó",
  "ach.toughOne.desc": "Thẻ bị đánh dấu Đang học ba lần, sau đó trả lời Rất chắc chắn.",
  "ach.leechCleared.name": "Vượt qua thẻ khó nhớ",
  "ach.leechCleared.desc": "Số thẻ đã quên tám lần, nay trở lại ôn tập.",
  "ach.recallCleared.name": "Hết thẻ cần nhớ lại",
  "ach.recallCleared.desc": "Số ngày mục Cần nhớ lại trống: không còn thẻ chỉ đúng qua trắc nghiệm đến hạn.",
  "ach.writer.name": "Người viết",
  "ach.writer.desc": "Số câu trả lời gõ trong chế độ Viết.",
  "ach.deepSession.name": "Phiên học sâu",
  "ach.deepSession.desc": "Số phiên từ 25 phút trở lên, không nghỉ quá 10 phút.",
  "ach.hoursStudied.name": "Số giờ học",
  "ach.hoursStudied.desc": "Thời gian bạn đã trả lời thẻ.",
  "ach.recallFirst.name": "Nhớ lại hơn nhận diện",
  "ach.recallFirst.desc": "Số tuần từ 30 câu trả lời, 70% là thẻ ghi nhớ thay vì trắc nghiệm.",
  "ach.mixedPractice.name": "Luyện tập xen kẽ",
  "ach.mixedPractice.desc": "Số phiên trộn từ ba lớp trở lên.",
  "ach.secondLook.name": "Xem lại",
  "ach.secondLook.desc": "Số câu trắc nghiệm bạn quay lại xem sau khi trả lời sai.",
  "ach.cardFixer.name": "Sửa thẻ",
  "ach.cardFixer.desc": "Số thẻ bạn sửa ngay khi đang học.",
  "ach.wordCollector.name": "Sưu tầm từ",
  "ach.wordCollector.desc": "Số từ đã lưu vào hộp từ vựng.",
  "ach.explorer.name": "Nhà khám phá",
  "ach.explorer.desc": "Số tuần bạn học từ ba lớp trở lên.",
  "ach.builder.name": "Người tạo thẻ",
  "ach.builder.desc": "Số thẻ bạn tự tạo.",
  "ach.fromTheBook.name": "Từ trong sách",
  "ach.fromTheBook.desc": "Số sách từ KnowledgeApp bạn đã học thẻ.",
  "ach.freshStart.name": "Khởi đầu mới",
  "ach.freshStart.desc": "Số thẻ bạn tạo đã chuyển sang ôn tập.",
  "ach.fullMonth.name": "Tháng trọn vẹn",
  "ach.fullMonth.desc": "Học mọi ngày trong một tháng dương lịch.",
  "ach.deepMemory.name": "Nhớ sâu",
  "ach.deepMemory.desc": "Số thẻ có lịch ôn tiếp theo từ 3 tháng trở lên.",
  "ach.cardsLearned.name": "Thẻ đã học",
  "ach.cardsLearned.desc": "Tổng số thẻ mới bạn đã học qua.",
  "ach.chapterDone.name": "Xong một chương",
  "ach.chapterDone.desc": "Số bài có mọi thẻ đã học qua ít nhất một lần.",
  "ach.bookDone.name": "Xong một cuốn sách",
  "ach.bookDone.desc": "Số sách từ KnowledgeApp có mọi thẻ đã học qua ít nhất một lần.",
  "ach.sharpSession.name": "Phiên sắc bén",
  "ach.sharpSession.desc": "Số phiên có từ 20 câu trắc nghiệm, đúng từ 90%.",
  "ach.secondChance.name": "Cơ hội thứ hai",
  "ach.secondChance.desc": "Thẻ trả lời sai, rồi trả lời đúng ngay trong cùng phiên.",
  "ach.passageSolved.name": "Giải đoạn văn",
  "ach.passageSolved.desc": "Số đoạn văn điền từ đúng hết mọi chỗ trống.",
  "sidebar.yourClasses": "Lớp của bạn",
  "sidebar.newClass": "Lớp mới",
  "home.add": "Mới",
  "sidebar.toggle": "Đóng/mở thanh bên",
  "common.pullToRefresh": "Kéo để làm mới",
  "common.select": "Chọn",
  "common.selectAll": "Chọn tất cả",
  "common.study": "Học",
  "search.titleHint": "Tìm kiếm (Ctrl+K)",
  "search.label": "Tìm kiếm",
  "search.placeholder": "Tìm thẻ ghi nhớ",
  "user.account": "Tài khoản",
  "user.linkGoogle": "Liên kết tài khoản Google",
  "user.signOut": "Đăng xuất",
  "home.selectClasses": "Chọn lớp",
  "home.classesSelectedCount": "Đã chọn {n} lớp",
  "home.emptyDefault": "Chưa có lớp nào. Tạo lớp đầu tiên để bắt đầu.",
  "home.loadFailed": "Không tải được các lớp.",
  "home.loadFailedOffline": "Bạn đang ngoại tuyến. Các lớp sẽ hiện khi có mạng trở lại.",
  "home.tryAgain": "Thử lại",
  "home.emptyFiltered": "Không có lớp nào khớp với bộ lọc này.",
  "studyNow.noCardsTitle": "Chưa có thẻ nào",
  "studyNow.noCardsSub": "Tạo một lớp và thêm thẻ để bắt đầu học.",
  "studyNow.nothingLeft": "Hiện không có thẻ nào để học.",
  "nav.main": "Điều hướng chính",
  "form.imagePreview": "Xem trước",
  "sort.sortBy": "Sắp xếp theo",
  "sort.level": "Cấp độ",
  "sort.nameAZ": "Tên (A–Z)",
  "sort.bookOrder": "Thứ tự trong sách",
  "sort.dueCount": "Số thẻ đến hạn",
  "sort.dateAdded": "Ngày thêm",
  "sort.lastActivity": "Hoạt động gần nhất",
  "sort.studyOrder": "Thứ tự học",
  "sort.toggleDirection": "Đổi chiều sắp xếp",
  "layout.label": "Bài học",
  "layout.chapters": "Chương",
  "layout.concepts": "Khái niệm",
  "layout.confirmTitle": "Đổi cách chia bài học?",
  "layout.switch": "Chuyển",
  "layout.confirmConcept": "Thẻ sẽ chuyển vào các bài học, mỗi bài là một khái niệm cùng mọi thứ thuộc về nó. Mỗi thẻ giữ nguyên tiến độ, và bạn có thể chuyển lại bất cứ lúc nào.",
  "layout.confirmChapter": "Thẻ sẽ trở về thứ tự đọc của sách, tối đa 25 thẻ mỗi bài. Mỗi thẻ giữ nguyên tiến độ, và bạn có thể chuyển lại bất cứ lúc nào.",
  "layout.nowConcept": "{n} bài học, theo khái niệm",
  "layout.nowChapter": "{n} bài học, theo chương",
  "home.tagFilterToggle": "Lọc theo nhãn",
  "archive.showArchived": "Hiện lớp đã lưu trữ",
  "archive.archived": "Đã lưu trữ",
  "view.grid": "Xem dạng lưới",
  "view.list": "Xem dạng danh sách",
  "share.sharedWithMe": "Được chia sẻ với tôi",

  "common.loading": "Đang tải...",
  "common.archive": "Lưu trữ",
  "common.unarchive": "Bỏ lưu trữ",
  "common.pin": "Ghim lên đầu",
  "common.unpin": "Bỏ ghim",
  "class.pinned": "Đã ghim: luôn ở đầu, dù sắp xếp thế nào",
  "class.pinClass": "Ghim lớp",
  "class.unpinClass": "Bỏ ghim lớp",
  "toast.pinned": "Đã ghim \"{name}\".",
  "toast.unpinned": "Đã bỏ ghim \"{name}\".",
  "common.edit": "Sửa",
  "common.delete": "Xóa",
  "home.emptyArchived": "Không có lớp nào đã lưu trữ.",
  "count.due": "{n} thẻ đến hạn",
  "count.lessons": "{n} bài học",
  "count.knownProgress": "{known} / {total} đã thuộc ({pct}%)",
  "mastery.text": "Thành thạo {pct}%",
  "classHead.where": "Bài {n} / {total}",
  "classHead.due": "Bạn đang ở {lesson}. Có {n} thẻ đến hạn ôn.",
  "classHead.new": "Bạn đang ở {lesson}. Còn {n} thẻ mới.",
  "classHead.learning": "Bạn đang ở {lesson}. Còn {n} thẻ đang học.",
  "classHead.done": "Bạn đã đi hết cuốn sách. Không có thẻ nào đến hạn.",
  "map.view": "Xem dạng bản đồ",
  "map.list": "Danh sách",
  "map.map": "Bản đồ",
  "map.label": "Bản đồ kiến thức",
  "map.line": "{known} đã nhớ · {weak} cần ôn · {new} chưa học",
  "map.remembered": "đã nhớ {pct}%",
  "map.classes": "{n} lớp",
  "map.chapters": "{n} chương",
  "map.chapter": "Chương {n}",
  "map.pickClass": "Bấm vào một lớp để xem bạn nhớ được bao nhiêu. Các lớp nằm gần nhau có nội dung gần nhau.",
  "map.pickChapter": "Bấm vào một chương để xem bạn nhớ được bao nhiêu. Các chương nằm gần nhau có nội dung gần nhau.",
  "map.openClass": "Mở lớp",
  "map.studyChapter": "Học chương này",
  "map.near": "Gần nhất về nội dung: {names}",
  "map.none": "Chưa có lớp nào trên bản đồ. Lớp do KnowledgeApp tạo sẽ có vị trí sau khi đồng bộ.",
  "map.unplaced": "{n} lớp không có trên bản đồ: chỉ lớp do KnowledgeApp tạo mới có vị trí.",
  "map.failed": "Không tải được bản đồ.",
  "classHead.continue": "Học tiếp cuốn sách",
  "lesson.wholeChapter": "Cả chương",
  "mastery.tooltip": "Thành thạo {mastered} · Đã nhớ {remembered} · Đang học {learning} · Mới {fresh}. Thành thạo: lần ôn tới cách 21 ngày trở lên. Đã đánh dấu thuộc: {flagged} / {total}.",
  "class.levelMeta": "Bậc {level} · {lessons}",
  "class.knownTooltip": "Số thẻ bạn đã tự đánh dấu \"Đã thuộc\" trong chế độ Thẻ ghi nhớ",
  "class.learnedTooltip": "Mọi thẻ trong lớp này đều đã học: không còn thẻ Mới hay Đang học",
  "class.goalLearning": "Để nhận ✓, hãy trả lời đúng mọi thẻ Đang học (còn {l})",
  "class.goalNew": "Để nhận ✓, hãy học mọi thẻ mới (còn {n})",
  "class.goalNewLearning": "Để nhận ✓, hãy học mọi thẻ mới (còn {n}) và trả lời đúng mọi thẻ Đang học (còn {l})",
  "class.goalKnown": "Để nhận ✓, hãy đánh dấu thuộc mọi thẻ (còn {n})",
  "class.completeTooltip": "Mọi thẻ trong lớp này đều đã thuộc",
  "class.masteredTooltip": "Mọi thẻ trong lớp này đều thành thạo: lần ôn tới cách 21 ngày trở lên",
  "class.accuracyTooltip": "Độ chính xác trên toàn bộ lượt trả lời đã ghi nhận (Thẻ ghi nhớ + Trắc nghiệm)",
  "confirm.deleteClass": "Xóa lớp \"{name}\" cùng toàn bộ bài học và thẻ ghi nhớ? Lịch sử và thống kê học tập vẫn được giữ lại.",
  "confirm.archiveClasses": "Lưu trữ {n} lớp đã chọn?",
  "alert.archiveClassesFailed": "Không thể lưu trữ một số lớp. Các lựa chọn của bạn vẫn được giữ lại.",

  "stat.dayStreak": "Ngày liên tục",
  "stat.streakResetsIn": "Đặt lại sau {time}",
  "goal.progress": "{done} / {goal} thẻ hôm nay",
  "goal.left": "Còn {n} thẻ để đạt mục tiêu ngày",
  "goal.met": "Đã đạt mục tiêu {goal} thẻ. Học thêm là điểm cộng.",
  "week.done": "Đã học",
  "week.rest": "Ngày nghỉ: chuỗi vẫn được giữ",
  "week.missed": "Bỏ lỡ",
  "week.today": "Hôm nay",
  "week.future": "Sắp tới",
  "pref.dailyGoal": "Mục tiêu mỗi ngày",
  "pref.dailyGoalOff": "Tắt",
  "pref.dailyGoalHint": "Số thẻ cần trả lời mỗi ngày, hiện thành vòng tròn ở Trang chủ. Tính cả thẻ ghi nhớ và câu trắc nghiệm.",
  "stat.classes": "Lớp học",
  "stat.lessons": "Bài học",
  "stat.cards": "Thẻ ghi nhớ",
  "stat.libraryProgress": "Thẻ thành thạo",
  "stat.libraryTooltip": "Thành thạo {mastered} · Đã nhớ {known} · Đang học {learning} · Mới {fresh}. Thành thạo: lần ôn tới cách 21 ngày trở lên.",
  "stat.avgDailyLabel": "TB/ngày",
  "stat.minDailyLabel": "Thấp nhất",
  "stat.maxDailyLabel": "Cao nhất",
  "stat.studyTimeTrackedHint": "Dựa trên {n} ngày có ghi nhận thời gian học — các ngày học trước khi tính năng này ra mắt không được tính",
  "stat.studyTimeWindowHint": "{n} ngày gần nhất",
  "stat.allTime": "Toàn thời gian",

  "auth.signIn": "Đăng nhập",
  "auth.createAccount": "Tạo tài khoản",
  "auth.continueWithGoogle": "Tiếp tục với Google",
  "common.or": "hoặc",
  "auth.email": "Email",
  "auth.emailPlaceholder": "you@example.com",
  "auth.password": "Mật khẩu",
  "auth.forgotPassword": "Quên mật khẩu?",
  "auth.name": "Tên",
  "auth.namePlaceholder": "Tên của bạn",
  "auth.minChars": "Tối thiểu 6 ký tự",
  "auth.forgotHint": "Nhập email của bạn, chúng tôi sẽ gửi liên kết đặt lại mật khẩu.",
  "auth.sendResetLink": "Gửi liên kết đặt lại",
  "auth.resetHint": "Chọn mật khẩu mới cho tài khoản của bạn.",
  "auth.newPassword": "Mật khẩu mới",
  "auth.confirmPassword": "Xác nhận mật khẩu",
  "auth.repeatPassword": "Nhập lại mật khẩu",
  "auth.setNewPassword": "Đặt mật khẩu mới",
  "auth.backToSignIn": "Quay lại đăng nhập",
  "auth.loginFailed": "Đăng nhập thất bại",
  "common.networkError": "Lỗi kết nối mạng",
  "common.refreshing": "Đang làm mới…",
  "auth.registrationFailed": "Đăng ký thất bại",
  "auth.enterEmail": "Vui lòng nhập email của bạn",
  "auth.devResetLink": "Chế độ dev — liên kết đặt lại: {url}",
  "auth.resetLinkSent": "Nếu email này tồn tại, liên kết đặt lại mật khẩu đã được gửi. Hãy kiểm tra hộp thư của bạn.",
  "auth.minCharsError": "Mật khẩu phải có ít nhất 6 ký tự",
  "auth.passwordsNoMatch": "Mật khẩu không khớp",
  "auth.resetFailed": "Đặt lại mật khẩu thất bại",
  "auth.googleCancelled": "Đăng nhập Google đã bị hủy.",
  "auth.googleLinked": "Đã liên kết tài khoản Google. Giờ bạn có thể đăng nhập bằng Google.",
  "auth.googleFailed": "Đăng nhập Google thất bại. Vui lòng thử lại.",
  "auth.googleAlreadyLinked": "Tài khoản Google này đã được liên kết với người dùng khác.",
  "auth.googleEmailHasPassword": "Email này đã có tài khoản đăng nhập bằng mật khẩu. Hãy đăng nhập bằng mật khẩu (hoặc đặt lại qua Quên mật khẩu), rồi liên kết Google trong Tùy chọn.",
  "auth.googleUnverified": "Google chưa xác minh email của tài khoản này, nên không thể dùng để đăng nhập.",
  "auth.genericError": "Lỗi xác thực.",

  "common.back": "Quay lại",
  "common.moreOptions": "Thêm tùy chọn",
  "common.stats": "Thống kê",
  "common.share": "Chia sẻ",
  "common.export": "Xuất dữ liệu",
  "import.invalidJson": "Tệp này không phải JSON hợp lệ.",
  "import.success": "Đã nhập {classes}, {lessons}, {cards}.",
  "import.importing": "Đang nhập…",
  "import.importFile": "Nhập tệp",
  "import.open": "Mở",
  "pref.groupAppearance": "Giao diện",
  "pref.groupSound": "Âm thanh & giọng đọc",
  "pref.groupData": "Tài khoản & dữ liệu",
  "study.reviewDueShort": "Ôn · {n}",
  "count.classes": "{n} lớp",
  "common.zeroSelected": "Đã chọn 0",
  "common.nSelected": "Đã chọn {n}",
  "common.deleteSelected": "Xóa mục đã chọn",
  "move.open": "Chuyển đến…",
  "move.title": "Chuyển {n} thẻ",
  "move.class": "Lớp",
  "move.lesson": "Bài học",
  "move.hint": "Lịch sử ôn và hạn ôn đi theo thẻ.",
  "move.noLesson": "Lớp này không có bài học cùng loại.",
  "move.go": "Chuyển",
  "move.done": "Đã chuyển {n} thẻ đến {lesson}.",
  "move.linkedStay": "{n} thẻ từ KnowledgeApp giữ nguyên chỗ KnowledgeApp đặt.",
  "move.failed": "Chưa chuyển được thẻ. Thử lại.",
  "common.shuffle": "Xáo trộn",
  "class.editClass": "Sửa lớp",
  "class.archiveClass": "Lưu trữ lớp",
  "class.aiPromptGuide": "Hướng dẫn Prompt AI",
  "class.bulkImport": "Dán bài học",
  "class.newLesson": "+ Bài học",
  "class.studyClass": "Học cả lớp",
  "class.emptyLessons": "Chưa có bài học nào. Thêm bài học vào lớp này.",
  "lesson.studySelected": "Học mục đã chọn",
  "lesson.editLesson": "Sửa bài học",
  "lesson.addCard": "+ Thêm thẻ",
  "lesson.bulkAdd": "+ Dán thẻ",
  "lesson.reviewDueZero": "Trắc nghiệm nhanh · 0 thẻ đến hạn",
  "lesson.emptyCards": "Chưa có thẻ nào. Thêm thẻ để bắt đầu học.",
  "sort.lastStudied": "Học gần nhất",
  "sort.lastCardAdded": "Thẻ thêm gần nhất",
  "setup.title": "Thiết lập học",
  "setup.cardCount": "Số lượng thẻ",
  "setup.all": "Tất cả",
  "setup.filter": "Bộ lọc",
  "setup.allCards": "Tất cả thẻ",
  "setup.dueOnly": "Chỉ thẻ đến hạn",
  "setup.needsRecall": "Cần nhớ lại",
  "setup.stillLearning": "Đang học",
  "setup.mode": "Chế độ",
  "setup.flashcards": "Thẻ ghi nhớ",
  "setup.flashcardWrite": "Thẻ & Viết",
  "setup.quiz": "Trắc nghiệm",
  "setup.cardOrder": "Thứ tự thẻ",
  "setup.inOrder": "Theo thứ tự",
  "setup.startStudying": "Bắt đầu học",
  "setup.studyCount": "Học {n} thẻ",
  "setup.studyCountOf": "Học {n}/{total} thẻ khớp bộ lọc",
  "setup.loadFailed": "Không tải được thẻ — thử lại nhé.",
  "setup.studyingTogether": "Đang học {n} bài học cùng lúc",
  "setup.hintAll": "Học tất cả thẻ",
  "setup.hintDue": "Chỉ thẻ đến hạn ôn tập (SRS)",
  "setup.hintNeedsRecall": "Thẻ bạn mới chỉ nhận diện đúng trong bài Trắc nghiệm, chưa từng tự nhớ lại — trả lời ở chế độ Thẻ ghi nhớ để xác nhận bạn thực sự thuộc",
  "setup.hintLearning": "Thẻ chưa thuộc / đang học",
  "setup.hintFlashcardMode": "Tự nhớ lại trước khi lật thẻ — tín hiệu ghi nhớ mạnh nhất cho lặp lại ngắt quãng.",
  "setup.hintFlashcardWriteMode": "Gõ đáp án trước khi lật thẻ, rồi lật để so sánh — thêm một bước viết ra bên cạnh việc nhớ lại.",
  "setup.cram": "Ôn cấp tốc",
  "setup.hintCram": "Ôn thi: thẻ trả lời sai sẽ quay lại sau vài thẻ, mỗi thẻ rời vòng sau 3 lần đúng.",
  "summary.cramNote": "{done}/{n} thẻ đạt mục tiêu · số lần sai: {misses}",
  "setup.hintQuizMode": "Nhanh hơn. Trả lời đúng được tính là Đã thuộc, trả lời sai là Đang học.",
  "setup.newCardEstimateLabel": "Số thẻ mới nên học hôm nay",
  "dashboard.newCardsShortLabel": "Thẻ mới gợi ý",
  "dashboard.futureDueTodayHint": "Bao gồm cả thẻ đã đến hạn hoặc quá hạn",
  "setup.newCardEstimateDefaultNote": "Ước tính mặc định — chưa được cá nhân hóa. Học thêm để hệ thống điều chỉnh theo nhịp độ của bạn.",
  "setup.newCardEstimateZeroNote": "Độ chính xác của bạn giảm trong tuần qua — hãy tập trung ôn lại các thẻ đã học trước khi thêm thẻ mới.",
  "setup.newCardEstimatePersonalizedNote": "Dựa trên lịch sử học tập và độ chính xác gần đây của bạn.",
  "setup.newCardEstimateNoneLeft": "Không còn thẻ mới nào — bạn đã học hết rồi!",
  "setup.presets": "Bộ lọc đã lưu",
  "setup.presetNamePlaceholder": "Tên bộ lọc",
  "setup.savePreset": "+ Lưu các lựa chọn này thành preset",
  "setup.deletePresetConfirm": "Xóa bộ lọc \"{name}\"?",
  "setup.managePresets": "Quản lý bộ lọc",
  "setup.managePresetsTitle": "Quản lý bộ lọc đã lưu",
  "setup.noPresetsYet": "Chưa có bộ lọc nào được lưu.",
  "setup.moveUp": "Di chuyển lên",
  "setup.moveDown": "Di chuyển xuống",
  "setup.renamePreset": "Đổi tên",
  "setup.updatePresetHint": "Cập nhật theo lựa chọn hiện tại",
  "setup.presetUpdated": "Đã cập nhật!",
  "setup.interleaved": "Xen kẽ",

  "lesson.nextReviewIn": "Ôn tập tiếp theo sau {time}",
  "format.termDef": "Thuật ngữ↔Định nghĩa",
  "format.mcq": "Trắc nghiệm",
  "format.trueFalse": "Đúng/Sai",
  "format.imageDef": "Hình↔Định nghĩa",
  "format.cloze": "Điền vào chỗ trống",
  "format.gapfill": "Điền từ vào đoạn văn",
  "gapfill.title": "Điền từ vào chỗ trống",
  "gapfill.gaps": "{n} chỗ trống",
  "gapfill.check": "Kiểm tra",
  "gapfill.progress": "Đã điền {n}/{total} · chạm một từ để điền, chạm chỗ trống để bỏ",
  "gapfill.result": "Đúng {n}/{total}",
  "gapfill.suggested": "Gợi ý: {grade}",
  "gapfill.empty": "Chỗ trống {n}, chưa điền",
  "gapfill.filled": "Chỗ trống {n}: {word}. Chạm để bỏ",
  "gapfill.right": "Chỗ trống {n}: {word}, đúng",
  "gapfill.wrong": "Chỗ trống {n}: sai, đáp án là {word}",
  "gapfill.passage": "Đoạn văn",
  "gapfill.wrongWords": "Từ gây nhiễu trong ngân hàng từ",
  "gapfill.wrongWordsHint": "Mỗi dòng một từ, tối đa 6 từ.",
  "validate.gapfillWrong": "Tối đa 6 từ gây nhiễu, mỗi từ dưới 100 ký tự.",
  "gapfill.help": "Mỗi chỗ trống viết là {{c1::từ}}, {{c2::từ}}…; mọi chỗ trống được ẩn cùng lúc và điền từ ngân hàng từ.",
  "card.editGapfill": "Sửa đoạn văn",
  "cloze.blank": "chỗ trống",
  "cloze.blankHint": "chỗ trống, gợi ý: {hint}",
  "cloze.sentence": "Câu",
  "cloze.help": "Từ bị ẩn được viết {{c1::từ}}. Mọi c1 trên thẻ này được ẩn cùng lúc.",
  "card.editCloze": "Sửa thẻ điền chỗ trống",
  "count.cards": "{n} thẻ",
  "count.notStudying": "{n} bị lọc ra",
  "card.notStudying": "Bị lọc ra · {names}",
  "card.notStudyingWhy": "Bạn đang bỏ {names} trong Học ngay ⚙",
  "confirm.deleteLesson": "Xóa bài học \"{title}\" cùng toàn bộ thẻ ghi nhớ? Lịch sử và thống kê học tập vẫn được giữ lại.",
  "alert.noCardsDue": "Hiện chưa có thẻ nào đến hạn ôn tập.",
  "alert.dailyReviewCapReached": "Bạn đã đạt giới hạn ôn tập hôm nay — quay lại vào ngày mai nhé!",
  "bulk.andMore": "... và {n} mục nữa",
  "bulk.summary": "{lessons}, tổng {cards}",
  "class.unarchiveClass": "Bỏ lưu trữ lớp",

  "time.never": "chưa bao giờ",
  "time.justNow": "vừa xong",
  "time.minutesAgo": "{n} phút trước",
  "time.hoursAgo": "{n} giờ trước",
  "time.daysAgo": "{n} ngày trước",
  "time.weeksAgo": "{n} tuần trước",
  "time.notScheduled": "chưa lên lịch",
  "time.now": "ngay bây giờ",
  "time.today": "Hôm nay",
  "time.inMinutes": "còn {n} phút",
  "unit.s": "{n} giây",
  "unit.min": "{n} phút",
  "unit.lessThanMin": "<1 phút",
  "unit.h": "{n} giờ",
  "unit.hMin": "{h} giờ {m} phút",
  "unit.d": "{n} ngày",
  "unit.mo": "{n} tháng",
  "unit.y": "{n} năm",
  "time.inHours": "còn {n} giờ",
  "time.inDays": "còn {n} ngày",
  "card.metaBoth": "Ôn lại {next} · đã học {ago}",
  "card.metaNext": "Ôn lại {next}",
  "card.metaStudied": "Đã học {ago}",

  "study.exitSession": "Thoát phiên học",
  "study.exit": "Thoát",
  "study.editCard": "Sửa thẻ",
  "study.deleteCard": "Xóa thẻ",
  "study.clickToFlip": "Nhấn để lật thẻ",
  "study.showAnswer": "Xem đáp án",
  "study.typeYourGuessPlaceholder": "Nhập câu trả lời...",
  "study.yourGuess": "Bạn đã trả lời: {text}",
  "hero.streak": "Chuỗi ngày",
  "hero.today": "Hôm nay",
  "hero.cardsToday": "{n} thẻ hôm nay",
  "hero.streakDays": "Chuỗi {n} ngày",
  "hero.perDayLast": "{time} mỗi ngày, {n} ngày qua",
  "hero.masteredOf": "{n} / {total} thẻ thành thạo",
  "hero.first": "Trước",
  "hero.then": "Sau đó",
  "hero.studied": "Đã học",
  "hero.studiedToday": "Hôm nay {time}",
  "hero.studiedHint": "Thanh đầy khi bằng ngày trung bình của bạn ({time})",
  "hero.newCards": "Thẻ mới",
  "hero.reviews": "Lượt ôn",
  "hero.reviewsHint": "So với Số lượt ôn tối đa mỗi ngày (Tùy chọn)",
  "hero.lastDays": "{n} ngày qua",
  "hero.perDay": "mỗi ngày",
  "hero.total": "tổng",
  "hero.shortest": "ít nhất",
  "hero.longest": "nhiều nhất",
  "hero.sparkLabel": "Thời gian học mỗi ngày, {n} ngày qua",
  "hero.aboveAvgRun1": "1 ngày trên mức trung bình",
  "hero.aboveAvgKeep": "Học thêm {time} hôm nay để giữ chuỗi.",
  "hero.aboveAvgStart": "Học thêm {time} hôm nay để bắt đầu chuỗi.",
  "stat.aboveAvgLabel": "Chuỗi trên trung bình",
  "undo.button": "Hoàn tác",
  "undo.graded": "Đã đánh dấu {grade}",
  "undo.failed": "Không thể hoàn tác lần đánh dấu này nữa",
  "hint.button": "Hiện từ đầu tiên",
  "hint.more": "Hiện từ tiếp theo",
  "hint.cap": "Đã dùng gợi ý · tối đa là Khó",
  "hint.moreWords": "+{n} từ",
  "hint.usedTitle": "Bạn đã dùng gợi ý, nên thẻ này tính tối đa là Khó",
  "study.retypeLabel": "Nhập lại đáp án để tiếp tục",
  "study.retypeRequiredHint": "Nhập (hoặc xác nhận) đáp án ở trên để tiếp tục",
  "study.retypePlaceholder": "Nhập đáp án...",
  "study.retypeMismatch": "Chưa đúng — thử lại nhé.",
  "enc.right1": "Tốt lắm!",
  "enc.right2": "Chính xác!",
  "enc.right3": "Nhớ giỏi quá!",
  "enc.right4": "Đúng rồi!",
  "enc.right5": "Bạn nắm được rồi!",
  "enc.right6": "Làm tốt lắm!",
  "enc.rightSub1": "Kiến thức này đang vào đầu rồi.",
  "enc.rightSub2": "Trí nhớ của bạn đang làm việc.",
  "enc.rightSub3": "Giữ nhịp này nhé.",
  "enc.wrong1": "Chưa đúng",
  "enc.wrong2": "Suýt nữa",
  "enc.wrong3": "Cố gắng tốt",
  "enc.wrongSub": "Đáp án đúng đã được đánh dấu. Sai bây giờ giúp nhớ lâu hơn.",
  "enc.combo3": "3 câu liên tiếp!",
  "enc.combo5": "5 câu liên tiếp! Đang bùng cháy",
  "enc.combo10": "{n} câu liên tiếp! Không thể cản",
  "enc.comboSub": "Chuỗi câu đúng của bạn đang dài thêm.",
  "enc.half": "Được nửa đường rồi.",
  "enc.oneLeft": "Còn một câu nữa.",
  "study.retypeCorrect": "Chính xác!",
  "study.retypeCloseEnough": "Gần đúng, chấp nhận!",
  "study.latexConfirmLabel": "Xem lại đáp án ở trên, rồi tiếp tục khi bạn đã nhớ",
  "study.latexContinue": "Tôi đã nhớ — Tiếp tục",
  "study.speakP": "Đọc (P)",
  "study.speakFront": "Đọc mặt trước",
  "study.speakBack": "Đọc mặt sau",
  "study.speakTerm": "Đọc thuật ngữ",
  "study.translate": "Dịch mặt đang xem (Alt+T)",
  "study.translating": "Đang dịch…",
  "study.translationUnavailable": "Chỉ có thể dịch khi dùng chế độ máy chủ.",
  "study.translationFailed": "Không thể dịch mặt này. Vui lòng thử lại.",
  "study.translationEmpty": "Mặt này không có văn bản để dịch.",
  "study.translationResult": "Bản dịch",
  "keymap.translate": "Dịch mặt đang xem sang ngôn ngữ ưu tiên",
  "study.saveWord": "Lưu làm từ vựng tiếng Anh",
  "study.savingWord": "Đang lưu từ…",
  "study.wordQueued": "Đã lưu — hãy Fetch trong KnowledgeApp",
  "study.wordSaveFailed": "Không thể lưu từ. Vui lòng thử lại.",
  "study.wordAlreadyQueued": "Đã lưu với ngữ cảnh này",
  "study.wordAlreadyFetched": "Đã có trong bộ từ vựng",
  "study.prev": "Trước",
  "study.prevCard": "Thẻ trước (←)",
  "study.nextCard": "Thẻ tiếp (→)",
  "study.stillLearningHint": "Đang học (1)",
  "study.learning": "Đang học",
  "study.hardHint": "Khó (2) — nhớ được, nhưng phải cố gắng",
  "study.hard": "Khó",
  "study.knowItHint": "Đã thuộc (3)",
  "study.knowIt": "Đã thuộc",
  "study.confidentHint": "Rất chắc chắn (4)",
  "study.confident": "Rất chắc chắn",
  "study.next": "Tiếp",
  "results.title": "Kết quả",
  "results.retry": "Làm lại",
  "results.retryMissed": "Làm lại {n} thẻ sai",
  "results.changeSetup": "Đổi thiết lập",
  "results.backToLesson": "Về bài học",
  "results.backToHome": "Về trang chủ",
  "results.backToClass": "Về lớp học",
  "results.backToUpdates": "Về Cập nhật",
  "results.backToDashboard": "Về bảng điều khiển",
  "cram.forTest": "Ôn thi cấp tốc",
  "cram.nameLabel": "Tên bài thi",
  "cram.namePlaceholder": "VD: Thi giữa kỳ Thống kê",
  "cram.dateLabel": "Ngày giờ thi",
  "cram.lessons": "{n} bài học",
  "cram.create": "Bắt đầu ôn",
  "cram.nameRequired": "Đặt tên cho bài thi.",
  "cram.invalidDate": "Chọn thời điểm trong vòng một năm tới.",
  "cram.inDays": "Còn {d} ngày {h} giờ đến giờ thi",
  "cram.inHours": "Còn {h} giờ {m} phút đến giờ thi",
  "cram.inMinutes": "Còn {m} phút đến giờ thi",
  "cram.over": "Đã qua giờ thi",
  "cram.ready": "Sẵn sàng {pct}% · {n}/{total} thẻ nhớ được ở vòng trước mà không sai",
  "cram.roundReady": "Vòng {n} đã sẵn sàng.",
  "cram.nextAt": "Vòng tiếp theo lúc {time}. Giãn các vòng giúp nhớ lâu hơn; bạn vẫn có thể bắt đầu sớm.",
  "cram.startRound": "Bắt đầu vòng {n}",
  "cram.finalStatus": "Ôn cuối: {n} thẻ đã gặp, thẻ sai nhiều nhất trước. Không học thẻ mới lúc này.",
  "cram.startFinal": "Bắt đầu ôn cuối",
  "cram.sleep": "Đã khuya và mai thi rồi. Ngủ đủ giấc giúp nhớ các thẻ này hơn một vòng nữa.",
  "cram.overNote": "Các thẻ vẫn nằm trong lịch ôn thường, nên những gì đã ôn được giữ lại.",
  "cram.changeDate": "Đổi ngày",
  "cram.end": "Kết thúc",
  "cram.confirmEndTitle": "Kết thúc đợt ôn này?",
  "cram.confirmEnd": "Thẻ và tiến độ học vẫn giữ nguyên.",
  "cram.rounds": "Đã xong {n} vòng",
  "cram.homeTitle": "Đang ôn thi",
  "cram.noCards": "Các bài này không có thẻ ghi nhớ để ôn.",
  "results.backToCram": "Về đợt ôn",
  "summary.title": "Hoàn thành phiên học",
  "summary.cardsStudied": "thẻ đã học",
  "done.perfect": "Phiên học hoàn hảo!",
  "done.great": "Phiên học tuyệt vời!",
  "done.complete": "Hoàn thành phiên học",
  "done.cards": "Thẻ",
  "done.questions": "Câu hỏi",
  "done.known": "Đã thuộc",
  "done.bestRun": "Chuỗi đúng",
  "done.time": "Thời gian",
  "done.streak": "Chuỗi ngày học {from} → {to}",
  "done.streakMilestone": "Chuỗi {n} ngày!",
  "done.goalMet": "Đã đạt mục tiêu ngày: {n} thẻ hôm nay",
  "done.newBadge": "Huy hiệu mới",
  "done.seeBadges": "Xem huy hiệu",
  "done.near": "Sắp đạt: {name}",
  "done.nearGain": "phiên này +{n}",
  "done.lessonDone": "Xong bài: {title}",
  "done.classDone": "Đã học hết thẻ mới của {name}",
  "done.classDoneNext": "Lần sau thẻ mới lấy từ {name}.",
  "done.classDoneAll": "Mọi lớp đã hết thẻ mới: Study now chỉ còn phần ôn tập.",
  "done.lessonDoneSub": "Đã học hết {n} thẻ của bài",
  "done.lessonsDone": "Xong {n} bài",
  "done.record": "Kỷ lục mới: {n} lượt trả lời trong một ngày",
  "done.recordSub": "Kỷ lục cũ {old}, {date}",
  "eta.minutes": "còn ~{n} phút",
  "eta.underMinute": "còn <1 phút",
  "studyNow.modeLabel": "Ôn bằng",
  "studyNow.learnNew": "Học {n} thẻ mới",
  "studyNow.reviewNext": "Ôn {n} thẻ",
  "studyNow.orderLabel": "Thứ tự học",
  "studyNow.whichCards": "Thẻ nào",
  "studyNow.kinds": "Loại thẻ",
  "studyNow.style": "Văn phong",
  "studyNow.settings": "Cài đặt học",
  "studyNow.settingsTitle": "Cài đặt Học ngay",
  "studyNow.secHow": "Cách học",
  "studyNow.modeHint": "Cho thẻ ôn. Thẻ mới luôn học bằng thẻ ghi nhớ.",
  "studyNow.firstHint": "Nửa nào của buổi học đến trước: thẻ cần ôn hay thẻ mới.",
  "studyNow.styleHint": "Học thẻ theo cách viết nào.",
  "studyNow.kindsHint": "Bỏ chọn một loại để Học ngay không đưa thẻ loại đó vào.",
  "studyNow.allKinds": "Tất cả",
  "studyNow.bothStyles": "Cả hai",
  "studyNow.skipKinds": "bỏ {names}",
  "studyNow.skipCount": "bỏ {n} loại",
  "studyNow.hidden": "{n} đang ẩn",
  "studyNow.clearFilter": "Học mọi loại thẻ",
  "studyNow.reviewFirst": "Ôn trước",
  "studyNow.newFirst": "Học mới trước",
  "studyNow.barNewDone": "Đã học ✓",
  "quiz.ifRight": "Nếu đúng: gặp lại sau {time}",
  "memstrip.empty": "Mỗi thẻ bạn trả lời sẽ thành một chấm ở đây",
  "memstrip.first": "Gặp lại sau {now}",
  "memstrip.moved": "Gặp lại sau {now}, trước là {prev}",
  "memstrip.notDue": "Thẻ chưa đến hạn, lịch ôn giữ nguyên.",
  "memstrip.pastMonth": "{n} thẻ quá 1 tháng",
  "memstrip.label": "Khi nào gặp lại các thẻ vừa trả lời",
  "memend.pastMonth": "{n} thẻ giờ sẽ nhớ được hơn một tháng",
  "memend.before": "Trước phiên này là {n}.",
  "memend.further": "{n} thẻ được đẩy xa hơn",
  "memend.none": "Các thẻ này cần thêm vài lần ôn",
  "memend.fresh": "{n} thẻ mới chưa có chỗ trước phiên này.",
  "memend.rowBefore": "Trước phiên",
  "memend.rowNow": "Bây giờ",
  "hard.title": "Những thẻ khó nhất",
  "hard.missed": "sai {n} lần",
  "hard.missedOnce": "sai một lần",
  "hard.slow": "chậm, {n} giây",
  "quiz.ifWrong": "Nếu sai: gặp lại sau {time}",
  "studyNow.barReview": "Ôn {n}",
  "studyNow.barReviewDone": "Đã ôn ✓",
  "studyNow.barNew": "Học mới {n}",
  "studyNow.barNewAt": "Học mới {i}/{n}",
  "studyNow.barTextReview": "Ôn {i} / {n}",
  "studyNow.barTextNew": "Học mới {i} / {n}",
  "studyNow.orderTitle": "Ưu tiên học",
  "studyNow.classesDone": "Xong",
  "studyNow.orderHint": "Kéo để xếp thứ tự: thẻ mới lấy từ lớp trên cùng trước. Mỗi lần kéo đều được lưu.",
  "studyNow.move": "Di chuyển {name}",
  "studyNow.toTop": "Đưa {name} lên đầu",
  "studyNow.completed": "Đã học xong",
  "studyNow.newLeft": "Còn {n} thẻ mới",
  "studyNow.etaDone": "xong {date}",
  "studyNow.colNew": "Thẻ mới",
  "studyNow.colDone": "Xong",
  "studyNow.colMastered": "Thành thạo",
  "studyNow.etaMastered": "thành thạo {date}",
  "studyNow.mastered": "Thành thạo",
  "studyNow.orderFailed": "Không lưu được thứ tự lớp",
  "studyNow.flashcard": "Thẻ ghi nhớ",
  "studyNow.quiz": "Trắc nghiệm",
  "studyNow.reviews": "{n} ôn",
  "studyNow.new": "{n} mới",
  "studyNow.minutes": "~{n} phút",
  "studyNow.underMinute": "<1 phút",
  "studyNow.title": "Học ngay",
  "resume.go": "Học tiếp · còn {n} thẻ",
  "resume.lessons": "{n} bài",
  "resume.drop": "Bỏ và bắt đầu phiên mới",
  "resume.gone": "Các thẻ của phiên đó không còn nữa",
  "studyNow.doneTitle": "Xong hết hôm nay",
  "studyNow.doneSub": "Không còn thẻ nào đến hạn",
  "studyNow.capTitle": "Đã đạt giới hạn ôn hôm nay",
  "studyNow.capSub": "Còn {n} thẻ đến hạn, để ngày mai",
  "studyNow.more": "Học thêm {n} thẻ mới",
  "recap.title": "Tuần trước bạn học {n} ngày",
  "recap.days": "ngày học",
  "recap.answers": "lượt trả lời",
  "recap.newCards": "thẻ mới",
  "recap.same": "không đổi",
  "recap.vs": "So với tuần trước đó.",
  "recap.top": "Học nhiều nhất: {name}",
  "recap.topSub": "{answers} lượt trả lời · {newCards} thẻ mới",
  "recap.start": "Bắt đầu tuần mới",
  "summary.new": "Mới",
  "summary.review": "Ôn tập",
  "summary.skippedNote": "{n} thẻ đã bỏ qua (chưa chấm điểm)",
  "summary.reviewAction": "Xem lại các thẻ",

  "confirm.deleteCard": "Xóa thẻ này? Lịch sử và thống kê học tập vẫn được giữ lại.",
  "common.true": "Đúng",
  "common.false": "Sai",
  "study.finish": "Hoàn thành",
  "results.correctOutOf": "{score} câu đúng trên tổng {total} câu",
  "results.hintGreat": "Làm tốt lắm! Các thẻ đã được lên lịch ôn tập ngắt quãng.",
  "results.hintOk": "Đã lên lịch ôn tập — tập trung vào những thẻ bạn làm sai.",
  "results.hintKeepPracticing": "Tiếp tục luyện tập — các thẻ sai sẽ sớm đến hạn ôn lại.",

  "difficulty.new": "Mới",
  "difficulty.easy": "Vững",
  "difficulty.medium": "Khá",
  "difficulty.hard": "Yếu",

  "stats.titlePrefix": "Thống kê: {title}",
  "stats.overview": "Tổng quan",
  "stats.hardestCards": "Thẻ khó nhất",
  "stats.allAttempted": "Tất cả đã làm",
  "stats.totalCards": "Tổng số thẻ",
  "stats.attempted": "Đã làm",
  "stats.accuracy": "Độ chính xác",
  "stats.noDataYet": "Chưa có dữ liệu",
  "stats.totalAttempts": "Tổng lượt làm",
  "stats.difficultyBreakdown": "Phân bố độ khó",
  "stats.accuracyTrend": "Xu hướng độ chính xác",
  "stats.noAttemptedCards": "Chưa có thẻ nào được làm.",
  "stats.noRecentAnswers": "Không có câu trả lời nào trong {n} tuần qua.",
  "stats.reviewHistory": "Lịch sử ôn tập",
  "stats.historyOlderOmitted": "Đang hiển thị {n} lượt gần nhất; lịch sử cũ hơn đã được ẩn.",
  "stats.notApplicable": "Không áp dụng",
  "stats.noReviewHistory": "Chưa có lịch sử ôn tập.",
  "stats.correct": "Đúng",
  "stats.incorrect": "Sai",
  "stats.mode.quiz": "Trắc nghiệm",
  "stats.mode.flashcard": "Thẻ ghi nhớ",
  "stats.mode.recall": "Gợi nhớ",
  "card.imagePlaceholder": "[hình ảnh]",
  "stats.correctOutOfPct": "{correct} / {total} đúng ({pct}%)",

  "common.loadingEllipsis": "Đang tải…",
  "dashboard.loadFailed": "Tải bảng điều khiển thất bại.",
  "dashboard.studyCharts": "Biểu đồ học tập",
  "skim.title": "Lướt qua chương trước",
  "skim.lead": "{n} thẻ mới, theo thứ tự trong sách. Đọc qua các thuật ngữ một lần rồi bắt đầu.",
  "skim.start": "Bắt đầu",
  "skim.skip": "Bỏ qua",
  "skim.off": "Không lướt trước ở lớp này",
  "skim.more": "và {n} thẻ nữa",
  "year.title": "Một năm học",
  "year.studied": "{n} ngày học",
  "year.longest": "chuỗi dài nhất {n} ngày",
  "year.restDays": "{n} ngày nghỉ",
  "year.rest": "ngày nghỉ",
  "year.dayStudied": "học {duration}, {n} lượt trả lời",
  "year.less": "Ít",
  "year.more": "Nhiều",
  "year.label": "Năm qua: {studied} ngày học, {rest} ngày nghỉ",
  "dashboard.days7": "7 ngày",
  "dashboard.days30": "30 ngày",
  "dashboard.days60": "60 ngày",
  "dashboard.days90": "90 ngày",
  "dashboard.weeklyTrend": "Lượt trả lời",
  "dashboard.retentionTrend": "Độ chính xác",
  "dashboard.gradeDistribution": "Cách bạn trả lời",
  "dashboard.reviewTimeTrend": "Thời gian trả lời",
  "dashboard.newCardsTrend": "Thẻ mới",
  "dashboard.srsDistribution": "Khoảng ghi nhớ",
  "dashboard.studyTime": "Thời gian học",
  "dashboard.configureMetrics": "Tùy chỉnh chỉ số",
  "dashboard.configureMetricsHint": "Chọn những gì hiển thị trên bảng tổng quan. Ẩn mọi số liệu thời gian học sẽ ẩn ô đó.",
  "dashboard.studyTimeWindowLabel": "Khoảng thời gian học",
  "dashboard.metricHidden": "Ẩn",
  "dashboard.metricShow": "Hiện",
  "dashboard.metricHighlight": "Nổi bật",
  "common.due": "Đến hạn",
  "dashboard.thisWeek": "Tuần này",
  "dashboard.lastWeek": "Tuần trước",
  "dashboard.cardsInSrs": "{n} thẻ trong SRS",
  "srsBucket.learning": "Đang học",
  "dashboard.futureDue": "Sắp đến hạn ôn ({n} ngày tới)",
  "chart.perWeek": "mỗi tuần",
  "chart.thisWeekShort": "Nay",
  "chart.lastWeekShort": "Trước",
  "chart.weeksAgoShort": "{n} tuần",
  "chart.dayMonth": "{day} {month}",
  "chart.dayShort": "{n}n",
  "chart.howYouAnswered": "Cách bạn trả lời",
  "chart.answersTitle": "{n} lượt trả lời ({pct}% đúng)",
  "chart.kpiAnswers": "Lượt trả lời tuần này",
  "chart.kpiAccuracy": "Độ chính xác tuần này",
  "chart.kpiNewCards": "Thẻ mới tuần này",
  "chart.kpiAnswerTime": "Thời gian trả lời",
  "chart.kpiDue": "Đến hạn trong {n} ngày",
  "chart.vsLastWeek": "so với tuần trước",
  "chart.noLastWeek": "tuần trước không có dữ liệu để so sánh",
  "chart.same": "như cũ",
  "chart.points": "{n} điểm",
  "chart.point": "1 điểm",
  "chart.busiest": "{n} vào ngày bận nhất ({when})",
  "dashboard.noCardsDueSoon": "Không có thẻ nào đến hạn trong {n} ngày tới.",
  "dashboard.noAnswersIn": "Không có câu trả lời nào trong {n} ngày qua.",
  "dashboard.noNewCardsIn": "Không có thẻ mới nào trong {n} ngày qua.",
  "dashboard.noTimedIn": "Không có câu trả lời nào được tính giờ trong {n} ngày qua.",
  "dashboard.noReviewedIn": "Không có thẻ nào được ôn trong {n} ngày qua.",
  "dashboard.noGradedIn": "Không có câu trả lời nào được chấm trong {n} ngày qua.",
  "dashboard.gradeAgain": "Đang học / sai",
  "dashboard.gradeHard": "Khó",
  "dashboard.gradeMedium": "Đã thuộc",
  "dashboard.gradeEasy": "Rất chắc chắn",
  "dashboard.gradeQuiz": "Trắc nghiệm",
  "dashboard.gradeUngraded": "Chưa đánh giá",
  "dashboard.avgReviewDuration": "TB {duration} · {n} lượt ôn",
  "dashboard.monthAbbrevs": "Th1,Th2,Th3,Th4,Th5,Th6,Th7,Th8,Th9,Th10,Th11,Th12",
  "dashboard.dayAbbrevs": "CN,T2,T3,T4,T5,T6,T7",

  "form.name": "Tên",
  "class.namePlaceholder": "vd: Machine Learning",
  "class.level": "Cấp độ",
  "class.levelHint": "(tùy chọn — để sắp xếp)",
  "class.levelPlaceholder": "Số thứ tự sắp xếp (vd: 1, 2, 3)",
  "form.color": "Màu sắc",
  "form.icon": "Biểu tượng",
  "form.title": "Tiêu đề",
  "lesson.titlePlaceholder": "vd: Tuần 1: Hồi quy tuyến tính",
  "lesson.format": "Định dạng",
  "format.mcqPickerLabel": "Trắc nghiệm",
  "lesson.trueFalseSlash": "Đúng / Sai",
  "card.term": "Thuật ngữ",
  "card.termPlaceholder": "vd: Hồi quy Ridge",
  "form.previewColon": "Xem trước:",
  "card.definition": "Định nghĩa",
  "card.defPlaceholder": "vd: $\\hat{\\beta} = (X^TX + \\lambda I)^{-1}X^Ty$",
  "mcq.question": "Câu hỏi",
  "mcq.questionPlaceholder": "vd: AdaBoost tối thiểu hóa hàm mất mát nào?",
  "mcq.correctAnswer": "Đáp án đúng",
  "mcq.correctAnswerPlaceholder": "vd: Exponential loss",
  "mcq.wrongAnswers": "Đáp án sai",
  "mcq.addChoice": "+ Thêm lựa chọn",
  "card.explanationOptional": "Giải thích (tùy chọn)",
  "mcq.explanationPlaceholder": "Vì sao đáp án này đúng? Vì sao các đáp án khác sai?",
  "tf.statement": "Câu phát biểu",
  "tf.statementPlaceholder": "vd: Trái Đất quay quanh Mặt Trời.",
  "tf.answer": "Đáp án",
  "tf.explanationPlaceholder": "Vì sao câu này đúng hay sai?",
  "imagedef.imageFront": "Hình ảnh (mặt trước)",
  "imagedef.dropLabel": "Nhấn hoặc kéo hình vào đây (JPEG, PNG, GIF, WebP · tối đa 5 MB)",
  "imagedef.chooseImage": "Chọn hình ảnh",
  "imagedef.definitionBack": "Định nghĩa (mặt sau)",
  "imagedef.defPlaceholder": "vd: Tháp Eiffel, xây năm 1889, Paris.",
  "bulk.pasteHere": "Dán các thẻ vào đây...",
  "bulk.addCards": "Thêm thẻ",
  "bulkImport.title": "Dán bài học và thẻ",
  "common.import": "Nhập",
  "delete.confirmTitle": "Xác nhận xóa",
  "confirm.archiveTitle": "Xác nhận lưu trữ",
  "delete.areYouSure": "Bạn có chắc chắn không?",
  "share.signInHint": "Đăng nhập hoặc tạo tài khoản để lưu lớp này vào thư viện của bạn.",
  "share.signInRegister": "Đăng nhập / Đăng ký",
  "share.shareClass": "Chia sẻ lớp",
  "share.shareLink": "Liên kết chia sẻ",
  "share.shareLinkDesc": "Bất kỳ ai có liên kết này đều có thể học và lưu bản sao của lớp này.",
  "share.generateLink": "Tạo liên kết",
  "share.inviteByNameEmail": "Mời bằng Tên hoặc Email",
  "share.inviteHint": "Họ sẽ thấy lớp này trong mục \"Được chia sẻ với tôi\".",
  "common.copy": "Sao chép",
  "share.disableLink": "Vô hiệu hóa liên kết",
  "share.saveToMyClasses": "Lưu vào lớp của tôi",
  "share.usernameOrEmail": "Tên đăng nhập hoặc email...",
  "share.invite": "Mời",
  "share.peopleWithAccess": "Người có quyền truy cập",
  "share.noOneInvited": "Chưa mời ai.",
  "promptGuide.title": "Prompt trích xuất AI",
  "promptGuide.desc": "Dán prompt này vào bất kỳ AI nào (ChatGPT, Claude, Gemini…) kèm theo nội dung của bạn để tạo thẻ ghi nhớ.",
  "keymap.title": "Phím tắt",
  "keymap.sectionGlobal": "Toàn cục",
  "keymap.search": "Tìm kiếm",
  "keymap.saveCardModal": "Lưu (Thêm/Sửa thẻ)",
  "keymap.toggleHelp": "Bật/tắt trợ giúp này",
  "keymap.goHome": "Về trang chủ (trừ khi đang học)",
  "keymap.closeGoBack": "Đóng / Quay lại",
  "keymap.navigateClasses": "Di chuyển giữa các lớp",
  "keymap.openClassToggle": "Mở lớp / chọn",
  "keymap.newClass": "Lớp mới",
  "keymap.dashboardOutsideSelect": "Bảng điều khiển (ngoài chế độ chọn)",
  "keymap.sectionClass": "Lớp học",
  "keymap.navigateLessons": "Di chuyển giữa các bài học",
  "keymap.openLessonToggle": "Mở bài học / chọn",
  "keymap.newLesson": "Bài học mới",
  "keymap.sectionLesson": "Bài học",
  "keymap.newCard": "Thẻ mới",
  "keymap.bulkPaste": "Dán hàng loạt",
  "keymap.startStudy": "Bắt đầu học",
  "keymap.sectionSetup": "Thiết lập học",
  "keymap.selectPreset": "Chọn bộ lọc đã lưu",
  "keymap.sectionFlashcards": "Thẻ ghi nhớ",
  "keymap.prevNext": "Trước / Tiếp",
  "keymap.flipCard": "Lật thẻ",
  "keymap.pronounce": "Phát âm",
  "keymap.pronounceTerm": "Đọc thuật ngữ",
  "keymap.quizVoice": "Bật / tắt trả lời bằng giọng nói",
  "keymap.fromTheBook": "Mở / đóng Trích từ sách (sau khi trả lời)",
  "keymap.undoGrade": "Hoàn tác lần đánh dấu vừa rồi",
  "keymap.selectOption": "Chọn đáp án",
  "keymap.sectionResultsEtc": "Kết quả / Thống kê / Bảng điều khiển / Phân tích",
  "keymap.retryResultsOnly": "Làm lại (chỉ ở Kết quả)",
  "keymap.retryMissed": "Làm lại các thẻ sai (cuối phiên)",
  "keymap.toggleSelectMode": "Bật/tắt chế độ chọn",
  "keymap.toggleSelectionSelectMode": "Chọn/bỏ chọn (chế độ chọn)",
  "keymap.selectAllSelectMode": "Chọn tất cả (chế độ chọn)",
  "keymap.studySelectedSelectMode": "Học mục đã chọn (chế độ chọn)",
  "keymap.deleteSelectedSelectMode": "Xóa mục đã chọn (chế độ chọn)",
  "search.noResults": "Không có kết quả",
  "search.failed": "Không tìm được. Hãy kiểm tra kết nối mạng.",

  "bulkImport.hint": "Dùng <strong>#</strong> để bắt đầu một bài học. Có thể thêm <code>| mcq</code> sau tiêu đề để dùng định dạng trắc nghiệm (mặc định là thuật ngữ→định nghĩa).<br>Sau đó liệt kê các thẻ bên dưới, mỗi thẻ một dòng.<br><br><strong>Thuật ngữ→Định nghĩa:</strong> <code>thuật ngữ | định nghĩa</code><br><strong>Trắc nghiệm:</strong> <code>câu hỏi | đáp án đúng | sai1 | sai2 | sai3</code><br><strong>Trắc nghiệm + giải thích:</strong> <code>câu hỏi | đáp án đúng | sai1 ;; Vì sao đáp án đúng là đúng.</code>",

  "class.newClass": "Lớp mới",
  "lesson.newLesson": "Bài học mới",
  "bulk.addCardsTitle": "Dán thẻ",
  "card.addCard": "Thêm thẻ",
  "card.editCard": "Sửa thẻ",
  "lesson.hintTermDef": "Phù hợp cho từ vựng, khái niệm, công thức. Hàng loạt: thuật ngữ | định nghĩa",
  "lesson.hintMcq": "Phù hợp để ôn thi. Hàng loạt: câu hỏi | đáp án đúng | sai1 [| sai2…] [;; giải thích]",
  "lesson.hintTrueFalse": "Phù hợp cho câu Đúng/Sai. Hàng loạt: câu | true  hoặc  câu | false [;; giải thích]",
  "lesson.hintImageDef": "Hình ảnh ở mặt trước, định nghĩa văn bản ở mặt sau. Thêm từng thẻ một (không nhập hàng loạt).",
  "class.tags": "Nhãn",
  "class.tagsPlaceholder": "vd: đại-số-tuyến-tính, ôn-thi",
  "class.tagsHint": "Cách nhau bằng dấu phẩy",
  "class.suggestTags": "Gợi ý nhãn",
  "class.suggestingTags": "Đang gợi ý…",
  "validate.enterClassName": "Vui lòng nhập tên lớp.",
  "validate.enterLessonTitle": "Vui lòng nhập tiêu đề bài học.",
  "validate.fillTermDef": "Vui lòng nhập cả thuật ngữ và định nghĩa.",
  "validate.clozeGap": "Hãy ẩn ít nhất một từ bằng {{c1::từ}}.",
  "validate.gapfillGaps": "Đoạn văn cần từ 2 đến 8 chỗ trống, viết {{c1::từ}}, {{c2::từ}}…",
  "validate.fillMcq": "Vui lòng nhập câu hỏi, đáp án đúng và 1–4 đáp án sai.",
  "validate.enterStatement": "Vui lòng nhập câu phát biểu.",
  "validate.selectTrueFalse": "Vui lòng chọn Đúng hoặc Sai.",
  "validate.unsupportedFileType": "Định dạng tệp không hỗ trợ. Vui lòng dùng JPEG, PNG, GIF hoặc WebP.",
  "validate.chooseImageFirst": "Vui lòng chọn hình ảnh trước.",
  "validate.enterDefinition": "Vui lòng nhập định nghĩa.",
  "validate.levelMustBeNumber": "Cấp độ phải là một số.",
  "share.savedToClasses": "Đã lưu \"{name}\" vào lớp của bạn!",
  "common.failedToSave": "Lưu thất bại",
  "lesson.pickerTermDef": "Thuật ngữ → Định nghĩa",
  "lesson.pickerImageDef": "Hình ảnh → Định nghĩa",
  "bulk.hintTermDef": "Mỗi dòng một thẻ: thuật ngữ | định nghĩa (hoặc dán hai cột từ bảng tính)\nHỗ trợ LaTeX: $\\hat{\\beta}$ hoặc $$\\sum_{i=1}^n x_i$$",
  "bulk.hintTrueFalse": "Mỗi dòng một thẻ: câu | true  hoặc  câu | false [;; giải thích]",
  "bulk.hintMcq": "Mỗi dòng một thẻ: câu hỏi | đáp án đúng | sai1 [| sai2 | sai3 | sai4]",

  "common.remove": "Xóa",
  "share.failedToInvite": "Mời thất bại",
  "common.classSingular": "Lớp",
  "common.lessonSingular": "Bài học",
  "common.cardSingular": "Thẻ",
  "share.byOwner": "bởi {name}",
  "confirm.deleteSelectedCards": "Xóa {n} thẻ? Lịch sử và thống kê học tập vẫn được giữ lại.",
  "confirm.deleteSelectedLessons": "Xóa {n} bài học cùng toàn bộ thẻ ghi nhớ? Lịch sử và thống kê học tập vẫn được giữ lại.",
  "card.imageAlt": "Hình ảnh thẻ",
  "study.reviewDue": "Trắc nghiệm nhanh · {n} thẻ đến hạn",
  "study.reviewDueTitle": "Trắc nghiệm các thẻ đang đến hạn (theo giới hạn ôn mỗi ngày)",
  "confirm.leaveTitle": "Rời phiên học?",
  "confirm.discardTitle": "Bỏ thay đổi?",
  "confirm.discardChanges": "Các thay đổi của bạn chưa được lưu.",
  "confirm.discard": "Bỏ thay đổi",
  "confirm.reviewTitle": "Đánh dấu đã xem?",
  "validate.noLessonsFound": "Không tìm thấy bài học hợp lệ. Hãy bắt đầu mỗi bài học bằng một dòng tiêu đề #.",
  "bulk.noValidCards": "Không tìm thấy thẻ hợp lệ. Hãy kiểm tra định dạng.",
  "bulk.cardsDetected": "Nhận diện được {n} thẻ",
  "bulk.linesSkipped": "Sẽ bỏ qua {n} dòng:",
  "bulk.lineReason": "Dòng {n}: {reason}",
  "bulk.errNoSeparator": "thiếu dấu | hoặc tab giữa các phần",
  "bulk.errEmptyPart": "thiếu một vế",
  "bulk.errMcqParts": "cần câu hỏi | đáp án đúng | ít nhất một đáp án sai",
  "bulk.errTfAnswer": "đáp án phải là true hoặc false",
  "bulk.errNoLesson": "nằm trước mọi tiêu đề # bài học",
  "toast.archived": "Đã lưu trữ \"{name}\".",
  "toast.unarchived": "Đã bỏ lưu trữ \"{name}\".",
  "toast.archivedMany": "Đã lưu trữ {n} lớp.",
  "toast.cardsAdded": "Đã thêm {n} thẻ.",
  "toast.lessonsImported": "Đã thêm {lessons} và {cards}.",
  "toast.signingOut": "Đang đăng xuất…",
  "pref.backup": "Sao lưu",
  "import.isFullBackup": "Đây là bản sao lưu toàn bộ tài khoản, không phải tệp xuất lớp. Nhập ở đây chỉ nhận tệp xuất lớp (Xuất trong lớp hoặc bài học).",
  "pref.backupHint": "Toàn bộ tài khoản, gồm cả tiến độ học. Muốn chia sẻ một lớp, hãy dùng Xuất trong lớp đó.",
  "pref.downloadBackup": "Tải bản sao lưu đầy đủ",
  "share.disableLinkTitle": "Vô hiệu hóa liên kết chia sẻ?",
  "share.disableLinkConfirm": "Ai có liên kết hiện tại sẽ mất quyền truy cập. Bạn có thể tạo liên kết mới sau, nhưng đó sẽ là liên kết khác.",
  "search.inputPlaceholder": "Tìm lớp, bài học, thẻ…",
  "search.queryLabel": "Nội dung tìm kiếm",
  "search.resultsLabel": "Kết quả tìm kiếm",
  "error.requestFailed": "Đã xảy ra lỗi ({status}). Hãy thử lại.",
  "error.cramTestAt": "Chọn thời gian thi trong vòng một năm tới.",
  "error.cramName": "Đặt tên cho đợt ôn thi, tối đa 80 ký tự.",
  "error.vocabSelection": "Chọn từ 1 đến 1000 ký tự để lưu.",
  "error.vocabContext": "Đoạn văn quanh phần đã chọn quá dài để lưu.",
  "error.rateLimited": "Quá nhiều yêu cầu. Vui lòng thử lại sau.",
  "error.missingFields": "Vui lòng điền đầy đủ thông tin.",
  "error.passwordTooShort": "Mật khẩu phải có ít nhất 6 ký tự.",
  "error.emailTaken": "Email này đã được đăng ký.",
  "error.invalidCredentials": "Email hoặc mật khẩu không đúng.",
  "error.googleAccount": "Tài khoản này đăng nhập bằng Google. Hãy dùng \"Đăng nhập với Google\".",
  "error.resetInvalid": "Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.",
  "error.linkInvalid": "Liên kết không hợp lệ hoặc đã hết hạn.",
  "error.alreadyOwned": "Bạn đã sở hữu lớp này.",
  "error.userNotFound": "Không tìm thấy người dùng với tên hoặc email này.",
  "error.cannotInviteSelf": "Bạn không thể mời chính mình.",
  "error.alreadyShared": "Người dùng này đã có quyền truy cập.",
  "error.tokenLimit": "Đã đạt giới hạn token. Hãy thu hồi một token trước.",
  "error.alreadyFetched": "Từ này đã được lấy về.",
  "error.noCardsToAnalyze": "Lớp này chưa có thẻ nào để phân tích.",
  "error.aiNotConfigured": "Máy chủ chưa cấu hình gợi ý nhãn bằng AI.",
  "error.aiFailed": "Gợi ý nhãn bằng AI thất bại. Hãy thử lại.",
  "confirm.leaveSession": "Bạn đã trả lời {n} thẻ và kết quả đã được lưu. Rời phiên ngay?",
  "keymap.quizNext": "Câu tiếp theo (sau khi trả lời)",
  "keymap.exitStudy": "Thoát (hỏi lại nếu đang học dở)",
  "mcq.wrongAnswerPlaceholder": "Đáp án sai",
  "mcq.removeWrongAnswer": "Xóa đáp án sai",
  "validate.imageUploadRequiresServer": "Tải ảnh lên yêu cầu chế độ server.",
  "validate.fileTooLarge": "Tệp vượt quá giới hạn 5 MB.",
  "error.uploadFailed": "Tải lên thất bại",
  "error.uploadFailedWithMessage": "Tải lên thất bại: {message}",
  "error.aiSuggestFailedWithMessage": "Không thể gợi ý nhãn: {message}",
  "study.noCardsMatchFilter": "Không có thẻ nào khớp với bộ lọc đã chọn.",
  "setup.reviewCapReached": "Có {due} thẻ đến hạn, nhưng đã hết lượt ôn hôm nay ({done}/{cap}). Tăng Số lượt ôn tối đa mỗi ngày trong Tùy chọn để học tiếp.",
  "common.copied": "Đã sao chép!",
  "promptGuide.copyPrompt": "Sao chép Prompt",
  "tts.testPhrase": "Đây là bản kiểm tra tốc độ đọc.",
  "common.releaseToRefresh": "Thả để làm mới",
  "alert.noLessonsInSelectedClasses": "Các lớp đã chọn không có bài học nào.",
  "quiz.exit": "Thoát Trắc nghiệm",
  "quiz.scoreTitle": "Đúng {n} trên {total} câu đã trả lời",
  "quiz.layoutGrid": "Xếp đáp án cạnh nhau",
  "quiz.direction": "Hỏi theo chiều",
  "quiz.dirForward": "Thuật ngữ → định nghĩa",
  "quiz.dirReverse": "Định nghĩa → thuật ngữ",
  "quiz.dirMixed": "Trộn cả hai",
  "quiz.width": "Độ rộng",
  "quiz.widthNarrow": "Hẹp",
  "quiz.widthMedium": "Vừa",
  "quiz.widthWide": "Rộng",
  "quiz.whichTerm": "Thuật ngữ nào?",
  "quiz.pickedTerm": "Bạn chọn {term}.",
  "quiz.layoutList": "Xếp đáp án thành danh sách",
  "quiz.voiceOn": "Bật trả lời bằng giọng nói (V)",
  "quiz.voiceOff": "Tắt trả lời bằng giọng nói (V)",
  "quiz.musicOn": "Bật nhạc nền (M)",
  "quiz.musicOff": "Tắt nhạc nền (M)",
  "quiz.musicVolume": "Âm lượng nhạc",
  "quiz.musicVolumeLabel": "Âm lượng",
  "quiz.musicReset": "Về mặc định",
  "quiz.settings": "Tùy chỉnh buổi học",
  "quiz.cardMenu": "Thao tác với thẻ",
  "quiz.voiceListening": "Đang nghe · nói {nums} hoặc {letters}",
  "quiz.voiceListeningTf": "Đang nghe · nói “{yes}” hoặc “{no}”, hoặc 1–2",
  "quiz.voiceHeard": "Đã nghe “{text}” → {n}",
  "quiz.voiceMissed": "Chưa nghe rõ “{text}” · hãy nói số hoặc chữ cái",
  "quiz.voiceSayNext": "Nói “tiếp” để sang câu sau",
  "quiz.voicePaused": "Đã tạm dừng sau 2 phút im lặng · chạm micro để nghe tiếp",
  "quiz.voiceResume": "Đã tạm dừng · chạm micro để nghe tiếp",
  "quiz.voiceBlocked": "Micro bị chặn.",
  "quiz.voiceBlockedSub": "Hãy cho phép trang này dùng micro trong cài đặt trình duyệt, hoặc chạm để trả lời.",
  "quiz.voiceUnavailable": "Hiện không dùng được giọng nói · hãy chạm để trả lời",
  "quiz.idk": "Không biết",
  "quiz.idkTitle": "Đây là đáp án",
  "quiz.idkSub": "Thẻ này sẽ quay lại sớm để ôn lại.",
  "quiz.pickedOf": "Bạn chọn định nghĩa của {term}.",
  "quiz.pickedMarked": "Thẻ đó cũng được đưa vào ôn lại hôm nay.",
  "quiz.mixTitle": "Phân biệt hai thẻ",
  "quiz.mixTitleN": "Đã nhầm {n} lần",
  "quiz.mixAnswer": "Đáp án",
  "quiz.mixPicked": "Bạn đã chọn",
  "quiz.mixDrill": "Phân biệt hai thẻ · đã nhầm {n} lần",
  "quiz.mixDrillOnce": "Phân biệt hai thẻ · đã nhầm một lần",
  "quiz.rivalTag": "Từng nhầm · {term}",
  "quiz.rivalTagShort": "Từng nhầm",
  "study.notDueHint": "Thẻ này chưa đến hạn ôn, nên câu trả lời không ảnh hưởng đến lịch ôn.",
  "study.explanation": "Giải thích",
  "study.source": "Trích từ sách",
  "study.sourceAsk": "Đoạn này có giúp không?",
  "study.sourceYes": "Có",
  "study.sourceNo": "Không khớp",
  "study.sourceThanks": "Cảm ơn, đã ghi nhận.",
  "study.sourceRemoved": "Đã gỡ đoạn này. Lần đồng bộ sau sẽ thử đoạn khác.",
  "study.sourceUndo": "Hoàn tác",
  "study.sourceNoteAsk": "Đoạn đúng nên nói gì? (không bắt buộc)",
  "study.sourceNoteSend": "Gửi",
  "study.sourceNoteThanks": "Đã gỡ đoạn này. Lần đồng bộ sau sẽ tìm đoạn như bạn mô tả.",
  "study.sourceFailed": "Chưa lưu được. Thử lại.",
  "study.sourceMore": "Đọc thêm",
  "study.sourceLess": "Thu gọn",
  "study.sourceThisBook": "Sách này",
  "study.related": "Thẻ liên quan · {n}",
  "study.chipsBuildsOn": "Dựa trên",
  "study.chipsAlsoIn": "Cũng có trong",
  "study.chipState.new": "Chưa học",
  "study.chipState.weak": "Đang học hoặc đến hạn",
  "study.chipState.known": "Đã nhớ",
  "study.relatedHide": "Ẩn thẻ liên quan",
  "study.knownFrom": "Bạn đã nhớ ý này từ {book}",
  "study.knownHint": "Nếu đúng là cùng một ý, hãy chấm Rất chắc chắn.",
  "study.relatedBuildsOn": "dựa trên",
  "study.relatedUsedIn": "được dùng trong",
  "study.relatedWeak": "đang học",
  "study.relatedMore": "và {n} thẻ khác dùng thẻ này",
  "study.needsTitle": "Thẻ này hay quên",
  "study.needsBody": "Nó dựa trên {n} thẻ bạn chưa vững: {names}. Ôn những thẻ đó trước rồi quay lại thẻ này?",
  "study.needsSkip": "Bỏ qua",
  "study.needsStudy": "Ôn {n} thẻ nền",
  "keymap.reviewPrevNext": "Xem lại câu trước / câu sau đã trả lời"
});

// My books (server mode): books uploaded to become cards.
Object.assign(TRANSLATIONS.en, {
  "books.nav": "My books",
  "books.menu": "Book to cards",
  "books.dropTitle": "Drop a book here, or choose a file",
  "books.dropTypes": "PDF, EPUB, DOCX, TXT, MD · up to 100 MB",
  "books.choose": "Choose a book",
  "books.uploading": "Uploading {name}…",
  "books.name": "Book name",
  "books.language": "Card language",
  "books.notes": "Notes (optional)",
  "books.notesHint": "e.g. skip the code listings; keep English terms in brackets",
  "books.make": "Make cards",
  "books.hasNotes": "Notes",
  "books.badLanguage": "Choose a language from the list.",
  "books.lang.same": "Same as the book",
  "books.lang.Vietnamese": "Vietnamese",
  "books.lang.English": "English",
  "books.lang.Japanese": "Japanese",
  "books.lang.Chinese": "Chinese",
  "books.lang.Korean": "Korean",
  "books.lang.French": "French",
  "books.lang.Spanish": "Spanish",
  "books.lang.German": "German",
  "books.pagesNote": "Pages are taken only once a book's cards are made. A book that fails gives its pages back.",
  "books.empty": "No books yet. Each book you add becomes a class of cards.",
  "books.loadFailed": "Couldn't load your books: {message}",
  "books.tooBig": "This book is larger than 100 MB.",
  "books.badType": "Only PDF, EPUB, DOCX, TXT and MD books can be made into cards.",
  "books.tooMany": "Five books are already waiting. Add this one when one finishes.",
  "books.status.queued": "Waiting",
  "books.status.running": "Making cards",
  "books.status.done": "Done",
  "books.status.failed": "Failed",
  "books.status.cancelled": "Cancelled",
  "books.step.read": "Read the book",
  "books.step.write": "Write cards",
  "books.step.clean": "Clean up",
  "books.step.lessons": "Make lessons",
  "books.step.finish": "Order and send",
  "books.sub.concepts": "Find concepts",
  "books.sub.define": "Write definitions",
  "books.sub.merge": "Merge duplicates",
  "books.sub.trim": "Drop repeated terms",
  "books.sub.translate": "Translate cards",
  "books.sub.ground": "Check against the book",
  "books.sub.split": "Split long cards",
  "books.sub.tighten": "Shorten cards",
  "books.sub.refile": "Refile chapter edges",
  "books.sub.group": "Group into lessons",
  "books.sub.order": "Order cards",
  "books.sub.send": "Send cards",
  "books.stepDone": "done",
  "books.stepNow": "running",
  "books.stepNowFor": "running · {time}",
  "books.stepGuess": "~{time}",
  "books.stepsLabel": "Step {n} of 5: {name}",
  "books.units": "{done}/{total}",
  "books.pct": "{n}% overall",
  "books.eta": "about {time} left",
  "books.etaSoon": "almost done",
  "books.etaWait": "working out the time left",
  "books.elapsed": "running {time}",
  "books.min": "{n} min",
  "books.hourMin": "{h} h {m} min",
  "books.pages": "{n} pages",
  "books.refunded": "{n} pages returned",
  "books.cancel": "Cancel",
  "books.stop": "Stop",
  "books.openClass": "Open class",
  "books.retry": "Try again",
  "books.delete": "Delete",
  "books.linkOr": "or a YouTube link",
  "books.linkPlaceholder": "Paste a video or playlist link",
  "books.linkAdd": "Add",
  "books.youtube": "YouTube",
  "books.playlist": "YouTube playlist",
  "books.nameFromVideo": "The video's title",
  "books.notYoutube": "Only YouTube video and playlist links can be added.",
  "error.bad_link": "Only YouTube video and playlist links can be added.",
  "books.autoCaptions": "Auto captions",
  "books.noticeAuto": "Made from YouTube's auto-generated captions, which can mishear technical terms. Check names and formulas in these cards.",
  "books.noticeAutoSome": "{n} of the videos were made from auto-generated captions, which can mishear technical terms: {names}.",
  "books.noticeSkipped": "{n} videos had no captions and were left out: {names}.",
});
Object.assign(TRANSLATIONS.vi, {
  "books.nav": "Sách của tôi",
  "books.menu": "Sách thành thẻ",
  "books.dropTitle": "Thả sách vào đây, hoặc chọn file",
  "books.dropTypes": "PDF, EPUB, DOCX, TXT, MD · tối đa 100 MB",
  "books.choose": "Chọn sách",
  "books.uploading": "Đang tải lên {name}…",
  "books.name": "Tên sách",
  "books.language": "Ngôn ngữ thẻ",
  "books.notes": "Ghi chú (tuỳ chọn)",
  "books.notesHint": "VD: bỏ qua phần code mẫu; giữ thuật ngữ tiếng Anh trong ngoặc",
  "books.make": "Tạo thẻ",
  "books.hasNotes": "Có ghi chú",
  "books.badLanguage": "Hãy chọn một ngôn ngữ trong danh sách.",
  "books.lang.same": "Giống ngôn ngữ của sách",
  "books.lang.Vietnamese": "Tiếng Việt",
  "books.lang.English": "Tiếng Anh",
  "books.lang.Japanese": "Tiếng Nhật",
  "books.lang.Chinese": "Tiếng Trung",
  "books.lang.Korean": "Tiếng Hàn",
  "books.lang.French": "Tiếng Pháp",
  "books.lang.Spanish": "Tiếng Tây Ban Nha",
  "books.lang.German": "Tiếng Đức",
  "books.pagesNote": "Trang chỉ bị trừ khi thẻ đã tạo xong. Sách lỗi được hoàn trang.",
  "books.empty": "Chưa có sách nào. Mỗi sách bạn thêm sẽ thành một lớp thẻ.",
  "books.loadFailed": "Không tải được danh sách sách: {message}",
  "books.tooBig": "Sách này lớn hơn 100 MB.",
  "books.badType": "Chỉ sách PDF, EPUB, DOCX, TXT và MD mới tạo thẻ được.",
  "books.tooMany": "Đã có 5 sách đang chờ. Thêm sách này khi một sách xong.",
  "books.status.queued": "Đang chờ",
  "books.status.running": "Đang tạo thẻ",
  "books.status.done": "Xong",
  "books.status.failed": "Lỗi",
  "books.status.cancelled": "Đã huỷ",
  "books.step.read": "Đọc sách",
  "books.step.write": "Viết thẻ",
  "books.step.clean": "Làm sạch",
  "books.step.lessons": "Chia bài",
  "books.step.finish": "Sắp xếp và gửi",
  "books.sub.concepts": "Tìm khái niệm",
  "books.sub.define": "Viết định nghĩa",
  "books.sub.merge": "Gộp thẻ trùng",
  "books.sub.trim": "Bỏ thuật ngữ lặp",
  "books.sub.translate": "Dịch thẻ",
  "books.sub.ground": "Đối chiếu với sách",
  "books.sub.split": "Tách thẻ dài",
  "books.sub.tighten": "Viết gọn thẻ",
  "books.sub.refile": "Xếp lại phần giáp chương",
  "books.sub.group": "Chia thành bài",
  "books.sub.order": "Sắp xếp thẻ",
  "books.sub.send": "Gửi thẻ",
  "books.stepDone": "xong",
  "books.stepNow": "đang chạy",
  "books.stepNowFor": "đang chạy · {time}",
  "books.stepGuess": "~{time}",
  "books.stepsLabel": "Bước {n}/5: {name}",
  "books.units": "{done}/{total}",
  "books.pct": "{n}% toàn bộ",
  "books.eta": "còn khoảng {time}",
  "books.etaSoon": "sắp xong",
  "books.etaWait": "đang ước tính thời gian còn lại",
  "books.elapsed": "đã chạy {time}",
  "books.min": "{n} phút",
  "books.hourMin": "{h} giờ {m} phút",
  "books.pages": "{n} trang",
  "books.refunded": "Đã hoàn {n} trang",
  "books.cancel": "Huỷ",
  "books.stop": "Dừng",
  "books.openClass": "Mở lớp",
  "books.retry": "Thử lại",
  "books.delete": "Xoá",
  "books.linkOr": "hoặc link YouTube",
  "books.linkPlaceholder": "Dán link video hoặc playlist",
  "books.linkAdd": "Thêm",
  "books.youtube": "YouTube",
  "books.playlist": "Playlist YouTube",
  "books.nameFromVideo": "Tên video",
  "books.notYoutube": "Chỉ thêm được link video hoặc playlist YouTube.",
  "error.bad_link": "Chỉ thêm được link video hoặc playlist YouTube.",
  "books.autoCaptions": "Phụ đề tự động",
  "books.noticeAuto": "Tạo từ phụ đề tự động của YouTube, có thể nghe nhầm thuật ngữ. Hãy kiểm tra tên riêng và công thức trong các thẻ này.",
  "books.noticeAutoSome": "{n} video được tạo từ phụ đề tự động, có thể nghe nhầm thuật ngữ: {names}.",
  "books.noticeSkipped": "{n} video không có phụ đề nên bị bỏ qua: {names}.",
});

// My plan and Admin (server mode). Plan names stay in English in both languages.
Object.assign(TRANSLATIONS.en, {
  "plan.nav": "My plan",
  "plan.loading": "Loading your plan…",
  "plan.loadFailed": "Couldn't load your plan: {message}",
  "plan.pagesTitle": "Pages",
  "plan.leftMonth": "/ {limit} pages left this month",
  "plan.leftOnce": "/ {limit} pages left",
  "plan.resets": "On {date} you get {limit} pages again.",
  "plan.freeOnce": "Free has {limit} pages to use once. They do not reset.",
  "plan.expires": "{name} · ends {date}",
  "plan.pending": "From {date}: {name}.",
  "plan.perMonth": "{n} pages a month",
  "plan.once": "{n} pages, once",
  "plan.priceMonth": "/month",
  "plan.yours": "{name} · your plan",
  "plan.blurb.free": "about one chapter",
  "plan.blurb.tier1": "about one prep book",
  "plan.blurb.tier2": "a study set",
  "plan.blurb.tier3": "a CFA-sized curriculum",
  "plan.historyTitle": "Pages used",
  "plan.historyEmpty": "No pages used yet.",
  "plan.colDate": "Date",
  "plan.colWhat": "What",
  "plan.colPages": "Pages",
  "plan.jobDone": "{title}, made into cards",
  "plan.jobRunning": "{title}, being made into cards",
  "plan.jobRefunded": "{title}, failed, pages returned",
  "plan.jobUntitled": "A book",
  "plan.adjusted": "Changed by the admin",
  "plan.note": "Studying, adding cards and syncing use no pages. To change your plan, contact the admin.",
  "admin.nav": "Admin",
  "admin.loadFailed": "Couldn't load the admin page: {message}",
  "admin.registered": "Registered",
  "admin.activeToday": "Active today",
  "admin.active7": "Active 7 days",
  "admin.active30": "Active 30 days",
  "admin.new7": "New, 7 days",
  "admin.newInWeek": "+{n} in 7 days",
  "admin.share": "{pct}% of registered",
  "admin.activeWeek": "Active that week",
  "admin.chartTitle": "Last 12 weeks",
  "admin.chartAria": "Registered users and users active each week, last 12 weeks",
  "admin.thisWeek": "this week",
  "admin.byPlan": "Users by plan",
  "admin.expiryNote": "An expired plan returns to Free.",
  "admin.users": "Users",
  "admin.search": "Search by email",
  "admin.colUser": "User",
  "admin.colCreated": "Joined",
  "admin.colLast": "Last studied",
  "admin.colAnswers": "Answers, 30 days",
  "admin.colClasses": "Classes",
  "admin.colCards": "Cards",
  "admin.colPlan": "Plan",
  "admin.colPages": "Pages",
  "admin.colActions": "Actions",
  "admin.never": "never",
  "admin.today": "today",
  "admin.yesterday": "yesterday",
  "admin.daysAgo": "{n} days ago",
  "admin.until": "Ends on (optional)",
  "admin.untilShort": "until {date}",
  "admin.pendingShort": "{name} from {date}",
  "admin.changePlan": "Change plan",
  "admin.pagesBtn": "Pages ±",
  "admin.planTitle": "Change plan for {name}",
  "admin.planSub": "{email} · now {plan}",
  "admin.noteLabel": "Note",
  "admin.notePlaceholder": "e.g. PMP pilot",
  "admin.planRules": "An upgrade starts a new month now. A downgrade starts when the current month ends.",
  "admin.planSaved": "{name} is now on {plan}.",
  "admin.planScheduled": "{name} moves to {plan} on {date}.",
  "admin.pagesTitle": "Take or give pages",
  "admin.pagesSub": "{name} · {n} pages left",
  "admin.deltaLabel": "Pages (negative takes)",
  "admin.reasonLabel": "Reason",
  "admin.reasonPlaceholder": "e.g. pilot, 200-page PMP book",
  "admin.overLimit": "This takes {n} pages more than are left. The user will see 0 pages left.",
  "admin.deltaInvalid": "Enter a whole number other than 0.",
  "admin.pagesSaved": "{name} has {n} pages left.",
  "admin.showing": "Showing the newest {n} of {total}. Search by email to find others.",
  "admin.suspendedLine": "{n} suspended, not counted above.",
  "admin.filterAria": "Show",
  "admin.filterAll": "All",
  "admin.filterActive": "Not suspended",
  "admin.filterSuspended": "Suspended",
  "admin.suspendedPill": "Suspended",
  "admin.suspendedBy": "Suspended {date} by {by}",
  "admin.adminRow": "Admin: cannot be suspended",
  "admin.you": "you",
  "admin.suspend": "Suspend",
  "admin.restore": "Restore",
  "admin.deleteMenu": "Delete…",
  "admin.suspendTitle": "Suspend {name}?",
  "admin.suspendWhat1": "Signed out on every device; API tokens stop working.",
  "admin.suspendWhat2": "Nothing is deleted. You can restore with one click.",
  "admin.whyLabel": "Why",
  "admin.whyAdminsOnly": "only admins see this",
  "admin.optional": "optional",
  "admin.suspendPlaceholder": "e.g. Signup spam",
  "admin.suspended": "{name} is suspended.",
  "admin.restoreTitle": "Restore {name}?",
  "admin.restoreWhat": "They can sign in again and their share links work again. Their plan and pages are as they were.",
  "admin.restored": "{name} can sign in again.",
  "admin.deleteTitle": "Delete {name} for good?",
  "admin.deleteWarn": "This cannot be undone.",
  "admin.deleteWhat": "Removed: {classes} classes, {cards} cards, their answers, sessions, tokens, reminders and plan.",
  "admin.deleteCopies": "Copies other people made from their share links stay with those people.",
  "admin.deleteKept": "Kept: one log line (email, by whom, why, when) and the number of pages they used.",
  "admin.deleteEmailFree": "The email can be registered again.",
  "admin.deleteType": "Type {email} to confirm",
  "admin.deleteBtn": "Delete account",
  "admin.deleted": "{email} was deleted.",
  "admin.logTitle": "Account log",
  "admin.logNote": "Every suspend, restore and delete, with who and why. Kept after a delete.",
  "admin.logEmpty": "No account has been suspended yet.",
  "admin.logWhen": "When",
  "admin.logAccount": "Account",
  "admin.logAction": "Action",
  "admin.logBy": "By",
  "admin.logWhy": "Why",
  "admin.logDeletedTag": "(deleted)",
  "admin.actSuspend": "Suspended",
  "admin.actRestore": "Restored",
  "admin.actDelete": "Deleted",
  "admin.logPages": "{n} pages used",
  "error.accountSuspended": "This account is suspended. Contact the admin if you think this is a mistake.",
  "error.linkUnavailable": "This link is no longer available. Ask the person who sent it for a new one.",
  "error.email_mismatch": "The email you typed is not this account's.",
  "error.is_admin": "An admin's account cannot be suspended or deleted.",
  "error.not_suspended": "Suspend the account first.",
  "error.already_suspended": "This account is already suspended."
});
Object.assign(TRANSLATIONS.vi, {
  "plan.nav": "Gói của tôi",
  "plan.loading": "Đang tải gói của bạn…",
  "plan.loadFailed": "Không tải được gói: {message}",
  "plan.pagesTitle": "Trang",
  "plan.leftMonth": "/ {limit} trang còn lại tháng này",
  "plan.leftOnce": "/ {limit} trang còn lại",
  "plan.resets": "Ngày {date} bạn có lại {limit} trang.",
  "plan.freeOnce": "Gói Free có {limit} trang dùng một lần, không đặt lại.",
  "plan.expires": "{name} · hết hạn {date}",
  "plan.pending": "Từ {date}: {name}.",
  "plan.perMonth": "{n} trang mỗi tháng",
  "plan.once": "{n} trang, một lần",
  "plan.priceMonth": "/tháng",
  "plan.yours": "{name} · gói của bạn",
  "plan.blurb.free": "khoảng một chương",
  "plan.blurb.tier1": "khoảng một cuốn sách ôn thi",
  "plan.blurb.tier2": "một bộ tài liệu ôn",
  "plan.blurb.tier3": "cỡ cả chương trình CFA",
  "plan.historyTitle": "Trang đã dùng",
  "plan.historyEmpty": "Chưa dùng trang nào.",
  "plan.colDate": "Ngày",
  "plan.colWhat": "Việc",
  "plan.colPages": "Trang",
  "plan.jobDone": "{title}, chuyển thành thẻ",
  "plan.jobRunning": "{title}, đang chuyển thành thẻ",
  "plan.jobRefunded": "{title}, chuyển thất bại, đã hoàn lại",
  "plan.jobUntitled": "Một cuốn sách",
  "plan.adjusted": "Admin điều chỉnh",
  "plan.note": "Học, thêm thẻ và đồng bộ không tốn trang. Muốn đổi gói, liên hệ admin.",
  "admin.nav": "Admin",
  "admin.loadFailed": "Không tải được trang admin: {message}",
  "admin.registered": "Đã đăng ký",
  "admin.activeToday": "Active hôm nay",
  "admin.active7": "Active 7 ngày",
  "admin.active30": "Active 30 ngày",
  "admin.new7": "Mới 7 ngày",
  "admin.newInWeek": "+{n} trong 7 ngày",
  "admin.share": "{pct}% đã đăng ký",
  "admin.activeWeek": "Active trong tuần",
  "admin.chartTitle": "12 tuần qua",
  "admin.chartAria": "Số user đã đăng ký và số user active mỗi tuần, 12 tuần qua",
  "admin.thisWeek": "tuần này",
  "admin.byPlan": "User theo gói",
  "admin.expiryNote": "Gói hết hạn tự về Free.",
  "admin.users": "Người dùng",
  "admin.search": "Tìm theo email",
  "admin.colUser": "Người dùng",
  "admin.colCreated": "Ngày tạo",
  "admin.colLast": "Học lần cuối",
  "admin.colAnswers": "Câu trả lời 30 ngày",
  "admin.colClasses": "Lớp",
  "admin.colCards": "Thẻ",
  "admin.colPlan": "Gói",
  "admin.colPages": "Trang",
  "admin.colActions": "Thao tác",
  "admin.never": "chưa học",
  "admin.today": "hôm nay",
  "admin.yesterday": "hôm qua",
  "admin.daysAgo": "{n} ngày trước",
  "admin.until": "Hết hạn (không bắt buộc)",
  "admin.untilShort": "đến {date}",
  "admin.pendingShort": "{name} từ {date}",
  "admin.changePlan": "Đổi gói",
  "admin.pagesBtn": "Trang ±",
  "admin.planTitle": "Đổi gói cho {name}",
  "admin.planSub": "{email} · đang dùng {plan}",
  "admin.noteLabel": "Ghi chú",
  "admin.notePlaceholder": "Ví dụ: pilot PMP",
  "admin.planRules": "Nâng gói: chu kỳ mới bắt đầu ngay. Hạ gói: có hiệu lực từ chu kỳ sau.",
  "admin.planSaved": "{name} giờ dùng gói {plan}.",
  "admin.planScheduled": "{name} sẽ chuyển sang {plan} ngày {date}.",
  "admin.pagesTitle": "Trừ hoặc cộng trang",
  "admin.pagesSub": "{name} · còn {n} trang",
  "admin.deltaLabel": "Số trang (âm là trừ)",
  "admin.reasonLabel": "Lý do",
  "admin.reasonPlaceholder": "Ví dụ: pilot, sách PMP 200 trang",
  "admin.overLimit": "Trừ vượt hạn mức {n} trang. Người dùng sẽ thấy còn 0 trang.",
  "admin.deltaInvalid": "Nhập một số nguyên khác 0.",
  "admin.pagesSaved": "{name} còn {n} trang.",
  "admin.showing": "Đang hiện {n} người mới nhất trong {total}. Tìm theo email để thấy người khác.",
  "admin.suspendedLine": "{n} tài khoản bị khóa, không tính ở trên.",
  "admin.filterAria": "Hiện",
  "admin.filterAll": "Tất cả",
  "admin.filterActive": "Không bị khóa",
  "admin.filterSuspended": "Bị khóa",
  "admin.suspendedPill": "Bị khóa",
  "admin.suspendedBy": "Bị khóa {date} bởi {by}",
  "admin.adminRow": "Admin: không thể khóa",
  "admin.you": "bạn",
  "admin.suspend": "Khóa",
  "admin.restore": "Mở khóa",
  "admin.deleteMenu": "Xóa…",
  "admin.suspendTitle": "Khóa {name}?",
  "admin.suspendWhat1": "Đăng xuất trên mọi thiết bị; API token ngừng hoạt động.",
  "admin.suspendWhat2": "Không xóa gì cả. Bạn có thể mở khóa bằng một cú bấm.",
  "admin.whyLabel": "Lý do",
  "admin.whyAdminsOnly": "chỉ admin thấy",
  "admin.optional": "không bắt buộc",
  "admin.suspendPlaceholder": "vd. Đăng ký spam",
  "admin.suspended": "Đã khóa {name}.",
  "admin.restoreTitle": "Mở khóa {name}?",
  "admin.restoreWhat": "Họ đăng nhập lại được và link chia sẻ hoạt động lại. Gói và số trang giữ nguyên như cũ.",
  "admin.restored": "{name} đăng nhập lại được.",
  "admin.deleteTitle": "Xóa vĩnh viễn {name}?",
  "admin.deleteWarn": "Không thể hoàn tác.",
  "admin.deleteWhat": "Bị xóa: {classes} lớp, {cards} thẻ, câu trả lời, phiên đăng nhập, token, nhắc nhở và gói.",
  "admin.deleteCopies": "Bản sao người khác đã tạo từ link chia sẻ vẫn thuộc về họ.",
  "admin.deleteKept": "Giữ lại: một dòng nhật ký (email, ai xóa, lý do, lúc nào) và số trang họ đã dùng.",
  "admin.deleteEmailFree": "Email này có thể đăng ký lại.",
  "admin.deleteType": "Gõ {email} để xác nhận",
  "admin.deleteBtn": "Xóa tài khoản",
  "admin.deleted": "Đã xóa {email}.",
  "admin.logTitle": "Nhật ký tài khoản",
  "admin.logNote": "Mọi lần khóa, mở khóa và xóa, kèm ai làm và lý do. Vẫn giữ sau khi xóa.",
  "admin.logEmpty": "Chưa khóa tài khoản nào.",
  "admin.logWhen": "Lúc",
  "admin.logAccount": "Tài khoản",
  "admin.logAction": "Thao tác",
  "admin.logBy": "Bởi",
  "admin.logWhy": "Lý do",
  "admin.logDeletedTag": "(đã xóa)",
  "admin.actSuspend": "Khóa",
  "admin.actRestore": "Mở khóa",
  "admin.actDelete": "Xóa",
  "admin.logPages": "đã dùng {n} trang",
  "error.accountSuspended": "Tài khoản này đã bị khóa. Hãy liên hệ admin nếu bạn nghĩ đây là nhầm lẫn.",
  "error.linkUnavailable": "Link này không còn dùng được. Hãy xin người gửi một link mới.",
  "error.email_mismatch": "Email bạn gõ không phải của tài khoản này.",
  "error.is_admin": "Không thể khóa hoặc xóa tài khoản admin.",
  "error.not_suspended": "Hãy khóa tài khoản trước.",
  "error.already_suspended": "Tài khoản này đã bị khóa."
});

function t(key, vars) {
  var lang = (typeof state !== "undefined" && state.language) || "en";
  var dict = TRANSLATIONS[lang] || TRANSLATIONS.en;
  // English plurals: a "key_one" variant is used when n is 1. Vietnamese has no plural forms.
  var str = vars && vars.n === 1 && dict[key + "_one"] !== undefined ? dict[key + "_one"] : dict[key];
  if (str === undefined) str = TRANSLATIONS.en[key];
  if (str === undefined) return key;
  if (vars) {
    Object.keys(vars).forEach(function(k) {
      str = str.split("{" + k + "}").join(vars[k]);
    });
  }
  return str;
}

function applyI18n(root) {
  root = root || document;
  root.querySelectorAll("[data-i18n]").forEach(function(el) {
    var text = t(el.getAttribute("data-i18n"));
    // Buttons that pair an inline SVG icon with a trailing text node
    // (e.g. <button>{svg} Archive</button>) must keep the icon — update
    // just the last text-node child instead of clobbering everything.
    var lastText = null;
    for (var i = el.childNodes.length - 1; i >= 0; i--) {
      if (el.childNodes[i].nodeType === 3) { lastText = el.childNodes[i]; break; }
    }
    var hasElementChild = Array.prototype.some.call(el.childNodes, function(n) { return n.nodeType === 1; });
    if (lastText && hasElementChild) {
      // Preserve which side the icon is on: "{icon} Text" vs "Text {icon}"
      var pad = (lastText.previousSibling ? " " : "") + text + (lastText.nextSibling ? " " : "");
      lastText.data = pad;
    } else {
      el.textContent = text;
    }
  });
  root.querySelectorAll("[data-i18n-placeholder]").forEach(function(el) {
    el.placeholder = t(el.getAttribute("data-i18n-placeholder"));
  });
  root.querySelectorAll("[data-i18n-title]").forEach(function(el) {
    el.title = t(el.getAttribute("data-i18n-title"));
  });
  root.querySelectorAll("[data-i18n-aria]").forEach(function(el) {
    el.setAttribute("aria-label", t(el.getAttribute("data-i18n-aria")));
  });
  root.querySelectorAll("[data-i18n-alt]").forEach(function(el) {
    el.alt = t(el.getAttribute("data-i18n-alt"));
  });
  // Rich-HTML strings (embedded <strong>/<code>) can't go through the
  // textContent path above without losing their formatting.
  var bulkImportHint = document.getElementById("bulk-import-hint");
  if (bulkImportHint) bulkImportHint.innerHTML = t("bulkImport.hint");
}

/* ============================
   LATEX RENDERING
   ============================ */

var pendingRenders = [];

function renderLatex(text, el) {
  if (!text) { el.innerHTML = ""; return; }
  if (typeof katex === "undefined") {
    el.textContent = text;
    pendingRenders.push({ text: text, el: el });
    return;
  }
  el.innerHTML = "";
  var parts = splitLatex(text);
  parts.forEach(function(part) {
    if (part.type === "display-math") {
      var wrapper = document.createElement("div");
      wrapper.className = "katex-display-wrapper";
      try {
        katex.render(part.content, wrapper, { displayMode: true, throwOnError: false, output: "html" });
      } catch (e) {
        wrapper.textContent = part.raw;
      }
      el.appendChild(wrapper);
    } else if (part.type === "inline-math") {
      var span = document.createElement("span");
      try {
        katex.render(part.content, span, { displayMode: false, throwOnError: false, output: "html" });
      } catch (e) {
        span.textContent = part.raw;
      }
      span.className = "katex-inline";
      el.appendChild(span);
    } else {
      el.appendChild(document.createTextNode(part.content));
    }
  });
  if (el.querySelector(".katex-inline")) requestAnimationFrame(function() { fitWideInlineMath(el); });
}

// Inline math breaks only between its top-level pieces, so one wide piece (an argmin with a
// long subscript) ran out of a quiz option into the next. One that does not fit gets its own
// line and scrolls inside itself, as display math does. Measured after layout, and again when
// KaTeX's fonts finish loading: before then the formula measured 44px narrower and fitted.
// shortcut: not re-checked on a resize; a ResizeObserver on the box if that ever matters.
function fitWideInlineMath(root) {
  root.querySelectorAll(".katex-inline:not(.katex-wide)").forEach(function(span) {
    var box = span.parentElement, math = span.firstElementChild || span;
    // The .katex, not the span: the span's box ends with the line; the piece runs past it.
    if (box && math.getBoundingClientRect().right > box.getBoundingClientRect().right + 1) span.classList.add("katex-wide");
  });
}
if (document.fonts && document.fonts.addEventListener) {
  document.fonts.addEventListener("loadingdone", function() { fitWideInlineMath(document); });
}

function splitLatex(text) {
  var parts = [];
  var regex = /(\$\$[\s\S]+?\$\$|\$(?!\$)[\s\S]+?(?<!\$)\$)/g;
  var lastIndex = 0;
  var match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: "text", content: text.slice(lastIndex, match.index) });
    }
    var raw = match[0];
    if (raw.startsWith("$$") && raw.endsWith("$$")) {
      parts.push({ type: "display-math", content: raw.slice(2, -2).trim(), raw: raw });
    } else {
      parts.push({ type: "inline-math", content: raw.slice(1, -1).trim(), raw: raw });
    }
    lastIndex = regex.lastIndex;
  }
  if (lastIndex < text.length) {
    parts.push({ type: "text", content: text.slice(lastIndex) });
  }
  return parts;
}

// Re-render pending elements once KaTeX loads
(function() {
  var katexScript = document.querySelector('script[src*="katex"]');
  if (katexScript) {
    katexScript.addEventListener("load", function() {
      pendingRenders.forEach(function(item) {
        if (item.el.isConnected) renderLatex(item.text, item.el);
      });
      pendingRenders = [];
    });
  }
})();

/* ============================
   TEXT-TO-SPEECH
   ============================ */

// Vietnamese-exclusive diacritics only (đ, ơ/ư horn vowels, ă, and the stacked tone-on-
// modified-vowel range U+1EA0-1EF9) — deliberately excludes base accented vowels shared
// with French/Spanish/German/Portuguese (à/á/â/è/é/ê/etc.), which alone would false-positive
// on card content in those languages. Plain Vietnamese text with only shared-vowel accents
// and no tier-1 character (e.g. "Tôi tên là Phê") isn't caught by this and falls back to
// state.language — an accepted gap, not a bug.
var VI_DIACRITIC_RE = /[ĐđƠơƯưĂăẠ-ỹ]/;
// Quality-tier name markers across engines: Apple (enhanced/premium), generic (neural),
// Android/Google Cloud-style (wavenet/studio), Edge neural voices ("...Online (Natural)").
var QUALITY_VOICE_RE = /enhanced|premium|neural|wavenet|studio|natural|online/i;
// macOS lists novelty voices (Bubbles, Zarvox, ...) and the robotic Eloquence family (Eddy,
// Grandpa, ...) once per accent: 35 of one Mac's 43 English voices. Neither the picker nor
// Automatic offers them.
var JUNK_VOICE_RE = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|junior|kathy|fred|ralph|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/i;

// The languages a card can be read in, each with its home accent, listed first in the picker.
var SPEECH_LANGS = { vi: "VN", en: "US", ja: "JP", zh: "CN", ko: "KR", fr: "FR", es: "ES", de: "DE" };
var EN_ACCENTS = ["US", "GB", "AU", "IN", "IE", "ZA", "CA", "NZ"];

// The writing decides where it can. Kanji with no kana reads as Chinese: an accepted gap.
// Latin script cannot tell French from English, so it falls back to the app's language when
// the device can read it, else English, as before.
function _detectSpeechLang(text) {
  if (/[぀-ヿ]/.test(text)) return "ja";
  if (/[가-힯ᄀ-ᇿ]/.test(text)) return "ko";
  if (/[一-鿿]/.test(text)) return "zh";
  if (VI_DIACRITIC_RE.test(text)) return "vi";
  return (typeof state !== "undefined" && state.language === "vi" && _pickVoice("vi")) ? "vi" : "en";
}

var _ttsVoices = [];
var _ttsVoiceCache = {};
function _refreshVoices() {
  _ttsVoices = (window.speechSynthesis && window.speechSynthesis.getVoices()) || [];
  _ttsVoiceCache = {};
}

function _voiceAccent(v) { return (String(v.lang || "").replace("_", "-").split("-")[1] || "").toUpperCase(); }
function _voiceRank(v) {
  if (/premium/i.test(v.name)) return 0;
  if (/enhanced/i.test(v.name)) return 1;
  if (QUALITY_VOICE_RE.test(v.name) || /google/i.test(v.name)) return 2;
  return 3;
}

// The picker's list for one language: the best voice of each accent, home accent first, at
// most four in `top` and the rest in `rest`. `all` is every usable voice.
function voiceShortlist(lang) {
  if (!_ttsVoices.length) _refreshVoices();
  var order = lang === "en" ? EN_ACCENTS : [SPEECH_LANGS[lang]];
  function pos(v) { var i = order.indexOf(_voiceAccent(v)); return i < 0 ? order.length : i; }
  var all = _ttsVoices.filter(function(v) {
    return String(v.lang || "").split(/[-_]/)[0].toLowerCase() === lang && !JUNK_VOICE_RE.test(v.name);
  }).sort(function(a, b) { return pos(a) - pos(b) || _voiceRank(a) - _voiceRank(b) || a.name.localeCompare(b.name); });
  var seen = {}, top = [], rest = [];
  all.forEach(function(v) {
    if (!seen[_voiceAccent(v)] && top.length < 4) { seen[_voiceAccent(v)] = true; top.push(v); } else rest.push(v);
  });
  return { top: top, rest: rest, all: all };
}

// Automatic: the best quality tier, the home accent breaking ties.
function autoVoice(lang) {
  var best = null;
  voiceShortlist(lang).all.forEach(function(v) { if (!best || _voiceRank(v) < _voiceRank(best)) best = v; });
  return best;
}

// A voice choice belongs to the device, whose voices are its own: kept here, not in preferences.
function chosenVoices() {
  try { return JSON.parse(localStorage.getItem("fc-tts-voice") || "{}") || {}; } catch (_) { return {}; }
}
function chooseVoice(lang, uri) {
  var all = chosenVoices();
  if (uri) all[lang] = uri; else delete all[lang];
  try { localStorage.setItem("fc-tts-voice", JSON.stringify(all)); } catch (_) {}
  _ttsVoiceCache = {};
}

// The languages read aloud on this device, so the picker lists those and not all eight.
function spokenLangs() {
  try { var l = JSON.parse(localStorage.getItem("fc-tts-langs") || "[]"); return Array.isArray(l) ? l : []; } catch (_) { return []; }
}
function rememberSpeechLang(lang) {
  var l = spokenLangs();
  if (l.indexOf(lang) !== -1) return;
  l.push(lang);
  try { localStorage.setItem("fc-tts-langs", JSON.stringify(l)); } catch (_) {}
}

// The reader's choice while it is still installed, else Automatic. Null when the device has
// no usable voice in that language: an English voice reading Japanese is noise, not help.
function _pickVoice(lang) {
  if (_ttsVoiceCache[lang] !== undefined) return _ttsVoiceCache[lang];
  if (!_ttsVoices.length) _refreshVoices();
  if (!_ttsVoices.length) return null;
  var uri = chosenVoices()[lang];
  var voice = (uri && voiceShortlist(lang).all.find(function(v) { return v.voiceURI === uri; })) || autoVoice(lang);
  _ttsVoiceCache[lang] = voice;
  return voice;
}

function speechLangName(lang) {
  try { return new Intl.DisplayNames([appLocale()], { type: "language" }).of(lang); } catch (_) { return lang; }
}

if (window.speechSynthesis) {
  _refreshVoices();
  if (typeof window.speechSynthesis.addEventListener === "function") {
    window.speechSynthesis.addEventListener("voiceschanged", _refreshVoices);
  }
}

function speakWith(text, rate, langHint) {
  if (!window.speechSynthesis || !text) return;
  window.speechSynthesis.cancel();
  if (window.speechSynthesis.paused) window.speechSynthesis.resume();
  var lang = SPEECH_LANGS[langHint] ? langHint : _detectSpeechLang(text);
  rememberSpeechLang(lang);
  setTimeout(function() {
    var voice = _pickVoice(lang);
    // Voices not loaded yet: the browser picks one from u.lang. Loaded, and none for this
    // language: say so rather than read it in another language's voice.
    if (!voice && _ttsVoices.length) {
      showToast(t("tts.noVoice").replace("{lang}", speechLangName(lang)));
      return;
    }
    var u = new SpeechSynthesisUtterance(text);
    if (voice) {
      u.voice = voice;
      u.lang = voice.lang;
    } else {
      u.lang = lang + "-" + SPEECH_LANGS[lang];
    }
    u.rate = rate || 0.9;
    // The quiz music steps back while a term is read, and comes back when it ends.
    quizMusicDuck(true);
    u.onend = u.onerror = function() { quizMusicDuck(false); };
    window.speechSynthesis.speak(u);
  }, 50);
}

function speakText(text) {
  if (!window.speechSynthesis || !text) return;
  var clean = text
    .replace(/\$\$[\s\S]+?\$\$/g, "")
    .replace(/\$(?!\$)[\s\S]+?(?<!\$)\$/g, "")
    .trim();
  if (!clean) return;
  speakWith(clean, state.ttsRate);
}

// Cloze cards keep one sentence with gaps in Anki's syntax, {{c1::answer}} or
// {{c1::answer::hint}}. A card hides its c1 gaps and shows any other number as plain text:
// KnowledgeApp sends one sentence per gap, each its own card with its own schedule. The
// sentence is rendered piece by piece rather than by searching renderLatex's output for the
// gap, because renderLatex defers until KaTeX has loaded and the gap would not be there yet.
var CLOZE_RE = /\{\{c(\d+)::([\s\S]*?)(?:::([\s\S]*?))?\}\}/g;

// `all`: every gap number is hidden (a gap-fill passage), not only c1 (a cloze card).
function clozeSegments(text, all) {
  var out = [], last = 0, m, k = 0;
  text = typeof text === "string" ? text : "";
  function plain(str) {
    if (!str) return;
    // Joined so a shown c2 does not cut a sentence's math in two.
    if (out.length && !out[out.length - 1].gap) out[out.length - 1].text += str;
    else out.push({ text: str });
  }
  CLOZE_RE.lastIndex = 0;
  while ((m = CLOZE_RE.exec(text))) {
    plain(text.slice(last, m.index));
    if (all || m[1] === "1") out.push({ gap: true, answer: m[2], hint: all ? "" : m[3] || "", index: k++ });
    else plain(m[2]);
    last = CLOZE_RE.lastIndex;
  }
  plain(text.slice(last));
  return out;
}

function clozeAnswer(text, all) {
  return clozeSegments(text, all).filter(function(p) { return p.gap; })
    .map(function(p) { return p.answer.trim(); }).join(" … ");
}

function clozePlain(text, hide, all) {
  return clozeSegments(text, all).map(function(p) {
    if (!p.gap) return p.text;
    return hide ? "[" + (p.hint || "…") + "]" : p.answer;
  }).join("");
}

function renderCloze(text, el, reveal, all) {
  el.innerHTML = "";
  clozeSegments(text, all).forEach(function(p) {
    var span = document.createElement("span");
    if (!p.gap) {
      renderLatex(p.text, span);
    } else {
      span.className = "cloze-gap" + (reveal ? " revealed" : "");
      if (reveal) renderLatex(p.answer, span);
      else {
        span.textContent = p.hint ? "[" + p.hint + "]" : "[…]";
        span.setAttribute("aria-label", p.hint ? t("cloze.blankHint", { hint: p.hint }) : t("cloze.blank"));
      }
    }
    el.appendChild(span);
  });
}

// What the quiz speaker reads: the card's term and nothing else -- not the question wording,
// not the options. A card without a term (multiple choice, true/false, image) has no button.
function quizSpeechText(card) {
  if (!card || !card.data || card.format === "mcq" || card.format === "true-false" || card.format === "image-def" || card.format === "cloze" || card.format === "gapfill") return "";
  // Backwards, the definition is the question, read with its blanks as pauses.
  if (quizIsReversed(card)) return quizMaskTerm(card).split(QUIZ_MASK).join("…");
  var term = typeof card.data.term === "string" ? card.data.term.trim() : "";
  if (term && window.getVocabularySpeechText) term = window.getVocabularySpeechText(term);
  return term;
}

function speakQuizTerm() {
  var text = quizSpeechText(state.quizCards[state.quizIndex]);
  // The recogniser hears the term late, after speechSynthesis.speaking is false again.
  if (quizVoice) quizVoice.ttsUntil = Date.now() + Math.min(6000, 1500 + String(text || "").length * 90);
  speakText(text);
}

// E, F and D on a study screen press its Edit, Flag and Delete buttons. The flag is hidden on
// cards KnowledgeApp did not make, and a hidden button must not answer its key.
var QUIZ_LETTER_KEYS = ["q", "w", "a", "s"];
var CARD_TOOL_KEYS = { e: "edit", f: "flag", d: "delete" };
function cardToolKey(e, screen) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return false;
  var tool = CARD_TOOL_KEYS[String(e.key).toLowerCase()];
  if (!tool) return false;
  var btn = document.getElementById("btn-" + (screen === "quiz" ? "quiz" : "fc") + "-" + tool + "-card");
  if (!btn || btn.disabled || btn.classList.contains("hidden")) return false;
  btn.click();
  // The confirmation focuses Cancel so a stray Enter keeps the card. D was the deliberate
  // step here, so D then Enter deletes; a mouse-opened confirmation is unchanged.
  var confirm = document.getElementById("btn-confirm-delete");
  var dialog = document.getElementById("modal-delete");
  if (tool === "delete" && confirm && dialog && !dialog.classList.contains("hidden")) confirm.focus();
  return true;
}

function toggleQuizSource() {
  var panel = document.getElementById("quiz-source");
  if (!panel) return false;
  panel.open = !panel.open;
  if (panel.open && panel.scrollIntoView) panel.scrollIntoView({ block: "nearest" });
  return true;
}

function speakStudyFront() {
  var card = state.studyCards[state.studyIndex];
  var text = state.studyFrontText;
  if (card && card.format === "term-def" && window.getVocabularySpeechText) {
    text = window.getVocabularySpeechText(text);
  }
  speakText(text);
}

function setStudyLessonLabel(elId, card) {
  var el = document.getElementById(elId);
  if (!el) return;
  var lessons = state.studyScope && state.studyScope.lessons;
  if (!lessons || lessons.length <= 1 || !card.lesson_id) {
    el.classList.add("hidden");
    return;
  }
  var lesson = lessons.find(function(l) { return l.id === card.lesson_id; });
  if (lesson) {
    el.textContent = lesson.title;
    el.classList.remove("hidden");
  } else {
    el.classList.add("hidden");
  }
}

/* ============================
   BULK PARSE (pipe protection)
   ============================ */

var PIPE_PLACEHOLDER = "ぁ"; // ぁ — unlikely to appear in user content

function protectLatexPipes(line) {
  return line.replace(/\$\$[\s\S]+?\$\$|\$(?!\$)[\s\S]+?(?<!\$)\$/g, function(m) {
    return m.replace(/\|/g, PIPE_PLACEHOLDER);
  });
}

function restoreLatexPipes(text) {
  return text.replace(new RegExp(PIPE_PLACEHOLDER, "g"), "|");
}

// A pasted spreadsheet row separates columns with tabs; "|" still wins when a line has one,
// so LaTeX and existing pastes keep their meaning.
function splitBulkParts(line) {
  return line.split(line.indexOf("|") === -1 && line.indexOf("\t") !== -1 ? "\t" : "|");
}

// Lines the parsers skip are pushed onto `rejected` (when given) with a reason, so the preview
// can say which lines won't be added instead of silently dropping them.
function rejectBulkLine(rejected, lineIndex, reasonKey) {
  if (rejected) rejected.push({ line: lineIndex + 1, reason: t(reasonKey) });
}

function parseBulkTermDef(raw, rejected) {
  var lines = raw.split("\n");
  var cards = [];
  lines.forEach(function(line, i) {
    var trimmed = line.trim();
    if (!trimmed) return;
    var parts = splitBulkParts(protectLatexPipes(trimmed));
    if (parts.length < 2) { rejectBulkLine(rejected, i, "bulk.errNoSeparator"); return; }
    var term = restoreLatexPipes(parts[0].trim());
    var def  = restoreLatexPipes(parts.slice(1).join("|").trim());
    if (term && def) cards.push({ format: "term-def", data: { term: term, def: def } });
    else rejectBulkLine(rejected, i, "bulk.errEmptyPart");
  });
  return cards;
}

function parseBulkMCQ(raw, rejected) {
  var lines = raw.split("\n");
  var cards = [];
  lines.forEach(function(line, i) {
    var trimmed = line.trim();
    if (!trimmed) return;
    // Split off optional explanation after ";;"
    var semiIdx     = trimmed.indexOf(";;");
    var mcqPart     = semiIdx >= 0 ? trimmed.slice(0, semiIdx) : trimmed;
    var explanation = semiIdx >= 0 ? trimmed.slice(semiIdx + 2).trim() : null;
    var parts = splitBulkParts(protectLatexPipes(mcqPart));
    if (parts.length < 3) { rejectBulkLine(rejected, i, "bulk.errMcqParts"); return; }
    var q           = restoreLatexPipes(parts[0].trim());
    var correct     = restoreLatexPipes(parts[1].trim());
    var distractors = parts.slice(2).map(function(p) { return restoreLatexPipes(p.trim()); }).filter(Boolean);
    if (distractors.length > 4) distractors = distractors.slice(0, 4);
    if (q && correct && distractors.length >= 1) {
      var data = { question: q, correct: correct, distractors: distractors };
      if (explanation) data.explanation = explanation;
      cards.push({ format: "mcq", data: data });
    } else {
      rejectBulkLine(rejected, i, "bulk.errMcqParts");
    }
  });
  return cards;
}

function parseBulkTF(raw, rejected) {
  var lines = raw.split("\n");
  var cards = [];
  lines.forEach(function(line, i) {
    var trimmed = line.trim();
    if (!trimmed) return;
    var semiIdx = trimmed.indexOf(";;");
    var tfPart = semiIdx >= 0 ? trimmed.slice(0, semiIdx) : trimmed;
    var explanation = semiIdx >= 0 ? trimmed.slice(semiIdx + 2).trim() : null;
    var parts = splitBulkParts(protectLatexPipes(tfPart));
    if (parts.length < 2) { rejectBulkLine(rejected, i, "bulk.errNoSeparator"); return; }
    var statement = restoreLatexPipes(parts[0].trim());
    var answer = restoreLatexPipes(parts[1].trim()).toLowerCase();
    if (!statement) { rejectBulkLine(rejected, i, "bulk.errEmptyPart"); return; }
    if (answer !== "true" && answer !== "false") { rejectBulkLine(rejected, i, "bulk.errTfAnswer"); return; }
    var data = { statement: statement, correct: answer };
    if (explanation) data.explanation = explanation;
    cards.push({ format: "true-false", data: data });
  });
  return cards;
}

/* ============================
   ID GENERATOR
   ============================ */

function genId(prefix) {
  return (prefix || "id") + "_" + Date.now() + "_" + Math.random().toString(36).slice(2, 8);
}

/* ============================
   DATA STORE INTERFACE (Phase 1: localStorage)
   ============================ */

var LocalStorageAdapter = (function() {
  var KEY_CLASSES = "fc-classes";
  var KEY_LESSONS = "fc-lessons";
  var CARDS_PREFIX = "fc-cards-";
  var KEY_ATTEMPTS = "fc-attempts";
  var KEY_STATES   = "fc-states";

  function load(key) {
    try { return JSON.parse(localStorage.getItem(key) || "null"); } catch(e) { return null; }
  }
  function save(key, val) { localStorage.setItem(key, JSON.stringify(val)); }

  return {
    // --- Classes ---
    getClasses: function() {
      return Promise.resolve(load(KEY_CLASSES) || []);
    },
    getClass: function(id) {
      return this.getClasses().then(function(list) {
        return list.find(function(c) { return c.id === id; }) || null;
      });
    },
    createClass: function(fields) {
      var self = this;
      return self.getClasses().then(function(list) {
        var cls = {
          id: genId("cls"),
          name: fields.name,
          color: fields.color || "#2563eb",
          icon: fields.icon || "📚",
          tags: normalizeTagsArray(fields.tags),
          sort_order: list.length,
          created_at: Date.now()
        };
        list.push(cls);
        save(KEY_CLASSES, list);
        return cls;
      });
    },
    updateClass: function(id, fields) {
      return this.getClasses().then(function(list) {
        var idx = list.findIndex(function(c) { return c.id === id; });
        if (idx === -1) return null;
        if (fields.tags !== undefined) fields = Object.assign({}, fields, { tags: normalizeTagsArray(fields.tags) });
        if (fields.pinned !== undefined) {
          fields = Object.assign({}, fields, { pinned_at: fields.pinned ? (list[idx].pinned_at || Date.now()) : null });
          delete fields.pinned;
        }
        Object.assign(list[idx], fields);
        save(KEY_CLASSES, list);
        return list[idx];
      });
    },
    deleteClass: function(id) {
      var self = this;
      return self.getLessons(id).then(function(lessons) {
        var deletes = lessons.map(function(l) { return self.deleteLesson(l.id); });
        return Promise.all(deletes);
      }).then(function() {
        return self.getClasses();
      }).then(function(list) {
        save(KEY_CLASSES, list.filter(function(c) { return c.id !== id; }));
      });
    },

    // --- Lessons ---
    getLessons: function(classId) {
      var all = load(KEY_LESSONS) || [];
      return Promise.resolve(all.filter(function(l) { return l.class_id === classId; }));
    },
    createLesson: function(fields) {
      var all = load(KEY_LESSONS) || [];
      var lesson = {
        id: genId("les"),
        class_id: fields.classId,
        title: fields.title,
        format: fields.format,
        sort_order: all.filter(function(l) { return l.class_id === fields.classId; }).length,
        created_at: Date.now()
      };
      all.push(lesson);
      save(KEY_LESSONS, all);
      return Promise.resolve(lesson);
    },
    updateLesson: function(id, fields) {
      var all = load(KEY_LESSONS) || [];
      var idx = all.findIndex(function(l) { return l.id === id; });
      if (idx === -1) return Promise.resolve(null);
      Object.assign(all[idx], fields);
      save(KEY_LESSONS, all);
      return Promise.resolve(all[idx]);
    },
    deleteLesson: function(id) {
      var self = this;
      return self.getCards(id).then(function(cards) {
        var deletes = cards.map(function(c) { return self.deleteCard(c.id); });
        return Promise.all(deletes);
      }).then(function() {
        var all = load(KEY_LESSONS) || [];
        save(KEY_LESSONS, all.filter(function(l) { return l.id !== id; }));
        localStorage.removeItem(CARDS_PREFIX + id);
      });
    },

    // --- Cards ---
    getCards: function(lessonId) {
      return Promise.resolve(load(CARDS_PREFIX + lessonId) || []);
    },
    createCard: function(fields) {
      var key = CARDS_PREFIX + fields.lessonId;
      var cards = load(key) || [];
      var card = {
        id: genId("crd"),
        lesson_id: fields.lessonId,
        format: fields.format,
        data: fields.data,
        sort_order: cards.length,
        created_at: Date.now()
      };
      cards.push(card);
      save(key, cards);
      return Promise.resolve(card);
    },
    createCards: function(cardList) {
      // Group by lessonId so each lesson key is read and written exactly once,
      // not once per card (which would be O(n²) on large imports).
      var byLesson = {};
      cardList.forEach(function(fields) {
        if (!byLesson[fields.lessonId]) byLesson[fields.lessonId] = [];
        byLesson[fields.lessonId].push(fields);
      });
      var created = [];
      Object.keys(byLesson).forEach(function(lessonId) {
        var key = CARDS_PREFIX + lessonId;
        var existing = load(key) || [];
        var startOrder = existing.length;
        byLesson[lessonId].forEach(function(fields, i) {
          var card = {
            id: genId("crd"),
            lesson_id: lessonId,
            format: fields.format,
            data: fields.data,
            sort_order: startOrder + i,
            created_at: Date.now()
          };
          existing.push(card);
          created.push(card);
        });
        save(key, existing); // one write per lesson regardless of card count
      });
      return Promise.resolve(created);
    },
    updateCard: function(id, lessonId, fields) {
      var key = CARDS_PREFIX + lessonId;
      var cards = load(key) || [];
      var idx = cards.findIndex(function(c) { return c.id === id; });
      if (idx === -1) return Promise.resolve(null);
      Object.assign(cards[idx], fields);
      save(key, cards);
      return Promise.resolve(cards[idx]);
    },
    deleteCard: function(id, lessonId) {
      if (lessonId) {
        var key = CARDS_PREFIX + lessonId;
        var cards = load(key) || [];
        save(key, cards.filter(function(c) { return c.id !== id; }));
        return Promise.resolve();
      }
      // scan all lessons
      var all = load(KEY_LESSONS) || [];
      all.forEach(function(l) {
        var key = CARDS_PREFIX + l.id;
        var cards = load(key) || [];
        var filtered = cards.filter(function(c) { return c.id !== id; });
        if (filtered.length !== cards.length) save(key, filtered);
      });
      return Promise.resolve();
    },

    // --- Attempts ---
    recordAttempt: function(fields) {
      var attempts = load(KEY_ATTEMPTS) || [];
      attempts.push({
        id: fields.clientId || genId("att"),
        card_id: fields.cardId,
        correct: fields.correct ? 1 : 0,
        source: fields.source,
        created_at: Date.now()
      });
      // Keep only last 10K to avoid unbounded growth
      if (attempts.length > 10000) attempts = attempts.slice(-10000);
      save(KEY_ATTEMPTS, attempts);
      return Promise.resolve();
    },
    undoAttempt: function(id) {
      save(KEY_ATTEMPTS, (load(KEY_ATTEMPTS) || []).filter(function(a) { return a.id !== id; }));
      return Promise.resolve({ ok: true });
    },
    getCardStats: function(cardId) {
      var attempts = (load(KEY_ATTEMPTS) || []).filter(function(a) { return a.card_id === cardId; });
      return Promise.resolve(computeStats(attempts));
    },
    getDifficultyMap: function(cardIds) {
      var allAttempts = load(KEY_ATTEMPTS) || [];
      var map = {};
      cardIds.forEach(function(id) {
        var attempts = allAttempts.filter(function(a) { return a.card_id === id; });
        map[id] = computeStats(attempts);
      });
      return Promise.resolve(map);
    },
    saveQuizSession: function(lessonIds, score, total) {
      var KEY_SESSIONS = "fc-quiz-sessions";
      var sessions = load(KEY_SESSIONS) || [];
      var now = Date.now();
      var pct = total > 0 ? (score / total) * 100 : 0;
      var interval = pct >= 90 ? 7 : pct >= 70 ? 3 : pct >= 50 ? 1 : 0;
      var nextReview = interval > 0 ? now + interval * 86400000 : now + 4 * 3600000;
      sessions.push({ lessonIds: lessonIds, score: score, total: total, takenAt: now, nextReviewAt: nextReview });
      save(KEY_SESSIONS, sessions);
      return Promise.resolve();
    },
    getDueLessons: function(lessonIds) {
      var KEY_SESSIONS = "fc-quiz-sessions";
      var sessions = load(KEY_SESSIONS) || [];
      var now = Date.now();
      var due = [];
      var schedule = {};
      lessonIds.forEach(function(id) {
        var last = null;
        sessions.forEach(function(s) {
          if (s.lessonIds.indexOf(id) !== -1 && (!last || s.takenAt > last.takenAt)) last = s;
        });
        if (!last || last.nextReviewAt <= now) due.push(id);
        if (last) schedule[id] = Math.floor(last.nextReviewAt / 1000);
      });
      return Promise.resolve({ due: due, schedule: schedule, dueCounts: {} });
    },
    getLessonStats: function(lessonId) {
      var self = this;
      return self.getCards(lessonId).then(function(cards) {
        var allAttempts = load(KEY_ATTEMPTS) || [];
        var cardIds = new Set(cards.map(function(c) { return c.id; }));
        var filtered = allAttempts.filter(function(a) { return cardIds.has(a.card_id); });
        var statsMap = {};
        cards.forEach(function(c) { statsMap[c.id] = computeStats([]); });
        filtered.forEach(function(a) {
          if (!statsMap[a.card_id]) statsMap[a.card_id] = computeStats([]);
          // recalculated below
        });
        cards.forEach(function(c) {
          var cardAttempts = filtered.filter(function(a) { return a.card_id === c.id; });
          statsMap[c.id] = computeStats(cardAttempts);
        });
        return { cards: cards, statsMap: statsMap };
      });
    },
    getHardestCards: function(opts) {
      var self = this;
      var scope = opts.scope; // { type: 'lesson'|'class', id }
      var limit = opts.limit || 30;
      var cardsPromise;
      if (scope.type === "lesson") {
        cardsPromise = self.getCards(scope.id);
      } else if (scope.type === "class") {
        cardsPromise = self.getLessons(scope.id).then(function(lessons) {
          return Promise.all(lessons.map(function(l) { return self.getCards(l.id); })).then(function(all) {
            return all.reduce(function(acc, c) { return acc.concat(c); }, []);
          });
        });
      } else {
        // global — all cards
        var all = load(KEY_LESSONS) || [];
        cardsPromise = Promise.all(all.map(function(l) { return self.getCards(l.id); })).then(function(res) {
          return res.reduce(function(acc, c) { return acc.concat(c); }, []);
        });
      }
      var allAttempts = load(KEY_ATTEMPTS) || [];
      return cardsPromise.then(function(cards) {
        return cards.map(function(card) {
          var cardAttempts = allAttempts.filter(function(a) { return a.card_id === card.id; });
          var stats = computeStats(cardAttempts);
          return { card: card, stats: stats };
        })
        .filter(function(x) { return x.stats.total > 0; })
        .sort(function(a, b) { return b.stats.blended - a.stats.blended; })
        .slice(0, limit);
      });
    },

    // --- Card States ---
    setCardKnown: function(cardId, known) {
      var states = load(KEY_STATES) || {};
      states[cardId] = { known: known, updated_at: Date.now() };
      save(KEY_STATES, states);
      return Promise.resolve();
    },
    getBulkCards: function(lessonIds) {
      var self = this;
      var states = load(KEY_STATES) || {};
      return Promise.all(lessonIds.map(function(id) { return self.getCards(id); })).then(function(arrays) {
        var cards = arrays.reduce(function(acc, arr) { return acc.concat(arr); }, []);
        return cards.map(function(c) {
          var s = states[c.id];
          return Object.assign({}, c, { known: s !== undefined ? (s.known ? 1 : 0) : null });
        });
      });
    },
    getKnownMap: function(lessonId) {
      var self = this;
      return self.getCards(lessonId).then(function(cards) {
        var states = load(KEY_STATES) || {};
        var map = {};
        cards.forEach(function(c) {
          if (states[c.id] !== undefined) map[c.id] = states[c.id].known;
        });
        return map;
      });
    },

    // --- Progress ---
    getProgress: function(type, id) {
      var states = load(KEY_STATES) || {};
      if (type === "lesson") {
        var cards = load(CARDS_PREFIX + id) || [];
        var known = cards.filter(function(c) { return states[c.id] && states[c.id].known === true; }).length;
        return Promise.resolve({ total: cards.length, known: known });
      }
      // class
      var lessons = (load(KEY_LESSONS) || []).filter(function(l) { return l.class_id === id; });
      var total = 0, known = 0;
      lessons.forEach(function(l) {
        var cards = load(CARDS_PREFIX + l.id) || [];
        total += cards.length;
        known += cards.filter(function(c) { return states[c.id] && states[c.id].known === true; }).length;
      });
      return Promise.resolve({ total: total, known: known });
    },
    getClassesProgress: function(ids) { return this._progressMap("class", ids); },
    getLessonsProgress: function(ids) { return this._progressMap("lesson", ids); },
    _progressMap: function(type, ids) {
      var self = this, out = {};
      return Promise.all(ids.map(function(id) {
        return self.getProgress(type, id).then(function(p) { out[id] = p; });
      })).then(function() { return out; });
    },

    // --- Export / Import ---
    exportAll: function() {
      var all = load(KEY_LESSONS) || [];
      var cardData = {};
      all.forEach(function(l) {
        cardData[l.id] = load(CARDS_PREFIX + l.id) || [];
      });
      return Promise.resolve({
        classes: load(KEY_CLASSES) || [],
        lessons: all,
        cards: cardData,
        attempts: load(KEY_ATTEMPTS) || [],
        states: load(KEY_STATES) || {}
      });
    },
    importAll: function(json) {
      if (json.classes) save(KEY_CLASSES, json.classes);
      if (json.lessons) save(KEY_LESSONS, json.lessons);
      if (json.cards) {
        Object.keys(json.cards).forEach(function(lid) {
          save(CARDS_PREFIX + lid, json.cards[lid]);
        });
      }
      if (json.attempts) save(KEY_ATTEMPTS, json.attempts);
      if (json.states)   save(KEY_STATES, json.states);
      return Promise.resolve();
    },
    markCardsSeen: function() { return Promise.resolve(); },
    clearAll: function() {
      var all = load(KEY_LESSONS) || [];
      all.forEach(function(l) { localStorage.removeItem(CARDS_PREFIX + l.id); });
      localStorage.removeItem(KEY_CLASSES);
      localStorage.removeItem(KEY_LESSONS);
      localStorage.removeItem(KEY_ATTEMPTS);
      localStorage.removeItem(KEY_STATES);
      return Promise.resolve();
    },

    search: function(q) {
      var ql = q.toLowerCase();
      var classMap = {};
      (load(KEY_CLASSES) || []).forEach(function(c) { classMap[c.id] = c; });

      var classes = (load(KEY_CLASSES) || [])
        .filter(function(c) { return c.name.toLowerCase().indexOf(ql) !== -1; })
        .slice(0, 5)
        .map(function(c) { return { id: c.id, name: c.name, icon: c.icon, color: c.color }; });

      var allLessons = load(KEY_LESSONS) || [];
      var lessons = allLessons
        .filter(function(l) { return l.title.toLowerCase().indexOf(ql) !== -1; })
        .slice(0, 5)
        .map(function(l) {
          var cls = classMap[l.class_id] || {};
          return { id: l.id, class_id: l.class_id, title: l.title, format: l.format,
                   class_name: cls.name || "", class_icon: cls.icon || "" };
        });

      var cards = [];
      for (var i = 0; i < allLessons.length && cards.length < 5; i++) {
        var lesson = allLessons[i];
        var cls = classMap[lesson.class_id] || {};
        var lessonCards = load(CARDS_PREFIX + lesson.id) || [];
        for (var j = 0; j < lessonCards.length && cards.length < 5; j++) {
          var ca = lessonCards[j];
          var d  = ca.data;
          var displayText = null;
          if      (ca.format === "term-def")   displayText = d && d.term      ? d.term      : null;
          else if (ca.format === "mcq")        displayText = d && d.question  ? d.question  : null;
          else if (ca.format === "true-false") displayText = d && d.statement ? d.statement : null;
          else if (ca.format === "image-def")  displayText = d && d.def       ? d.def       : null;
          else if (ca.format === "cloze" || ca.format === "gapfill") displayText = d && d.text ? clozePlain(d.text, false, ca.format === "gapfill") : null;
          if (!displayText || displayText.toLowerCase().indexOf(ql) === -1) continue;
          cards.push({ id: ca.id, lesson_id: lesson.id, format: ca.format,
                       display_text: displayText, lesson_title: lesson.title,
                       class_id: lesson.class_id, class_name: cls.name || "", class_icon: cls.icon || "" });
        }
      }
      return Promise.resolve({ classes: classes, lessons: lessons, cards: cards });
    }
  };
})();

/* ============================
   DIFFICULTY CALCULATION
   ============================ */

function difficultyLabel(level) {
  return level === "easy" ? t("difficulty.easy")
    : level === "medium" ? t("difficulty.medium")
    : level === "hard" ? t("difficulty.hard")
    : t("difficulty.new");
}

function computeStats(attempts) {
  if (!attempts || attempts.length === 0) {
    return { total: 0, correct: 0, blended: 0, level: "new" };
  }
  var total = attempts.length;
  var correct = attempts.filter(function(a) { return a.correct === 1; }).length;
  var lifetimeError = total > 0 ? (total - correct) / total : 0;
  var recent = attempts.slice(-5);
  var recentCorrect = recent.filter(function(a) { return a.correct === 1; }).length;
  var recentError = recent.length > 0 ? (recent.length - recentCorrect) / recent.length : 0;
  var blended = 0.4 * lifetimeError + 0.6 * recentError;
  var level = blended < 0.3 ? "easy" : blended < 0.6 ? "medium" : "hard";
  return { total: total, correct: correct, blended: blended, level: level };
}

function getDiffBadgeHTML(stats) {
  if (stats.total === 0) return '<span class="fc-difficulty-badge badge-new">' + t("difficulty.new") + '</span>';
  var classes = { easy: "badge-easy", medium: "badge-medium", hard: "badge-hard" };
  return '<span class="fc-difficulty-badge ' + classes[stats.level] + '">' +
    difficultyLabel(stats.level) + ' · ' + stats.correct + '/' + stats.total + '</span>';
}

/* ============================
   SHUFFLE
   ============================ */

function shuffle(arr) {
  var a = arr.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}

/* ============================
   DASHBOARD METRIC CONFIG
   Per-metric visibility for the summary-board hero card (Home + Dashboard share one config):
   "hidden" | "show". "highlight" was the old headline row; saved configs may still hold it,
   and it reads as "show".
   ============================ */
var DASH_METRICS = [
  { key: "streak",          labelKey: "stat.dayStreak" },
  { key: "aboveAvg",        labelKey: "stat.aboveAvgLabel" },
  { key: "studyTime",       labelKey: "dashboard.studyTime" },
  { key: "avgDaily",        labelKey: "stat.avgDailyLabel" },
  { key: "minDaily",        labelKey: "stat.minDailyLabel" },
  { key: "maxDaily",        labelKey: "stat.maxDailyLabel" },
  { key: "library",         labelKey: "stat.libraryProgress" }
];

var DEFAULT_DASH_METRIC_CONFIG = {
  streak: "show", aboveAvg: "show", studyTime: "show",
  avgDaily: "show", minDaily: "show", maxDaily: "show",
  library: "show"
};

/* ============================
   APP STATE
   ============================ */

var store = LocalStorageAdapter;

var state = {
  currentClass: null,
  currentLesson: null,
  vocabularyRequests: [],
  editingClassId: null,
  editingLessonId: null,
  // True while a suggest-tags request is in flight (any class — only one modal is ever open
  // at a time) — guards against stacking a second concurrent request. The separate
  // requestedClassId closure variable in btn-suggest-tags's click handler (not global state)
  // is what catches a stale response landing in a since-switched-to class's tags input.
  suggestTagsPending: false,
  editingCardId: null,
  tfAnswer: null,
  deleteCallback: null,

  // Study Setup
  setupRequestId: 0,
  setupDataPromise: null,
  studyPresets: [],
  maxReviewsPerDay: null,
  // Whether to show the type-before-flip input this session — set by startStudy() from
  // the chosen mode ("flashcard-write" vs plain "flashcard"), not a persisted preference.
  typeToCompare: false,
  // True while a forced-retype drill (Learning/Hard in Flashcard & Write mode) is pending —
  // reset defensively on every renderFlashcard() call, not just on success/exit, so it can
  // never leak between cards or sessions.
  fcForcedRetype: false,
  fcRetypeAdvanceDelay: 0,
  dashMetricConfig: Object.assign({}, DEFAULT_DASH_METRIC_CONFIG),
  _dashHeroData: null,

  // Study
  studyCards: [],
  studyIndex: 0,
  studyMode: "flashcard",
  studyFlipped: false,
  studyHasFlippedCard: false,
  studyCardGraded: false,
  fcHintSteps: 0,
  studyKnownMap: {},
  studyFrontText: "",
  studyBackText: "",
  translationRequestId: 0,
  translationPending: false,

  // Quiz
  quizCards: [],
  quizIndex: 0,
  quizScore: 0,
  quizResults: [],
  quizOptions: [],
  quizAnswered: false,

  // Setup snapshot (for retry)
  setupSnapshot: null,

  // Study scope (single lesson or multiple selected lessons)
  studyScope: null,

  // Multi-lesson selection mode
  selectMode: false,
  selectedLessonIds: [],

  // Card selection mode
  cardSelectMode: false,
  selectedCardIds: [],

  // Home multi-class selection mode
  homeSelectMode: false,
  selectedClassIds: [],
  homeClasses: [],

  // Cache for server-mode lookups
  currentClassLessons: [],

  // User preferences (loaded from server after login)
  darkMode: false,
  style: "classic",
  highContrast: false,
  haptics: true,
  sounds: true,
  studyNowMode: "flashcard",
  studyNowFirst: "review",
  studyNowFilter: { skip: [], style: null },
  dailyGoal: 20,
  loadBalance: true,
  easyDays: [0, 0, 0, 0, 0, 0, 0],
  targetRecall: 90,
  adaptMemory: true,
  reminders: { on: false, time: "20:00", streak: true },
  fontScale: 1,
  ttsRate: 0.9,
  language: (function() {
    try { return localStorage.getItem("fc-language") || "en"; } catch (_) { return "en"; }
  }()),

  // Lesson sort preference (persisted in localStorage)
  currentLessonSort: (function() {
    try { return localStorage.getItem("fc-lesson-sort") || "book_order"; } catch (_) { return "book_order"; }
  }()),

  // Class sort preference (persisted in localStorage)
  currentClassSort: (function() {
    try { return localStorage.getItem("fc-class-sort") || "level"; } catch (_) { return "level"; }
  }()),
  currentClassSortDir: (function() {
    try { return localStorage.getItem("fc-class-sort-dir") || "asc"; } catch (_) { return "asc"; }
  }()),
  currentLessonSortDir: (function() {
    // Book order reads first-to-last; the older default sorts kept newest-first.
    try {
      return localStorage.getItem("fc-lesson-sort-dir") || (localStorage.getItem("fc-lesson-sort") ? "desc" : "asc");
    } catch (_) { return "asc"; }
  }()),

  // Home view toggle: "grid" or "list" (persisted)
  classView: (function() {
    try { return localStorage.getItem("fc-class-view") || "list"; } catch (_) { return "list"; }
  })(),
  homeView: (function() {
    try { return localStorage.getItem("fc-home-view") || "grid"; } catch (_) { return "grid"; }
  }()),
  // Home slicer filter: "all" or a level string like "1", "2" (persisted)
  homeFilter: (function() {
    try { return localStorage.getItem("fc-home-filter") || "all"; } catch (_) { return "all"; }
  }()),
  // Home tag filter: "all" or a tag string (persisted)
  homeTagFilter: (function() {
    try { return localStorage.getItem("fc-home-tag-filter") || "all"; } catch (_) { return "all"; }
  }()),
  // Whether the tag filter pill row is expanded (persisted; collapsed by default so the
  // pill row — which can grow to many tags — doesn't eat vertical space until asked for)
  homeTagBarExpanded: (function() {
    try { return localStorage.getItem("fc-home-tag-expanded") === "1"; } catch (_) { return false; }
  }()),
  // Show archived classes instead of active ones (persisted)
  showArchived: (function() {
    try { return localStorage.getItem("fc-show-archived") === "1"; } catch (_) { return false; }
  }()),
  _classAccuracyMap: {},

  // Lesson format filter: "all" or a format string (resets per class)
  lessonFilter: "all",
  _lessonAccuracyMap: {},

  // Dashboard period in days (persisted)
  dashPeriod: (function() {
    try { return parseInt(localStorage.getItem("fc-dash-period"), 10) || 60; } catch (_) { return 60; }
  }()),

  // Avg/Min/Max Study Time window in days; null = all-time (persisted)
  studyTimeWindowDays: (function() {
    try {
      var v = parseInt(localStorage.getItem("fc-studytime-window"), 10);
      return isNaN(v) ? null : v;
    } catch (_) { return null; }
  }())
};

/* ============================
   SCREEN NAVIGATION
   ============================ */

// Back returns to where the list was. Every screen used to open at the top, so leaving
// lesson 240 of a 300-lesson class meant scrolling 30,000px to find the next one.
var scrollMemory = {};
function screenScrollKey(id) {
  if (id === "class") return state.currentClass ? "class:" + state.currentClass.id : null;
  if (id === "lesson") return state.currentLesson ? "lesson:" + state.currentLesson.id : null;
  return id === "home" ? "home" : null;
}
// The list renders after its data arrives, so keep trying until the page is tall enough,
// for up to 3 s, and stop as soon as the learner scrolls themselves.
function restoreScrollOnBack(id) {
  var y = scrollMemory[screenScrollKey(id)] || 0;
  if (!y) return;
  var until = Date.now() + 3000, stopped = false;
  function stop() { stopped = true; }
  window.addEventListener("touchstart", stop, { once: true, passive: true });
  window.addEventListener("wheel", stop, { once: true, passive: true });
  (function attempt() {
    if (stopped || getActiveScreen() !== id) return;
    window.scrollTo(0, y);
    if (window.scrollY < y - 2 && Date.now() < until) requestAnimationFrame(attempt);
  })();
}

function showScreen(id) {
  var leaving = screenScrollKey(getActiveScreen());
  if (leaving) scrollMemory[leaving] = window.scrollY;
  if (id !== "upstream") flushUpstreamPending();
  if (id !== "flashcard" && document.getElementById("screen-flashcard").classList.contains("active")) {
    clearFlashcardTranslation();
  }
  hideVocabularySelectionAction(true);
  document.querySelectorAll(".screen").forEach(function(s) { s.classList.remove("active"); });
  var el = document.getElementById("screen-" + id);
  if (el) { el.classList.add("active"); window.scrollTo(0, 0); }
  syncQuizVoice();
  syncSidebar(id);
  syncBackTrap();
}

// Which screens show the sidebar: "home" docks it from 768px as before, "page" from 1024px,
// where there is room beside a list. Study screens never: they are full-attention.
var NAV_SCREENS = { home: "home", "class": "page", lesson: "page", dashboard: "page",
  vocabulary: "page", achievements: "page", upstream: "page", cram: "page", plan: "page", books: "page", admin: "page" };
var NAV_CURRENT = { home: "sidebar-home-link", dashboard: "sidebar-dashboard-link",
  achievements: "sidebar-achievements-link", upstream: "sidebar-upstream-link",
  vocabulary: "sidebar-vocabulary-link", books: "sidebar-books-link", plan: "sidebar-plan-link", admin: "sidebar-admin-link" };

function syncSidebar(id) {
  var nav = NAV_SCREENS[id];
  if (nav) document.body.setAttribute("data-nav", nav); else document.body.removeAttribute("data-nav");
  document.querySelectorAll("#sidebar .sidebar-nav-item").forEach(function(li) {
    var on = li.id === NAV_CURRENT[id];
    li.classList.toggle("sidebar-nav-active", on);
    if (on) li.setAttribute("aria-current", "page"); else li.removeAttribute("aria-current");
  });
  var classId = (id === "class" || id === "lesson") && state.currentClass ? String(state.currentClass.id) : null;
  document.querySelectorAll("#sidebar-class-list .sidebar-class-item").forEach(function(li) {
    var on = li.dataset.classId === classId;
    li.classList.toggle("sidebar-nav-active", on);
    if (on) li.setAttribute("aria-current", "page"); else li.removeAttribute("aria-current");
  });
  // A reload restored straight into a class never ran renderHome, which fills the list.
  if (nav === "page" && !state.sidebarClassesLoaded) {
    state.sidebarClassesLoaded = true;
    store.getClasses().then(function(classes) {
      renderSidebarClasses(classes.filter(function(c) { return !c.archived; }));
      syncSidebar(getActiveScreen());
    }).catch(function() { state.sidebarClassesLoaded = false; });
  }
}

function saveScreenState(screen, classId, lessonId) {
  if (!IS_SERVER) return;
  try {
    localStorage.setItem("fc-last-screen", JSON.stringify({
      screen: screen,
      classId: classId || null,
      lessonId: lessonId || null
    }));
  } catch (_) {}
}

function restoreLastScreen() {
  var saved = null;
  try { saved = JSON.parse(localStorage.getItem("fc-last-screen") || "null"); } catch (_) {}

  if (!saved || !IS_SERVER) { renderHome(); showScreen("home"); return; }

  if (saved.screen === "class" && saved.classId) {
    store.getClass(saved.classId).then(function(cls) {
      state.currentClass = cls;
      document.getElementById("class-detail-name").innerHTML = classIconHtml(cls.icon) + " " + escHtml(cls.name);
      setSelectMode(false);
      renderLessons();
      showScreen("class");
    }).catch(function() { renderHome(); showScreen("home"); });
    return;
  }

  if (saved.screen === "lesson" && saved.classId && saved.lessonId) {
    store.getClass(saved.classId).then(function(cls) {
      state.currentClass = cls;
      return store.getLessons(saved.classId).then(function(lessons) {
        state.currentClassLessons = lessons;
        var lesson = lessons.find(function(l) { return l.id === saved.lessonId; });
        if (!lesson) { renderHome(); showScreen("home"); return; }
        state.currentLesson = lesson;
        document.getElementById("lesson-detail-title").textContent = lesson.title;
        setCardSelectMode(false);
        renderCards();
        showScreen("lesson");
      });
    }).catch(function() { renderHome(); showScreen("home"); });
    return;
  }

  renderHome();
  showScreen("home");
}

/* ============================
   MODAL HELPERS
   ============================ */

var toastTimer = null;

// An error stays until dismissed and is announced at once: a failed import used to vanish
// after four seconds, possibly before it was read. An action ("Open") keeps it for eight.
function showToast(message, kind, action) {
  var el = document.getElementById("toast");
  var error = kind === "error";
  el.textContent = "";
  var text = document.createElement("span");
  text.className = "toast-text";
  text.textContent = message;
  el.appendChild(text);
  function hide() { el.classList.add("hidden"); }
  if (action) {
    var go = document.createElement("button");
    go.type = "button";
    go.className = "toast-btn";
    go.textContent = action.label;
    go.addEventListener("click", function() { hide(); action.run(); });
    el.appendChild(go);
  }
  if (error) {
    var close = document.createElement("button");
    close.type = "button";
    close.className = "toast-btn toast-close";
    close.setAttribute("aria-label", t("common.close"));
    close.textContent = "×";
    close.addEventListener("click", hide);
    el.appendChild(close);
  }
  el.setAttribute("role", error ? "alert" : "status");
  el.setAttribute("aria-live", error ? "assertive" : "polite");
  el.classList.toggle("error", error);
  el.classList.remove("hidden");
  clearTimeout(toastTimer);
  if (!error) toastTimer = setTimeout(hide, action ? 8000 : 4000);
}

// Server errors are English; the ones a user can cause carry a stable code we translate.
// The server's own message is English; in Vietnamese it made toasts like "Không lưu được:
// Not found", so there the translated fallback (with the status) stands in for it.
function serverError(body, fallback) {
  var key = body && body.code ? "error." + body.code : null;
  if (key && TRANSLATIONS.en[key] !== undefined) return t(key);
  return (state.language !== "vi" && body && body.error) || fallback;
}

// A validation message under its field, focused so the user lands on what to fix.
function showFieldError(field, message) {
  var err = document.getElementById(field.id + "-error") || document.createElement("p");
  err.id = field.id + "-error";
  err.className = "field-error";
  err.textContent = message;
  if (!err.isConnected) field.after(err);
  field.setAttribute("aria-invalid", "true");
  field.setAttribute("aria-describedby", err.id);
  var target = field.matches("input, textarea, select, button") ? field : field.querySelector("input, textarea, button");
  if (target) target.focus();
}

function clearFieldError(field) {
  var err = document.getElementById(field.id + "-error");
  if (err) err.remove();
  field.removeAttribute("aria-invalid");
  field.removeAttribute("aria-describedby");
}

function clearFieldErrors(root) {
  root.querySelectorAll(".field-error").forEach(function(el) { el.remove(); });
  root.querySelectorAll("[aria-invalid]").forEach(function(el) {
    el.removeAttribute("aria-invalid");
    el.removeAttribute("aria-describedby");
  });
}

// Disables a save button while its request is in flight, so a double tap or Ctrl/Cmd+Enter
// can't create the same record twice, and reports a failed save instead of doing nothing.
function withBusy(btn, run) {
  if (btn.disabled) return;
  btn.disabled = true;
  btn.textContent = t("common.saving");
  Promise.resolve().then(run).catch(function(err) {
    showToast(t("toast.saveFailed", { message: err.message }), "error");
  }).then(function() {
    btn.disabled = false;
    btn.textContent = t(btn.getAttribute("data-i18n"));
  });
}

// Dialogs open in #modal-overlay, oldest first: the confirm dialog can open on top of a form.
var modalStack = [];

function restoreFocus(el) {
  if (el && el.isConnected && el.getClientRects().length) el.focus({ preventScroll: true });
}

// Everything but the top layer is inert, so Tab, taps and screen readers stay inside it.
// The order matches fcCloseTopModal's precedence.
function syncInert() {
  var top = ["modal-search", "modal-keymap", "modal-overlay", "modal-share", "modal-prompt-guide"]
    .map(function(id) { return document.getElementById(id); })
    .filter(function(el) { return !el.classList.contains("hidden"); })[0];
  Array.prototype.forEach.call(document.body.children, function(el) {
    if (el.id !== "toast" && el.tagName !== "SCRIPT") el.inert = !!top && el !== top;
  });
  var topId = modalStack.length ? "modal-" + modalStack[modalStack.length - 1].id : null;
  document.querySelectorAll("#modal-overlay > .modal").forEach(function(m) { m.inert = m.id !== topId; });
  syncBackTrap();
}

// Dialogs whose input would be lost by closing them. Manage Presets and Preferences aren't
// here: they keep each change as it is made.
var DIRTY_GUARDED = ["class", "lesson", "card-termdef", "card-mcq", "card-tf", "card-imagedef", "card-cloze",
  "bulk", "bulk-import", "vocabulary-add", "dash-metrics"];

// A cheap "did the user change anything": field values, selected pickers, previews, and
// value labels ([data-dirty-text], e.g. Preferences text size and speed).
function modalFormState(modal) {
  var body = modal.querySelector(".modal-body");
  return Array.from(body.querySelectorAll("input, textarea, select, .active, .selected, img, [data-dirty-text]"))
    .filter(function(el) { return !el.closest("[data-no-dirty]"); })
    .map(function(el) {
      if (el.type === "checkbox") return el.checked;
      if (el.tagName === "IMG") return el.getAttribute("src") + el.className;
      if ("value" in el && el.tagName !== "BUTTON") return el.value;
      return el.textContent + (el.dataset.value || el.dataset.color || el.dataset.icon || "");
    }).join("\u0000");
}

function openModal(id) {
  var modal = document.getElementById("modal-" + id);
  if (!modalStack.some(function(e) { return e.id === id; })) {
    // Callers fill the fields before opening, so this is the untouched state.
    modalStack.push({ id: id, opener: document.activeElement,
      snapshot: DIRTY_GUARDED.indexOf(id) !== -1 ? modalFormState(modal) : null });
  }
  clearFieldErrors(modal);
  document.getElementById("modal-overlay").classList.remove("hidden");
  modal.classList.remove("hidden");
  syncInert();
  // Callers that want a field focused do it right after; focusing the dialog itself doesn't
  // pop the phone keyboard.
  (id === "delete" ? modal.querySelector('[data-modal="delete"]') : modal).focus();
}

function closeModal(id) {
  var modal = document.getElementById("modal-" + id);
  if (!modal) return;
  if (id === "tutorial" && !modal.classList.contains("hidden")) markTutorialSeen();
  if (id === "week-recap" && !modal.classList.contains("hidden") && state.weekRecapWeek) {
    store.markWeekRecapSeen(state.weekRecapWeek).catch(function() {});
  }
  if (id === "preferences") savePrefsNow();
  // Blur first so a pending edit that commits on focusout (preset rename) still lands.
  if (modal.contains(document.activeElement)) document.activeElement.blur();
  modal.classList.add("hidden");
  var idx = modalStack.findIndex(function(e) { return e.id === id; });
  var entry = idx === -1 ? null : modalStack.splice(idx, 1)[0];
  if (!modalStack.length) document.getElementById("modal-overlay").classList.add("hidden");
  syncInert();
  if (entry) restoreFocus(entry.opener);
}

// Esc, browser Back and backdrop taps close only the top dialog, asking first if it holds
// unsaved changes (Cancel and × are explicit and never ask). A stray backdrop tap must not
// dismiss the tutorial (Skip, × and Esc still do).
function requestCloseTopModal(fromBackdrop) {
  var top = modalStack[modalStack.length - 1];
  if (!top) return;
  if (fromBackdrop && top.id === "tutorial") return;
  // On a phone, Back from a Preferences page returns to its list, like the phone's Settings.
  if (!fromBackdrop && top.id === "preferences" && prefsPageOnPhone()) { showPrefsPage(null); return; }
  if (top.snapshot !== null && top.snapshot !== modalFormState(document.getElementById("modal-" + top.id))) {
    confirmAction(t("confirm.discardChanges"), function() { closeModal(top.id); }, "discard");
    return;
  }
  closeModal(top.id);
}

// Standalone overlays (share, prompt guide, keymap, search) get the same focus handling.
function showLayer(el) {
  if (el.classList.contains("hidden")) el._opener = document.activeElement;
  el.classList.remove("hidden");
  syncInert();
  el.querySelector(".modal").focus();
}

function hideLayer(el) {
  if (el.classList.contains("hidden")) return;
  el.classList.add("hidden");
  syncInert();
  restoreFocus(el._opener);
}

document.getElementById("modal-overlay").addEventListener("click", function(e) {
  if (e.target === this) requestCloseTopModal(true);
});

// Typing in a field clears its validation message.
document.getElementById("modal-overlay").addEventListener("input", function(e) {
  var field = e.target.closest("[aria-invalid]");
  if (field) clearFieldError(field);
});

// Enter in a single-line field submits the dialog like a native form. Textareas keep Enter for
// new lines, and an IME Enter that commits a composed word (Vietnamese Telex) must not submit.
document.getElementById("modal-overlay").addEventListener("keydown", function(e) {
  if (e.key !== "Enter" || e.isComposing || e.keyCode === 229 || e.defaultPrevented || e.shiftKey || e.ctrlKey || e.metaKey) return;
  var field = e.target;
  if (field.tagName !== "INPUT" || field.readOnly || !/^(text|number|email|search)$/.test(field.type)) return;
  var btn = field.id === "pref-token-name" ? document.getElementById("pref-token-create")
    : field.closest(".modal").querySelector(".modal-footer .btn-primary:not([data-modal])");
  if (!btn || btn.disabled) return;
  e.preventDefault();
  btn.click();
});

// Close buttons
document.querySelectorAll(".modal-close, [data-modal]").forEach(function(btn) {
  btn.addEventListener("click", function() {
    var id = this.getAttribute("data-modal");
    if (id) closeModal(id);
  });
});

/* ============================
   CONSTANTS
   ============================ */

var CLASS_COLORS = [
  "#2563eb","#7c3aed","#db2777","#dc2626",
  "#d97706","#16a34a","#0891b2","#64748b"
];


/* ============================
   HOME SCREEN — Class List
   ============================ */

// Pinned classes come first in the order they were pinned and ignore the chosen sort; the
// point of pinning is that a class stays put while the rest are reordered.
function sortClasses(classes, key, dir) {
  var pinned = classes.filter(function(c) { return c.pinned_at; })
    .sort(function(a, b) { return a.pinned_at - b.pinned_at; });
  return pinned.concat(sortUnpinnedClasses(classes.filter(function(c) { return !c.pinned_at; }), key, dir));
}

function sortUnpinnedClasses(classes, key, dir) {
  var d = dir === "desc" ? -1 : 1;
  var copy = classes.slice();
  copy.sort(function(a, b) {
    var r;
    if (key === "level") {
      var aNull = a.level == null, bNull = b.level == null;
      if (aNull && bNull) return d * ((a.created_at || 0) - (b.created_at || 0));
      if (aNull) return 1;
      if (bNull) return -1;
      if (a.level !== b.level) return d * (a.level - b.level);
      return d * ((a.created_at || 0) - (b.created_at || 0));
    } else if (key === "name") {
      r = a.name.localeCompare(b.name);
    } else if (key === "due_count") {
      r = (a.due_count || 0) - (b.due_count || 0);
    } else if (key === "date_added") {
      r = (a.created_at || 0) - (b.created_at || 0);
    } else if (key === "last_activity") {
      r = (a.last_activity_at || 0) - (b.last_activity_at || 0);
    } else if (key === "study_order") {
      r = (a.sort_order || 0) - (b.sort_order || 0) || (a.created_at || 0) - (b.created_at || 0);
    } else {
      return 0;
    }
    return d * r;
  });
  return copy;
}

// The stats card keeps its place while Home loads, so the class list under it does not jump:
// a refresh leaves the last card up until the new one replaces it, and a first load shows a
// placeholder as tall as the card was last time at this width.
function homeHeroHeightKey() { return "fc-home-hero-h-" + (window.innerWidth < 768 ? "phone" : "wide"); }

function homeHeroSkeleton() {
  var h = 0;
  try { h = parseInt(localStorage.getItem(homeHeroHeightKey()), 10) || 0; } catch (_) {}
  var bars = '<i class="sk sk-h"></i><i class="sk sk-big"></i><i class="sk"></i><i class="sk sk-short"></i>';
  // Home's card is one centred column (homeRitualCard), so the placeholder is too.
  return '<div class="dash-hero-card ritual is-skeleton" role="status" aria-label="' + escHtml(t("common.loading")) + '"' +
    (h > 0 && h < 3000 ? ' style="height:' + h + 'px;overflow:hidden"' : '') + '>' +
    '<div class="ritual-in">' + bars + '</div></div>';
}

function renderHomeCharts() {
  if (!IS_SERVER) return;
  var section = document.getElementById("home-charts-section");
  var holder = document.getElementById("home-summary-grid");
  if (!holder.querySelector(".dash-hero-card")) {
    holder.innerHTML = homeHeroSkeleton();
    section.classList.remove("hidden");
  }
  // Isolated .catch so a new-card-estimate failure can't blank out the rest of the board.
  var newCardEstimatePromise = store.getNewCardEstimate().catch(function() { return null; });
  // Without it Study now shows every card and no "Which cards" choice, as before labels.
  var labelsPromise = store.getLabelCounts ? store.getLabelCounts(state.studyNowFilter).catch(function() { return null; }) : Promise.resolve(null);
  Promise.all([store.getDashboard(state.studyTimeWindowDays), newCardEstimatePromise, labelsPromise]).then(function(results) {
    var dash = results[0], newCardEstimate = results[1];
    state.cardLabels = results[2];
    var grid = document.getElementById("home-summary-grid");
    state.studyNowDue = dueTotal(dash.dueForReview);
    state.studyNowDueLessons = dash.dueForReview || [];
    grid.innerHTML = homeRitualCard(dash.streak, dash.studyTime, dash.summary, newCardEstimate, dash.today);
    section.classList.remove("hidden");
    var hero = grid.querySelector(".dash-hero-card");
    try { if (hero) localStorage.setItem(homeHeroHeightKey(), String(Math.round(hero.getBoundingClientRect().height))); } catch (_) {}
    playHomeEntrance(grid);
    maybeShowWeekRecap();
  }).catch(function() {
    // A card from the last load is still true enough to keep; a placeholder is not.
    if (holder.querySelector(".is-skeleton")) { holder.innerHTML = ""; section.classList.add("hidden"); }
  });
}

function dueTotal(lessons) {
  return (lessons || []).reduce(function(sum, l) { return sum + (l.dueCount || 0); }, 0);
}

function renderHome() {
  setHomeSelectMode(false);
  renderHomeCharts();
  renderHomeCrams();
  _updateHomeViewToggle();
  store.getClasses().then(function(classes) {
    state.homeClasses = classes;
    state._classProgressMap = null;
    renderSidebarClasses(classes.filter(function(c) { return !c.archived; }));
    renderUpstreamIndicators(classes);
    classes = sortClasses(classes, state.currentClassSort, state.currentClassSortDir);
    document.getElementById("class-sort-select").value = state.currentClassSort;
    document.getElementById("class-sort-dir").innerHTML = state.currentClassSortDir === "desc" ? ICON_CHEVRON_DOWN : ICON_CHEVRON_UP;

    // Build slicer pills from unique levels/tags among classes in the current archived/active view
    _renderHomeSlicer(classes.filter(function(c) { return !!c.archived === state.showArchived; }));
    _renderHomeTagSlicer(classes.filter(function(c) { return !!c.archived === state.showArchived; }));

    // Apply filter
    var filtered = _applyHomeFilter(classes);

    _renderClassItems(filtered);
    document.getElementById("home-load-failed").classList.add("hidden");
    state.homeLoadFailed = false;

    // Load accuracy async (server only)
    if (IS_SERVER && store.getClassAccuracy) {
      store.getClassAccuracy().then(function(accMap) {
        state._classAccuracyMap = accMap;
        _applyClassAccuracy(accMap);
      }).catch(function() {});
    }
  }).catch(function() {
    // A list from earlier in this visit is still worth showing; an empty page with no
    // word about why is not. Offline launches used to land on exactly that.
    state.homeLoadFailed = true;
    if (document.querySelector("#class-list > *")) return;
    document.getElementById("empty-home").classList.add("hidden");
    var box = document.getElementById("home-load-failed");
    document.getElementById("home-load-failed-text").textContent =
      t(navigator.onLine === false ? "home.loadFailedOffline" : "home.loadFailed");
    box.classList.remove("hidden");
  });
}

document.getElementById("btn-home-retry").addEventListener("click", function() { renderHome(); });
window.addEventListener("online", function() {
  if (state.homeLoadFailed && getActiveScreen() === "home") renderHome();
});

// An installed app is reopened, not relaunched: iOS brings back the page as it was, so Home
// kept yesterday's due count and streak past the 07:00 (UTC midnight) rollover. Reload it
// when the UTC day changed or the app was away long enough for cards to fall due.
var HOME_STALE_MS = 10 * 60 * 1000;
var homeHiddenAt = null;
function homeStaleOnReturn(hiddenAt, now) {
  if (hiddenAt === null) return false;
  return now - hiddenAt >= HOME_STALE_MS ||
    new Date(hiddenAt).toISOString().slice(0, 10) !== new Date(now).toISOString().slice(0, 10);
}
document.addEventListener("visibilitychange", function() {
  if (document.visibilityState === "hidden") { homeHiddenAt = Date.now(); return; }
  var stale = homeStaleOnReturn(homeHiddenAt, Date.now());
  homeHiddenAt = null;
  if (stale && getActiveScreen() === "home" && !document.querySelector("#modal-overlay:not(.hidden)")) renderHome();
});

function _updateHomeViewToggle() {
  document.querySelectorAll("#home-view-toggle .view-toggle-btn").forEach(function(btn) {
    btn.classList.toggle("active", btn.dataset.view === state.homeView);
    // The map comes from the server's KnowledgeApp positions; the offline store has none.
    if (btn.dataset.view === "map") btn.classList.toggle("hidden", !IS_SERVER);
  });
}

function _renderHomeSlicer(classes) {
  var bar = document.getElementById("home-slicer-bar");
  if (!bar) return;
  var levels = [];
  classes.forEach(function(c) {
    if (c.level != null && c.level !== "" && levels.indexOf(String(c.level)) === -1) {
      levels.push(String(c.level));
    }
  });
  levels.sort(function(a, b) { return parseInt(a, 10) - parseInt(b, 10); });

  bar.innerHTML = "";
  if (levels.length === 0) {
    bar.classList.add("hidden");
    if (state.homeFilter !== "all") {
      state.homeFilter = "all";
      try { localStorage.setItem("fc-home-filter", "all"); } catch (_) {}
    }
    return;
  }

  // Validate before building pills so active class is applied correctly
  if (state.homeFilter !== "all" && levels.indexOf(state.homeFilter) === -1) {
    state.homeFilter = "all";
    try { localStorage.setItem("fc-home-filter", "all"); } catch (_) {}
  }

  bar.classList.remove("hidden");

  var allBtn = document.createElement("button");
  allBtn.className = "pill" + (state.homeFilter === "all" ? " active" : "");
  allBtn.dataset.filter = "all";
  allBtn.textContent = "All";
  bar.appendChild(allBtn);

  levels.forEach(function(lv) {
    var btn = document.createElement("button");
    btn.className = "pill" + (state.homeFilter === lv ? " active" : "");
    btn.dataset.filter = lv;
    btn.textContent = "L" + lv;
    bar.appendChild(btn);
  });
}

function _renderHomeTagSlicer(classes) {
  var toggleBtn = document.getElementById("btn-tag-filter-toggle");
  var bar = document.getElementById("home-tag-slicer-bar");
  if (!toggleBtn || !bar) return;
  var tags = [];
  classes.forEach(function(c) {
    (c.tags || []).forEach(function(tg) { if (tags.indexOf(tg) === -1) tags.push(tg); });
  });

  bar.innerHTML = "";
  if (tags.length === 0) {
    toggleBtn.classList.add("hidden");
    bar.classList.add("hidden");
    if (state.homeTagFilter !== "all") {
      state.homeTagFilter = "all";
      try { localStorage.setItem("fc-home-tag-filter", "all"); } catch (_) {}
    }
    _syncTagFilterToggleUI();
    return;
  }

  if (state.homeTagFilter !== "all" && tags.indexOf(state.homeTagFilter) === -1) {
    state.homeTagFilter = "all";
    try { localStorage.setItem("fc-home-tag-filter", "all"); } catch (_) {}
  }

  toggleBtn.classList.remove("hidden");
  bar.classList.remove("hidden");

  var allBtn = document.createElement("button");
  allBtn.className = "pill" + (state.homeTagFilter === "all" ? " active" : "");
  allBtn.dataset.filter = "all";
  allBtn.textContent = t("setup.all");
  bar.appendChild(allBtn);

  tags.forEach(function(tg) {
    var btn = document.createElement("button");
    btn.className = "pill" + (state.homeTagFilter === tg ? " active" : "");
    btn.dataset.filter = tg;
    btn.textContent = tg;
    bar.appendChild(btn);
  });

  _syncTagFilterToggleUI();
}

// Keeps the collapse state, the toggle button's "filter active" tint, and the compact
// active-tag label (shown only while collapsed, so the current filter is never invisible)
// all in sync with state.homeTagFilter / state.homeTagBarExpanded.
function _syncTagFilterToggleUI() {
  var bar = document.getElementById("home-tag-slicer-bar");
  var toggleBtn = document.getElementById("btn-tag-filter-toggle");
  var label = document.getElementById("tag-filter-active-label");
  if (!bar || !toggleBtn || !label) return;
  bar.classList.toggle("collapsed", !state.homeTagBarExpanded);
  toggleBtn.classList.toggle("filter-active", state.homeTagFilter !== "all");
  if (state.homeTagFilter !== "all" && !state.homeTagBarExpanded) {
    label.textContent = state.homeTagFilter;
    label.classList.remove("hidden");
  } else {
    label.classList.add("hidden");
  }
}

function _applyHomeFilter(classes) {
  var base = classes.filter(function(c) { return !!c.archived === state.showArchived; });
  if (state.homeFilter !== "all") {
    base = base.filter(function(c) { return String(c.level) === state.homeFilter; });
  }
  if (state.homeTagFilter !== "all") {
    base = base.filter(function(c) { return c.tags && c.tags.indexOf(state.homeTagFilter) !== -1; });
  }
  return base;
}

function _renderClassItems(classes) {
  var container = document.getElementById("class-list");
  var empty = document.getElementById("empty-home");
  container.innerHTML = "";

  // Filters can hide every class; "No classes yet" then told someone with twenty classes that
  // they had none. Create class is offered only when there truly are none.
  var inView = (state.homeClasses || []).filter(function(c) { return !!c.archived === state.showArchived; }).length;
  document.getElementById("btn-empty-new-class").classList.toggle("hidden", state.showArchived || inView > 0);
  if (classes.length === 0) {
    empty.querySelector("p").textContent = state.showArchived
      ? t("home.emptyArchived")
      : inView > 0 ? t("home.emptyFiltered") : t("home.emptyDefault");
    empty.classList.remove("hidden");
    container.classList.add("hidden");
    return;
  }
  empty.classList.add("hidden");
  container.classList.remove("hidden");

  if (state.homeView === "map" && IS_SERVER && store.getMap) {
    container.className = "kmap-home";
    renderHomeMap(classes, container);
    return;
  }
  if (state.homeView === "list") {
    container.className = "class-list-view";
    classes.forEach(function(cls) { _renderClassListRow(cls, container); });
  } else {
    container.className = "class-grid";
    classes.forEach(function(cls) { _renderClassGridCard(cls, container); });
  }
  loadClassProgress(classes);
  if (state.homeSelectMode) {
    // Selection follows what's on screen: drop classes the new filter hides.
    var shown = classes.map(function(c) { return c.id; });
    state.selectedClassIds = state.selectedClassIds.filter(function(id) { return shown.indexOf(id) !== -1; });
    _syncClassSelectionUI();
  }
}

// The server sends lesson_count with the classes; the offline store does not, and counts.
function setClassLessonCount(cls) {
  function show(n) {
    var meta = document.getElementById("cls-meta-" + cls.id);
    if (meta) meta.textContent = formatClassMeta(cls, n);
  }
  if (typeof cls.lesson_count === "number") show(cls.lesson_count);
  else store.getLessons(cls.id).then(function(lessons) { show(lessons.length); });
}

// Every class's progress bar in one request; one per class queued 2N requests behind Home's
// first paint. A re-sort or filter reuses what renderHome loaded instead of asking again.
function loadClassProgress(classes) {
  var cache = state._classProgressMap || {};
  var missing = [];
  classes.forEach(function(c) {
    if (cache[c.id]) setClassProgress(c.id, cache[c.id]);
    else missing.push(c.id);
  });
  if (!missing.length) return;
  store.getClassesProgress(missing).then(function(map) {
    state._classProgressMap = Object.assign(state._classProgressMap || {}, map);
    missing.forEach(function(id) { if (map[id]) setClassProgress(id, map[id]); });
  }).catch(function() {});
}

// Re-sorts, re-filters or switches view using the classes already loaded, so the page doesn't
// refetch and jump, and select mode survives.
function _renderHomeClassList() {
  _renderClassItems(_applyHomeFilter(sortClasses(state.homeClasses, state.currentClassSort, state.currentClassSortDir)));
  if (state._classAccuracyMap) _applyClassAccuracy(state._classAccuracyMap);
}

// The knowledge map (GET /api/stats/map): one ring per class on Home, one per chapter on a class
// screen. Rings sit at the mean of their cards on KnowledgeApp's map, so close rings are close
// in meaning; the size is the card count and the coloured arc what the learner remembers.
var MAP_W = 1000, MAP_H = 680, MAP_LABEL = 26, MAP_NEAR = 3;

function mapTotal(n) { return n[0] + n[1] + n[2]; }
function mapShort(s, n) { return s.length > n ? s.slice(0, n - 1) + "…" : s; }

function mapPlace(list, w, h) {
  // Linear, as KnowledgeApp draws it, so distances keep their meaning. Until 2026-12-10 half
  // of each axis was rank, which spread a tight cluster and shrank the gaps between them.
  function spread(v) {
    var lo = Math.min.apply(null, v), hi = Math.max.apply(null, v);
    return function(x) { return (x - lo) / ((hi - lo) || 1); };
  }
  if (!list.length) return h;
  var fx = spread(list.map(function(o) { return o.x; })), fy = spread(list.map(function(o) { return o.y; }));
  var maxN = Math.max.apply(null, list.map(function(o) { return mapTotal(o.n); })) || 1;
  // A phone-wide map has smaller rings and edges, so its names keep their room.
  var big = 48 * Math.min(1, Math.max(0.6, w / MAP_W)), mx = Math.min(90, w * 0.09);
  list.forEach(function(o) {
    o.r = Math.max(12, big * Math.sqrt(mapTotal(o.n) / maxN));
    o.lw = Math.max(2 * o.r, 6.2 * Math.min(o.name.length, MAP_LABEL));
  });
  // Many classes with long names do not fit 680 px: the map grows until the boxes take at most
  // 40% of it, which leaves the pushing below room to finish (half was not enough once the
  // spread turned linear and kept clusters tight).
  var area = list.reduce(function(sum, o) { return sum + (o.lw + 10) * (2 * o.r + 26); }, 0);
  h = Math.max(h, Math.ceil(2.5 * area / w));
  list.forEach(function(o) {
    o.px = mx + fx(o.x) * (w - 2 * mx);
    o.py = 60 + fy(o.y) * (h - 120);
  });
  function clamp(o) {
    o.px = Math.max(o.lw / 2 + 4, Math.min(w - o.lw / 2 - 4, o.px));
    o.py = Math.max(o.r + 6, Math.min(h - o.r - 22, o.py));
  }
  // Each ring is a box with its label underneath; overlapping boxes are pushed apart on the
  // shorter axis, kept inside the map, until none overlap (or 400 rounds pass).
  list.forEach(clamp);
  for (var it = 0; it < 400; it++) {
    var moved = false;
    for (var i = 0; i < list.length; i++) for (var j = i + 1; j < list.length; j++) {
      var a = list[i], b = list[j], dx = b.px - a.px, dy = b.py - a.py;
      var ox = (a.lw + b.lw) / 2 + 10 - Math.abs(dx), oy = a.r + b.r + 26 - Math.abs(dy);
      if (ox <= 0 || oy <= 0) continue;
      moved = true;
      if (ox < oy) { var m = ox / 2 * (dx < 0 ? -1 : 1); a.px -= m; b.px += m; }
      else { var m2 = oy / 2 * (dy < 0 ? -1 : 1); a.py -= m2; b.py += m2; }
      clamp(a); clamp(b);
    }
    if (!moved) break;
  }
  return h;
}

function mapArc(cx, cy, r, a0, a1) {
  if (a1 - a0 >= Math.PI * 2 - 1e-6) a1 = a0 + Math.PI * 2 - 1e-4;
  function pt(a) { return (cx + r * Math.sin(a)).toFixed(1) + "," + (cy - r * Math.cos(a)).toFixed(1); }
  return "M" + pt(a0) + " A" + r.toFixed(1) + "," + r.toFixed(1) + " 0 " + (a1 - a0 > Math.PI ? 1 : 0) + " 1 " + pt(a1);
}

function mapNodeSvg(o, sel, kind) {
  var t0 = mapTotal(o.n), w = Math.max(4, o.r * 0.22), rr = o.r - w / 2, a = 0, arcs = "";
  [[2, "kmap-known"], [1, "kmap-weak"]].forEach(function(s) {
    if (!o.n[s[0]]) return;
    var b = a + o.n[s[0]] / t0 * Math.PI * 2;
    arcs += '<path class="' + s[1] + '" d="' + mapArc(o.px, o.py, rr, a, b) + '" stroke-width="' + w.toFixed(1) + '"/>';
    a = b;
  });
  var pct = Math.round(100 * o.n[2] / t0), mid = kind === "chapter" && o.num ? o.num : pct + "%";
  return '<g class="kmap-node' + (sel ? " is-sel" : "") + '" data-key="' + escHtml(String(o.key)) + '" tabindex="0" role="button" aria-label="' +
    escHtml(o.name + ", " + t("map.remembered", { pct: pct })) + '">' +
    '<circle class="kmap-base" cx="' + o.px.toFixed(1) + '" cy="' + o.py.toFixed(1) + '" r="' + rr.toFixed(1) + '" stroke-width="' + w.toFixed(1) + '"/>' + arcs +
    (o.r >= 20 ? '<text class="kmap-mid" x="' + o.px.toFixed(1) + '" y="' + (o.py + 4).toFixed(1) + '">' + escHtml(mid) + '</text>' : "") +
    '<text class="kmap-name" x="' + o.px.toFixed(1) + '" y="' + (o.py + o.r + 14).toFixed(1) + '">' + escHtml(mapShort(o.name, MAP_LABEL)) + '</text></g>';
}

function mapBar(n) {
  var t0 = mapTotal(n) || 1;
  return '<div class="kmap-bar"><i class="kmap-known" style="width:' + (100 * n[2] / t0).toFixed(1) + '%"></i><i class="kmap-weak" style="width:' + (100 * n[1] / t0).toFixed(1) + '%"></i></div>' +
    '<p class="kmap-line">' + escHtml(t("map.line", { known: n[2], weak: n[1], "new": n[0] })) + '</p>';
}

function mapNearest(o, list) {
  return list.filter(function(x) { return x !== o; })
    .map(function(x) { return [Math.hypot(x.x - o.x, x.y - o.y), x]; })
    .sort(function(a, b) { return a[0] - b[0]; }).slice(0, MAP_NEAR).map(function(p) { return p[1]; });
}

function mapSideHtml(o, list, kind) {
  if (!o) {
    var all = [0, 0, 0];
    list.forEach(function(x) { for (var i = 0; i < 3; i++) all[i] += x.n[i]; });
    return '<p class="kmap-kicker">' + escHtml(t(kind === "chapter" ? "map.chapters" : "map.classes", { n: list.length })) + '</p>' + mapBar(all) +
      '<p class="kmap-hint">' + escHtml(t(kind === "chapter" ? "map.pickChapter" : "map.pickClass")) + '</p>';
  }
  return (kind === "chapter" && o.num ? '<p class="kmap-kicker">' + escHtml(t("map.chapter", { n: o.num })) + '</p>' : "") +
    '<h3 class="kmap-title">' + escHtml(o.name) + '</h3>' + mapBar(o.n) +
    '<div class="kmap-actions"><button type="button" class="btn btn-primary" data-kmap-go>' + escHtml(t(kind === "chapter" ? "map.studyChapter" : "map.openClass")) + '</button></div>' +
    '<p class="kmap-hint">' + escHtml(t("map.near", { names: mapNearest(o, list).map(function(x) { return x.name; }).join(" · ") })) + '</p>';
}

function renderKnowledgeMap(el, list, kind, onGo) {
  var w = MAP_W, h = mapPlace(list, w, MAP_H), sel = null;
  function draw() {
    el.innerHTML = '<div class="kmap-wrap"><div class="kmap-box"><svg viewBox="0 0 ' + w + " " + h + '" role="group" aria-label="' + escHtml(t("map.label")) + '">' +
      list.map(function(o) { return mapNodeSvg(o, o === sel, kind); }).join("") + '</svg></div>' +
      '<div class="kmap-side" aria-live="polite">' + mapSideHtml(sel, list, kind) + '</div></div>';
    el.querySelectorAll(".kmap-node").forEach(function(g, i) {
      function pick() { sel = list[i]; draw(); var n = el.querySelectorAll(".kmap-node")[i]; if (n) n.focus(); }
      g.addEventListener("click", pick);
      g.addEventListener("keydown", function(e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } });
    });
    var go = el.querySelector("[data-kmap-go]");
    if (go) go.addEventListener("click", function() { onGo(sel); });
  }
  draw();
  // Laid out at the box's own pixel width, so a name is 12px on a phone too: a 1000-wide map
  // shrunk to a phone made it 4px, and the old fixed 760px scrolled half the map off screen.
  // shortcut: laid out once per render; a window resized later scales the SVG instead.
  var bw = Math.max(300, Math.min(MAP_W, Math.round(el.querySelector(".kmap-box").clientWidth || MAP_W)));
  if (bw !== w) { w = bw; h = mapPlace(list, w, Math.max(320, Math.round(MAP_H * w / MAP_W))); draw(); }
}

// Home's map view: every class KnowledgeApp placed. A class made by hand has no place.
function renderHomeMap(classes, container) {
  container.innerHTML = '<p class="kmap-empty">' + escHtml(t("common.loading")) + '</p>';
  store.getMap().then(function(r) {
    if (state.homeView !== "map") return;
    var byId = {};
    classes.forEach(function(c) { byId[c.id] = c; });
    var list = (r.groups || []).filter(function(g) { return byId[g.key]; })
      .map(function(g) { return { key: g.key, name: byId[g.key].name, x: g.x, y: g.y, n: g.n }; });
    if (!list.length) { container.innerHTML = '<p class="kmap-empty">' + escHtml(t("map.none")) + '</p>'; return; }
    renderKnowledgeMap(container, list, "class", function(o) { openClass(o.key); });
    var missing = classes.length - list.length;
    if (missing) container.insertAdjacentHTML("beforeend", '<p class="kmap-hint">' + escHtml(t("map.unplaced", { n: missing })) + '</p>');
  }).catch(function() {
    if (state.homeView === "map") container.innerHTML = '<p class="kmap-empty">' + escHtml(t("map.failed")) + '</p>';
  });
}

// "5. Machine Learning Basics" -> number 5 in the ring, the name under it.
function mapChapterItem(g, lessonById) {
  var m = /^(\d+)[.:]?\s+/.exec(g.key);
  return { key: g.key, name: m ? g.key.slice(m[0].length) : g.key, num: m ? m[1] : "", x: g.x, y: g.y, n: g.n,
    lessons: g.lessons.filter(function(id) { return lessonById[id]; }) };
}

// A class screen's List | Map: shown when the class has two or more chapters on the map.
function _renderClassMap(lessons) {
  var cls = state.currentClass, toggle = document.getElementById("class-view-toggle");
  var box = document.getElementById("class-map"), listEl = document.getElementById("lesson-list");
  function show(on) { box.classList.toggle("hidden", !on); listEl.classList.toggle("hidden", on); }
  toggle.classList.add("hidden");
  show(false);
  if (!IS_SERVER || !store.getMap || !cls) return;
  store.getMap(cls.id).then(function(r) {
    if (state.currentClass !== cls) return;
    var byId = {};
    lessons.forEach(function(l) { byId[l.id] = l; });
    var items = (r.groups || []).map(function(g) { return mapChapterItem(g, byId); }).filter(function(o) { return o.lessons.length; });
    if (items.length < 2) return;
    toggle.classList.remove("hidden");
    toggle.querySelectorAll("[data-class-view]").forEach(function(b) {
      var on = b.dataset.classView === state.classView;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    if (state.classView !== "map") return;
    show(true);
    renderKnowledgeMap(box, items, "chapter", function(o) {
      openSetup({ lessonIds: o.lessons, lessons: o.lessons.map(function(id) { return byId[id]; }), returnScreen: "class", title: o.name });
    });
  }).catch(function() {});
}

document.getElementById("class-view-toggle").addEventListener("click", function(e) {
  var b = e.target.closest("[data-class-view]");
  if (!b || b.dataset.classView === state.classView) return;
  state.classView = b.dataset.classView;
  try { localStorage.setItem("fc-class-view", state.classView); } catch (_) {}
  _renderClassMap(state.currentClassLessons || []);
});

function toggleClassArchived(cls) {
  var archiving = !cls.archived;
  return store.updateClass(cls.id, { archived: archiving ? 1 : 0 }).then(function() {
    showToast(t(archiving ? "toast.archived" : "toast.unarchived", { name: cls.name }));
    return renderHome();
  }, function(err) {
    showToast(t("toast.saveFailed", { message: err.message }), "error");
  });
}

function toggleClassPinned(cls) {
  var pinning = !cls.pinned_at;
  return store.updateClass(cls.id, { pinned: pinning }).then(function() {
    showToast(t(pinning ? "toast.pinned" : "toast.unpinned", { name: cls.name }));
    return renderHome();
  }, function(err) {
    showToast(t("toast.saveFailed", { message: err.message }), "error");
  });
}

function classPinHtml(cls) {
  if (!cls.pinned_at) return '';
  var tip = escHtml(t("class.pinned"));
  return '<span class="class-pin" title="' + tip + '" aria-label="' + tip + '" role="img">' + svgIcon(ICON_PIN_INNER, 13) + '</span>';
}

// A row's rarer actions behind one ⋯, with Edit left beside it. Always visible on a phone,
// a row of archive, edit and delete put the trash can under the thumb on every card.
function rowMenuHtml(items) {
  var more = escHtml(t("common.moreOptions"));
  return '<div class="dropdown-wrap row-menu">' +
    '<button class="icon-btn" title="' + more + '" aria-label="' + more + '" aria-haspopup="menu" data-row-menu>' + ICON_MORE + '</button>' +
    '<div class="dropdown-menu hidden" role="menu">' + items + '</div></div>';
}

function rowMenuItemHtml(attrs, icon, label, danger) {
  return '<button class="dropdown-item' + (danger ? ' danger' : '') + '" role="menuitem" ' + attrs + '>' + icon +
    '<span class="menu-text">' + escHtml(label) + '</span></button>';
}

function wireRowMenu(el) {
  var btn = el.querySelector("[data-row-menu]");
  if (!btn) return;
  btn.addEventListener("click", function(e) {
    e.stopPropagation();
    toggleLessonMenu(btn);
  });
  el.querySelectorAll(".row-menu .dropdown-item").forEach(function(item) {
    item.addEventListener("click", closeAllDropdowns);
  });
}

function classActionsHtml(cls) {
  var edit = escHtml(t("common.edit"));
  return '<button class="icon-btn" title="' + edit + '" aria-label="' + edit + '" data-cls-edit="' + cls.id + '">' + ICON_EDIT + '</button>' +
    rowMenuHtml(
      rowMenuItemHtml('data-cls-pin="' + cls.id + '"', cls.pinned_at ? ICON_UNPIN : ICON_PIN, t(cls.pinned_at ? "common.unpin" : "common.pin")) +
      rowMenuItemHtml('data-cls-archive="' + cls.id + '"', cls.archived ? ICON_UNARCHIVE : ICON_ARCHIVE, t(cls.archived ? "common.unarchive" : "common.archive")) +
      rowMenuItemHtml('data-cls-del="' + cls.id + '"', ICON_DELETE, t("common.delete"), true));
}

// "Level" is the default class-sort criterion but was never shown anywhere on the card
// itself — folded into the existing lesson-count meta line rather than a new badge.
function formatClassMeta(cls, lessonCount) {
  var lessons = t("count.lessons", { n: lessonCount });
  return cls.level != null && cls.level !== "" ? t("class.levelMeta", { level: cls.level, lessons: lessons }) : lessons;
}

function _renderClassGridCard(cls, container) {
  var card = document.createElement("div");
  card.className = "class-card" + (cls.archived ? " class-card-archived" : "");
  card.tabIndex = -1;
  card.dataset.classId = cls.id;
  card.innerHTML =
    '<div class="class-card-accent" style="background:' + cls.color + '"></div>' +
    '<span class="class-done-medal hidden" id="cls-done-' + cls.id + '" role="img"></span>' +
    '<span class="class-icon">' + classIconHtml(cls.icon, 28) + '</span>' +
    '<div class="class-name">' + classPinHtml(cls) + escHtml(cls.name) + '</div>' +
    '<div class="class-meta" id="cls-meta-' + cls.id + '">' + t("common.loading") + '</div>' +
    (cls.tags && cls.tags.length
      ? '<div class="class-tags">' + cls.tags.map(function(tg) { return '<span class="class-tag-chip">' + escHtml(tg) + '</span>'; }).join('') + '</div>'
      : '') +
    (cls.due_count > 0 ? '<span class="due-badge class-due-badge">' + t("count.due", { n: cls.due_count }) + '</span>' : '') +
    '<span class="class-acc-pill hidden" id="cls-acc-' + cls.id + '"></span>' +
    '<div class="progress-mini-wrap" id="cls-prog-wrap-' + cls.id + '" style="display:none">' +
      '<div class="progress-mini"><div class="progress-mini-fill" id="cls-prog-fill-' + cls.id + '" style="transform:scaleX(0);background:' + cls.color + '"></div></div>' +
      '<span class="progress-mini-text" id="cls-prog-text-' + cls.id + '"></span>' +
    '</div>' +
    '<div class="class-card-actions">' + classActionsHtml(cls) + '</div>';
  wireRowMenu(card);
  onLongPress(card, function() { longPressSelectClass(cls.id); });
  card.addEventListener("click", function(e) {
    if (e.target.closest("[data-cls-edit],.row-menu")) return;
    if (!state.homeSelectMode && classMedalTip(e)) return;
    if (state.homeSelectMode) { toggleClassSelection(cls.id); return; }
    openClass(cls.id);
  });
  card.querySelector("[data-cls-pin]").addEventListener("click", function(e) {
    e.stopPropagation();
    toggleClassPinned(cls);
  });
  card.querySelector("[data-cls-archive]").addEventListener("click", function(e) {
    e.stopPropagation();
    toggleClassArchived(cls);
  });
  card.querySelector("[data-cls-edit]").addEventListener("click", function(e) {
    e.stopPropagation();
    openEditClass(cls.id);
  });
  card.querySelector("[data-cls-del]").addEventListener("click", function(e) {
    e.stopPropagation();
    confirmDelete(t("confirm.deleteClass", { name: cls.name }), function() {
      store.deleteClass(cls.id).then(renderHome);
    });
  });
  container.appendChild(card);

  setClassLessonCount(cls);
  // Apply cached accuracy immediately if available
  if (state._classAccuracyMap && state._classAccuracyMap[cls.id]) {
    _setClassAccuracyPill(cls.id, state._classAccuracyMap[cls.id]);
  }
}

function _renderClassListRow(cls, container) {
  var row = document.createElement("div");
  row.className = "class-list-row" + (cls.archived ? " class-list-row-archived" : "");
  row.tabIndex = -1;
  row.dataset.classId = cls.id;
  row.innerHTML =
    '<div class="class-list-colorbar" style="background:' + cls.color + '"></div>' +
    '<span class="class-list-icon">' + classIconHtml(cls.icon, 22) + '</span>' +
    '<div class="class-list-info">' +
      '<div class="class-list-name">' + classPinHtml(cls) + escHtml(cls.name) + '</div>' +
      '<div class="class-list-meta" id="cls-meta-' + cls.id + '">' + t("common.loading") + '</div>' +
      (cls.tags && cls.tags.length
        ? '<div class="class-tags">' + cls.tags.map(function(tg) { return '<span class="class-tag-chip">' + escHtml(tg) + '</span>'; }).join('') + '</div>'
        : '') +
      '<div class="progress-mini-wrap" id="cls-prog-wrap-' + cls.id + '" style="display:none">' +
        '<div class="progress-mini"><div class="progress-mini-fill" id="cls-prog-fill-' + cls.id + '" style="transform:scaleX(0);background:' + cls.color + '"></div></div>' +
        '<span class="progress-mini-text" id="cls-prog-text-' + cls.id + '"></span>' +
      '</div>' +
    '</div>' +
    '<div class="class-list-right">' +
      (cls.due_count > 0 ? '<span class="due-badge">' + t("count.due", { n: cls.due_count }) + '</span>' : '') +
      '<span class="class-acc-pill hidden" id="cls-acc-' + cls.id + '"></span>' +
      '<span class="class-done-medal hidden" id="cls-done-' + cls.id + '" role="img"></span>' +
      (state.homeSelectMode ? '' :
        '<div class="class-list-actions">' + classActionsHtml(cls) + '</div>') +
    '</div>';
  wireRowMenu(row);
  onLongPress(row, function() { longPressSelectClass(cls.id); });
  row.addEventListener("click", function(e) {
    if (e.target.closest("[data-cls-edit],.row-menu")) return;
    if (!state.homeSelectMode && classMedalTip(e)) return;
    if (state.homeSelectMode) { toggleClassSelection(cls.id); return; }
    openClass(cls.id);
  });
  var pinBtn = row.querySelector("[data-cls-pin]");
  if (pinBtn) pinBtn.addEventListener("click", function(e) {
    e.stopPropagation();
    toggleClassPinned(cls);
  });
  var archiveBtn = row.querySelector("[data-cls-archive]");
  var editBtn = row.querySelector("[data-cls-edit]");
  var delBtn = row.querySelector("[data-cls-del]");
  if (archiveBtn) archiveBtn.addEventListener("click", function(e) {
    e.stopPropagation();
    toggleClassArchived(cls);
  });
  if (editBtn) editBtn.addEventListener("click", function(e) {
    e.stopPropagation();
    openEditClass(cls.id);
  });
  if (delBtn) delBtn.addEventListener("click", function(e) {
    e.stopPropagation();
    confirmDelete(t("confirm.deleteClass", { name: cls.name }), function() {
      store.deleteClass(cls.id).then(renderHome);
    });
  });
  container.appendChild(row);

  setClassLessonCount(cls);
  if (state._classAccuracyMap && state._classAccuracyMap[cls.id]) {
    _setClassAccuracyPill(cls.id, state._classAccuracyMap[cls.id]);
  }
}

// Two levels. Learned: nothing New or Learning is left, every card is Known or Mastered.
// Mastered: every card's next review is 21+ days out, which can take weeks after Learned, so
// Learned is what finishing a class earns. Local mode has no scheduler counts; every card
// marked Know It is as far as it can say, so it reaches Learned and never Mastered.
function classDoneLevel(p) {
  if (!p || p.total <= 0) return null;
  if (!p.mastery) return p.known >= p.total ? "learned" : null;
  var n = inStudyTotal(p);
  if (!n) return null;
  if (p.mastery.mastered >= n) return "mastered";
  return p.mastery.mastered + p.mastery.known >= n ? "learned" : null;
}

// The mastery counts leave out cards Study now never shows (filtered out by Which cards, or
// held for a rewrite); p.total has them, so a class with one filtered-out card never finished.
function inStudyTotal(p) {
  var m = p.mastery;
  return m.new + m.learning + m.known + m.mastered;
}

function classProgressHtml(p) {
  // 239 of 240 rounds to 100%, which would read as done beside a class that is.
  var pct = p.known >= p.total ? 100 : Math.min(99, Math.round(p.known / p.total * 100));
  return escHtml(t("count.knownProgress", { known: p.known, total: p.total, pct: pct }));
}

var CLASS_DONE_ICONS = {
  learned: '<svg viewBox="0 0 12 12" width="13" height="13" fill="none" aria-hidden="true"><path d="M2.5 6.2l2.3 2.3 4.7-4.9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  mastered: '<svg viewBox="0 0 16 12" width="16" height="12" fill="none" aria-hidden="true"><path d="M1.5 6.2l2.3 2.3 4.7-4.9M7.3 8.3l.2.2 4.7-4.9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};

// What is left before the Learned badge: a class whose cards had all been studied lost its
// check when a few were answered wrong, and nothing on the card said why.
function classGoalText(p) {
  if (!p.mastery) return t("class.goalKnown", { n: Math.max(0, p.total - p.known) });
  var n = p.mastery.new, l = p.mastery.learning;
  return t(n && l ? "class.goalNewLearning" : n ? "class.goalNew" : "class.goalLearning", { n: n, l: l });
}

// Computed on every render, never stored: a card graded Still learning takes it away, and a
// badge that outlived that would claim something untrue. Until it is earned, an empty dashed
// badge holds its place and says what earns it.
function setClassDoneMedal(classId, p) {
  var el = document.getElementById("cls-done-" + classId);
  if (!el) return;
  var level = classDoneLevel(p);
  var goal = !level && p && p.total > 0;
  el.classList.toggle("hidden", !level && !goal);
  var card = el.closest(".class-card");
  if (card) card.classList.toggle("has-medal", !!(level || goal));
  el.classList.remove("is-learned", "is-mastered", "is-goal");
  if (!level && !goal) { el.innerHTML = ""; el.removeAttribute("title"); el.removeAttribute("aria-label"); return; }
  var tip = goal ? classGoalText(p)
    : t(level === "mastered" ? "class.masteredTooltip" : p.mastery ? "class.learnedTooltip" : "class.completeTooltip");
  level = level || "goal";
  el.classList.add("is-" + level);
  el.innerHTML = CLASS_DONE_ICONS[level === "goal" ? "learned" : level];
  el.title = tip;
  el.setAttribute("aria-label", tip);
}

// A phone has no hover, so a tap on the badge shows what its tooltip says.
function classMedalTip(e) {
  var medal = e.target.closest(".class-done-medal");
  if (!medal || !medal.title) return false;
  showToast(medal.title);
  return true;
}

function setClassProgress(classId, p) {
  if (!p || p.total === 0) return;
  var wrap = document.getElementById("cls-prog-wrap-" + classId);
  var fill = document.getElementById("cls-prog-fill-" + classId);
  var text = document.getElementById("cls-prog-text-" + classId);
  if (!wrap) return;
  setClassDoneMedal(classId, p);
  wrap.style.display = "";
  if (p.mastery) {
    renderMasteryBar(wrap, p);
    // On a desktop grid card the edit buttons cover the badge on hover; the bar's tip says it too.
    var masteryText = wrap.querySelector(".progress-mini-text");
    if (masteryText && !classDoneLevel(p)) masteryText.title += " " + classGoalText(p) + ".";
    return;
  }
  var done = p.known >= p.total;
  wrap.classList.toggle("is-complete", done);
  fill.style.transform = scaleXStyle(done ? 1 : Math.round(p.known / p.total * 100) / 100);
  text.innerHTML = classProgressHtml(p);
  text.title = t(done ? "class.completeTooltip" : "class.knownTooltip");
}

function _setClassAccuracyPill(classId, acc) {
  var el = document.getElementById("cls-acc-" + classId);
  if (!el || acc.total === 0) return;
  var pct = Math.round(acc.correct / acc.total * 100);
  el.textContent = pct + "%";
  el.title = t("class.accuracyTooltip");
  el.classList.remove("hidden", "acc-high", "acc-mid", "acc-low");
  el.classList.add(pct >= 70 ? "acc-high" : pct >= 40 ? "acc-mid" : "acc-low");
}

function _applyClassAccuracy(accMap) {
  Object.keys(accMap).forEach(function(cid) {
    _setClassAccuracyPill(cid, accMap[cid]);
  });
}

(function initHomeFilterBar() {
  var slicerBar = document.getElementById("home-slicer-bar");
  if (slicerBar) {
    slicerBar.addEventListener("click", function(e) {
      var btn = e.target.closest(".pill");
      if (!btn) return;
      state.homeFilter = btn.dataset.filter;
      try { localStorage.setItem("fc-home-filter", state.homeFilter); } catch (_) {}
      slicerBar.querySelectorAll(".pill").forEach(function(b) {
        b.classList.toggle("active", b.dataset.filter === state.homeFilter);
      });
      _renderHomeClassList();
    });
  }

  var tagSlicerBar = document.getElementById("home-tag-slicer-bar");
  if (tagSlicerBar) {
    tagSlicerBar.addEventListener("click", function(e) {
      var btn = e.target.closest(".pill");
      if (!btn) return;
      state.homeTagFilter = btn.dataset.filter;
      try { localStorage.setItem("fc-home-tag-filter", state.homeTagFilter); } catch (_) {}
      tagSlicerBar.querySelectorAll(".pill").forEach(function(b) {
        b.classList.toggle("active", b.dataset.filter === state.homeTagFilter);
      });
      _syncTagFilterToggleUI();
      _renderHomeClassList();
    });
  }

  var tagFilterToggleBtn = document.getElementById("btn-tag-filter-toggle");
  if (tagFilterToggleBtn) {
    tagFilterToggleBtn.addEventListener("click", function() {
      state.homeTagBarExpanded = !state.homeTagBarExpanded;
      try { localStorage.setItem("fc-home-tag-expanded", state.homeTagBarExpanded ? "1" : "0"); } catch (_) {}
      _syncTagFilterToggleUI();
    });
  }

  var archiveToggle = document.getElementById("btn-toggle-archived");
  if (archiveToggle) {
    archiveToggle.classList.toggle("active", state.showArchived);
    archiveToggle.addEventListener("click", function() {
      state.showArchived = !state.showArchived;
      try { localStorage.setItem("fc-show-archived", state.showArchived ? "1" : "0"); } catch (_) {}
      archiveToggle.classList.toggle("active", state.showArchived);
      renderHome();
    });
  }

  var viewToggle = document.getElementById("home-view-toggle");
  if (viewToggle) {
    viewToggle.addEventListener("click", function(e) {
      var btn = e.target.closest(".view-toggle-btn");
      if (!btn) return;
      state.homeView = btn.dataset.view;
      try { localStorage.setItem("fc-home-view", state.homeView); } catch (_) {}
      _updateHomeViewToggle();
      _renderHomeClassList();
    });
  }
}());

document.getElementById("class-sort-select").addEventListener("change", function() {
  state.currentClassSort = this.value;
  try { localStorage.setItem("fc-class-sort", this.value); } catch (_) {}
  if (state.homeClasses) _renderHomeClassList(); else renderHome();
});

document.getElementById("class-sort-dir").addEventListener("click", function() {
  state.currentClassSortDir = state.currentClassSortDir === "asc" ? "desc" : "asc";
  try { localStorage.setItem("fc-class-sort-dir", state.currentClassSortDir); } catch (_) {}
  this.innerHTML = state.currentClassSortDir === "desc" ? ICON_CHEVRON_DOWN : ICON_CHEVRON_UP;
  if (state.homeClasses) _renderHomeClassList(); else renderHome();
});

function openClass(classId) {
  store.getClass(classId).then(function(cls) {
    if (!cls) return;
    state.currentClass = cls;
    state.lessonFilter = "all";
    state._lessonAccuracyMap = {};
    var nameEl = document.getElementById("class-detail-name");
    nameEl.innerHTML = classIconHtml(cls.icon) + " " + escHtml(cls.name) +
      (cls.archived ? ' <span class="archived-badge">' + t("archive.archived") + '</span>' : "");
    document.getElementById("btn-pin-class").innerHTML = (cls.pinned_at ? ICON_UNPIN : ICON_PIN) + " " + t(cls.pinned_at ? "class.unpinClass" : "class.pinClass");
    document.getElementById("btn-archive-class").innerHTML = (cls.archived ? ICON_UNARCHIVE : ICON_ARCHIVE) + " " + (cls.archived ? t("class.unarchiveClass") : t("class.archiveClass"));
    setSelectMode(false);
    document.getElementById("lesson-sort-select").value = state.currentLessonSort;
    document.getElementById("lesson-sort-dir").innerHTML = state.currentLessonSortDir === "desc" ? ICON_CHEVRON_DOWN : ICON_CHEVRON_UP;
    renderLayoutToggle(cls);
    showScreen("class");
    saveScreenState("class", classId);
    renderLessons();
  });
}

// Chapters | Concepts: shown only for a KnowledgeApp class that has both layouts
// (`lesson_layout` from GET /classes/:id). The server moves the cards; ids stay, so progress does.
function renderLayoutToggle(cls) {
  var el = document.getElementById("lesson-layout-toggle");
  el.classList.toggle("hidden", !cls.lesson_layout);
  el.querySelectorAll("[data-layout]").forEach(function(b) {
    var on = b.dataset.layout === cls.lesson_layout;
    b.classList.toggle("active", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
}

document.getElementById("lesson-layout-toggle").addEventListener("click", function(e) {
  var b = e.target.closest("[data-layout]");
  var cls = state.currentClass;
  if (!b || !cls || b.dataset.layout === cls.lesson_layout) return;
  var want = b.dataset.layout;
  confirmAction(t(want === "concept" ? "layout.confirmConcept" : "layout.confirmChapter"), function() {
    store.setLessonLayout(cls.id, want).then(function(r) {
      if (state.currentClass !== cls) return;
      cls.lesson_layout = r.active;
      renderLayoutToggle(cls);
      renderLessons();
      showToast(t(r.active === "concept" ? "layout.nowConcept" : "layout.nowChapter", { n: r.lessons }));
    }).catch(function(err) {
      showToast(t("toast.saveFailed", { message: err.message }), "error");
    });
  }, "layout");
});

document.getElementById("lesson-sort-select").addEventListener("change", function() {
  state.currentLessonSort = this.value;
  try { localStorage.setItem("fc-lesson-sort", this.value); } catch (_) {}
  if (this.value === "book_order" && state.currentLessonSortDir !== "asc") {
    state.currentLessonSortDir = "asc";
    try { localStorage.setItem("fc-lesson-sort-dir", "asc"); } catch (_) {}
    document.getElementById("lesson-sort-dir").innerHTML = ICON_CHEVRON_UP;
  }
  renderLessons();
});

document.getElementById("lesson-sort-dir").addEventListener("click", function() {
  state.currentLessonSortDir = state.currentLessonSortDir === "asc" ? "desc" : "asc";
  try { localStorage.setItem("fc-lesson-sort-dir", state.currentLessonSortDir); } catch (_) {}
  document.getElementById("lesson-sort-dir").innerHTML = state.currentLessonSortDir === "desc" ? ICON_CHEVRON_DOWN : ICON_CHEVRON_UP;
  renderLessons();
});

/* ============================
   CLASS FORM MODAL
   ============================ */

function initColorPicker() {
  var picker = document.getElementById("color-picker");
  picker.innerHTML = "";
  CLASS_COLORS.forEach(function(color) {
    var sw = document.createElement("div");
    sw.className = "color-swatch";
    sw.style.background = color;
    sw.dataset.color = color;
    sw.addEventListener("click", function() {
      picker.querySelectorAll(".color-swatch").forEach(function(s) { s.classList.remove("active"); });
      this.classList.add("active");
    });
    picker.appendChild(sw);
  });
}

function initIconPicker() {
  var picker = document.getElementById("icon-picker");
  picker.innerHTML = "";
  CLASS_ICON_DEFS.forEach(function(def) {
    var opt = document.createElement("span");
    opt.className = "icon-opt";
    opt.innerHTML = classSvgIcon(def.path, def.color, 20);
    opt.dataset.icon = def.key;
    opt.addEventListener("click", function() {
      picker.querySelectorAll(".icon-opt").forEach(function(o) { o.classList.remove("active"); });
      this.classList.add("active");
    });
    picker.appendChild(opt);
  });
}

function openNewClass() {
  state.editingClassId = null;
  document.getElementById("modal-class-title").textContent = t("class.newClass");
  document.getElementById("class-name-input").value = "";
  document.getElementById("class-level-input").value = "";
  document.getElementById("class-tags-input").value = "";
  initColorPicker();
  initIconPicker();
  // Default selections
  document.querySelector("#color-picker .color-swatch").classList.add("active");
  document.querySelector("#icon-picker .icon-opt").classList.add("active");
  // Suggest-tags reads the class's existing cards, so it's meaningless for a class that
  // doesn't exist yet (no id to query, no cards to have written any).
  document.getElementById("btn-suggest-tags").classList.add("hidden");
  openModal("class");
  document.getElementById("class-name-input").focus();
}

function openEditClass(classId) {
  store.getClass(classId).then(function(cls) {
    if (!cls) return;
    state.editingClassId = classId;
    document.getElementById("modal-class-title").textContent = t("class.editClass");
    document.getElementById("class-name-input").value = cls.name;
    document.getElementById("class-level-input").value = cls.level != null ? cls.level : "";
    document.getElementById("class-tags-input").value = (cls.tags || []).join(", ");
    initColorPicker();
    initIconPicker();
    var colorSwatch = document.querySelector('[data-color="' + cls.color + '"]');
    if (colorSwatch) colorSwatch.classList.add("active");
    else document.querySelector("#color-picker .color-swatch").classList.add("active");
    var iconOpt = document.querySelector('[data-icon="' + classIconKey(cls.icon) + '"]');
    if (iconOpt) iconOpt.classList.add("active");
    else document.querySelector("#icon-picker .icon-opt").classList.add("active");
    // Local/offline mode has no server to call, and a server without ANTHROPIC_API_KEY
    // configured can't fulfill the request either — hide rather than show a button that
    // always errors.
    document.getElementById("btn-suggest-tags").classList.toggle("hidden", !(IS_SERVER && window.APP_CONFIG.aiSuggestEnabled));
    // The click handler's guard blocks a second request while ANY class's suggestion is
    // pending (not just this one), so the button must reflect that globally too — otherwise
    // it'd show enabled on a freshly-opened class while a click silently no-ops.
    setSuggestBtnState(state.suggestTagsPending);
    openModal("class");
  });
}

function setSuggestBtnState(pending) {
  var btn = document.getElementById("btn-suggest-tags");
  btn.disabled = pending;
  btn.textContent = t(pending ? "class.suggestingTags" : "class.suggestTags");
}

document.getElementById("btn-suggest-tags").addEventListener("click", function() {
  if (!state.editingClassId || state.suggestTagsPending) return;
  var requestedClassId = state.editingClassId; // closeModal()/openEditClass() don't cancel this request
  state.suggestTagsPending = true;
  setSuggestBtnState(true);
  store.suggestClassTags(requestedClassId).then(function(res) {
    // If the user closed this modal and opened a different class's editor while the
    // request was in flight, #class-tags-input now belongs to that other class — applying
    // this response would silently merge one class's suggested tags into another's. Only
    // guards the tag-merging/error-alert side effects, not the button reset below — the
    // button tracks the global pending flag (only one modal is open at a time), so it must
    // always be re-enabled once that flag clears, regardless of which class is now showing.
    if (state.editingClassId !== requestedClassId) return;
    var input = document.getElementById("class-tags-input");
    // Merge with whatever's already typed rather than overwrite it — normalizeTagsArray
    // dedupes case-insensitively, so re-running this (or suggesting over hand-typed tags)
    // never produces duplicate pills once saved.
    var existing = parseTagsInput(input.value);
    input.value = normalizeTagsArray(existing.concat(res.tags || [])).join(", ");
  }).catch(function(err) {
    if (state.editingClassId === requestedClassId)
      showToast(t("error.aiSuggestFailedWithMessage", { message: err.message }), "error");
  }).finally(function() {
    state.suggestTagsPending = false;
    setSuggestBtnState(false);
  });
});

document.getElementById("btn-save-class").addEventListener("click", function() {
  var name  = document.getElementById("class-name-input").value.trim();
  var active_color = document.querySelector("#color-picker .color-swatch.active");
  var active_icon  = document.querySelector("#icon-picker .icon-opt.active");
  var nameInput = document.getElementById("class-name-input");
  clearFieldErrors(document.getElementById("modal-class"));
  if (!name) { showFieldError(nameInput, t("validate.enterClassName")); return; }
  var color = active_color ? active_color.dataset.color : CLASS_COLORS[0];
  var icon  = active_icon  ? active_icon.dataset.icon   : CLASS_ICON_DEFAULT_KEY;
  var levelVal = document.getElementById("class-level-input").value.trim();
  var level = levelVal !== "" ? parseInt(levelVal, 10) : null;
  if (level !== null && isNaN(level)) { showFieldError(document.getElementById("class-level-input"), t("validate.levelMustBeNumber")); return; }
  var tags = parseTagsInput(document.getElementById("class-tags-input").value);
  withBusy(this, function() {
    var p;
    if (state.editingClassId) {
      p = store.updateClass(state.editingClassId, { name: name, color: color, icon: icon, level: level, tags: tags });
    } else {
      p = store.createClass({ name: name, color: color, icon: icon, level: level, tags: tags });
    }
    return p.then(function() {
      closeModal("class");
      renderHome();
    });
  });
});

document.getElementById("btn-new-class").addEventListener("click", function() { closeAllDropdowns(); openNewClass(); });
// With Import file hidden (local mode) the menu would hold one item, so + creates a class.
document.getElementById("btn-home-add").addEventListener("click", function(e) {
  e.stopPropagation();
  if (document.getElementById("btn-import-flashcards").classList.contains("hidden")) { openNewClass(); return; }
  toggleLessonMenu(e.currentTarget);
});
document.getElementById("btn-class-back").addEventListener("click", function() { renderHome(); showScreen("home"); saveScreenState("home"); restoreScrollOnBack("home"); });
document.getElementById("btn-edit-class").addEventListener("click", function() {
  if (state.currentClass) openEditClass(state.currentClass.id);
});
document.getElementById("btn-pin-class").addEventListener("click", function() {
  if (!state.currentClass) return;
  toggleClassPinned(state.currentClass).then(function() {
    if (state.currentClass) openClass(state.currentClass.id);
  });
});
document.getElementById("btn-archive-class").addEventListener("click", function() {
  if (!state.currentClass) return;
  toggleClassArchived(state.currentClass).then(function() {
    if (state.currentClass) openClass(state.currentClass.id);
  });
});
document.getElementById("btn-class-stats").addEventListener("click", function() {
  if (state.currentClass) openStats("class", state.currentClass.id, state.currentClass.name);
});

// Triggers a browser download for a GET endpoint that can fail (auth/rate-limit/validation/
// ownership) — a plain `window.location.href = url` navigation would navigate the whole SPA away to a bare JSON error body on any non-2xx
// response, with no way back except a reload. Fetching first and only building a download
// link on success keeps the app intact and surfaces a normal error alert instead.
//
// Guarded globally (one flag for every caller, not per-URL) rather than per button: it's
// simple and the realistic failure mode is the same button double-clicked, or a user firing
// off export A then immediately export B before A's browser save dialog even appears — either
// way, one download in flight at a time is enough, matching how state.suggestTagsPending
// guards the (also single-modal-at-a-time) AI-suggest button elsewhere in this file.
var downloadInFlight = false;
function downloadFromApi(url) {
  if (downloadInFlight) return;
  downloadInFlight = true;
  fetch(url, { credentials: "same-origin" }).then(function(r) {
    if (r.status === 401) { showAuthScreen(); return null; }
    if (!r.ok) {
      return r.json().then(function(data) {
        throw new Error(serverError(data, t("error.requestFailed", { status: r.status })));
      });
    }
    // Prefer the RFC 6266 filename*=UTF-8''... form — the server sends this specifically to
    // carry non-ASCII names (e.g. Vietnamese class/lesson titles) correctly; the plain
    // filename="..." alongside it is a deliberately mangled ASCII-safe fallback for clients
    // that don't understand the extended form, and this download (a Blob + <a download>, not
    // an HTTP navigation) never even sends the header to a client that wouldn't — it's read
    // right here, so there's no reason to settle for the fallback.
    var disposition = r.headers.get("Content-Disposition") || "";
    var utf8Match = /filename\*=UTF-8''([^;]+)/.exec(disposition);
    var asciiMatch = /filename="([^"]+)"/.exec(disposition);
    var filename = utf8Match ? decodeURIComponent(utf8Match[1]) : (asciiMatch ? asciiMatch[1] : "export");
    return r.blob().then(function(blob) {
      var blobUrl = URL.createObjectURL(blob);
      var a = document.createElement("a");
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(blobUrl);
    });
  }).catch(function(err) {
    showToast(err.message, "error");
  }).finally(function() {
    downloadInFlight = false;
  });
}

document.getElementById("btn-export-class").addEventListener("click", function() {
  if (!state.currentClass) return;
  downloadFromApi("/api/export/flashcards?classId=" + encodeURIComponent(state.currentClass.id));
});

// Counterpart to downloadFromApi: reads a previously-exported flashcards JSON file and posts
// it to POST /api/import/flashcards, which always creates brand-new classes (no merge option —
// see docs/decisions.md). Same in-flight guard pattern as downloadFromApi, for the same reason
// (double-picking a file, or picking while a prior import is still in flight).
var importInFlight = false;
document.getElementById("btn-import-flashcards").addEventListener("click", function() {
  closeAllDropdowns();
  if (importInFlight) return;
  document.getElementById("import-flashcards-input").click();
});
document.getElementById("import-flashcards-input").addEventListener("change", function(e) {
  var file = e.target.files[0];
  e.target.value = ""; // allow re-selecting the same file back-to-back
  if (!file) return;
  importInFlight = true;
  // Extra clicks used to be ignored with nothing on screen to say why.
  var importBtn = document.getElementById("btn-import-flashcards");
  var importLabel = importBtn.querySelector(".home-import-label");
  importBtn.disabled = true;
  importLabel.textContent = t("import.importing");
  file.text().then(function(text) {
    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      throw new Error(t("import.invalidJson"));
    }
    // A full backup (flat rows with study progress) isn't a class export; say so rather than
    // letting the class importer fail on its shape.
    if (parsed && Array.isArray(parsed.cards) && Array.isArray(parsed.states)) throw new Error(t("import.isFullBackup"));
    return store.importFlashcards({ classes: parsed && parsed.classes });
  }).then(function(result) {
    renderHome();
    var ids = result.imported.classIds || [];
    showToast(t("import.success", { classes: t("count.classes", { n: result.imported.classes }), lessons: t("count.lessons", { n: result.imported.lessons }), cards: t("count.cards", { n: result.imported.cards }) }),
      null, ids.length === 1 ? { label: t("import.open"), run: function() { openClass(ids[0]); } } : null);
  }).catch(function(err) {
    showToast(err.message, "error");
  }).finally(function() {
    importInFlight = false;
    importBtn.disabled = false;
    importLabel.textContent = t("import.importFile");
  });
});

/* ============================
   LESSON LIST
   ============================ */

function sortLessons(lessons, dueInfo, key, dir) {
  var d = dir === "desc" ? -1 : 1;
  var copy = lessons.slice();
  copy.sort(function(a, b) {
    var r;
    if (key === "book_order") {
      // sort_order is the order the source set (KnowledgeApp's layout puts lessons in chapter order);
      // created_at breaks ties because sort_order is count-based and can repeat.
      r = (a.sort_order || 0) - (b.sort_order || 0) || (a.created_at || 0) - (b.created_at || 0);
    } else if (key === "date_added") {
      r = (a.created_at || 0) - (b.created_at || 0);
    } else if (key === "name") {
      // Numeric, so "2. Summarizing" comes before "10. Combining" in a numbered course.
      r = String(a.title || "").localeCompare(String(b.title || ""), undefined, { numeric: true, sensitivity: "base" });
    } else if (key === "date_interacted") {
      r = (a.last_interacted_at || 0) - (b.last_interacted_at || 0);
    } else if (key === "date_modified") {
      r = (a.last_modified_at || a.created_at || 0) - (b.last_modified_at || b.created_at || 0);
    } else if (key === "due_count") {
      var aCount = (dueInfo && dueInfo.dueCounts && dueInfo.dueCounts[a.id]) || 0;
      var bCount = (dueInfo && dueInfo.dueCounts && dueInfo.dueCounts[b.id]) || 0;
      r = aCount - bCount;
    } else {
      return 0;
    }
    return d * r;
  });
  return copy;
}

function renderLessons() {
  if (!state.currentClass) return;
  store.getLessons(state.currentClass.id).then(function(lessons) {
    state.currentClassLessons = lessons;
    document.getElementById("btn-study-class").classList.toggle("hidden", !lessons.length);
    document.getElementById("class-head").innerHTML = "";
    _renderLessonSlicer(lessons);
    _renderLessonItems(lessons, state._lessonAccuracyMap);
    _renderClassMastery(state.currentClass.id);
    _renderClassMap(lessons);

    // Load accuracy async (server only)
    if (IS_SERVER && store.getLessonAccuracy) {
      store.getLessonAccuracy(state.currentClass.id).then(function(accMap) {
        state._lessonAccuracyMap = accMap;
        _applyLessonAccuracy(accMap);
      }).catch(function() {});
    }
  });
}

// The whole class in one mastery bar above its lessons, the same bar each lesson row draws.
// Local mode has no scheduler counts, so it shows nothing rather than a different measure.
function _renderClassMastery(classId) {
  var el = document.getElementById("class-mastery");
  el.classList.add("hidden");
  store.getProgress("class", classId).then(function(p) {
    if (!p || !p.mastery || p.total === 0) return;
    if (!state.currentClass || state.currentClass.id !== classId) return;
    renderMasteryBar(el, p);
    el.classList.remove("hidden");
  }).catch(function() {});
}

function _renderLessonSlicer(lessons) {
  var bar = document.getElementById("lesson-slicer-bar");
  if (!bar) return;
  var formats = [];
  lessons.forEach(function(l) {
    if (formats.indexOf(l.format) === -1) formats.push(l.format);
  });

  bar.innerHTML = "";
  if (formats.length <= 1) {
    bar.classList.add("hidden");
    state.lessonFilter = "all";
    return;
  }

  // Validate before building pills so active class is applied correctly
  if (state.lessonFilter !== "all" && formats.indexOf(state.lessonFilter) === -1) {
    state.lessonFilter = "all";
  }

  bar.classList.remove("hidden");

  var allBtn = document.createElement("button");
  allBtn.className = "pill" + (state.lessonFilter === "all" ? " active" : "");
  allBtn.dataset.filter = "all";
  allBtn.textContent = t("setup.all");
  bar.appendChild(allBtn);

  formats.forEach(function(fmt) {
    var btn = document.createElement("button");
    btn.className = "pill" + (state.lessonFilter === fmt ? " active" : "");
    btn.dataset.filter = fmt;
    btn.textContent = formatLabel(fmt);
    bar.appendChild(btn);
  });
}

function formatLabel(format) {
  return format === "term-def" ? t("format.termDef")
    : format === "mcq" ? t("format.mcq")
    : format === "true-false" ? t("format.trueFalse")
    : format === "cloze" ? t("format.cloze")
    : format === "gapfill" ? t("format.gapfill")
    : t("format.imageDef");
}

function setLessonCardCount(lessonId, n) {
  var meta = document.getElementById("les-meta-" + lessonId);
  if (meta) meta.textContent = t("count.cards", { n: n });
}

function setLessonProgress(lessonId, p) {
  if (!p || p.total === 0) return;
  var wrap = document.getElementById("les-prog-wrap-" + lessonId);
  var fill = document.getElementById("les-prog-fill-" + lessonId);
  var text = document.getElementById("les-prog-text-" + lessonId);
  if (!wrap) return;
  var pct = Math.round(p.known / p.total * 100);
  // The row fills with ink as its cards are mastered, like a contents page marked as you read.
  var row = wrap.closest(".lesson-item"), inkN = p.mastery ? inStudyTotal(p) : p.total;
  if (row && inkN) row.style.setProperty("--ink", Math.round((p.mastery ? p.mastery.mastered : p.known) / inkN * 100) + "%");
  // A lesson with nothing mastered shows no bar: "0% mastered" under an empty bar on every row
  // said nothing, and hid the lessons that are moving. The class's own bar above still shows.
  if (p.mastery && !p.mastery.mastered && !p.mastery.known && !p.mastery.learning) { wrap.style.display = "none"; return; }
  wrap.style.display = "";
  if (p.mastery) {
    renderMasteryBar(wrap, p);
    return;
  }
  fill.style.transform = scaleXStyle(pct / 100);
  text.textContent = t("count.knownProgress", { known: p.known, total: p.total, pct: pct });
  text.title = t("class.knownTooltip");
}

// Where the reader is in the book: the first lesson in book order with cards due or not yet
// learned. Due cards count first, since a lesson with reviews waiting is where to pick up.
function classContinueLesson(lessons, dueInfo, progress) {
  var ordered = sortLessons(lessons, dueInfo, "book_order", "asc");
  for (var i = 0; i < ordered.length; i++) {
    var l = ordered[i], p = progress[l.id] || {}, m = p.mastery;
    var due = (dueInfo && dueInfo.dueCounts && dueInfo.dueCounts[l.id]) || 0;
    var fresh = m ? m.new : 0;
    if (due || fresh || (m && m.learning)) return { lesson: l, idx: i, of: ordered.length, due: due, fresh: fresh, learning: m ? m.learning : 0 };
  }
  return null;
}

function classHeadHtml(cur) {
  if (!cur) return '<div class="class-head is-done"><h3 class="class-head-line">' + escHtml(t("classHead.done")) + '</h3></div>';
  var parts = splitLessonTitle(cur.lesson.title);
  var name = parts.topic || parts.chapter;
  var n = cur.due || cur.fresh || cur.learning;
  var line = t(cur.due ? "classHead.due" : cur.fresh ? "classHead.new" : "classHead.learning", { lesson: name, n: n });
  var today = state._dashHeroData && state._dashHeroData.today;
  var ms = n * ((today && today.medianMs && today.medianMs.flashcard) || ETA_FALLBACK_MS.flashcard);
  var mins = ms < 60000 ? t("studyNow.underMinute") : t("studyNow.minutes", { n: Math.round(ms / 60000) });
  return '<div class="class-head">' +
    '<span class="class-head-where">' + escHtml(t("classHead.where", { n: cur.idx + 1, total: cur.of })) + '</span>' +
    '<h3 class="class-head-line">' + escHtml(line) + '</h3>' +
    '<button type="button" class="study-now class-head-go" data-continue-lesson="' + escHtml(String(cur.lesson.id)) + '">' +
      '<span class="study-now-play" aria-hidden="true"></span><b>' + escHtml(t("classHead.continue")) + '</b>' +
      '<span class="study-now-time">' + escHtml(mins) + '</span></button>' +
  '</div>';
}

function _renderClassHead(lessons, dueInfo, progress) {
  var el = document.getElementById("class-head");
  if (!el) return;
  var cur = classContinueLesson(lessons, dueInfo, progress);
  // Nothing measured yet (local mode, or an empty class): no sentence rather than a wrong one.
  if (!Object.keys(progress).length) { el.innerHTML = ""; return; }
  el.innerHTML = classHeadHtml(cur);
  document.querySelectorAll("#lesson-list .lesson-item.is-current").forEach(function(r) { r.classList.remove("is-current"); });
  if (!cur) return;
  var row = document.querySelector('#lesson-list .lesson-item[data-lesson-id="' + cur.lesson.id + '"]');
  if (row) row.classList.add("is-current");
  var go = el.querySelector("[data-continue-lesson]");
  go.addEventListener("click", function() {
    openSetup({ lessonIds: [cur.lesson.id], lessons: [cur.lesson], returnScreen: "class", title: cur.lesson.title });
  });
}

// KnowledgeApp names a lesson "<chapter> — <topic>". In book order the chapter becomes a heading
// over its lessons, so a phone row shows the whole topic instead of the chapter again and "…".
var LESSON_CHAPTER_SEP = " — ";
function splitLessonTitle(title) {
  var s = String(title || ""), i = s.indexOf(LESSON_CHAPTER_SEP);
  return i > 0 ? { chapter: s.slice(0, i), topic: s.slice(i + LESSON_CHAPTER_SEP.length) } : { chapter: s, topic: "" };
}
// Headings only in book order (any other sort scatters a chapter) and only for a class whose
// lessons carry chapters; a hand-made class would get one heading per lesson.
function lessonsGroupByChapter(lessons, sortKey) {
  return sortKey === "book_order" && lessons.some(function(l) { return String(l.title || "").indexOf(LESSON_CHAPTER_SEP) > 0; });
}
function lessonChapterHead(name, idx) {
  var head = document.createElement("div");
  head.className = "lesson-chapter-head";
  head.setAttribute("role", "heading");
  head.setAttribute("aria-level", "3");
  head.innerHTML = '<span class="lesson-chapter-name">' + escHtml(name) + '</span>' +
    '<span class="lesson-chapter-stats" id="les-chap-' + idx + '"></span>';
  return head;
}
// A heading's line: the chapter's cards and how much of it is mastered, from the same numbers
// as its lessons' bars.
function setLessonChapterStats(chapters, progress) {
  chapters.forEach(function(ch, idx) {
    var el = document.getElementById("les-chap-" + idx);
    if (!el) return;
    var total = 0, mastered = 0;
    ch.ids.forEach(function(id) {
      var p = progress[id];
      if (!p || !p.total) return;
      total += p.total;
      mastered += p.mastery ? p.mastery.mastered : p.known;
    });
    if (!total) return;
    var pct = mastered >= total ? 100 : Math.min(99, Math.round(mastered / total * 100));
    el.textContent = t("count.cards", { n: total }) + " · " + t("mastery.text", { pct: pct });
  });
}
function toggleLessonMenu(btn) {
  var menu = btn.nextElementSibling;
  var open = !menu.classList.contains("hidden");
  closeAllDropdowns();
  if (open) return;
  menu.classList.remove("hidden");
  // The last rows sit at the bottom of the screen: open upward there.
  menu.classList.remove("dropdown-up");
  if (menu.getBoundingClientRect().bottom > window.innerHeight - 8) menu.classList.add("dropdown-up");
}

function _renderLessonItems(lessons, accMap) {
  var list = document.getElementById("lesson-list");
  var empty = document.getElementById("empty-class");

  var filtered = state.lessonFilter === "all" ? lessons
    : lessons.filter(function(l) { return l.format === state.lessonFilter; });

  if (filtered.length === 0) {
    list.innerHTML = "";
    empty.classList.remove("hidden");
    list.classList.add("hidden");
    return;
  }
  empty.classList.add("hidden");
  // The map view keeps the list hidden while a sort or filter redraws it.
  if (document.getElementById("class-map").classList.contains("hidden")) list.classList.remove("hidden");
  var lessonIds = filtered.map(function(l) { return l.id; });

  store.getDueLessons(lessonIds).then(function(dueInfo) {
    var sortKey = state.currentLessonSort || "book_order";
    filtered = sortLessons(filtered, dueInfo, sortKey, state.currentLessonSortDir);
    var now = Math.floor(Date.now() / 1000);

    // Clear and repopulate in the same tick as the resolved data — an empty
    // intermediate paint here would shrink the page and make the browser
    // clamp window.scrollY, which never gets restored once items are re-added.
    list.innerHTML = "";
    var grouped = lessonsGroupByChapter(filtered, sortKey);
    var chapters = [];
    filtered.forEach(function(lesson) {
      var parts = splitLessonTitle(lesson.title);
      if (grouped) {
        var last = chapters[chapters.length - 1];
        if (!last || last.name !== parts.chapter) {
          last = { name: parts.chapter, ids: [] };
          chapters.push(last);
          list.appendChild(lessonChapterHead(parts.chapter, chapters.length - 1));
        }
        last.ids.push(lesson.id);
      }
      var item = document.createElement("div");
      var selected = state.selectMode && state.selectedLessonIds.indexOf(lesson.id) !== -1;
      var isDue = dueInfo.due.indexOf(lesson.id) !== -1;
      var dueCount = (dueInfo.dueCounts && dueInfo.dueCounts[lesson.id]) || 0;
      var nextReviewAt = dueInfo.schedule && dueInfo.schedule[lesson.id];
      // A due lesson says nothing here: its "N due" badge already does, and the same words in
      // amber took a line on every due row at 3:1 contrast.
      var reviewLabel = "";
      if (!isDue && nextReviewAt) {
        var secsLeft = nextReviewAt - now;
        var reviewLabel2 = secsLeft < 3600 ? t("unit.min", { n: Math.ceil(secsLeft / 60) })
          : secsLeft < 86400 ? t("unit.h", { n: Math.ceil(secsLeft / 3600) })
          : t("unit.d", { n: Math.ceil(secsLeft / 86400) });
        reviewLabel = t("lesson.nextReviewIn", { time: reviewLabel2 });
      }

      var acc = accMap && accMap[lesson.id];
      var accHtml = acc && acc.total > 0
        ? '<span class="lesson-acc-pill ' + (acc.pct >= 70 ? "acc-high" : acc.pct >= 40 ? "acc-mid" : "acc-low") + '" id="les-acc-' + lesson.id + '" title="' + escHtml(t("class.accuracyTooltip")) + '">' + acc.pct + '%</span>'
        : '<span class="lesson-acc-pill hidden" id="les-acc-' + lesson.id + '"></span>';

      item.className = "lesson-item" + (selected ? " selected" : "") + (isDue ? " lesson-due" : "");
      item.dataset.lessonId = lesson.id;
      item.tabIndex = -1;
      item.innerHTML =
        (state.selectMode
          ? '<input type="checkbox" class="lesson-check"' + (selected ? " checked" : "") + '>'
          : '') +
        '<div class="lesson-info">' +
          '<div class="lesson-title" title="' + escHtml(lesson.title) + '">' +
            escHtml(grouped ? (parts.topic || t("lesson.wholeChapter")) : lesson.title) + '</div>' +
          // The score sits on the meta line, not beside the title, so the title has the row.
          '<div class="lesson-meta-line">' +
            (isDue ? '<span class="due-badge">' + t("count.due", { n: dueCount }) + '</span>' : '') +
            accHtml +
            '<span class="lesson-meta" id="les-meta-' + lesson.id + '">' + t("common.loading") + '</span>' +
          '</div>' +
          (reviewLabel ? '<div class="lesson-due-label">' + reviewLabel + '</div>' : '') +
          '<div class="progress-mini-wrap" id="les-prog-wrap-' + lesson.id + '" style="display:none">' +
            '<div class="progress-mini"><div class="progress-mini-fill" id="les-prog-fill-' + lesson.id + '" style="transform:scaleX(0)"></div></div>' +
            '<span class="progress-mini-text" id="les-prog-text-' + lesson.id + '"></span>' +
          '</div>' +
        '</div>' +
        // One fixed-width slot for the badges, so every row's progress bar ends at the same x.
        '<div class="lesson-badges">' +
          '<span class="format-badge ' + lesson.format + '">' + formatLabel(lesson.format) + '</span>' +
        '</div>' +
        // Edit and delete behind one ⋯: two always-visible buttons took a third of a phone row.
        (state.selectMode
          ? ''
          : '<div class="dropdown-wrap lesson-menu">' +
              '<button class="icon-btn" title="' + t("common.moreOptions") + '" aria-label="' + t("common.moreOptions") + '" aria-haspopup="menu" data-les-menu>' + ICON_MORE + '</button>' +
              '<div class="dropdown-menu hidden" role="menu">' +
                '<button class="dropdown-item" role="menuitem" data-les-edit="' + lesson.id + '">' + ICON_EDIT + t("common.edit") + '</button>' +
                '<button class="dropdown-item danger" role="menuitem" data-les-del="' + lesson.id + '">' + ICON_DELETE + t("common.delete") + '</button>' +
              '</div>' +
            '</div>');
      onLongPress(item, function() {
        if (!state.selectMode) setSelectMode(true);
        if (state.selectedLessonIds.indexOf(lesson.id) === -1) toggleLessonSelection(lesson.id);
      });
      item.addEventListener("click", function(e) {
        if (state.selectMode) { toggleLessonSelection(lesson.id); return; }
        if (e.target.closest(".lesson-menu")) return;
        openLesson(lesson.id);
      });
      if (!state.selectMode) {
        item.querySelector("[data-les-menu]").addEventListener("click", function(e) {
          e.stopPropagation();
          toggleLessonMenu(e.currentTarget);
        });
        item.querySelector("[data-les-edit]").addEventListener("click", function(e) {
          e.stopPropagation();
          closeAllDropdowns();
          openEditLesson(lesson.id);
        });
        item.querySelector("[data-les-del]").addEventListener("click", function(e) {
          e.stopPropagation();
          closeAllDropdowns();
          confirmDelete(t("confirm.deleteLesson", { title: lesson.title }), function() {
            store.deleteLesson(lesson.id).then(renderLessons);
          });
        });
      }
      list.appendChild(item);
      // The server sends card_count; the offline store counts.
      if (typeof lesson.card_count === "number") setLessonCardCount(lesson.id, lesson.card_count);
      else store.getCards(lesson.id).then(function(cards) { setLessonCardCount(lesson.id, cards.length); });
    });
    // Every bar in one request: a request per lesson, plus one for its whole card list just
    // to print the count, was a hundred for a fifty-lesson book.
    store.getLessonsProgress(filtered.map(function(l) { return l.id; })).then(function(map) {
      Object.keys(map).forEach(function(id) { setLessonProgress(id, map[id]); });
      setLessonChapterStats(chapters, map);
      _renderClassHead(filtered, dueInfo, map);
    }).catch(function() {});
  });
}

// Brainscape's deck mastery bar: mastered, known, learning, new, left to right. The memory
// states come from the scheduler, so this shows long-term progress, which the manual Know It
// flag (now in the tooltip, to keep the label on one line on a phone) does not.
var MASTERY_ORDER = ["mastered", "known", "learning"];

function renderMasteryBar(wrap, p) {
  var m = p.mastery, total = inStudyTotal(p) || p.total;
  // 239 of 240 would round to 100% beside a deck that is wholly mastered.
  var pct = m.mastered >= total ? 100 : Math.min(99, Math.round(m.mastered / total * 100));
  var tip = t("mastery.tooltip", { mastered: m.mastered, remembered: m.known, learning: m.learning, fresh: m.new, flagged: p.known, total: total });
  wrap.innerHTML =
    '<div class="mastery-bar" role="img" aria-label="' + escHtml(tip) + '">' +
      MASTERY_ORDER.map(function(k) {
        return m[k] ? '<i class="mastery-' + k + '" style="width:' + (m[k] / total * 100).toFixed(2) + '%"></i>' : '';
      }).join('') +
    '</div>' +
    '<span class="progress-mini-text" title="' + escHtml(tip) + '">' +
      escHtml(t("mastery.text", { pct: pct })) + '</span>';
}

function _applyLessonAccuracy(accMap) {
  Object.keys(accMap).forEach(function(lid) {
    var acc = accMap[lid];
    if (acc.total === 0) return;
    var el = document.getElementById("les-acc-" + lid);
    if (!el) return;
    el.textContent = acc.pct + "%";
    el.classList.remove("hidden", "acc-high", "acc-mid", "acc-low");
    el.classList.add(acc.pct >= 70 ? "acc-high" : acc.pct >= 40 ? "acc-mid" : "acc-low");
  });
}

(function initLessonSlicerBar() {
  var bar = document.getElementById("lesson-slicer-bar");
  if (!bar) return;
  bar.addEventListener("click", function(e) {
    var btn = e.target.closest(".pill");
    if (!btn) return;
    state.lessonFilter = btn.dataset.filter;
    bar.querySelectorAll(".pill").forEach(function(b) {
      b.classList.toggle("active", b.dataset.filter === state.lessonFilter);
    });
    _renderLessonItems(state.currentClassLessons, state._lessonAccuracyMap);
  });
}());

/* ============================
   MULTI-LESSON SELECTION
   ============================ */

// Long-press a class, lesson or card to start selecting. On phones the Select button sits
// behind the ⋮ menu (or is hidden), and long-press is the gesture people already expect.
// Touch only: mouse users keep the Select button and the X shortcut.
var LONG_PRESS_MS = 500;
var LONG_PRESS_SLOP_PX = 10;   // more movement than this is a scroll, not a press

// Swallows the click that ends a long-press. Kept on the document, not on the pressed
// element: a card long-press re-renders the list to show checkboxes, so the click lands
// on a brand-new element that knows nothing of the press -- and toggled the card straight
// back off. Every new touch clears it, so a press that produced no click (iOS often sends
// none) cannot swallow the next ordinary tap.
var longPressSwallowClick = false;
document.addEventListener("touchstart", function() { longPressSwallowClick = false; }, { capture: true, passive: true });
document.addEventListener("click", function(e) {
  if (!longPressSwallowClick) return;
  longPressSwallowClick = false;
  e.preventDefault();
  e.stopImmediatePropagation();
}, true);

function onLongPress(el, handler) {
  var timer = null, startX = 0, startY = 0, fired = false;
  function cancel() { if (timer) { clearTimeout(timer); timer = null; } }
  el.addEventListener("touchstart", function(e) {
    cancel();
    fired = false;
    if (e.touches.length !== 1) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    timer = setTimeout(function() {
      timer = null;
      fired = true;
      longPressSwallowClick = true;
      haptic("select");
      handler();
    }, LONG_PRESS_MS);
  }, { passive: true });
  el.addEventListener("touchmove", function(e) {
    if (!timer) return;
    var tch = e.touches[0];
    if (Math.abs(tch.clientX - startX) > LONG_PRESS_SLOP_PX || Math.abs(tch.clientY - startY) > LONG_PRESS_SLOP_PX) cancel();
  }, { passive: true });
  el.addEventListener("touchend", cancel);
  el.addEventListener("touchcancel", cancel);
  // Android opens a context menu on long-press; the press is ours.
  el.addEventListener("contextmenu", function(e) { if (fired || timer) e.preventDefault(); });
}

function setSelectMode(on) {
  state.selectMode = on;
  state.selectedLessonIds = [];
  document.getElementById("lesson-select-bar").classList.toggle("hidden", !on);
  document.getElementById("btn-select-lessons").classList.toggle("active", on);
  document.getElementById("select-all-lessons").checked = false;

  // Update existing items in-place — no full re-render needed
  document.querySelectorAll("#lesson-list .lesson-item").forEach(function(item) {
    item.classList.remove("selected");
    var existing = item.querySelector(".lesson-check");
    if (on && !existing) {
      var check = document.createElement("input");
      check.type = "checkbox";
      check.className = "lesson-check";
      item.insertBefore(check, item.firstChild);
    } else if (!on && existing) {
      existing.remove();
    }
  });

  updateSelectBar();
}

function toggleLessonSelection(lessonId) {
  var idx = state.selectedLessonIds.indexOf(lessonId);
  if (idx === -1) state.selectedLessonIds.push(lessonId);
  else state.selectedLessonIds.splice(idx, 1);
  // Update only the affected item — no full re-render needed
  var item = document.querySelector('[data-lesson-id="' + lessonId + '"]');
  if (item) {
    var nowSelected = state.selectedLessonIds.indexOf(lessonId) !== -1;
    item.classList.toggle("selected", nowSelected);
    var check = item.querySelector(".lesson-check");
    if (check) check.checked = nowSelected;
  }
  updateSelectBar();
}

function updateSelectBar() {
  var n = state.selectedLessonIds.length;
  document.getElementById("select-count").textContent = t("common.nSelected", { n: n });
  document.getElementById("btn-study-selected").disabled = n === 0;
  document.getElementById("btn-delete-selected-lessons").disabled = n === 0;
  var total = (state.currentClassLessons || []).length;
  document.getElementById("select-all-lessons").checked = total > 0 && n === total;
}

document.getElementById("btn-select-lessons").addEventListener("click", function() {
  setSelectMode(!state.selectMode);
});

/* ============================
   HOME MULTI-CLASS SELECTION
   ============================ */

function setHomeSelectMode(on) {
  state.homeSelectMode = on;
  state.selectedClassIds = [];
  var bar = document.getElementById("home-select-bar");
  if (bar) bar.classList.toggle("hidden", !on);
  var btn = document.getElementById("btn-select-classes");
  if (btn) btn.classList.toggle("active", on);
  var allCheck = document.getElementById("select-all-classes");
  if (allCheck) allCheck.checked = false;
  _syncClassSelectionUI();
}

// Checkboxes and the selected state on the rendered class cards, from state.
function _syncClassSelectionUI() {
  var on = state.homeSelectMode;
  document.querySelectorAll("#class-list [data-class-id]").forEach(function(card) {
    var selected = on && state.selectedClassIds.indexOf(card.dataset.classId) !== -1;
    card.classList.toggle("selected", selected);
    var existing = card.querySelector(".lesson-check");
    if (on && !existing) {
      existing = document.createElement("input");
      existing.type = "checkbox";
      existing.className = "lesson-check";
      if (card.classList.contains("class-list-row")) {
        var colorbar = card.querySelector(".class-list-colorbar");
        card.insertBefore(existing, colorbar ? colorbar.nextSibling : card.firstChild);
      } else {
        card.insertBefore(existing, card.firstChild);
      }
    } else if (!on && existing) {
      existing.remove();
      existing = null;
    }
    if (existing) existing.checked = selected;
  });
  updateHomeSelectBar();
}

function longPressSelectClass(classId) {
  if (!state.homeSelectMode) setHomeSelectMode(true);
  if (state.selectedClassIds.indexOf(classId) === -1) toggleClassSelection(classId);
}

function toggleClassSelection(classId) {
  var idx = state.selectedClassIds.indexOf(classId);
  if (idx === -1) state.selectedClassIds.push(classId);
  else state.selectedClassIds.splice(idx, 1);
  // Scoped to the home list: the sidebar's class links carry data-class-id too and come first.
  var card = document.querySelector('#class-list [data-class-id="' + classId + '"]');
  if (card) {
    var nowSelected = state.selectedClassIds.indexOf(classId) !== -1;
    card.classList.toggle("selected", nowSelected);
    var check = card.querySelector(".lesson-check");
    if (check) check.checked = nowSelected;
  }
  updateHomeSelectBar();
}

function updateHomeSelectBar() {
  var n = state.selectedClassIds.length;
  var countEl = document.getElementById("home-select-count");
  if (countEl) countEl.textContent = t("home.classesSelectedCount", { n: n });
  var studyBtn = document.getElementById("btn-study-classes");
  if (studyBtn) studyBtn.disabled = n === 0;
  var exportBtn = document.getElementById("btn-export-classes");
  if (exportBtn) exportBtn.disabled = n === 0;
  var archiveBtn = document.getElementById("btn-archive-classes");
  if (archiveBtn) archiveBtn.disabled = n === 0;
  var total = document.querySelectorAll("#class-list [data-class-id]").length;
  var allCheck = document.getElementById("select-all-classes");
  if (allCheck) allCheck.checked = total > 0 && n === total;
}

document.getElementById("btn-select-classes").addEventListener("click", function() {
  setHomeSelectMode(!state.homeSelectMode);
});

document.getElementById("btn-select-classes-cancel").addEventListener("click", function() {
  setHomeSelectMode(false);
});

document.getElementById("select-all-classes").addEventListener("change", function() {
  if (this.checked) {
    state.selectedClassIds = Array.from(document.querySelectorAll("#class-list [data-class-id]"))
      .map(function(card) { return card.dataset.classId; });
  } else {
    state.selectedClassIds = [];
  }
  document.querySelectorAll("#class-list [data-class-id]").forEach(function(card) {
    var sel = state.selectedClassIds.indexOf(card.dataset.classId) !== -1;
    card.classList.toggle("selected", sel);
    var check = card.querySelector(".lesson-check");
    if (check) check.checked = sel;
  });
  updateHomeSelectBar();
});

document.getElementById("btn-study-classes").addEventListener("click", function() {
  var ids = state.selectedClassIds.slice();
  if (ids.length === 0) return;
  Promise.all(ids.map(function(id) { return store.getLessons(id); }))
    .then(function(lessonArrays) {
      var allLessons = lessonArrays.reduce(function(acc, arr) { return acc.concat(arr); }, []);
      if (allLessons.length === 0) {
        showToast(t("alert.noLessonsInSelectedClasses"));
        return;
      }
      var lessonIds = allLessons.map(function(l) { return l.id; });
      var n = ids.length;
      setHomeSelectMode(false);
      openSetup({
        lessonIds: lessonIds,
        lessons: allLessons,
        returnScreen: "home",
        title: t("home.classesSelectedCount", { n: n })
      });
    });
});

document.getElementById("btn-export-classes").addEventListener("click", function() {
  var ids = state.selectedClassIds.slice();
  if (ids.length === 0) return;
  downloadFromApi("/api/export/flashcards?classIds=" + encodeURIComponent(ids.join(",")));
});

document.getElementById("btn-archive-classes").addEventListener("click", function() {
  var ids = state.selectedClassIds.slice();
  if (ids.length === 0) return;
  confirmAction(t("confirm.archiveClasses", { n: ids.length }), function() {
    Promise.all(ids.map(function(id) { return store.updateClass(id, { archived: 1 }); }))
      .then(function() {
        setHomeSelectMode(false);
        renderHome();
        showToast(t("toast.archivedMany", { n: ids.length }));
      })
      .catch(function() { showToast(t("alert.archiveClassesFailed"), "error"); });
  }, "archive");
});

var ICON_CLOSE_16 = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>';

function setCardSelectMode(on) {
  state.cardSelectMode = on;
  state.selectedCardIds = [];
  document.getElementById("btn-select-cards").classList.toggle("active", on);
  var toolbar = document.getElementById("lesson-toolbar");
  if (on) {
    toolbar.innerHTML =
      '<div class="select-bar">' +
        '<div class="select-bar-head">' +
          '<button type="button" class="btn btn-ghost select-bar-close" id="btn-card-select-cancel" title="' + escHtml(t("common.cancel")) + '" aria-label="' + escHtml(t("common.cancel")) + '">' + ICON_CLOSE_16 + '</button>' +
          '<span id="card-select-count" class="select-count">' + escHtml(t("common.zeroSelected")) + '</span>' +
          '<label class="select-all-label">' +
            '<input type="checkbox" id="select-all-cards"> ' + escHtml(t("common.selectAll")) +
          '</label>' +
        '</div>' +
        '<div class="select-bar-actions">' +
          '<button class="btn btn-sm btn-danger" id="btn-delete-selected-cards" disabled>' + escHtml(t("common.deleteSelected")) + '</button>' +
          (typeof store.moveCards === "function"
            ? '<button class="btn btn-sm btn-primary" id="btn-move-selected-cards" disabled>' + escHtml(t("move.open")) + '</button>' : "") +
        '</div>' +
      '</div>';
    toolbar.style.display = "";
    document.getElementById("btn-card-select-cancel").addEventListener("click", function() {
      setCardSelectMode(false);
      renderCards();
    });
    document.getElementById("select-all-cards").addEventListener("change", function() {
      if (this.checked) {
        state.selectedCardIds = (state.currentLessonCards || []).map(function(c) { return c.id; });
      } else {
        state.selectedCardIds = [];
      }
      document.querySelectorAll("#card-list .card-item").forEach(function(item) {
        var sel = state.selectedCardIds.indexOf(item.dataset.cardId) !== -1;
        item.classList.toggle("selected", sel);
        var check = item.querySelector(".lesson-check");
        if (check) check.checked = sel;
      });
      updateCardSelectBar();
    });
    var moveBtn = document.getElementById("btn-move-selected-cards");
    if (moveBtn) moveBtn.addEventListener("click", function() {
      if (state.selectedCardIds.length) openMoveCards(state.selectedCardIds.slice());
    });
    document.getElementById("btn-delete-selected-cards").addEventListener("click", function() {
      var ids = state.selectedCardIds.slice();
      if (ids.length === 0) return;
      confirmDelete(
        t("confirm.deleteSelectedCards", { n: ids.length }),
        function() {
          Promise.all(ids.map(function(id) {
            return store.deleteCard(id, state.currentLesson.id);
          })).then(function() { setCardSelectMode(false); renderCards(); })
            .catch(function() { setCardSelectMode(false); renderCards(); });
        }
      );
    });
  } else {
    toolbar.innerHTML = "";
    toolbar.style.display = "none";
  }
}

// "Move to…" in the card Select bar: class first, then a lesson of the same format in it. The
// current class is preselected, so moving within it is one choice. The server moves only cards
// the learner made (a KnowledgeApp card would be put back by the next sync) and keeps their
// review history; the toast says how many stayed.
function openMoveCards(ids) {
  var classSel = document.getElementById("move-class");
  var lessonSel = document.getElementById("move-lesson");
  var go = document.getElementById("btn-move-cards");
  var hint = document.getElementById("move-hint");
  var from = state.currentLesson;
  document.getElementById("modal-move-title").textContent = t("move.title", { n: ids.length });
  function fillLessons() {
    lessonSel.innerHTML = "";
    go.disabled = true;
    store.getLessons(classSel.value).then(function(lessons) {
      var fit = lessons.filter(function(l) { return l.format === from.format && l.id !== from.id; });
      lessonSel.innerHTML = fit.map(function(l) {
        return '<option value="' + escHtml(l.id) + '">' + escHtml(l.title) + "</option>";
      }).join("");
      hint.textContent = t(fit.length ? "move.hint" : "move.noLesson");
      go.disabled = !fit.length;
    }).catch(function() { hint.textContent = t("move.failed"); });
  }
  store.getClasses().then(function(classes) {
    classSel.innerHTML = classes.filter(function(c) { return !c.archived || c.id === from.class_id; }).map(function(c) {
      return '<option value="' + escHtml(c.id) + '"' + (c.id === from.class_id ? " selected" : "") + ">" + escHtml(c.name) + "</option>";
    }).join("");
    classSel.onchange = fillLessons;
    fillLessons();
    openModal("move");
  }).catch(function() { showToast(t("move.failed"), "error"); });
  go.onclick = function() {
    if (!lessonSel.value) return;
    var title = lessonSel.options[lessonSel.selectedIndex].text;
    go.disabled = true;
    store.moveCards(ids, lessonSel.value).then(function(r) {
      closeModal("move");
      setCardSelectMode(false);
      renderCards();
      var msg = t("move.done", { n: r.moved, lesson: title });
      if (r.linked) msg += " " + t("move.linkedStay", { n: r.linked });
      showToast(msg);
    }).catch(function() { go.disabled = false; showToast(t("move.failed"), "error"); });
  };
}

function toggleCardSelection(cardId) {
  var idx = state.selectedCardIds.indexOf(cardId);
  if (idx === -1) state.selectedCardIds.push(cardId);
  else state.selectedCardIds.splice(idx, 1);
  var item = document.querySelector('[data-card-id="' + cardId + '"]');
  if (item) {
    var sel = state.selectedCardIds.indexOf(cardId) !== -1;
    item.classList.toggle("selected", sel);
    var check = item.querySelector(".lesson-check");
    if (check) check.checked = sel;
  }
  updateCardSelectBar();
}

function updateCardSelectBar() {
  var n = state.selectedCardIds.length;
  var countEl = document.getElementById("card-select-count");
  var deleteBtn = document.getElementById("btn-delete-selected-cards");
  var allCheck = document.getElementById("select-all-cards");
  if (countEl) countEl.textContent = t("common.nSelected", { n: n });
  if (deleteBtn) deleteBtn.disabled = n === 0;
  var moveBtn = document.getElementById("btn-move-selected-cards");
  if (moveBtn) moveBtn.disabled = n === 0;
  var total = (state.currentLessonCards || []).length;
  if (allCheck) allCheck.checked = total > 0 && n === total;
}

document.getElementById("btn-lesson-select-menu").addEventListener("click", function() {
  document.getElementById("btn-select-cards").click();
});

document.getElementById("btn-select-cards").addEventListener("click", function() {
  setCardSelectMode(!state.cardSelectMode);
  renderCards();
});

document.getElementById("btn-select-cancel").addEventListener("click", function() {
  setSelectMode(false);
});

document.getElementById("select-all-lessons").addEventListener("change", function() {
  if (this.checked) {
    state.selectedLessonIds = (state.currentClassLessons || []).map(function(l) { return l.id; });
  } else {
    state.selectedLessonIds = [];
  }
  // Update items in-place — no full re-render needed
  document.querySelectorAll("#lesson-list .lesson-item").forEach(function(item) {
    var lessonId = item.dataset.lessonId;
    var sel = state.selectedLessonIds.indexOf(lessonId) !== -1;
    item.classList.toggle("selected", sel);
    var check = item.querySelector(".lesson-check");
    if (check) check.checked = sel;
  });
  updateSelectBar();
});

// The class screen's one action: every lesson in Study Setup, as if all were selected, so
// Interleaved is offered. "+ Lesson" moved into ⋮; lessons mostly arrive from KnowledgeApp.
document.getElementById("btn-study-class").addEventListener("click", function() {
  var lessons = state.currentClassLessons || [];
  if (!state.currentClass || !lessons.length) return;
  openSetup({
    lessonIds: lessons.map(function(l) { return l.id; }),
    lessons: lessons,
    returnScreen: "class",
    title: state.currentClass.name
  });
});

document.getElementById("btn-study-selected").addEventListener("click", function() {
  var ids = state.selectedLessonIds.slice();
  if (ids.length === 0) return;
  var lessons = (state.currentClassLessons || []).filter(function(l) {
    return ids.indexOf(l.id) !== -1;
  });
  openSetup({
    lessonIds: ids,
    lessons: lessons,
    returnScreen: "class",
    title: lessons.length + " lessons selected"
  });
});

document.getElementById("btn-delete-selected-lessons").addEventListener("click", function() {
  var ids = state.selectedLessonIds.slice();
  if (ids.length === 0) return;
  confirmDelete(
    t("confirm.deleteSelectedLessons", { n: ids.length }),
    function() {
      Promise.all(ids.map(function(id) { return store.deleteLesson(id); }))
        .then(function() { setSelectMode(false); renderLessons(); })
        .catch(function() { setSelectMode(false); renderLessons(); });
    }
  );
});

/* ============================
   LESSON FORM MODAL
   ============================ */

var FORMAT_HINT_KEYS = {
  "term-def":   "lesson.hintTermDef",
  "mcq":        "lesson.hintMcq",
  "true-false": "lesson.hintTrueFalse",
  "image-def":  "lesson.hintImageDef"
};

function initLessonFormatPicker(selectedFormat) {
  var picker = document.getElementById("lesson-format-picker");
  picker.querySelectorAll(".pill").forEach(function(p) {
    p.classList.toggle("active", p.dataset.value === selectedFormat);
    if (p.dataset.value === "image-def") p.style.display = IS_SERVER ? "" : "none";
  });
  document.getElementById("format-hint").textContent = FORMAT_HINT_KEYS[selectedFormat] ? t(FORMAT_HINT_KEYS[selectedFormat]) : "";
}

document.getElementById("lesson-format-picker").addEventListener("click", function(e) {
  var pill = e.target.closest(".pill");
  if (!pill) return;
  this.querySelectorAll(".pill").forEach(function(p) { p.classList.remove("active"); });
  pill.classList.add("active");
  document.getElementById("format-hint").textContent = t(FORMAT_HINT_KEYS[pill.dataset.value]);
});

function openNewLesson() {
  document.getElementById("lesson-format-picker").querySelectorAll(".pill").forEach(function(p) {
    p.disabled = false;
    p.style.pointerEvents = "";
    p.style.opacity = "";
  });
  state.editingLessonId = null;
  document.getElementById("modal-lesson-title").textContent = t("lesson.newLesson");
  document.getElementById("lesson-title-input").value = "";
  initLessonFormatPicker("term-def");
  openModal("lesson");
  document.getElementById("lesson-title-input").focus();
}

function openEditLesson(lessonId) {
  var all = IS_SERVER
    ? state.currentClassLessons
    : JSON.parse(localStorage.getItem("fc-lessons") || "[]");
  var lesson = all.find(function(l) { return l.id === lessonId; });
  if (!lesson) return;
  state.editingLessonId = lessonId;
  document.getElementById("modal-lesson-title").textContent = t("lesson.editLesson");
  document.getElementById("lesson-title-input").value = lesson.title;
  initLessonFormatPicker(lesson.format);
  // Lock format for existing lessons
  document.getElementById("lesson-format-picker").querySelectorAll(".pill").forEach(function(p) {
    p.disabled = true;
    p.style.pointerEvents = "none";
    p.style.opacity = p.dataset.value === lesson.format ? "1" : "0.4";
  });
  openModal("lesson");
}

// Mirrors server/routes/classes.js's normalizeTags() exactly — trim/lowercase/dedupe/cap
// at 10, applied to whatever tags end up in local storage too (not just the server path),
// since LocalStorageAdapter has no separate authoritative validation layer of its own.
function normalizeTagsArray(tags) {
  var seen = [];
  (tags || []).forEach(function(tag) {
    if (typeof tag !== "string") return;
    var t = tag.trim().toLowerCase();
    if (t && seen.indexOf(t) === -1) seen.push(t);
  });
  return seen.slice(0, 10);
}

function parseTagsInput(value) {
  return normalizeTagsArray(value.split(","));
}

document.getElementById("btn-save-lesson").addEventListener("click", function() {
  var title = document.getElementById("lesson-title-input").value.trim();
  if (!title) { showFieldError(document.getElementById("lesson-title-input"), t("validate.enterLessonTitle")); return; }
  var activePill = document.querySelector("#lesson-format-picker .pill.active");
  var format = activePill ? activePill.dataset.value : "term-def";
  // Re-enable pills after submit
  document.getElementById("lesson-format-picker").querySelectorAll(".pill").forEach(function(p) {
    p.disabled = false;
    p.style.pointerEvents = "";
    p.style.opacity = "";
  });
  withBusy(this, function() {
    var p;
    if (state.editingLessonId) {
      p = store.updateLesson(state.editingLessonId, { title: title });
    } else {
      p = store.createLesson({ classId: state.currentClass.id, title: title, format: format });
    }
    return p.then(function() {
      closeModal("lesson");
      renderLessons();
    });
  });
});

document.getElementById("btn-new-lesson").addEventListener("click", openNewLesson);

/* ============================
   LESSON DETAIL — Card List
   ============================ */

function openLesson(lessonId) {
  var all = IS_SERVER
    ? state.currentClassLessons
    : JSON.parse(localStorage.getItem("fc-lessons") || "[]");
  var lesson = all.find(function(l) { return l.id === lessonId; });
  if (!lesson) return;
  state.currentLesson = lesson;
  document.getElementById("lesson-detail-title").textContent = lesson.title;
  document.getElementById("btn-bulk-add").style.display = lesson.format === "image-def" ? "none" : "";
  var _countBadge = document.getElementById("lesson-card-count");
  if (_countBadge) _countBadge.classList.add("hidden");
  setCardSelectMode(false); // resets state + toolbar; renderCards() below handles the re-render
  renderCards();
  showScreen("lesson");
  saveScreenState("lesson", state.currentClass && state.currentClass.id, lessonId);
}

/* ---- KnowledgeApp changes review screen ---- */

function renderUpstreamIndicators(classes) {
  setUpstreamCount(IS_SERVER ? classes.reduce(function(sum, c) { return sum + (c.upstream_count || 0); }, 0) : 0);
}

// The sidebar badge and home banner, kept current as cards are reviewed rather than only when
// Home re-renders.
function setUpstreamCount(count) {
  var n = state.upstreamCount = Math.max(0, count);
  var badge = document.getElementById("sidebar-upstream-badge");
  var banner = document.getElementById("home-upstream-banner");
  badge.textContent = n;
  badge.classList.toggle("hidden", n === 0);
  document.getElementById("home-upstream-banner-text").textContent = t("upstream.bannerText", { n: n });
  banner.classList.toggle("hidden", n === 0);
}

function openUpstreamScreen() {
  state.upstreamFilter = "all";
  state.upstreamClass = null;
  setPillGroup("upstream-filter", "all");
  document.getElementById("upstream-status").classList.add("hidden");
  showScreen("upstream");
  renderUpstream();
}

function openVocabularyScreen() {
  showScreen("vocabulary");
  refreshVocabularyQueue(true);
}

// As long as an action toast stays up (showToast), so Undo is never shown for a word already gone.
var VOCABULARY_UNDO_MS = 8000;

function updateVocabularyBadge(count) {
  var badge = document.getElementById("sidebar-vocabulary-badge");
  badge.textContent = count;
  badge.classList.toggle("hidden", count === 0);
  badge.setAttribute("aria-label", t("vocabulary.pendingCount", { n: count }));
}

function refreshVocabularyQueue(showLoading) {
  var loading = document.getElementById("vocabulary-loading");
  var error = document.getElementById("vocabulary-error");
  if (showLoading) {
    loading.classList.remove("hidden");
    error.classList.add("hidden");
    document.getElementById("vocabulary-empty").classList.add("hidden");
    document.getElementById("vocabulary-list").innerHTML = "";
  }
  return store.getVocabularyRequests().then(function(result) {
    state.vocabularyRequests = result.requests || [];
    updateVocabularyBadge(state.vocabularyRequests.length);
    renderVocabularyQueue();
  }).catch(function(err) {
    if (!showLoading) return;
    loading.classList.add("hidden");
    error.querySelector("p").textContent = err.message;
    error.classList.remove("hidden");
  });
}

function renderVocabularyQueue() {
  document.getElementById("vocabulary-loading").classList.add("hidden");
  document.getElementById("vocabulary-error").classList.add("hidden");
  var list = document.getElementById("vocabulary-list");
  list.innerHTML = "";
  var requests = state.vocabularyRequests || [];
  document.getElementById("vocabulary-empty").classList.toggle("hidden", requests.length !== 0);
  // Empty, the empty state says what the page is for and how words get here; the intro would repeat it.
  document.getElementById("vocabulary-intro").classList.toggle("hidden", requests.length === 0);
  document.getElementById("vocabulary-count").textContent = requests.length;
  document.getElementById("vocabulary-waiting").textContent = t("vocabulary.waiting", { n: requests.length });
  requests.forEach(function(request) {
    var item = document.createElement("article");
    item.className = "vocabulary-request";
    var word = document.createElement("h3");
    word.className = "vocabulary-request-word";
    word.textContent = request.selected_text;
    item.appendChild(word);
    if (request.context_text) {
      var context = document.createElement("p");
      context.className = "vocabulary-request-context";
      vocabularyContextNodes(request.context_text, request.selected_text).forEach(function(n) { context.appendChild(n); });
      item.appendChild(context);
    }
    if (request.source_class_name || request.source_lesson_title) {
      var source = document.createElement("p");
      source.className = "vocabulary-request-source";
      source.textContent = t("vocabulary.source", {
        class: request.source_class_name || "",
        lesson: request.source_lesson_title || ""
      });
      item.appendChild(source);
    }
    var remove = document.createElement("button");
    remove.type = "button";
    remove.className = "icon-btn danger vocabulary-request-delete";
    remove.setAttribute("aria-label", t("vocabulary.deleteWord", { word: request.selected_text }));
    remove.title = remove.getAttribute("aria-label");
    remove.innerHTML = ICON_DELETE;
    remove.addEventListener("click", function() { removeVocabularyRequest(request); });
    item.appendChild(remove);
    list.appendChild(item);
  });
}

// The saved word inside its sentence, marked, so the sense KnowledgeApp will define stands out.
function vocabularyContextNodes(context, word) {
  var key = String(word || "").trim().toLowerCase();
  var at = key ? context.toLowerCase().indexOf(key) : -1;
  if (at < 0) return [document.createTextNode(context)];
  var mark = document.createElement("mark");
  mark.textContent = context.slice(at, at + key.length);
  return [document.createTextNode(context.slice(0, at)), mark, document.createTextNode(context.slice(at + key.length))];
}

// Deleting asks nothing: the word leaves the list at once and is deleted when the toast's
// Undo has gone unused, so a slip costs one tap instead of a dialog for every delete.
function removeVocabularyRequest(request) {
  var restore = false;
  state.vocabularyRequests = (state.vocabularyRequests || []).filter(function(r) { return r.id !== request.id; });
  updateVocabularyBadge(state.vocabularyRequests.length);
  renderVocabularyQueue();
  showToast(t("vocabulary.removed", { word: request.selected_text }), "", {
    label: t("undo.button"),
    run: function() { restore = true; refreshVocabularyQueue(false); }
  });
  setTimeout(function() {
    if (restore) return;
    store.deleteVocabularyRequest(request.id).catch(function(err) {
      showToast(err.code === "alreadyFetched" ? t("vocabulary.alreadyFetched")
        : t("vocabulary.deleteError", { message: err.message }), "error");
      refreshVocabularyQueue(false);
    });
  }, VOCABULARY_UNDO_MS);
}

function openAddVocabularyModal() {
  document.getElementById("vocabulary-add-word").value = "";
  document.getElementById("vocabulary-add-context").value = "";
  document.getElementById("vocabulary-add-error").classList.add("hidden");
  openModal("vocabulary-add");
  document.getElementById("vocabulary-add-word").focus();
}

function addVocabularyRequest() {
  var wordInput = document.getElementById("vocabulary-add-word");
  var contextInput = document.getElementById("vocabulary-add-context");
  var error = document.getElementById("vocabulary-add-error");
  var word = wordInput.value.trim();
  if (!word) {
    error.textContent = t("vocabulary.enterWord");
    error.classList.remove("hidden");
    wordInput.focus();
    return;
  }

  var button = document.getElementById("btn-vocabulary-add-save");
  button.disabled = true;
  store.saveVocabulary({ selected_text: word, context_text: contextInput.value.trim() }).then(function() {
    closeModal("vocabulary-add");
    return refreshVocabularyQueue(true);
  }).catch(function(err) {
    error.textContent = err.code === "duplicateWordQueued" || err.code === "duplicateWordFetched"
      ? t(err.code === "duplicateWordQueued" ? "vocabulary.duplicatePending" : "vocabulary.duplicateFetched", { word: word })
      : t("vocabulary.addError", { message: err.message });
    error.classList.remove("hidden");
  }).then(function() {
    button.disabled = false;
  });
}

function renderUpstream() {
  var loading = document.getElementById("upstream-loading");
  loading.classList.remove("hidden");
  store.getUpstreamChanges().then(function(res) {
    state.upstreamData = res;
    setUpstreamCount(res.count.total);
    loading.classList.add("hidden");
    showUpstreamData();
  }).catch(function(err) {
    loading.classList.add("hidden");
    document.getElementById("upstream-body").classList.add("hidden");
    document.getElementById("upstream-empty").classList.add("hidden");
    var errEl = document.getElementById("upstream-error");
    errEl.querySelector("p").textContent = err.message;
    errEl.classList.remove("hidden");
  });
}

function showUpstreamData() {
  var empty = state.upstreamData.count.total === 0;
  document.getElementById("upstream-error").classList.add("hidden");
  document.getElementById("upstream-empty").classList.toggle("hidden", !empty);
  document.getElementById("upstream-body").classList.toggle("hidden", empty);
  if (!empty) renderUpstreamList();
}

function upstreamFilteredCards() {
  var f = state.upstreamFilter || "all";
  var cls = state.upstreamClass;
  return state.upstreamData.cards.filter(function(c) {
    return (f === "all" || c.upstream_change === f) && (!cls || c.class_id === cls);
  });
}

// Largest first: with hundreds of changes the list alone hides which class took the hit.
function upstreamClassSummary(cards) {
  var byId = {};
  var rows = [];
  cards.forEach(function(c) {
    var row = byId[c.class_id];
    if (!row) {
      row = byId[c.class_id] = { class_id: c.class_id, class_name: c.class_name, updated: 0, deleted: 0, total: 0 };
      rows.push(row);
    }
    if (c.upstream_change === "deleted") row.deleted++; else row.updated++;
    row.total++;
  });
  return rows.sort(function(a, b) {
    return b.total - a.total || String(a.class_name).localeCompare(String(b.class_name));
  });
}

function renderUpstreamClasses() {
  var rows = upstreamClassSummary(state.upstreamData.cards);
  if (state.upstreamClass && !rows.some(function(r) { return r.class_id === state.upstreamClass; }))
    state.upstreamClass = null;
  var wrap = document.getElementById("upstream-classes");
  wrap.innerHTML = "";
  wrap.classList.toggle("hidden", rows.length < 2);
  if (rows.length < 2) return;
  var heading = document.createElement("p");
  heading.className = "upstream-classes-title";
  heading.textContent = t("upstream.byClass");
  wrap.appendChild(heading);
  rows.forEach(function(row) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "upstream-class-row" + (state.upstreamClass === row.class_id ? " active" : "");
    btn.setAttribute("aria-pressed", state.upstreamClass === row.class_id ? "true" : "false");
    var name = document.createElement("span");
    name.className = "upstream-class-name";
    name.textContent = row.class_name;
    var counts = document.createElement("span");
    counts.className = "upstream-class-counts";
    var parts = [];
    if (row.updated) parts.push(t("upstream.classUpdated", { n: row.updated }));
    if (row.deleted) parts.push(t("upstream.classRemoved", { n: row.deleted }));
    counts.textContent = parts.join(" · ");
    btn.appendChild(name);
    btn.appendChild(counts);
    btn.addEventListener("click", function() {
      state.upstreamClass = state.upstreamClass === row.class_id ? null : row.class_id;
      renderUpstreamList();
    });
    wrap.appendChild(btn);
  });
}

function renderUpstreamList() {
  var count = state.upstreamData.count;
  document.getElementById("upstream-summary").textContent =
    t("upstream.summary", { n: count.total, updated: count.updated, deleted: count.deleted });
  renderUpstreamClasses();
  var cards = upstreamFilteredCards();
  var list = document.getElementById("upstream-list");
  list.innerHTML = "";
  var groups = [];
  var byLesson = {};
  cards.forEach(function(card) {
    if (!byLesson[card.lesson_id]) {
      byLesson[card.lesson_id] = [];
      groups.push(byLesson[card.lesson_id]);
    }
    byLesson[card.lesson_id].push(card);
  });
  groups.forEach(function(group) {
    var first = group[0];
    var header = document.createElement("button");
    header.type = "button";
    header.className = "upstream-group-header";
    header.textContent = first.class_name + " › " + first.lesson_title + " (" + group.length + ")";
    header.addEventListener("click", function() { openLessonFromAnywhere(first.class_id, first.lesson_id); });
    list.appendChild(header);
    group.forEach(function(card) { list.appendChild(renderUpstreamItem(card)); });
  });
  if (!cards.length) {
    var none = document.createElement("p");
    none.className = "upstream-summary";
    none.textContent = t("upstream.noneInFilter");
    list.appendChild(none);
  }
  document.getElementById("btn-upstream-ack-all").disabled = cards.length === 0;
  document.getElementById("btn-upstream-delete-removed").classList.toggle("hidden",
    !cards.some(function(c) { return c.upstream_change === "deleted"; }));
  document.getElementById("btn-upstream-study").disabled =
    !cards.some(function(c) { return c.upstream_change === "updated"; });
}

function upstreamFields(card) {
  if (card.format === "term-def") return ["term", "def"];
  var keys = [];
  [card.data || {}, card.prev_data || {}].forEach(function(obj) {
    Object.keys(obj).forEach(function(k) {
      if (k !== "imageUrl" && keys.indexOf(k) === -1) keys.push(k);
    });
  });
  return keys;
}

function upstreamFieldText(obj, key) {
  if (!obj || obj[key] == null) return "";
  return typeof obj[key] === "string" ? obj[key] : JSON.stringify(obj[key]);
}

function upstreamConceptName(card) {
  var key = upstreamFields(card)[0];
  var name = (upstreamFieldText(card.data, key) || upstreamFieldText(card.prev_data, key)).replace(/\s+/g, " ").trim();
  return name.length > 60 ? name.slice(0, 59) + "…" : name;
}

// Takes the card out of the list in place: re-fetching after every mark flashed the loading
// row and jumped the list, once per card, after every sync.
function dropUpstreamCard(card) {
  var data = state.upstreamData;
  var at = data.cards.indexOf(card);
  if (at < 0) return -1;
  data.cards.splice(at, 1);
  data.count.total--;
  data.count[card.upstream_change] = (data.count[card.upstream_change] || 1) - 1;
  setUpstreamCount(data.count.total);
  showUpstreamData();
  return at;
}

function restoreUpstreamCard(card, at) {
  var data = state.upstreamData;
  data.cards.splice(Math.min(at, data.cards.length), 0, card);
  data.count.total++;
  data.count[card.upstream_change] = (data.count[card.upstream_change] || 0) + 1;
  setUpstreamCount(data.count.total);
  showUpstreamData();
}

// The acknowledgement is sent when the undo bar goes, not at the click: the server has no
// "un-acknowledge", and the bar is the only way back from a misclick.
var UPSTREAM_UNDO_MS = 6000;
function markUpstreamReviewed(card) {
  flushUpstreamPending();
  var at = dropUpstreamCard(card);
  if (at < 0) return;
  var pending = { card: card, at: at };
  state.upstreamPending = pending;
  pending.timer = setTimeout(flushUpstreamPending, UPSTREAM_UNDO_MS);
  state.undoHandler = function() {
    clearTimeout(pending.timer);
    state.upstreamPending = null;
    hideUndoBar();
    restoreUpstreamCard(card, at);
  };
  showUndoBar(t("upstream.markedOne", { name: upstreamConceptName(card) }));
}

window.addEventListener("pagehide", function() { flushUpstreamPending(); });

function flushUpstreamPending() {
  var pending = state.upstreamPending;
  if (!pending) return;
  state.upstreamPending = null;
  clearTimeout(pending.timer);
  hideUndoBar();
  store.acknowledgeCardUpdate(pending.card.id).catch(function(err) {
    if (state.upstreamData) restoreUpstreamCard(pending.card, pending.at);
    showToast(err.message, "error");
  });
}

function showUndoBar(text) {
  document.getElementById("grade-undo-text").textContent = text;
  document.getElementById("grade-undo").classList.remove("hidden");
}

function watchGradeRow() {
  var row = document.querySelector("#screen-flashcard .fc-nav");
  if (!row || typeof ResizeObserver === "undefined") return;
  var root = document.documentElement;
  new ResizeObserver(function () {
    var stuck = row.offsetHeight > 0 && getComputedStyle(row).position === "sticky";
    root.style.setProperty("--grade-row-h", (stuck ? row.offsetHeight : 0) + "px");
  }).observe(row);
}

function hideUndoBar() {
  state.undoHandler = null;
  document.getElementById("grade-undo").classList.add("hidden");
}

function showUpstreamStatus(cards) {
  var names = cards.map(upstreamConceptName);
  var text = cards.length === 1
    ? t("upstream.markedOne", { name: names[0] })
    : t("upstream.markedMany", { n: cards.length, names: names.slice(0, 5).join(", ") + (names.length > 5 ? ", …" : "") });
  var el = document.getElementById("upstream-status");
  el.textContent = text;
  el.classList.remove("hidden");
}

function renderUpstreamItem(card) {
  var item = document.createElement("div");
  item.className = "upstream-item";

  var top = document.createElement("div");
  top.className = "upstream-item-top";
  var pill = document.createElement("span");
  pill.className = "upstream-pill " + card.upstream_change;
  pill.textContent = t("upstream." + card.upstream_change);
  var time = document.createElement("span");
  time.className = "upstream-time";
  time.textContent = relativeTime(card.upstream_changed_at);
  top.appendChild(pill);
  top.appendChild(time);
  item.appendChild(top);

  var compare = document.createElement("div");
  compare.className = "upstream-compare" + (card.prev_data ? "" : " single");
  var prevCol = null;
  if (card.prev_data) {
    prevCol = document.createElement("div");
    prevCol.className = "upstream-col prev";
    prevCol.innerHTML = '<div class="upstream-col-label"></div>';
    prevCol.firstChild.textContent = t("upstream.previous");
    compare.appendChild(prevCol);
  }
  var currCol = document.createElement("div");
  currCol.className = "upstream-col curr";
  currCol.innerHTML = '<div class="upstream-col-label"></div>';
  currCol.firstChild.textContent = t("upstream.current");
  compare.appendChild(currCol);

  upstreamFields(card).forEach(function(key, i) {
    var cls = i === 0 ? "upstream-field card-term" : "upstream-field card-def";
    var currEl = document.createElement("div");
    currEl.className = cls;
    currCol.appendChild(currEl);
    var curr = upstreamFieldText(card.data, key);
    if (!prevCol) { renderLatex(curr, currEl); return; }
    var prevEl = document.createElement("div");
    prevEl.className = cls;
    prevCol.appendChild(prevEl);
    renderUpstreamField(upstreamFieldText(card.prev_data, key), curr, prevEl, currEl);
  });
  item.appendChild(compare);

  var actions = document.createElement("div");
  actions.className = "upstream-actions";
  function action(labelKey, cls, onClick) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "btn btn-sm " + cls;
    b.textContent = t(labelKey);
    b.addEventListener("click", function() { onClick(b); });
    actions.appendChild(b);
  }
  action("upstream.markReviewed", "btn-outline", function() { markUpstreamReviewed(card); });
  action("upstream.openInLesson", "btn-ghost", function() { openLessonFromAnywhere(card.class_id, card.lesson_id); });
  if (card.format === "term-def") {
    action("common.edit", "btn-ghost", function() {
      openEditCard(card.id, { id: card.id, lesson_id: card.lesson_id, format: card.format, data: card.data });
    });
  }
  if (card.upstream_change === "deleted") {
    action("common.delete", "btn-ghost btn-toolbar-danger upstream-delete", function() {
      confirmDelete(t("confirm.deleteCard"), function() {
        store.deleteCard(card.id, card.lesson_id).then(function() { dropUpstreamCard(card); });
      });
    });
  }
  item.appendChild(actions);
  return item;
}

function hasLatex(text) {
  return splitLatex(text).some(function(p) { return p.type !== "text"; });
}

// A word diff can't be drawn through rendered math, so a field with LaTeX on either side is
// shown rendered, with the current side outlined when it changed.
function renderUpstreamField(prev, curr, prevEl, currEl) {
  if (hasLatex(prev) || hasLatex(curr)) {
    renderLatex(prev, prevEl);
    renderLatex(curr, currEl);
    if (prev !== curr) currEl.classList.add("changed");
    return;
  }
  var d = diffWords(prev, curr);
  prevEl.innerHTML = d.prev;
  currEl.innerHTML = d.curr;
}

var DIFF_MAX_CELLS = 250000;

function diffWords(a, b) {
  var x = a.split(/(\s+)/).filter(function(s) { return s !== ""; });
  var y = b.split(/(\s+)/).filter(function(s) { return s !== ""; });
  function mark(tok, tag) {
    return /^\s+$/.test(tok) ? escHtml(tok) : "<" + tag + ' class="diff-' + tag + '">' + escHtml(tok) + "</" + tag + ">";
  }
  if (x.length * y.length > DIFF_MAX_CELLS) {
    return { prev: x.map(function(s) { return mark(s, "del"); }).join(""),
             curr: y.map(function(s) { return mark(s, "ins"); }).join("") };
  }
  var n = x.length, m = y.length;
  var lcs = [];
  for (var i = 0; i <= n; i++) lcs.push(new Uint16Array(m + 1));
  for (i = n - 1; i >= 0; i--) {
    for (var j = m - 1; j >= 0; j--) {
      lcs[i][j] = x[i] === y[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  var prev = [], curr = [];
  i = 0; j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) { prev.push(escHtml(x[i])); curr.push(escHtml(y[j])); i++; j++; }
    else if (lcs[i + 1][j] >= lcs[i][j + 1]) { prev.push(mark(x[i], "del")); i++; }
    else { curr.push(mark(y[j], "ins")); j++; }
  }
  for (; i < n; i++) prev.push(mark(x[i], "del"));
  for (; j < m; j++) curr.push(mark(y[j], "ins"));
  return { prev: prev.join(""), curr: curr.join("") };
}

document.getElementById("btn-upstream-back").addEventListener("click", function() {
  renderHome();
  showScreen("home");
});

document.getElementById("btn-vocabulary-back").addEventListener("click", function() {
  renderHome();
  showScreen("home");
});
document.getElementById("btn-vocabulary-add").addEventListener("click", openAddVocabularyModal);
document.getElementById("btn-vocabulary-add-save").addEventListener("click", addVocabularyRequest);

/* ============================
   ACHIEVEMENTS
   The server works out where each one stands (routes/achievements.js) and records a tier the
   first time it is seen; this side only draws them and reports the few things only it sees.
   ============================ */
var ACH_GROUPS = ["showingUp", "mastery", "effort", "method", "curiosity"];
var ACH_ICONS = {
  dayStreak: "flame", daysStudied: "cal", goalKeeper: "goal", aboveAverage: "up", comeback: "back",
  steadyRhythm: "wave", dueZero: "zero", classMastered: "star", lessonMastered: "book",
  longTermCards: "brain", longMemory: "bars", vocabInUse: "abc", toughOne: "mtn", leechCleared: "bug",
  recallCleared: "recall", writer: "pen", deepSession: "clock", hoursStudied: "hour",
  recallFirst: "head", mixedPractice: "mix", secondLook: "eye", cardFixer: "wrench",
  wordCollector: "words", explorer: "compass", builder: "build", fromTheBook: "shelf", freshStart: "seed",
  fullMonth: "calfull", deepMemory: "anchor", cardsLearned: "stack", chapterDone: "chapter", bookDone: "books",
  sharpSession: "bolt", secondChance: "retry", passageSolved: "puzzle"
};
var ACH_ICON_PATHS = {
  flame: '<path d="M12 3c1.5 3.9 6 5.4 6 10.5a6 6 0 0 1-12 0c0-2.6 1.4-3.9 2.4-5.1.3 2 1.2 3 2.4 3.4C10.5 8.4 11.1 5.1 12 3z"/>',
  cal: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>',
  goal: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  up: '<path d="M4 17l5-5 4 4 7-8"/><path d="M15 8h5v5"/>',
  back: '<path d="M5 12a7 7 0 1 0 2.1-5"/><path d="M5 4v4h4"/>',
  wave: '<path d="M3 12h3l2-5 4 10 3-7 2 2h4"/>',
  zero: '<circle cx="12" cy="12" r="8"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8z"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M8 7h7"/>',
  brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a3 3 0 0 0-3-1zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1"/>',
  bars: '<path d="M4 20h16M6 20v-6M12 20V8M18 20V4"/>',
  abc: '<path d="M4 18l4-12 4 12M5.5 14h5M15 6v12h3a3 3 0 0 0 0-6h-3"/>',
  mtn: '<path d="M3 19l6-11 4 6 3-4 5 9z"/>',
  bug: '<rect x="7" y="8" width="10" height="11" rx="5"/><path d="M12 8V5M7 13H3M21 13h-4M8 18l-3 2M16 18l3 2"/>',
  recall: '<circle cx="12" cy="12" r="8"/><path d="M8 12h8"/>',
  pen: '<path d="M4 18l12-12 3 3L7 21H4z"/><path d="M14 4l2-2 4 4-2 2"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
  hour: '<path d="M7 3h10M7 21h10M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9"/>',
  head: '<circle cx="12" cy="8" r="4"/><path d="M5 21c0-4 3-6 7-6s7 2 7 6"/>',
  mix: '<path d="M4 7h4l8 10h4M4 17h4l8-10h4"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  wrench: '<path d="M14.5 6.5a4 4 0 0 0 5 5L13 18l-3 3-4-4 3-3 6.5-6.5a4 4 0 0 1-1-1z"/>',
  words: '<path d="M5 3h10l4 4v14H5z"/><path d="M8 11h8M8 15h5"/>',
  compass: '<circle cx="12" cy="12" r="8"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  build: '<rect x="4" y="13" width="7" height="7" rx="1"/><rect x="13" y="13" width="7" height="7" rx="1"/><rect x="8.5" y="4" width="7" height="7" rx="1"/>',
  shelf: '<path d="M5 4v16M9 4v16M13 5l4 15M3 20h18"/>',
  seed: '<path d="M12 20v-8M12 12c0-4 3-7 7-7 0 4-3 7-7 7zM12 14c0-3-2-5-6-5 0 3 2 5 6 5z"/>',
  calfull: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4M8 14h2M12 14h2M16 14h0M8 17h2M12 17h2"/>',
  anchor: '<circle cx="12" cy="5" r="2"/><path d="M12 7v13M8 11h8M5 14a7 7 0 0 0 14 0"/>',
  stack: '<rect x="4" y="9" width="13" height="11" rx="1.5"/><path d="M7 6h12v11"/><path d="M10 3h11v11"/>',
  chapter: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M8.5 9.5l2 2 4-4"/>',
  books: '<rect x="4" y="4" width="4" height="16" rx="1"/><rect x="10" y="4" width="4" height="16" rx="1"/><path d="M16.5 5.5l3.5-1 3 15-3.5 1z"/>',
  bolt: '<path d="M13 3L5 13h6l-1 8 8-10h-6z"/>',
  retry: '<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>',
  puzzle: '<path d="M4 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H4z"/>'
};
// What a plain count is counting, where the server sends no unit of its own.
var ACH_UNITS = {
  dayStreak: "days", daysStudied: "days", goalKeeper: "days", aboveAverage: "days", dueZero: "days",
  comeback: "times", steadyRhythm: "weeks", fullMonth: "months",
  classMastered: "classes", lessonMastered: "lessons", longTermCards: "cards", deepMemory: "cards",
  longMemory: "reviews", vocabInUse: "words", cardsLearned: "cards", chapterDone: "lessons", bookDone: "books",
  toughOne: "cards", leechCleared: "cards", recallCleared: "days", writer: "typed", deepSession: "sessions",
  hoursStudied: "hours", sharpSession: "sessions", secondChance: "cards", passageSolved: "passages",
  recallFirst: "weeks", mixedPractice: "sessions", secondLook: "cards", cardFixer: "fixes",
  wordCollector: "words", explorer: "weeks", builder: "cards", fromTheBook: "books", freshStart: "cards"
};

function achIcon(key) {
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    (ACH_ICON_PATHS[ACH_ICONS[key]] || ACH_ICON_PATHS.star) + '</svg>';
}

// Medal colour for a level: bronze, silver, gold, platinum, diamond, one per level of the
// five every achievement has. A lost one keeps the colour of what it was, faded by CSS.
function achMedalTier(tier) {
  return tier ? Math.min(tier, 5) : 0;
}

function achThresholdLabel(item, tier) {
  if (!tier || item.tiers.length === 1) return "";
  var n = item.tiers[tier - 1];
  return item.key === "hoursStudied" ? n + "h" : String(n);
}

function achDate(sec) {
  return new Date(sec * 1000).toLocaleDateString(appLocale(), { day: "numeric", month: "short" });
}

// The unit agrees with the target ("0 / 1 month"); it said "0 / 1 months" and "0 / 1 times".
function achCountText(cur, target, unit) {
  if (unit === "%") return t("ach.progressPct", { cur: cur, target: target });
  return t("ach.progress", { cur: cur, target: target, unit: unit ? t("ach.unit." + unit, { n: target }) : "" }).trim();
}

// The line under a medal's name: how far along, when it was earned, or why it is not moving.
function achProgressText(item) {
  var s = item.show || {};
  var text;
  if (s.off) text = t("ach.goalOff");
  else if (s.unit === "waiting" && s.cur > 0) text = t("ach.waiting", { n: s.cur });
  // Its best class's share against a target of 100, which read "0% of 100%".
  else if (item.key === "classMastered" && s.unit === "%" && item.next != null) text = t("ach.bestClass", { pct: s.cur });
  else if (item.next == null) {
    text = item.tiers.length > 1 ? t("ach.count", { n: item.value, unit: ACH_UNITS[item.key] ? t("ach.unit." + ACH_UNITS[item.key], { n: item.value }) : "" }).trim()
      : item.earnedAt ? t("ach.earnedOn", { date: achDate(item.earnedAt) }) : "";
  } else if (s.target && (s.unit || item.tiers.length > 1)) text = achCountText(s.cur, s.target, s.unit || ACH_UNITS[item.key]);
  else text = item.value > 0 ? achCountText(item.value, item.next, ACH_UNITS[item.key]) : t("ach.notYet");
  return item.lost ? t("ach.wasEarned") + (text ? " · " + text : "") : text;
}

function achBadgeHtml(item) {
  var shownTier = item.lost && !item.tier ? 1 : item.tier;
  var medal = achMedalTier(shownTier);
  var label = achThresholdLabel(item, shownTier);
  var cls = "ach-badge " + (medal ? "ach-t" + medal : "ach-locked") + (item.lost ? " ach-lost" : "");
  var name = t("ach." + item.key + ".name");
  var desc = t("ach." + item.key + ".desc");
  return '<div class="' + cls + '" data-key="' + escHtml(item.key) + '">' +
    '<div class="ach-medal">' + achIcon(item.key) + (label ? '<span class="ach-tn">' + escHtml(label) + '</span>' : '') + '</div>' +
    '<div class="ach-name">' + escHtml(name) + '</div>' +
    '<div class="ach-desc">' + escHtml(desc) + '</div>' +
    '<div class="ach-sub">' + escHtml(achProgressText(item)) + '</div>' +
    (item.next != null && !(item.show && item.show.off)
      ? '<div class="ach-prog" aria-hidden="true"><i style="width:' + Math.round(Math.max(0, Math.min(1, item.progress || 0)) * 100) + '%"></i></div>' : '') +
  '</div>';
}

function achEarnedCount(items) {
  return items.filter(function(it) { return it.tier > 0; }).length;
}

// The closest unfinished one, for the Dashboard strip. Ones that cannot move (the daily
// goal is off) are skipped.
function achNextUp(items) {
  var open = items.filter(function(it) { return it.next != null && !(it.show && it.show.off) && it.progress > 0 && it.progress < 1; });
  open.sort(function(a, b) { return b.progress - a.progress; });
  return open[0] || null;
}

// Medals for the session-complete screen: what rose since the snapshot taken when the
// session began. A lossable one climbing back to a tier it held before is not new; the
// server only stamps a fresh earnedAt when a tier beats the recorded best.
function achNewlyEarned(before, items, max) {
  if (!before) return [];
  return items.filter(function(it) {
    return before.tiers[it.key] !== undefined && it.tier > before.tiers[it.key] && it.earnedAt >= before.now;
  }).slice(0, max || 3);
}

function achSnapshot(data) {
  var tiers = {}, values = {};
  data.items.forEach(function(it) { tiers[it.key] = it.tier; values[it.key] = it.value; });
  return { now: data.now, tiers: tiers, values: values };
}

function achTierName(medal) {
  return t("ach.tier" + medal);
}

function achEarnedLineText(item) {
  var name = t("ach." + item.key + ".name");
  if (item.tiers.length === 1) return t("ach.earnedLine", { name: name });
  return t("ach.earnedTierLine", { name: name, tier: achTierName(achMedalTier(item.tier)), threshold: achThresholdLabel(item, item.tier) });
}

function achSeenKey() {
  return "fc-ach-seen-" + (currentUser && currentUser.id);
}

// "New" means recorded after the page was last opened. The first fetch on a device marks
// everything seen, so someone who has studied for a year is not greeted with 20 new medals.
function updateAchievementsBadge(data) {
  var badge = document.getElementById("sidebar-achievements-badge");
  if (!badge || !data) return;
  var seen = null;
  try { seen = localStorage.getItem(achSeenKey()); } catch (_) {}
  if (seen === null) { markAchievementsSeen(data.now); seen = String(data.now); }
  var n = data.items.filter(function(it) { return it.tier > 0 && it.earnedAt && it.earnedAt > Number(seen); }).length;
  badge.textContent = t("ach.newCount", { n: n });
  badge.classList.toggle("hidden", n === 0);
}

function markAchievementsSeen(now) {
  try { localStorage.setItem(achSeenKey(), String(now)); } catch (_) {}
}

function refreshAchievements() {
  if (!IS_SERVER || !store.getAchievements) return Promise.resolve(null);
  return store.getAchievements().then(function(data) {
    state.achievements = data;
    updateAchievementsBadge(data);
    return data;
  });
}

function recordStudyEvent(kind, ref) {
  if (!IS_SERVER || !store.recordStudyEvent || !ref) return;
  store.recordStudyEvent(kind, String(ref)).catch(function() {});
}

// Second look: going back to a quiz question that was answered wrong, to read it again.
function noteQuizSecondLook() {
  var card = state.quizCards[state.quizIndex];
  var res = card && findQuizResult(card);
  if (res && !res.correct) recordStudyEvent("second_look", card.id);
}

function openAchievementsScreen() {
  showScreen("achievements");
  var list = document.getElementById("ach-list");
  var loadEl = document.getElementById("ach-loading");
  var errEl = document.getElementById("ach-error");
  loadEl.classList.toggle("hidden", !!state.achievements);
  errEl.classList.add("hidden");
  if (state.achievements) renderAchievementsPage(state.achievements);
  refreshAchievements().then(function(data) {
    loadEl.classList.add("hidden");
    if (!data) return;
    renderAchievementsPage(data);
    markAchievementsSeen(data.now);
    updateAchievementsBadge(data);
  }).catch(function() {
    loadEl.classList.add("hidden");
    if (!state.achievements) { list.innerHTML = ""; errEl.classList.remove("hidden"); }
  });
}

function renderAchievementsPage(data) {
  var filter = state.achFilter || "all";
  document.getElementById("ach-summary").textContent = t("ach.earnedCount", { n: achEarnedCount(data.items), total: data.items.length });
  document.getElementById("ach-filters").innerHTML = ["all"].concat(ACH_GROUPS).map(function(g) {
    return '<button type="button" class="pill' + (g === filter ? ' active' : '') + '" data-group="' + g + '" aria-pressed="' + (g === filter) + '">' +
      escHtml(g === "all" ? t("ach.filterAll") : t("ach.group." + g)) + '</button>';
  }).join('');
  document.getElementById("ach-list").innerHTML = ACH_GROUPS.filter(function(g) { return filter === "all" || filter === g; }).map(function(g) {
    var items = data.items.filter(function(it) { return it.group === g; });
    if (!items.length) return '';
    return '<section class="ach-group"><h3 class="ach-group-h">' + escHtml(t("ach.group." + g)) +
      ' <span>' + achEarnedCount(items) + ' / ' + items.length + '</span></h3>' +
      '<div class="ach-shelf">' + items.map(achBadgeHtml).join('') + '</div></section>';
  }).join('');
}


document.getElementById("ach-filters").addEventListener("click", function(e) {
  var btn = e.target.closest("[data-group]");
  if (!btn || !state.achievements) return;
  state.achFilter = btn.dataset.group;
  renderAchievementsPage(state.achievements);
});

document.getElementById("btn-achievements-back").addEventListener("click", function() {
  renderHome();
  showScreen("home");
});

document.getElementById("btn-upstream-banner-review").addEventListener("click", openUpstreamScreen);

document.getElementById("upstream-filter").addEventListener("click", function(e) {
  var pill = e.target.closest(".pill");
  if (!pill || !state.upstreamData) return;
  state.upstreamFilter = pill.dataset.value;
  setPillGroup("upstream-filter", state.upstreamFilter);
  renderUpstreamList();
});

document.getElementById("btn-upstream-ack-all").addEventListener("click", function() {
  var btn = this;
  var cards = upstreamFilteredCards();
  var ids = cards.map(function(c) { return c.id; });
  if (!ids.length) return;
  confirmAction(t("upstream.confirmAckAll", { n: ids.length }), function() {
    ackAllShown(btn, cards, ids);
  }, "review");
});

function ackAllShown(btn, cards, ids) {
  flushUpstreamPending();
  btn.disabled = true;
  store.acknowledgeCardUpdates(ids).then(function() {
    showUpstreamStatus(cards);
    renderUpstream();
  }, function(err) {
    btn.disabled = false;
    showToast(err.message, "error");
  });
}

// Only the shown cards flagged "removed from source"; updated cards in the same view stay.
document.getElementById("btn-upstream-delete-removed").addEventListener("click", function() {
  var btn = this;
  var cards = upstreamFilteredCards().filter(function(c) { return c.upstream_change === "deleted"; });
  if (!cards.length) return;
  confirmDelete(t("upstream.confirmDeleteRemoved", { n: cards.length }), function() {
    flushUpstreamPending();
    btn.disabled = true;
    store.deleteRemovedCards(cards.map(function(c) { return c.id; })).then(function() {
      btn.disabled = false;
      renderUpstream();
    }, function(err) {
      btn.disabled = false;
      showToast(err.message, "error");
    });
  });
});

document.getElementById("btn-upstream-study").addEventListener("click", function() {
  var seen = {};
  var lessons = [];
  upstreamFilteredCards().forEach(function(c) {
    if (c.upstream_change !== "updated" || seen[c.lesson_id]) return;
    seen[c.lesson_id] = true;
    lessons.push({ id: c.lesson_id, title: c.lesson_title, class_id: c.class_id });
  });
  if (!lessons.length) return;
  openSetup({
    lessonIds: lessons.map(function(l) { return l.id; }),
    lessons: lessons,
    returnScreen: "upstream",
    title: t("upstream.screenTitle")
  });
  // openSetup resets the filter to "all"; clicking the pill runs the normal hint + match-count path.
  document.querySelector('#setup-filter .pill[data-value="updated"]').click();
});

function renderUpstreamNotice(card) {
  var wrap = document.createElement("div");
  wrap.className = "card-upstream";

  var pill = document.createElement("span");
  pill.className = "upstream-pill " + card.upstream_change;
  pill.textContent = t("upstream." + card.upstream_change);
  wrap.appendChild(pill);

  var prev = null;
  if (card.upstream_prev_data) {
    try { prev = JSON.parse(card.upstream_prev_data); } catch (_) {}
  }
  var prevBox = null;
  if (prev) {
    var toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "link-btn";
    toggle.textContent = t("upstream.showPrevious");
    prevBox = document.createElement("div");
    prevBox.className = "card-prev hidden";
    var prevLabel = document.createElement("div");
    prevLabel.className = "card-prev-label";
    prevLabel.textContent = t("upstream.previous");
    var prevTerm = document.createElement("div");
    prevTerm.className = "card-term";
    var prevDef = document.createElement("div");
    prevDef.className = "card-def";
    renderLatex(prev.term || "", prevTerm);
    renderLatex(prev.def || "", prevDef);
    prevBox.appendChild(prevLabel);
    prevBox.appendChild(prevTerm);
    prevBox.appendChild(prevDef);
    toggle.addEventListener("click", function(e) {
      e.stopPropagation();
      var hidden = prevBox.classList.toggle("hidden");
      toggle.textContent = t(hidden ? "upstream.showPrevious" : "upstream.hidePrevious");
    });
    wrap.appendChild(toggle);
  }

  var ack = document.createElement("button");
  ack.type = "button";
  ack.className = "btn btn-sm btn-outline";
  ack.textContent = t("upstream.markReviewed");
  ack.addEventListener("click", function(e) {
    e.stopPropagation();
    ack.disabled = true;
    store.acknowledgeCardUpdate(card.id).then(function() {
      setUpstreamCount((state.upstreamCount || 0) - 1);
      renderCards();
    }, function() { ack.disabled = false; });
  });
  wrap.appendChild(ack);

  if (prevBox) wrap.appendChild(prevBox);
  return wrap;
}

function renderCards() {
  if (!state.currentLesson) return;
  var lessonId = state.currentLesson.id;
  var dataPromise = IS_SERVER
    ? store.getLessonStats(lessonId)
    : store.getCards(lessonId).then(function(cards) {
        var attemptsRaw = JSON.parse(localStorage.getItem("fc-attempts") || "[]");
        var statsMap = {};
        cards.forEach(function(card) {
          var ca = attemptsRaw.filter(function(a) { return a.card_id === card.id; });
          statsMap[card.id] = computeStats(ca);
        });
        return { cards: cards, statsMap: statsMap };
      });

  dataPromise.then(function(result) {
    if (!state.currentLesson || state.currentLesson.id !== lessonId) return;
    var cards = result.cards;
    var statsMap = result.statsMap;
    var list = document.getElementById("card-list");
    var empty = document.getElementById("empty-lesson");
    var countBadge = document.getElementById("lesson-card-count");
    list.innerHTML = "";
    if (cards.length === 0) {
      empty.classList.remove("hidden");
      list.classList.add("hidden");
      if (countBadge) { countBadge.textContent = t("count.cards", { n: 0 }); countBadge.classList.remove("hidden"); }
      return;
    }
    empty.classList.add("hidden");
    list.classList.remove("hidden");
    var skipped = cards.filter(notStudyingNames).length;
    if (countBadge) {
      countBadge.textContent = t("count.cards", { n: cards.length }) + (skipped ? " · " + t("count.notStudying", { n: skipped }) : "");
      countBadge.classList.remove("hidden");
    }
    cards.forEach(function(card, i) {
      var item = document.createElement("div");
      var skipNames = notStudyingNames(card);
      item.className = "card-item" + (skipNames ? " not-studying" : "") + (state.selectedCardIds.indexOf(card.id) !== -1 ? " selected" : "");
      item.dataset.cardId = card.id;
      var stats = statsMap[card.id] || { total: 0, correct: 0, level: "new" };
      var pct = stats.total > 0 ? Math.round(stats.correct / stats.total * 100) : null;
      var pillLabel = stats.total === 0 ? t("difficulty.new")
        : difficultyLabel(stats.level) + " · " + pct + "%";
      var diffPill = skipNames
        ? '<span class="diff-pill not-studying">' + escHtml(t("card.notStudying", { names: skipNames.join(", ") })) + '</span>'
        : '<span class="diff-pill ' + stats.level + '">' + pillLabel + '</span>' + leechPillHtml(card);

      var termEl = document.createElement("div");
      var defEl  = document.createElement("div");
      termEl.className = "card-term";
      defEl.className  = "card-def";

      if (card.format === "term-def") {
        renderLatex(card.data.term, termEl);
        renderLatex(card.data.def, defEl);
      } else if (card.format === "image-def") {
        var cImg = document.createElement("img");
        cImg.src = card.data.imageUrl;
        cImg.alt = t("card.imageAlt");
        cImg.style.maxHeight = "60px";
        cImg.style.maxWidth  = "120px";
        cImg.style.objectFit = "contain";
        cImg.style.borderRadius = "4px";
        termEl.appendChild(cImg);
        renderLatex(card.data.def, defEl);
      } else if (card.format === "true-false") {
        renderLatex(card.data.statement, termEl);
        defEl.textContent = "✓ " + (card.data.correct === "true" ? t("common.true") : t("common.false"));
      } else if (card.format === "cloze" || card.format === "gapfill") {
        var allGaps = card.format === "gapfill";
        renderCloze(card.data.text, termEl, false, allGaps);
        renderLatex("✓ " + clozeAnswer(card.data.text, allGaps), defEl);
      } else {
        renderLatex(card.data.question, termEl);
        renderLatex("✓ " + card.data.correct, defEl);
      }

      item.innerHTML =
        (state.cardSelectMode
          ? '<input type="checkbox" class="lesson-check"' + (state.selectedCardIds.indexOf(card.id) !== -1 ? " checked" : "") + '>'
          : '') +
        '<span class="card-num">' + (i + 1) + '</span>' +
        '<div class="card-content"></div>' +
        diffPill +
        (state.cardSelectMode ? '' :
          '<div class="card-actions">' +
            '<button class="icon-btn" title="' + escHtml(t("common.edit")) + '" aria-label="' + escHtml(t("common.edit")) + '" data-card-edit="' + card.id + '">' + ICON_EDIT + '</button>' +
            rowMenuHtml(
              flagButtonHtml(card) +
              rowMenuItemHtml('data-card-del="' + card.id + '"', ICON_DELETE, t("common.delete"), true)) +
          '</div>');

      var contentEl = item.querySelector(".card-content");
      contentEl.appendChild(termEl);
      contentEl.appendChild(defEl);

      if (IS_SERVER) {
        // One line, and only what has happened: a new card said "never" and "not scheduled" in
        // three 11px items on every row, which its New pill already says. "Last seen" went too:
        // it moved when the card was only shown, beside "Last studied: never".
        var tsKey = card.srs_due_at && card.last_studied_at ? "card.metaBoth"
          : card.srs_due_at ? "card.metaNext" : card.last_studied_at ? "card.metaStudied" : "";
        if (tsKey) {
          var tsDiv = document.createElement("div");
          tsDiv.className = "card-timestamps";
          tsDiv.innerHTML = '<span class="card-ts-item"></span>';
          tsDiv.firstChild.textContent = t(tsKey, { next: futureRelativeTime(card.srs_due_at), ago: relativeTime(card.last_studied_at) });
          contentEl.appendChild(tsDiv);
        }
        if (card.upstream_change) contentEl.appendChild(renderUpstreamNotice(card));
      }
      if (skipNames) {
        var why = document.createElement("div");
        why.className = "card-not-studying";
        why.textContent = t("card.notStudyingWhy", { names: skipNames.join(", ") });
        contentEl.appendChild(why);
      }

      onLongPress(item, function() {
        if (state.cardSelectMode) {
          if (state.selectedCardIds.indexOf(card.id) === -1) toggleCardSelection(card.id);
          return;
        }
        // Card items are built differently in select mode (checkbox, no edit/delete), so
        // entering it re-renders -- with this card already selected.
        setCardSelectMode(true);
        state.selectedCardIds = [card.id];
        updateCardSelectBar();
        renderCards();
      });
      if (state.cardSelectMode) {
        item.addEventListener("click", function(e) {
          if (e.target.tagName === "INPUT") return;
          toggleCardSelection(card.id);
        });
        var cb = item.querySelector(".lesson-check");
        if (cb) cb.addEventListener("change", function() { toggleCardSelection(card.id); });
      } else {
        wireRowMenu(item);
        item.querySelector("[data-card-edit]").addEventListener("click", function() {
          openEditCard(card.id);
        });
        var leechBtn = item.querySelector("[data-card-leech]");
        if (leechBtn) leechBtn.addEventListener("click", function() { openLeechPrompt(card, false); });
        var flagBtn = item.querySelector("[data-card-flag]");
        if (flagBtn) flagBtn.addEventListener("click", function() { openFlagPrompt(card); });
        item.querySelector("[data-card-del]").addEventListener("click", function() {
          confirmDelete(t("confirm.deleteCard"), function() {
            store.deleteCard(card.id, state.currentLesson.id).then(renderCards);
          });
        });
      }
      list.appendChild(item);
    });

    // Cache cards and update "Review X due" button
    state.currentLessonCards = cards;
    if (IS_SERVER) {
      var nowSec = Math.floor(Date.now() / 1000);
      var dueCount = cards.filter(function(c) { return c.srs_due_at && c.srs_due_at <= nowSec && inStudy(c); }).length;
      var dueBtn = document.getElementById("btn-review-due");
      if (dueCount > 0) {
        dueBtn.innerHTML = '<span class="due-full"></span><span class="due-short"></span>';
        dueBtn.firstChild.textContent = t("study.reviewDue", { n: dueCount });
        dueBtn.lastChild.textContent = t("study.reviewDueShort", { n: dueCount });
        dueBtn.setAttribute("aria-label", t("study.reviewDue", { n: dueCount }));
        dueBtn.classList.remove("hidden");
      } else {
        dueBtn.classList.add("hidden");
      }
    }
  });
}

document.getElementById("btn-lesson-back").addEventListener("click", function() {
  setCardSelectMode(false);
  showScreen("class");
  saveScreenState("class", state.currentClass && state.currentClass.id);
  renderLessons();
  restoreScrollOnBack("class");
});

document.getElementById("btn-edit-lesson").addEventListener("click", function() {
  if (state.currentLesson) openEditLesson(state.currentLesson.id);
});

document.getElementById("btn-export-lesson").addEventListener("click", function() {
  if (!state.currentLesson) return;
  downloadFromApi("/api/export/flashcards?lessonId=" + encodeURIComponent(state.currentLesson.id));
});

document.getElementById("btn-lesson-stats").addEventListener("click", function() {
  if (state.currentLesson) openStats("lesson", state.currentLesson.id, state.currentLesson.title);
});

document.getElementById("btn-study-lesson").addEventListener("click", function() {
  if (state.currentLesson) openSetup();
});

document.getElementById("btn-review-due").addEventListener("click", function() {
  if (!state.currentLesson) return;
  var nowSec = Math.floor(Date.now() / 1000);
  var dueCards = (state.currentLessonCards || []).filter(function(c) {
    return c.srs_due_at && c.srs_due_at <= nowSec && inStudy(c);
  });
  if (!dueCards.length) { showToast(t("alert.noCardsDue")); return; }
  startDueQuiz(state.currentLesson, dueCards).catch(function() {
    showToast(t("setup.loadFailed"), "error");
  });
});

// The lesson's quick-quiz button and the Dashboard's due rows bypass Study Setup entirely, so
// they need their own fresh reviews-today fetch to apply the same daily cap Setup respects.
function startDueQuiz(lesson, dueCards, returnScreen) {
  var hasCap = IS_SERVER && state.maxReviewsPerDay !== null && state.maxReviewsPerDay !== undefined;
  var capPromise = hasCap ? store.getReviewsToday() : Promise.resolve({ count: 0 });
  return capPromise.then(function(r) {
    var capped = applyReviewCap(dueCards, r.count);
    if (!capped.length) { showToast(t("alert.dailyReviewCapReached")); return; }
    state.studyScope = {
      lessonIds: [lesson.id],
      lessons: [lesson],
      returnScreen: returnScreen || "lesson",
      title: lesson.title
    };
    state.studyMode = "quiz";
    state.quizCards = shuffle(capped);
    store.markCardsSeen(capped.map(function(c) { return c.id; }));
    startQuiz();
  });
}

/* ============================
   CARD FORM MODALS
   ============================ */

function makePreviewDebounce(inputId, previewId) {
  var timer = null;
  var input = document.getElementById(inputId);
  var preview = document.getElementById(previewId);
  input.addEventListener("input", function() {
    clearTimeout(timer);
    timer = setTimeout(function() { renderLatex(input.value, preview); }, 300);
  });
}

makePreviewDebounce("card-term-input",    "card-term-preview");
makePreviewDebounce("card-def-input",     "card-def-preview");
makePreviewDebounce("card-q-input",       "card-q-preview");
makePreviewDebounce("card-correct-input", "card-correct-preview");

function mcqDistractorRow(value) {
  var row = document.createElement("div");
  row.style.cssText = "display:flex;gap:6px;align-items:center;margin-top:6px";
  var input = document.createElement("input");
  input.type = "text";
  input.className = "form-input";
  input.placeholder = t("mcq.wrongAnswerPlaceholder");
  input.value = value || "";
  var rm = document.createElement("button");
  rm.type = "button";
  rm.className = "icon-btn danger";
  rm.title = t("common.remove");
  rm.setAttribute("aria-label", t("mcq.removeWrongAnswer"));
  rm.innerHTML = ICON_X;
  rm.addEventListener("click", function() {
    row.parentNode.removeChild(row);
    syncDistractorUI();
  });
  row.appendChild(input);
  row.appendChild(rm);
  return row;
}

function syncDistractorUI() {
  var list = document.getElementById("mcq-distractor-list");
  var rows = list.querySelectorAll("div");
  var count = rows.length;
  document.getElementById("mcq-distractor-count").textContent = "(" + count + ")";
  document.getElementById("btn-add-distractor").disabled = count >= 4;
  rows.forEach(function(row) {
    var rm = row.querySelector("button");
    rm.disabled = count <= 1;
  });
}

function clearDistractorList(values) {
  var list = document.getElementById("mcq-distractor-list");
  list.innerHTML = "";
  var raw = values && values.length ? values : [""];
  var vals = raw.length > 4 ? raw.slice(0, 4) : raw;
  vals.forEach(function(v) { list.appendChild(mcqDistractorRow(v)); });
  syncDistractorUI();
}

document.getElementById("btn-add-distractor").addEventListener("click", function() {
  var list = document.getElementById("mcq-distractor-list");
  if (list.querySelectorAll("div").length >= 4) return;
  list.appendChild(mcqDistractorRow(""));
  syncDistractorUI();
  list.lastElementChild.querySelector("input").focus();
});

function openAddCard() {
  if (!state.currentLesson) return;
  state.editingCardId = null;
  var format = state.currentLesson.format;
  if (format === "term-def") {
    document.getElementById("modal-card-termdef-title").textContent = t("card.addCard");
    document.getElementById("card-term-input").value = "";
    document.getElementById("card-def-input").value = "";
    document.getElementById("card-term-preview").innerHTML = "";
    document.getElementById("card-def-preview").innerHTML = "";
    openModal("card-termdef");
    document.getElementById("card-term-input").focus();
  } else if (format === "true-false") {
    document.getElementById("modal-card-tf-title").textContent = t("card.addCard");
    document.getElementById("card-tf-statement-input").value = "";
    document.getElementById("card-tf-statement-preview").innerHTML = "";
    document.getElementById("card-tf-explanation-input").value = "";
    document.getElementById("tf-explanation-details").removeAttribute("open");
    document.querySelectorAll(".tf-answer-btn").forEach(function(b) { b.classList.remove("selected"); });
    state.tfAnswer = null;
    openModal("card-tf");
    document.getElementById("card-tf-statement-input").focus();
  } else if (format === "image-def") {
    document.getElementById("modal-card-imagedef-title").textContent = t("card.addCard");
    document.getElementById("card-image-input").value = "";
    document.getElementById("card-imagedef-input").value = "";
    document.getElementById("card-image-preview").src = "";
    document.getElementById("card-image-preview").classList.add("hidden");
    document.getElementById("card-image-drop-label").classList.remove("hidden");
    stagedImageUrl = null;
    openModal("card-imagedef");
    document.getElementById("card-imagedef-input").focus();
  } else {
    document.getElementById("modal-card-mcq-title").textContent = t("card.addCard");
    document.getElementById("card-q-input").value = "";
    document.getElementById("card-correct-input").value = "";
    clearDistractorList();
    document.getElementById("card-q-preview").innerHTML = "";
    document.getElementById("card-correct-preview").innerHTML = "";
    document.getElementById("card-explanation-input").value = "";
    document.getElementById("mcq-explanation-details").removeAttribute("open");
    openModal("card-mcq");
    document.getElementById("card-q-input").focus();
  }
}

function openEditCard(cardId, presetCard, fromStudy) {
  state.editingCardId = cardId;
  state.editFromStudy = !!fromStudy;
  // A study/quiz session may span multiple lessons, so state.currentLesson can be the wrong
  // lesson for the card actually on screen — reuse the card object already in memory instead
  // of refetching by (possibly mismatched) lesson id.
  var lookup = presetCard ? Promise.resolve([presetCard]) : store.getCards(state.currentLesson.id);
  lookup.then(function(cards) {
    var card = cards.find(function(c) { return c.id === cardId; });
    if (!card) return;
    // Save handlers use this (not state.currentLesson, which can be null or the wrong
    // lesson during a multi-lesson study/quiz session) to persist the edit.
    state.editingCardLessonId = card.lesson_id;
    if (card.format === "term-def") {
      document.getElementById("modal-card-termdef-title").textContent = t("card.editCard");
      document.getElementById("card-term-input").value = card.data.term;
      document.getElementById("card-def-input").value  = card.data.def;
      renderLatex(card.data.term, document.getElementById("card-term-preview"));
      renderLatex(card.data.def,  document.getElementById("card-def-preview"));
      openModal("card-termdef");
    } else if (card.format === "true-false") {
      document.getElementById("modal-card-tf-title").textContent = t("card.editCard");
      document.getElementById("card-tf-statement-input").value = card.data.statement;
      renderLatex(card.data.statement, document.getElementById("card-tf-statement-preview"));
      state.tfAnswer = card.data.correct;
      document.querySelectorAll(".tf-answer-btn").forEach(function(b) {
        b.classList.toggle("selected", b.dataset.value === card.data.correct);
      });
      document.getElementById("card-tf-explanation-input").value = card.data.explanation || "";
      if (card.data.explanation) document.getElementById("tf-explanation-details").setAttribute("open", "");
      else document.getElementById("tf-explanation-details").removeAttribute("open");
      openModal("card-tf");
    } else if (card.format === "image-def") {
      document.getElementById("modal-card-imagedef-title").textContent = t("card.editCard");
      stagedImageUrl = card.data.imageUrl;
      var prevImg = document.getElementById("card-image-preview");
      prevImg.src = card.data.imageUrl;
      prevImg.classList.remove("hidden");
      document.getElementById("card-image-drop-label").classList.add("hidden");
      document.getElementById("card-imagedef-input").value = card.data.def;
      openModal("card-imagedef");
    } else if (card.format === "cloze" || card.format === "gapfill") {
      state.editingCloze = card;
      var passage = card.format === "gapfill";
      document.getElementById("modal-card-cloze-title").textContent = t(passage ? "card.editGapfill" : "card.editCloze");
      document.getElementById("card-cloze-help").textContent = t(passage ? "gapfill.help" : "cloze.help");
      document.getElementById("card-cloze-input").value = card.data.text;
      document.getElementById("card-gapfill-extra").classList.toggle("hidden", !passage);
      document.getElementById("card-cloze-label").textContent = t(passage ? "gapfill.passage" : "cloze.sentence");
      document.getElementById("card-gapfill-wrong").value = passage ? gapfillWrongText(card.data.distractors) : "";
      renderCloze(card.data.text, document.getElementById("card-cloze-preview"), true, passage);
      openModal("card-cloze");
    } else {
      document.getElementById("modal-card-mcq-title").textContent = t("card.editCard");
      document.getElementById("card-q-input").value      = card.data.question;
      document.getElementById("card-correct-input").value = card.data.correct;
      clearDistractorList(card.data.distractors);
      renderLatex(card.data.question, document.getElementById("card-q-preview"));
      renderLatex(card.data.correct,  document.getElementById("card-correct-preview"));
      document.getElementById("card-explanation-input").value = card.data.explanation || "";
      if (card.data.explanation) document.getElementById("mcq-explanation-details").setAttribute("open", "");
      else document.getElementById("mcq-explanation-details").removeAttribute("open");
      openModal("card-mcq");
    }
  });
}

// Leeches (server/lib/leech.js): the server flags a card forgotten 8 times since its last edit
// and says so on the one answer that crosses the line, so the prompt shows once per leech.
// Nothing is suspended or rescheduled: the fix is a better card, by hand or by KnowledgeApp.
function leechPillHtml(card) {
  if (card.rewrite_pending)
    return '<button type="button" class="leech-pill is-pending" data-card-leech="' + escHtml(card.id) + '" title="' +
      escHtml(t("leech.rewriteRequestedTooltip")) + '">' + escHtml(t("leech.rewriteRequested")) + '</button>';
  if (!card.is_leech) return "";
  return '<button type="button" class="leech-pill" data-card-leech="' + escHtml(card.id) + '" title="' +
    escHtml(t("leech.tooltip", { n: card.leech_lapses })) + '">' + escHtml(t("leech.tagCount", { n: card.leech_lapses })) + '</button>';
}

function canRewriteInKnowledge(card) {
  return IS_SERVER && !!card.external_id && card.format === "term-def";
}

function clearLeech(card) {
  card.is_leech = false;
  card.leech_lapses = 0;
  card.rewrite_pending = false;
}

function offerLeech(card, res) {
  card.is_leech = true;
  card.leech_lapses = res.lapses;
  openLeechPrompt(card, true);
}

function openLeechPrompt(card, fromStudy) {
  state.leechPrompt = { card: card, fromStudy: fromStudy };
  var termEl = document.getElementById("leech-card-term");
  var prompt = card.data && (card.format === "cloze" || card.format === "gapfill" ? clozePlain(card.data.text, true, card.format === "gapfill")
    : card.data.term || card.data.statement || card.data.question);
  termEl.classList.toggle("hidden", !prompt);
  if (prompt) renderLatex(prompt, termEl);
  document.getElementById("leech-body").textContent = t("leech.body", { n: card.leech_lapses || 8 });
  var rewrite = document.getElementById("btn-leech-rewrite");
  rewrite.classList.toggle("hidden", !canRewriteInKnowledge(card));
  rewrite.disabled = !!card.rewrite_pending;
  rewrite.textContent = t(card.rewrite_pending ? "leech.rewriteAlreadyRequested" : "leech.askRewrite");
  showLeechCause(null);
  openModal("leech");
  if (IS_SERVER && typeof store.leechCause === "function") {
    store.leechCause(card.id).then(function(cause) {
      if (state.leechPrompt && state.leechPrompt.card === card) showLeechCause(cause);
    }, function() {});
  }
}

// The dialog's "Likely cause" (GET /cards/:id/leech-cause) and the fix that matches it. Until
// it arrives, or offline, the dialog reads as before. A mixed-up pair is compared right in the
// dialog and weak base cards join the flashcard session, so neither ends the session open
// behind it; a quiz has no place to put base cards, so there the cause is only named.
function showLeechCause(cause) {
  var p = state.leechPrompt;
  var box = document.getElementById("leech-cause");
  var fix = document.getElementById("btn-leech-fix");
  var edit = document.getElementById("btn-leech-edit");
  var old = box.querySelector(".quiz-compare");
  if (old) old.remove();
  state.leechCause = cause;
  var n = p && p.card.leech_lapses || 8;
  document.getElementById("leech-body").textContent = t(cause ? "leech.bodyShort" : "leech.body", { n: n });
  box.classList.toggle("hidden", !cause);
  var fixKey = null;
  if (cause) {
    var head = document.getElementById("leech-cause-head"), body = document.getElementById("leech-cause-body");
    var bold = function(key, vars, term) {
      var parts = t(key, vars).split("{term}");
      var b = document.createElement("b");
      b.textContent = term;
      body.textContent = "";
      body.append(parts[0], b, parts[1] || "");
    };
    if (cause.cause === "mixed") {
      var other = cause.partner.data.term || "";
      head.textContent = t("leech.causeMixed").split("{term}").join(other);
      bold(cause.partner.n === 1 ? "leech.causeMixedBody_one" : "leech.causeMixedBody", { n: cause.partner.n, term: "{term}" }, other);
      fixKey = "leech.tellApart";
    } else if (cause.cause === "needs") {
      var one = cause.needs.length === 1;
      head.textContent = t(one ? "leech.causeNeeds_one" : "leech.causeNeeds", { n: cause.needs.length });
      body.textContent = t(one ? "leech.causeNeedsBody_one" : "leech.causeNeedsBody", { terms: cause.needs.map(needTerm).join(", ") });
      var inFlashcards = p.fromStudy && getActiveScreen() === "flashcard";
      if (inFlashcards || !p.fromStudy) fixKey = one ? "leech.reviewNeeds_one" : "leech.reviewNeeds";
    } else {
      head.textContent = t(cause.cause === "long" ? "leech.causeLong" : "leech.causeUnclear");
      body.textContent = t(cause.cause === "long" ? "leech.causeLongBody" : "leech.causeUnclearBody", { n: cause.words });
    }
    var rewrite = document.getElementById("btn-leech-rewrite");
    if (cause.cause === "long" && !p.card.rewrite_pending) rewrite.textContent = t("leech.askShorten");
  }
  fix.classList.toggle("hidden", !fixKey);
  if (fixKey) fix.textContent = t(fixKey, { n: cause.needs ? cause.needs.length : 0 });
  edit.classList.toggle("btn-primary", !fixKey);
  edit.classList.toggle("btn-outline", !!fixKey);
}

document.getElementById("btn-leech-fix").addEventListener("click", function() {
  var p = state.leechPrompt, cause = state.leechCause;
  if (!p || !cause) return;
  if (cause.cause === "mixed") {
    document.getElementById("leech-cause").appendChild(
      quizComparePanel({ own: p.card.data, other: cause.partner.data, n: cause.partner.n }));
    this.classList.add("hidden");
    document.getElementById("btn-leech-edit").classList.replace("btn-outline", "btn-primary");
    return;
  }
  closeModal("leech");
  if (p.fromStudy) {
    // The session's own "Learn these first" offer would ask again on advance.
    state.fcNeedsOffer = null;
    insertNeeds(p.card, cause.needs);
  } else {
    launchStudy(cause.needs.concat([p.card]), "flashcard", "in-order");
  }
});

document.getElementById("btn-leech-edit").addEventListener("click", function() {
  var p = state.leechPrompt;
  if (!p) return;
  closeModal("leech");
  openEditCard(p.card.id, p.card, p.fromStudy);
});

document.getElementById("btn-leech-rewrite").addEventListener("click", function() {
  var p = state.leechPrompt;
  if (!p) return;
  withBusy(this, function() {
    return store.requestCardRewrite(p.card.id).then(function() {
      p.card.rewrite_pending = true;
      closeModal("leech");
      showToast(t("toast.rewriteRequested"));
      if (getActiveScreen() === "lesson") renderCards();
    });
  });
});

// Flagging a card (⚑): the learner says what is wrong and KnowledgeApp fixes that on its next
// run, from the book passage the card came from. It is the leech request with a reason, so it
// goes in the same queue, and the fixed text comes back as an ordinary update.
var ICON_FLAG = svgIcon('<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/>');
var FLAG_ISSUES = ["wrong", "front", "back", "typo", "other"];

function flagButtonHtml(card) {
  if (!canRewriteInKnowledge(card)) return "";
  var label = escHtml(t(card.rewrite_pending ? "flag.pending" : "flag.button"));
  return '<button class="dropdown-item' + (card.rewrite_pending ? " is-flagged" : "") + '" role="menuitem" data-card-flag="' +
    escHtml(card.id) + '">' + ICON_FLAG + '<span class="menu-text">' + label + '</span></button>';
}

function syncFlagButton(btn, card) {
  var show = canRewriteInKnowledge(card);
  btn.classList.toggle("hidden", !show);
  btn.classList.toggle("is-flagged", show && !!card.rewrite_pending);
  setMenuLabel(btn, t(card.rewrite_pending ? "flag.pending" : "flag.button"));
}

function flagError(message) {
  var el = document.getElementById("flag-error");
  el.textContent = message || "";
  el.classList.toggle("hidden", !message);
}

function openFlagPrompt(card) {
  state.flagPrompt = { card: card };
  var termEl = document.getElementById("flag-card-term");
  renderLatex((card.data && card.data.term) || "", termEl);
  flagError("");
  document.querySelectorAll('input[name="flag-issue"]').forEach(function(box) { box.checked = false; });
  document.getElementById("flag-note").value = "";
  var last = document.getElementById("flag-last");
  last.classList.add("hidden");
  var send = document.getElementById("btn-flag-send");
  send.setAttribute("data-i18n", card.rewrite_pending ? "flag.update" : "flag.send");
  send.textContent = t(send.getAttribute("data-i18n"));
  openModal("flag");
  // What is already waiting, and why the last report changed nothing: fetched after opening so
  // a slow answer never holds the sheet. A card the learner moved on from is left alone.
  store.cardRewriteRequest(card.id).then(function(r) {
    if (!state.flagPrompt || state.flagPrompt.card !== card) return;
    if (r.pending) {
      card.rewrite_pending = true;
      (r.pending.issues || []).forEach(function(issue) {
        if (FLAG_ISSUES.indexOf(issue) === -1) return;
        var box = document.querySelector('input[name="flag-issue"][value="' + issue + '"]');
        if (box) box.checked = true;
      });
      document.getElementById("flag-note").value = r.pending.note || "";
      last.textContent = t("flag.waiting");
      last.classList.remove("hidden");
      send.setAttribute("data-i18n", "flag.update");
      send.textContent = t("flag.update");
    } else if (r.last) {
      renderRewriteAnswer(last, r.last, true);
      last.classList.remove("hidden");
    }
  }).catch(function() {});
}

// KnowledgeApp's answer to one request: the outcome with its verdict, and for a rewrite the
// front and back that changed, old struck through above new. Built with textContent: every
// string here came from a model or a book.
function renderRewriteAnswer(el, r, lastTime) {
  el.textContent = "";
  var head = document.createElement("span");
  var key = r.outcome === "rewritten" ? "flag.lastRewritten" : r.outcome === "missing" ? "flag.lastMissing" : "flag.lastUnchanged";
  var text = lastTime ? t(key) : t(key.replace("flag.last", "feedback.outcome"));
  head.textContent = r.outcome_note ? text.replace(/\.$/, "") + ": " + r.outcome_note : (/[.]$/.test(text) ? text : text + ".");
  el.appendChild(head);
  if (r.outcome !== "rewritten" || !r.before || !r.after) return;
  [["term", "flag.front_side"], ["definition", "flag.back_side"]].forEach(function(side) {
    var was = r.before[side[0]], now = r.after[side[0]];
    if (was === now) return;
    var row = document.createElement("span");
    row.className = "rewrite-diff";
    var label = document.createElement("span");
    label.className = "rewrite-diff-label";
    label.textContent = t(side[1]);
    var del = document.createElement("del");
    del.textContent = was;
    var ins = document.createElement("ins");
    ins.textContent = now;
    row.appendChild(label);
    row.appendChild(del);
    row.appendChild(ins);
    el.appendChild(row);
  });
}

function renderFeedbackList() {
  var list = document.getElementById("pref-feedback-list");
  store.listRewriteRequests().then(function(body) {
    var requests = body.requests || [];
    list.textContent = "";
    if (!requests.length) {
      var none = document.createElement("li");
      none.className = "pref-token-empty";
      none.textContent = t("feedback.none");
      list.appendChild(none);
      return;
    }
    requests.forEach(function(r) {
      var li = document.createElement("li");
      li.className = "pref-feedback-item";
      var meta = document.createElement("span");
      meta.className = "pref-feedback-meta";
      var issues = (r.issues || []).map(function(i) { return i === "leech" ? t("feedback.leech") : t("flag." + i); });
      meta.textContent = [r.class_name, issues.join(", "), relativeTime(r.completed_at || r.created_at)].join(" · ");
      var term = document.createElement("span");
      term.className = "pref-feedback-term";
      term.textContent = r.term;
      li.appendChild(meta);
      li.appendChild(term);
      if (r.note) {
        var mine = document.createElement("span");
        mine.className = "pref-feedback-note";
        mine.textContent = t("feedback.you", { note: r.note });
        li.appendChild(mine);
      }
      var answer = document.createElement("span");
      answer.className = "pref-feedback-answer";
      if (r.status === "pending") answer.textContent = t("feedback.waiting");
      else renderRewriteAnswer(answer, r, false);
      li.appendChild(answer);
      list.appendChild(li);
    });
  }).catch(function(err) { list.textContent = err.message; });
}

document.getElementById("btn-flag-send").addEventListener("click", function() {
  var p = state.flagPrompt;
  if (!p) return;
  var issues = Array.prototype.map.call(document.querySelectorAll('input[name="flag-issue"]:checked'),
    function(box) { return box.value; });
  var note = document.getElementById("flag-note").value.trim();
  if (!issues.length) return flagError(t("flag.pickIssue"));
  if (issues.indexOf("other") !== -1 && !note) return flagError(t("flag.noteRequired"));
  flagError("");
  withBusy(this, function() {
    return store.requestCardRewrite(p.card.id, { issues: issues, note: note }).then(function() {
      p.card.rewrite_pending = true;
      closeModal("flag");
      showToast(t("toast.flagSent"));
      var screen = getActiveScreen();
      // The Tell-them-apart menu can report a card other than the one on screen.
      var shown = screen === "quiz" ? state.quizCards[state.quizIndex] : state.studyCards && state.studyCards[state.studyIndex];
      if ((screen === "flashcard" || screen === "quiz") && shown === p.card)
        syncFlagButton(document.getElementById(screen === "quiz" ? "btn-quiz-flag-card" : "btn-fc-flag-card"), p.card);
      if (getActiveScreen() === "lesson") renderCards();
    });
  });
});

// After saving an edit, the lesson card list (if visible) is refreshed via renderCards() as
// before — but if the edit was opened from mid-Flashcard/Quiz session, that in-memory array
// won't pick up the change until the session restarts unless we patch it here too.
function syncEditedCardIntoStudySession(cardId, data) {
  if (state.editFromStudy) recordStudyEvent("card_fix", cardId);
  var fcCard = state.studyCards && state.studyCards.find(function(c) { return c.id === cardId; });
  if (fcCard) {
    fcCard.data = data;
    clearLeech(fcCard);
    if (state.studyCards[state.studyIndex] === fcCard) renderFlashcard();
  }
  var quizCard = state.quizCards && state.quizCards.find(function(c) { return c.id === cardId; });
  if (quizCard) {
    quizCard.data = data;
    clearLeech(quizCard);
    if (state.quizCards[state.quizIndex] === quizCard) renderQuizCard();
  }
  // A wrong option's card, edited from the Tell-them-apart panel, is offered with its new text.
  var poolCard = state.quizPool && state.quizPool.find(function(c) { return c.id === cardId; });
  if (poolCard) poolCard.data = data;
}

document.getElementById("btn-save-card-termdef").addEventListener("click", function() {
  var term = document.getElementById("card-term-input").value.trim();
  var def  = document.getElementById("card-def-input").value.trim();
  if (!term || !def) { showFieldError(document.getElementById(term ? "card-def-input" : "card-term-input"), t("validate.fillTermDef")); return; }
  var data = { term: term, def: def };
  var editingId = state.editingCardId;
  var editingLessonId = state.editingCardLessonId;
  withBusy(this, function() {
    var p;
    if (editingId) {
      p = store.updateCard(editingId, editingLessonId, { data: data });
    } else {
      p = store.createCard({ lessonId: state.currentLesson.id, format: "term-def", data: data });
    }
    return p.then(function() {
      closeModal("card-termdef");
      if (editingId) syncEditedCardIntoStudySession(editingId, data);
      renderCards();
      if (getActiveScreen() === "upstream") renderUpstream();
    });
  });
});

(function() {
  var timer = null;
  var input = document.getElementById("card-cloze-input");
  input.addEventListener("input", function() {
    clearTimeout(timer);
    var passage = !!state.editingCloze && state.editingCloze.format === "gapfill";
    timer = setTimeout(function() { renderCloze(input.value, document.getElementById("card-cloze-preview"), true, passage); }, 300);
  });
})();

// One wrong word per line: book words carry commas ("1,000", "however, the"), and the old
// comma-separated field split them on save without a word from anyone. An untouched field
// gives back the card's own list, so opening and saving never rewrites what the book said.
function gapfillWrongText(list) {
  return (list || []).join("\n");
}
function gapfillWrongWords(value, original) {
  if (value === gapfillWrongText(original)) return (original || []).slice();
  return value.split("\n").map(function(w) { return w.trim(); }).filter(Boolean);
}

// Only editing: cloze cards come from KnowledgeApp, and there is no Add for them yet.
document.getElementById("btn-save-card-cloze").addEventListener("click", function() {
  var input = document.getElementById("card-cloze-input");
  var text = input.value.trim();
  var editing = state.editingCloze;
  var passage = !!editing && editing.format === "gapfill";
  var gaps = clozeSegments(text, passage).filter(function(p) { return p.gap; }).length;
  if (passage ? gaps < 2 || gaps > 8 : !gaps) { showFieldError(input, t(passage ? "validate.gapfillGaps" : "validate.clozeGap")); return; }
  var data = { text: text };
  if (passage) {
    var wrongInput = document.getElementById("card-gapfill-wrong");
    var wrong = gapfillWrongWords(wrongInput.value, editing.data.distractors);
    if (wrong.length > 6 || wrong.some(function(w) { return w.length > 100; })) { showFieldError(wrongInput, t("validate.gapfillWrong")); return; }
    data = Object.assign({}, editing.data, { text: text, distractors: wrong });
  }
  var editingId = state.editingCardId;
  var editingLessonId = state.editingCardLessonId;
  if (!editingId) return;
  withBusy(this, function() {
    return store.updateCard(editingId, editingLessonId, { data: data }).then(function() {
      closeModal("card-cloze");
      syncEditedCardIntoStudySession(editingId, data);
      renderCards();
      if (getActiveScreen() === "upstream") renderUpstream();
    });
  });
});

document.getElementById("btn-save-card-mcq").addEventListener("click", function() {
  var q = document.getElementById("card-q-input").value.trim();
  var c = document.getElementById("card-correct-input").value.trim();
  var distractors = Array.from(
    document.getElementById("mcq-distractor-list").querySelectorAll("input")
  ).map(function(i) { return i.value.trim(); }).filter(Boolean);
  if (!q || !c || distractors.length === 0 || distractors.length > 4) {
    var emptyMcq = !q ? "card-q-input" : !c ? "card-correct-input" : "mcq-distractor-list";
    showFieldError(document.getElementById(emptyMcq), t("validate.fillMcq"));
    return;
  }
  var explanation = document.getElementById("card-explanation-input").value.trim();
  var data = { question: q, correct: c, distractors: distractors };
  if (explanation) data.explanation = explanation;
  var editingId = state.editingCardId;
  var editingLessonId = state.editingCardLessonId;
  withBusy(this, function() {
    var p;
    if (editingId) {
      p = store.updateCard(editingId, editingLessonId, { data: data });
    } else {
      p = store.createCard({ lessonId: state.currentLesson.id, format: "mcq", data: data });
    }
    return p.then(function() {
      closeModal("card-mcq");
      if (editingId) syncEditedCardIntoStudySession(editingId, data);
      renderCards();
    });
  });
});

document.getElementById("btn-add-card").addEventListener("click", openAddCard);
document.getElementById("btn-empty-add-card").addEventListener("click", openAddCard);

/* ============================
   TRUE/FALSE CARD MODAL
   ============================ */

document.getElementById("tf-answer-picker").addEventListener("click", function(e) {
  var btn = e.target.closest(".tf-answer-btn");
  if (!btn) return;
  document.querySelectorAll(".tf-answer-btn").forEach(function(b) { b.classList.remove("selected"); });
  btn.classList.add("selected");
  state.tfAnswer = btn.dataset.value;
  clearFieldError(document.getElementById("tf-answer-picker"));
});

document.getElementById("card-tf-statement-input").addEventListener("input", function() {
  renderLatex(this.value, document.getElementById("card-tf-statement-preview"));
});

document.getElementById("btn-save-card-tf").addEventListener("click", function() {
  var statement = document.getElementById("card-tf-statement-input").value.trim();
  if (!statement) { showFieldError(document.getElementById("card-tf-statement-input"), t("validate.enterStatement")); return; }
  if (!state.tfAnswer) { showFieldError(document.getElementById("tf-answer-picker"), t("validate.selectTrueFalse")); return; }
  var explanation = document.getElementById("card-tf-explanation-input").value.trim();
  var data = { statement: statement, correct: state.tfAnswer };
  if (explanation) data.explanation = explanation;
  var editingId = state.editingCardId;
  var editingLessonId = state.editingCardLessonId;
  withBusy(this, function() {
    var p = editingId
      ? store.updateCard(editingId, editingLessonId, { data: data })
      : store.createCard({ lessonId: state.currentLesson.id, format: "true-false", data: data });
    return p.then(function() {
      closeModal("card-tf");
      if (editingId) syncEditedCardIntoStudySession(editingId, data);
      renderCards();
    });
  });
});

/* ============================
   IMAGE-DEF CARD MODAL
   ============================ */

var stagedImageUrl = null;
var uploadSeq = 0;

document.getElementById("btn-pick-image").addEventListener("click", function() {
  document.getElementById("card-image-input").click();
});

document.getElementById("card-image-drop").addEventListener("click", function(e) {
  if (e.target.tagName === "IMG") return;
  document.getElementById("card-image-input").click();
});

function handleImageFile(file) {
  if (!file) return;
  if (!IS_SERVER) { showFieldError(document.getElementById("card-image-drop"), t("validate.imageUploadRequiresServer")); return; }
  var ALLOWED = ["image/jpeg", "image/png", "image/gif", "image/webp"];
  if (ALLOWED.indexOf(file.type) === -1) {
    showFieldError(document.getElementById("card-image-drop"), t("validate.unsupportedFileType"));
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    showFieldError(document.getElementById("card-image-drop"), t("validate.fileTooLarge"));
    return;
  }
  clearFieldError(document.getElementById("card-image-drop"));
  var reader = new FileReader();
  reader.onload = function(ev) {
    var prev = document.getElementById("card-image-preview");
    prev.src = ev.target.result;
    prev.classList.remove("hidden");
    document.getElementById("card-image-drop-label").classList.add("hidden");
  };
  reader.readAsDataURL(file);
  var mySeq = ++uploadSeq;
  var previousUrl = stagedImageUrl;
  stagedImageUrl = null;
  var formData = new FormData();
  formData.append("image", file);
  fetch("/api/upload", { method: "POST", credentials: "same-origin", body: formData })
    .then(function(r) { return r.json().then(function(d) { if (!r.ok) throw new Error(serverError(d, t("error.uploadFailed"))); return d; }); })
    .then(function(d) { if (uploadSeq === mySeq) stagedImageUrl = d.url; })
    .catch(function(err) { if (uploadSeq === mySeq) { showToast(t("error.uploadFailedWithMessage", { message: err.message }), "error"); stagedImageUrl = previousUrl; } });
}

document.getElementById("card-image-input").addEventListener("change", function() {
  handleImageFile(this.files[0]);
});

var dropZone = document.getElementById("card-image-drop");
dropZone.addEventListener("dragover", function(e) { e.preventDefault(); this.classList.add("drag-over"); });
dropZone.addEventListener("dragleave", function() { this.classList.remove("drag-over"); });
dropZone.addEventListener("drop", function(e) {
  e.preventDefault();
  this.classList.remove("drag-over");
  handleImageFile(e.dataTransfer.files[0]);
});

document.getElementById("btn-save-card-imagedef").addEventListener("click", function() {
  if (!stagedImageUrl) { showFieldError(document.getElementById("card-image-drop"), t("validate.chooseImageFirst")); return; }
  var def = document.getElementById("card-imagedef-input").value.trim();
  if (!def) { showFieldError(document.getElementById("card-imagedef-input"), t("validate.enterDefinition")); return; }
  var data = { imageUrl: stagedImageUrl, def: def };
  var editingId = state.editingCardId;
  var editingLessonId = state.editingCardLessonId;
  withBusy(this, function() {
    var p = editingId
      ? store.updateCard(editingId, editingLessonId, { data: data })
      : store.createCard({ lessonId: state.currentLesson.id, format: "image-def", data: data });
    return p.then(function() {
      closeModal("card-imagedef");
      if (editingId) syncEditedCardIntoStudySession(editingId, data);
      renderCards();
    });
  });
});

/* ============================
   BULK ADD MODAL
   ============================ */

var bulkTimer = null;
document.getElementById("bulk-input").addEventListener("input", function() {
  clearTimeout(bulkTimer);
  var val = this.value;
  var format = state.currentLesson ? state.currentLesson.format : "term-def";
  bulkTimer = setTimeout(function() { renderBulkPreview(val, format); }, 300);
});

function renderBulkPreview(raw, format) {
  var preview = document.getElementById("bulk-preview");
  var rejected = [];
  var cards = format === "term-def" ? parseBulkTermDef(raw, rejected) : format === "true-false" ? parseBulkTF(raw, rejected) : parseBulkMCQ(raw, rejected);
  preview.innerHTML = "";
  if (cards.length === 0 && rejected.length === 0) return;
  var countEl = document.createElement("div");
  countEl.className = "bulk-preview-count";
  countEl.textContent = t("bulk.cardsDetected", { n: cards.length });
  preview.appendChild(countEl);
  cards.slice(0, 5).forEach(function(card) {
    var item = document.createElement("div");
    item.className = "bulk-preview-item";
    var termEl = document.createElement("div");
    var defEl  = document.createElement("div");
    termEl.className = "bp-term";
    defEl.className  = "bp-def";
    if (format === "term-def") {
      renderLatex(card.data.term, termEl);
      renderLatex(card.data.def, defEl);
    } else if (format === "true-false") {
      renderLatex(card.data.statement, termEl);
      defEl.textContent = "✓ " + (card.data.correct === "true" ? t("common.true") : t("common.false"));
    } else {
      renderLatex(card.data.question, termEl);
      renderLatex("✓ " + card.data.correct, defEl);
    }
    item.appendChild(termEl);
    item.appendChild(defEl);
    preview.appendChild(item);
  });
  if (cards.length > 5) {
    var more = document.createElement("div");
    more.className = "bulk-preview-count";
    more.textContent = t("bulk.andMore", { n: cards.length - 5 });
    preview.appendChild(more);
  }
  renderBulkRejected(preview, rejected);
}

// Lists the lines a bulk paste will skip and why, so nothing is dropped silently.
function renderBulkRejected(container, rejected) {
  if (!rejected.length) return;
  var box = document.createElement("div");
  box.className = "bulk-preview-rejected";
  var head = document.createElement("div");
  head.className = "bulk-preview-rejected-head";
  head.textContent = t("bulk.linesSkipped", { n: rejected.length });
  box.appendChild(head);
  rejected.slice(0, 10).forEach(function(r) {
    var row = document.createElement("div");
    row.textContent = t("bulk.lineReason", { n: r.line, reason: r.reason });
    box.appendChild(row);
  });
  if (rejected.length > 10) {
    var more = document.createElement("div");
    more.textContent = t("bulk.andMore", { n: rejected.length - 10 });
    box.appendChild(more);
  }
  container.appendChild(box);
}

function openBulkAdd() {
  if (!state.currentLesson) return;
  var format = state.currentLesson.format;
  document.getElementById("modal-bulk-title").textContent = t("bulk.addCardsTitle");
  document.getElementById("bulk-input").value = "";
  document.getElementById("bulk-preview").innerHTML = "";
  var errEl = document.getElementById("bulk-error");
  if (errEl) errEl.classList.add("hidden");
  var hint = format === "term-def"
    ? t("bulk.hintTermDef")
    : format === "true-false"
    ? t("bulk.hintTrueFalse")
    : t("bulk.hintMcq");
  document.getElementById("bulk-hint").textContent = hint;
  openModal("bulk");
  document.getElementById("bulk-input").focus();
}

document.getElementById("btn-bulk-add").addEventListener("click", openBulkAdd);

document.getElementById("btn-save-bulk").addEventListener("click", function() {
  var raw    = document.getElementById("bulk-input").value;
  var format = state.currentLesson ? state.currentLesson.format : "term-def";
  var cards  = format === "term-def" ? parseBulkTermDef(raw) : format === "true-false" ? parseBulkTF(raw) : parseBulkMCQ(raw);
  var errEl  = document.getElementById("bulk-error");
  if (cards.length === 0) {
    if (errEl) { errEl.textContent = t("bulk.noValidCards"); errEl.classList.remove("hidden"); }
    return;
  }
  if (errEl) errEl.classList.add("hidden");
  var withLesson = cards.map(function(c) {
    return { lessonId: state.currentLesson.id, format: c.format, data: c.data };
  });
  withBusy(this, function() {
    return store.createCards(withLesson).then(function() {
      closeModal("bulk");
      renderCards();
      showToast(t("toast.cardsAdded", { n: withLesson.length }));
    });
  });
});

/* ============================
   DELETE CONFIRM
   ============================ */

function confirmAction(msg, cb, actionKey) {
  var keys = { archive: ["confirm.archiveTitle", "common.archive"], leave: ["confirm.leaveTitle", "study.exit"],
    discard: ["confirm.discardTitle", "confirm.discard"], review: ["confirm.reviewTitle", "upstream.markReviewed"],
    disableLink: ["share.disableLinkTitle", "share.disableLink"], endCram: ["cram.confirmEndTitle", "cram.end"],
    layout: ["layout.confirmTitle", "layout.switch"] }[actionKey]
    || ["delete.confirmTitle", "common.delete"];
  var titleKey = keys[0];
  var buttonKey = keys[1];
  var title = document.getElementById("delete-confirm-title");
  var button = document.getElementById("btn-confirm-delete");
  if (title) {
    title.setAttribute("data-i18n", titleKey);
    title.textContent = t(titleKey);
  }
  if (button) {
    button.setAttribute("data-i18n", buttonKey);
    button.textContent = t(buttonKey);
    // Switching a layout loses nothing, so its button is not the red one.
    button.className = actionKey === "layout" ? "btn btn-primary" : "btn btn-danger";
  }
  document.getElementById("delete-confirm-text").textContent = msg;
  state.deleteCallback = cb;
  openModal("delete");
}

function confirmDelete(msg, cb) {
  confirmAction(msg, cb, "delete");
}

document.getElementById("btn-confirm-delete").addEventListener("click", function() {
  haptic("danger");
  closeModal("delete");
  if (state.deleteCallback) { state.deleteCallback(); state.deleteCallback = null; }
});

/* ============================
   STUDY SETUP
   ============================ */

function openSetup(scope) {
  // Build a study scope. Default = the single currently-open lesson.
  state.studyScope = scope || {
    lessonIds: [state.currentLesson.id],
    lessons: [state.currentLesson],
    returnScreen: "lesson",
    title: state.currentLesson.title
  };

  // Reset pills to defaults
  setPillGroup("setup-count", "all");
  setPillGroup("setup-filter", "all");
  setPillGroup("setup-mode", "flashcard");
  document.getElementById("setup-filter-hint").textContent = t(FILTER_HINT_KEYS.all);
  document.getElementById("setup-mode-hint").textContent = t(MODE_HINT_KEYS.flashcard);

  // Say what's being studied: the lesson's name, or how many lessons together.
  var scopeLabel = document.getElementById("setup-scope-label");
  var scopeLessons = state.studyScope.lessons;
  scopeLabel.textContent = scopeLessons.length > 1
    ? t("setup.studyingTogether", { n: scopeLessons.length })
    : (scopeLessons[0] && scopeLessons[0].title) || "";
  scopeLabel.classList.toggle("hidden", !scopeLabel.textContent);

  // Show Interleaved pill only for multi-lesson sessions; always default to in-order
  var multiLesson = state.studyScope.lessons.length > 1;
  document.getElementById("pill-order-interleaved").style.display = multiLesson ? "" : "none";
  setPillGroup("setup-order", "in-order");
  setOrderHint("in-order");

  renderSetupPresets();
  resetSetupPresetSaveRow();

  showScreen("setup");

  // Fetch card + stats data once up front — both the live match-count preview below and
  // the eventual Start click reuse this same promise (startStudy() awaits it too), so
  // opening Setup never causes more network round-trips than clicking Start alone used to.
  var matchCountEl = document.getElementById("setup-match-count");
  if (matchCountEl) matchCountEl.textContent = "";
  document.getElementById("btn-start-study").disabled = false;
  var requestId = ++state.setupRequestId;
  var ids = state.studyScope.lessonIds;
  var reviewsTodayPromise = IS_SERVER ? store.getReviewsToday() : Promise.resolve({ count: 0 });
  state.setupDataPromise = Promise.all([store.getBulkCards(ids), reviewsTodayPromise]).then(function(results) {
    var cards = results[0], reviewsToday = results[1].count;
    var knownMap = {};
    cards.forEach(function(c) {
      if (c.known !== null && c.known !== undefined) knownMap[c.id] = c.known === 1 || c.known === true;
    });
    return store.getDifficultyMap(cards.map(function(c) { return c.id; })).then(function(statsMap) {
      var data = { cards: cards, knownMap: knownMap, statsMap: statsMap, reviewsToday: reviewsToday };
      // Ignore if the user has since reopened Setup for a different scope before this resolved.
      if (requestId === state.setupRequestId) updateSetupMatchCount(data);
      return data;
    });
  }).catch(function() {
    // A rejected promise here would otherwise leave the match count blank forever and make
    // Start silently do nothing (its .then() never fires). Resolve with an empty card list
    // instead — startStudy() already alerts on a zero-card result, so Start still gives
    // the user a clear signal rather than a dead button.
    if (requestId === state.setupRequestId && matchCountEl) {
      matchCountEl.textContent = t("setup.loadFailed");
      matchCountEl.classList.add("setup-match-count-warn");
    }
    return { cards: [], knownMap: {}, statsMap: {}, reviewsToday: 0, loadFailed: true };
  });
}

// The Mixed up pill shows only when a pair has both cards in the chosen lessons.
function updateSetupMixedPill(cards) {
  var pill = document.getElementById("setup-filter-mixedup");
  if (!pill) return;
  var pairs = mixedPairs(cards).length;
  pill.classList.toggle("hidden", pairs === 0 && !pill.classList.contains("active"));
  document.getElementById("setup-mixedup-count").textContent = pairs;
}

// Each mixed-up pair once, both cards present and studyable: [{a, b, n}].
function mixedPairs(cards) {
  var byId = {};
  cards.forEach(function(c) { if (!c.rewrite_pending) byId[c.id] = c; });
  var out = [];
  Object.keys(byId).forEach(function(id) {
    (byId[id].mixed_with || []).forEach(function(m) {
      if (byId[m.id] && id < m.id) out.push({ a: byId[id], b: byId[m.id], n: m.n });
    });
  });
  return out;
}

function updateSetupMatchCount(data) {
  var countEl = document.getElementById("setup-match-count");
  if (!countEl || !data) return;
  // Keep saying the load failed; recounting the empty fallback would blame the filter.
  if (data.loadFailed) {
    countEl.textContent = t("setup.loadFailed");
    countEl.classList.add("setup-match-count-warn");
    return;
  }
  updateSetupMixedPill(data.cards);
  var filterPill = document.querySelector("#setup-filter .pill.active");
  var filter = filterPill ? filterPill.dataset.value : "all";
  var matched = filterCardsBySetup(data.cards, filter, data.knownMap, data.statsMap, data.reviewsToday);
  var countPill = document.querySelector("#setup-count .pill.active");
  var limit = countPill && countPill.dataset.value !== "all" ? parseInt(countPill.dataset.value, 10) : Infinity;
  var n = Math.min(limit, matched.length);
  countEl.classList.toggle("setup-match-count-warn", matched.length === 0);
  // Due Only and Needs Recall are capped by Max reviews per day, while Home's due badge is
  // not. Saying "no cards match" next to a "20 due" badge reads as a bug, so name the cap.
  var uncapped = matched.length === 0 && (filter === "due" || filter === "needsRecall")
    ? filterCardsBySetup(data.cards, filter, data.knownMap, data.statsMap, data.reviewsToday, true).length : 0;
  countEl.textContent = uncapped > 0
    ? t("setup.reviewCapReached", { due: uncapped, done: data.reviewsToday, cap: state.maxReviewsPerDay })
    : matched.length === 0 ? t("study.noCardsMatchFilter")
    : n < matched.length ? t("setup.studyCountOf", { n: n, total: matched.length })
    : t("setup.studyCount", { n: n });
  document.getElementById("btn-start-study").disabled = matched.length === 0;
}

// Dates and numbers follow the app's language, not the phone's: a phone set to English
// showed "1,234" and "Oct 19" inside Vietnamese sentences, and a Vietnamese one the reverse.
function appLocale() {
  return state.language === "vi" ? "vi-VN" : "en-US";
}

function setPillGroup(groupId, value) {
  var group = document.getElementById(groupId);
  group.querySelectorAll(".pill").forEach(function(p) {
    p.classList.toggle("active", p.dataset.value === value);
    p.setAttribute("aria-pressed", String(p.dataset.value === value));
  });
}

function renderSetupPresets() {
  var list = document.getElementById("setup-presets-list");
  if (!list) return;
  list.innerHTML = state.studyPresets.map(function(preset, i) {
    var numBadge = i < 9 ? '<span class="setup-preset-chip-num">' + (i + 1) + '</span>' : '';
    // The whole chip applies it. Only the 78x20 name did, with a 22px delete 4px away, so a
    // slightly wide tap asked to delete the preset. Deleting lives in Manage presets.
    return '<button type="button" class="setup-preset-chip" data-preset-id="' + escHtml(preset.id) + '" aria-pressed="false">' +
      numBadge +
      '<span class="setup-preset-chip-name">' + escHtml(preset.name) + '</span>' +
      '</button>';
  }).join("");
  // No presets: no section. An empty row, a gear with nothing to manage and the save button
  // took 106px above Card Count on a phone; saving now sits after the choices.
  document.getElementById("setup-presets-section").classList.toggle("hidden", !state.studyPresets.length);
  syncPresetChips();
}

// The chip of the preset in effect stays marked until a pill changes what it set.
function setupPillValue(groupId) {
  var on = document.querySelector("#" + groupId + " .pill.active");
  return on ? on.dataset.value : null;
}

function syncPresetChips() {
  var applied = state.appliedPreset;
  var still = applied && ["setup-count", "setup-filter", "setup-mode", "setup-order"].every(function(g) {
    return setupPillValue(g) === applied.values[g];
  });
  document.querySelectorAll("#setup-presets-list .setup-preset-chip").forEach(function(chip) {
    var on = !!still && chip.dataset.presetId === applied.id;
    chip.classList.toggle("active", on);
    chip.setAttribute("aria-pressed", String(on));
  });
}

function applyStudyPreset(preset) {
  setPillGroup("setup-count", preset.count);
  setPillGroup("setup-filter", preset.filter);
  // needsRecall cards are, by definition, cards only ever confirmed via quiz recognition —
  // studying them in Quiz mode again wouldn't change that, so force Flashcard mode, same
  // guard as the manual filter-pill handler, so a preset can't silently produce a no-op session.
  var mode = preset.filter === "needsRecall" ? "flashcard" : preset.mode;
  setPillGroup("setup-mode", mode);
  // Interleaved only applies to multi-lesson sessions — its pill is hidden otherwise, so
  // falling back avoids silently activating a pill the user can't see.
  var multiLesson = state.studyScope && state.studyScope.lessons.length > 1;
  var order = preset.order === "interleaved" && !multiLesson ? "in-order" : preset.order;
  if (order === "cram" && mode === "quiz") order = "shuffle";
  setPillGroup("setup-order", order);
  setOrderHint(order);
  state.appliedPreset = { id: preset.id, values: { "setup-count": String(preset.count), "setup-filter": preset.filter, "setup-mode": mode, "setup-order": order } };
  syncPresetChips();

  var filterHint = document.getElementById("setup-filter-hint");
  var filterKey = FILTER_HINT_KEYS[preset.filter];
  if (filterHint) filterHint.textContent = filterKey ? t(filterKey) : "";
  var modeHint = document.getElementById("setup-mode-hint");
  var modeKey = MODE_HINT_KEYS[mode];
  if (modeHint) modeHint.textContent = modeKey ? t(modeKey) : "";

  var thisRequestId = state.setupRequestId;
  state.setupDataPromise.then(function(data) {
    if (thisRequestId === state.setupRequestId) updateSetupMatchCount(data);
  });
}

function savePresetsToServer() {
  fetch("/api/auth/preferences", {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ studyPresets: state.studyPresets })
  }).catch(function() {});
  try {
    var cached = JSON.parse(localStorage.getItem("fc-preferences") || "{}");
    cached.studyPresets = state.studyPresets;
    localStorage.setItem("fc-preferences", JSON.stringify(cached));
  } catch (_) {}
}

function resetSetupPresetSaveRow() {
  document.getElementById("setup-preset-name-input").classList.add("hidden");
  document.getElementById("setup-preset-name-input").value = "";
  document.getElementById("btn-setup-confirm-preset").classList.add("hidden");
  document.getElementById("btn-setup-cancel-preset").classList.add("hidden");
  document.getElementById("btn-setup-save-preset").classList.remove("hidden");
}

document.getElementById("setup-presets-list").addEventListener("click", function(e) {
  var chip = e.target.closest(".setup-preset-chip");
  if (!chip) return;
  var preset = state.studyPresets.filter(function(p) { return p.id === chip.dataset.presetId; })[0];
  if (preset) applyStudyPreset(preset);
});

// After the pill's own handler, which may also move other groups (needsRecall forces Flashcard).
document.addEventListener("click", function(e) {
  if (state.appliedPreset && e.target.closest && e.target.closest("#screen-setup .pill")) setTimeout(syncPresetChips, 0);
});

document.getElementById("btn-setup-save-preset").addEventListener("click", function() {
  this.classList.add("hidden");
  document.getElementById("btn-setup-confirm-preset").classList.remove("hidden");
  document.getElementById("btn-setup-cancel-preset").classList.remove("hidden");
  var input = document.getElementById("setup-preset-name-input");
  input.classList.remove("hidden");
  input.focus();
});

document.getElementById("btn-setup-cancel-preset").addEventListener("click", function() {
  resetSetupPresetSaveRow();
});

document.getElementById("setup-preset-name-input").addEventListener("keydown", function(e) {
  if (e.isComposing || e.keyCode === 229) return;
  if (e.key === "Enter") { e.preventDefault(); document.getElementById("btn-setup-confirm-preset").click(); }
  else if (e.key === "Escape") { e.preventDefault(); document.getElementById("btn-setup-cancel-preset").click(); }
});

document.getElementById("btn-setup-confirm-preset").addEventListener("click", function() {
  var name = document.getElementById("setup-preset-name-input").value.trim();
  if (!name) return;
  var orderEl = document.querySelector("#setup-order .pill.active");
  var preset = {
    id: genId("preset"),
    name: name,
    count: document.querySelector("#setup-count .pill.active").dataset.value,
    filter: document.querySelector("#setup-filter .pill.active").dataset.value,
    mode: document.querySelector("#setup-mode .pill.active").dataset.value,
    order: orderEl ? orderEl.dataset.value : "in-order"
  };
  state.studyPresets.push(preset);
  savePresetsToServer();
  renderSetupPresets();
  resetSetupPresetSaveRow();
});

/* ============================
   MANAGE PRESETS (reorder / rename / update-to-current)
   ============================ */

// Short display labels for a preset's saved values, nested under one object (rather than three
// separate top-level vars) to keep this feature's lookup tables from adding to the module's
// already-large set of globals. Distinct from FILTER_HINT_KEYS/MODE_HINT_KEYS below (those are
// full descriptive sentences for the setup screen's hint text, not compact enough here).
var PRESET_LABEL_KEYS = {
  filter: { all: "setup.allCards", due: "setup.dueOnly", needsRecall: "setup.needsRecall", learning: "setup.stillLearning", updated: "setup.updated" },
  mode: { flashcard: "setup.flashcards", "flashcard-write": "setup.flashcardWrite", quiz: "setup.quiz" },
  order: { "in-order": "setup.inOrder", shuffle: "common.shuffle", interleaved: "setup.interleaved" }
};
function presetLabel(kind, value) {
  var key = PRESET_LABEL_KEYS[kind][value];
  return key ? t(key) : value;
}

// "Update to current setup" has no visible effect on the row otherwise — reorder/rename/
// delete are all self-evidently visible (the row moves/renames/disappears), but overwriting
// count/filter/mode/order previously changed nothing a user could see without hovering a
// tooltip. This summary line is both the "what does this preset currently hold" context AND
// the after-the-fact confirmation that an update actually took effect.
function formatPresetSummary(preset) {
  var count = preset.count === "all" ? t("setup.all") : preset.count;
  return [count, presetLabel("filter", preset.filter), presetLabel("mode", preset.mode), presetLabel("order", preset.order)].join(" · ");
}

// A function, not a cached string — it's re-read at render time AND at the flash-feedback
// revert (below), and both need the label re-evaluated fresh against the active language, not
// frozen at whatever language was active when the script first loaded.
function manageUpdateBtnDefaultHtml() {
  return ICON_SAVE + " " + t("setup.updatePresetHint");
}

function renderManagePresetsList() {
  var list = document.getElementById("manage-presets-list");
  var presets = state.studyPresets;
  document.getElementById("manage-presets-empty").classList.toggle("hidden", presets.length > 0);
  list.innerHTML = presets.map(function(preset, i) {
    return '<div class="manage-preset-row">' +
      '<div class="manage-preset-row-top">' +
        '<span class="manage-preset-num">' + (i + 1) + '</span>' +
        '<div class="manage-preset-reorder">' +
          '<button class="icon-btn manage-preset-up" data-preset-id="' + escHtml(preset.id) + '" title="' + escHtml(t("setup.moveUp")) + '" aria-label="' + escHtml(t("setup.moveUp")) + '"' + (i === 0 ? " disabled" : "") + '>' + ICON_CHEVRON_UP + '</button>' +
          '<button class="icon-btn manage-preset-down" data-preset-id="' + escHtml(preset.id) + '" title="' + escHtml(t("setup.moveDown")) + '" aria-label="' + escHtml(t("setup.moveDown")) + '"' + (i === presets.length - 1 ? " disabled" : "") + '>' + ICON_CHEVRON_DOWN + '</button>' +
        '</div>' +
        '<span class="manage-preset-name">' + escHtml(preset.name) + '</span>' +
        '<input type="text" class="manage-preset-name-input hidden" data-preset-id="' + escHtml(preset.id) + '" maxlength="40" value="' + escHtml(preset.name) + '">' +
        '<button class="icon-btn manage-preset-rename" title="' + escHtml(t("setup.renamePreset")) + '" aria-label="' + escHtml(t("setup.renamePreset")) + '">' + ICON_EDIT + '</button>' +
        '<button class="icon-btn danger manage-preset-delete" data-preset-id="' + escHtml(preset.id) + '" title="' + escHtml(t("common.delete")) + '" aria-label="' + escHtml(t("common.delete")) + '">' + ICON_DELETE + '</button>' +
      '</div>' +
      '<div class="manage-preset-row-bottom">' +
        '<span class="manage-preset-summary">' + escHtml(formatPresetSummary(preset)) + '</span>' +
        '<button class="btn btn-sm btn-ghost manage-preset-update" data-preset-id="' + escHtml(preset.id) + '">' + manageUpdateBtnDefaultHtml() + '</button>' +
      '</div>' +
    '</div>';
  }).join("");
}

document.getElementById("btn-manage-presets").addEventListener("click", function() {
  renderManagePresetsList();
  openModal("manage-presets");
});

function movePreset(presetId, direction) {
  var idx = state.studyPresets.findIndex(function(p) { return p.id === presetId; });
  var newIdx = idx + direction;
  if (idx === -1 || newIdx < 0 || newIdx >= state.studyPresets.length) return;
  var tmp = state.studyPresets[idx];
  state.studyPresets[idx] = state.studyPresets[newIdx];
  state.studyPresets[newIdx] = tmp;
  savePresetsToServer();
  renderManagePresetsList();
  renderSetupPresets();
}

// Rename commits on focusout (covers Enter-via-blur, Tab, and click-away in one place) rather
// than a separate confirm button — the input row already reads as "editing," and firing on
// blur matches how the existing preset-name field elsewhere just gets typed into directly.
//
// Deliberately does NOT call renderManagePresetsList() — a full re-render replaces the list's
// innerHTML, which detaches every button in it, including whatever the user is mid-click on:
// clicking a DIFFERENT row's Update/Delete/move button while this input is still focused blurs
// it first (mousedown fires before click), and if that blur's handler re-rendered the list out
// from under the click, the click event would arrive at a now-detached node and never bubble to
// the delegated listener below — silently swallowing that click. Updating just this one row's
// two elements in place keeps every other button's identity intact across the commit.
function commitPresetRename(inputEl) {
  var presetId = inputEl.dataset.presetId;
  var preset = state.studyPresets.filter(function(p) { return p.id === presetId; })[0];
  if (!preset) return;
  var trimmed = inputEl.value.trim();
  if (trimmed && trimmed !== preset.name) {
    preset.name = trimmed;
    savePresetsToServer();
    renderSetupPresets(); // a different list, on a different screen — safe to fully re-render
  }
  var row = inputEl.closest(".manage-preset-row");
  row.querySelector(".manage-preset-name").textContent = preset.name;
  inputEl.value = preset.name;
  inputEl.classList.add("hidden");
  row.querySelector(".manage-preset-name").classList.remove("hidden");
}

document.getElementById("manage-presets-list").addEventListener("click", function(e) {
  var upBtn = e.target.closest(".manage-preset-up");
  if (upBtn) { movePreset(upBtn.dataset.presetId, -1); return; }
  var downBtn = e.target.closest(".manage-preset-down");
  if (downBtn) { movePreset(downBtn.dataset.presetId, 1); return; }

  var renameBtn = e.target.closest(".manage-preset-rename");
  if (renameBtn) {
    var row = renameBtn.closest(".manage-preset-row");
    row.querySelector(".manage-preset-name").classList.add("hidden");
    var input = row.querySelector(".manage-preset-name-input");
    input.classList.remove("hidden");
    input.focus();
    input.select();
    return;
  }

  var updateBtn = e.target.closest(".manage-preset-update");
  if (updateBtn) {
    var preset = state.studyPresets.filter(function(p) { return p.id === updateBtn.dataset.presetId; })[0];
    if (!preset) return;
    var orderEl = document.querySelector("#setup-order .pill.active");
    preset.count = document.querySelector("#setup-count .pill.active").dataset.value;
    preset.filter = document.querySelector("#setup-filter .pill.active").dataset.value;
    preset.mode = document.querySelector("#setup-mode .pill.active").dataset.value;
    preset.order = orderEl ? orderEl.dataset.value : "in-order";
    savePresetsToServer();
    // The summary line is the real feedback (it now visibly shows the new values) — the
    // button's own text briefly confirming "Updated" on top of that (same pattern as "Copy
    // Prompt" elsewhere in this file) covers the case where the values happened to already
    // match, when the summary line wouldn't visibly change at all.
    updateBtn.closest(".manage-preset-row-bottom").querySelector(".manage-preset-summary").textContent = formatPresetSummary(preset);
    flashButtonFeedback(updateBtn, ICON_CHECK + " " + t("setup.presetUpdated"), manageUpdateBtnDefaultHtml(), 1500);
    return;
  }

  var deleteBtn = e.target.closest(".manage-preset-delete");
  if (deleteBtn) {
    var presetId = deleteBtn.dataset.presetId;
    var toDelete = state.studyPresets.filter(function(p) { return p.id === presetId; })[0];
    if (!toDelete) return;
    confirmDelete(t("setup.deletePresetConfirm", { name: toDelete.name }), function() {
      state.studyPresets = state.studyPresets.filter(function(p) { return p.id !== presetId; });
      savePresetsToServer();
      renderManagePresetsList();
      renderSetupPresets();
    });
  }
});

document.getElementById("manage-presets-list").addEventListener("keydown", function(e) {
  if (e.target.classList.contains("manage-preset-name-input") && e.key === "Enter") {
    e.preventDefault();
    e.target.blur(); // triggers the focusout handler below, which commits
  }
});

document.getElementById("manage-presets-list").addEventListener("focusout", function(e) {
  if (e.target.classList.contains("manage-preset-name-input")) {
    commitPresetRename(e.target);
  }
});

// Pill group click handlers
var FILTER_HINT_KEYS = {
  all:         "setup.hintAll",
  due:         "setup.hintDue",
  needsRecall: "setup.hintNeedsRecall",
  learning:    "setup.hintLearning",
  updated:     "setup.hintUpdated",
  leeches:     "setup.hintLeeches",
  mixedUp:     "setup.hintMixedUp"
};

var MODE_HINT_KEYS = {
  flashcard:       "setup.hintFlashcardMode",
  "flashcard-write": "setup.hintFlashcardWriteMode",
  quiz:            "setup.hintQuizMode"
};

["setup-count","setup-filter","setup-mode","setup-order"].forEach(function(groupId) {
  document.getElementById(groupId).addEventListener("click", function(e) {
    var pill = e.target.closest(".pill");
    if (!pill) return;
    setPillGroup(groupId, pill.dataset.value);
    // A mouse click leaves the pill focused, which would make the next Enter re-select it
    // instead of starting the session.
    if (e.detail) pill.blur();
    if (groupId === "setup-filter") {
      var hint = document.getElementById("setup-filter-hint");
      var key = FILTER_HINT_KEYS[pill.dataset.value];
      if (hint) hint.textContent = key ? t(key) : "";
      // needsRecall cards are only ever confirmed via quiz recognition — default to
      // Flashcard so picking this filter doesn't silently produce a no-op session.
      if (pill.dataset.value === "mixedUp") {
        setPillGroup("setup-mode", "quiz");
        var modeHintMix = document.getElementById("setup-mode-hint");
        if (modeHintMix) modeHintMix.textContent = t(MODE_HINT_KEYS.quiz);
        if (document.querySelector("#setup-order .pill.active").dataset.value === "cram") {
          setPillGroup("setup-order", "shuffle");
          setOrderHint("shuffle");
        }
      }
      if (pill.dataset.value === "needsRecall") {
        setPillGroup("setup-mode", "flashcard");
        var modeHintOnFilterSwitch = document.getElementById("setup-mode-hint");
        if (modeHintOnFilterSwitch) modeHintOnFilterSwitch.textContent = t(MODE_HINT_KEYS.flashcard);
      }
    }
    // Filter changes which cards match; Card Count changes how many of them are studied.
    if (groupId === "setup-filter" || groupId === "setup-count") {
      var thisRequestId = state.setupRequestId;
      state.setupDataPromise.then(function(data) {
        if (thisRequestId === state.setupRequestId) updateSetupMatchCount(data);
      });
    }
    // Cram is a flashcard queue: a quiz has no "comes back later". Picking one gives up the other.
    if (groupId === "setup-order") {
      if (pill.dataset.value === "cram" && document.querySelector("#setup-mode .pill.active").dataset.value === "quiz") {
        setPillGroup("setup-mode", "flashcard");
        document.getElementById("setup-mode-hint").textContent = t(MODE_HINT_KEYS.flashcard);
      }
      setOrderHint(pill.dataset.value);
    }
    if (groupId === "setup-mode" && pill.dataset.value === "quiz" &&
        document.querySelector("#setup-order .pill.active").dataset.value === "cram") {
      setPillGroup("setup-order", "shuffle");
      setOrderHint("shuffle");
    }
    if (groupId === "setup-mode") {
      var modeHint = document.getElementById("setup-mode-hint");
      var modeKey = MODE_HINT_KEYS[pill.dataset.value];
      if (modeHint) modeHint.textContent = modeKey ? t(modeKey) : "";
    }
  });
});

// Leaving mid-session by keyboard or browser Back asks first; the Exit button stays a
// one-tap escape hatch. The session summary is deliberately not shown for an early exit.
function confirmLeaveStudy(leave) {
  var quiz = getActiveScreen() === "quiz";
  var log = state.studySessionLog || {};
  var done = quiz ? state.quizResults.length : state.studyCards.filter(function(c) { return log[c.id]; }).length;
  var total = quiz ? state.quizCards.length : state.studyCards.length;
  if (!done || done >= total) { leave(); return; }
  confirmAction(t("confirm.leaveSession", { n: done }), leave, "leave");
}

function markFcOverflow() {
  ["fc-front-content", "fc-back-content"].forEach(function(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.classList.toggle("fc-long", el.textContent.length > FC_LONG_TEXT);
    el.classList.toggle("fc-more", el.scrollHeight - el.scrollTop - el.clientHeight > 4);
  });
}
var FC_LONG_TEXT = 140;
["fc-front-content", "fc-back-content"].forEach(function(id) {
  var el = document.getElementById(id);
  if (el) el.addEventListener("scroll", markFcOverflow, { passive: true });
});
window.addEventListener("resize", function() {
  if (document.getElementById("screen-flashcard").classList.contains("active")) markFcOverflow();
});

// Return to wherever study was launched from (a lesson, or the class list for multi-lesson study)
function returnFromStudy() {
  dismissGradeUndo();
  state.studyNowNext = null;
  clearTimeout(state.fcAdvanceTimer);
  clearTimeout(state.quizAdvanceTimer);
  clearFlashcardTranslation();
  var target = studyReturnTarget();
  showScreen(target);
  if (target === "home") renderHome();
  else if (target === "upstream") renderUpstream();
  else if (target === "dashboard") renderDashboard();
  // The card list, not the class's lesson list: the session just changed every pill on it.
  else if (target === "lesson") renderCards();
  else if (target === "cram") renderCram();
  else renderLessons();
}

function studyReturnTarget() {
  return state.studyScope && state.studyScope.returnScreen ? state.studyScope.returnScreen : "lesson";
}

var BACK_LABEL_KEYS = {
  lesson: "results.backToLesson", home: "results.backToHome", class: "results.backToClass",
  upstream: "results.backToUpdates", dashboard: "results.backToDashboard", cram: "results.backToCram"
};

// The end-screen button names where it actually goes; it said "Back to Lesson" after a
// session started from Home, a class or Updates.
function setStudyBackLabels() {
  var key = BACK_LABEL_KEYS[studyReturnTarget()] || BACK_LABEL_KEYS.lesson;
  ["btn-results-back", "btn-summary-back"].forEach(function(id) {
    var el = document.getElementById(id);
    el.setAttribute("data-i18n", key);
    applyI18n(el.parentNode);
  });
}

/* ============================
   SESSION COMPLETE
   ============================ */

// Same clamp as the server's (attempts.js MAX_DURATION_MS): a card left open over lunch
// should not turn a six-minute session into an hour.
var SESSION_CARD_MAX_MS = 5 * 60 * 1000;
var STREAK_MILESTONES = [7, 14, 30, 50, 100, 200, 365, 500, 1000];

// Today's numbers as they were before this session, so the end screen can tell whether this
// session is what extended the streak or reached the daily goal.
function beginStudySession() {
  dismissGradeUndo();
  state.memStrip = { entries: {}, dueAt: {}, last: null, lastNotDue: false };
  state.sessionMs = 0;
  state.sessionDurations = [];
  state.sessionCards = {};
  state.sessionTodayAtStart = null;
  var token = state.sessionToken = {};
  if (IS_SERVER && store.getToday) {
    store.getToday().then(function(today) {
      if (state.sessionToken === token) state.sessionTodayAtStart = today;
    }).catch(function() {});
  }
  state.sessionClassesAtStart = null;
  if (IS_SERVER && store.getNewCardEstimate) {
    store.getNewCardEstimate().then(function(est) {
      if (state.sessionToken === token && est) state.sessionClassesAtStart = est.byClass || null;
    }).catch(function() {});
  }
  state.sessionAchAtStart = null;
  if (IS_SERVER && store.getAchievements) {
    store.getAchievements().then(function(data) {
      if (state.sessionToken === token) state.sessionAchAtStart = achSnapshot(data);
    }).catch(function() {});
  }
}

// Returns what was added, so undoing a grade can take the same amount back off.
// A card's clock stops while the app is hidden: time in another app is not study time, and
// a phone put down mid-card and picked up later had added up to the five-minute clamp for
// one answer. Moving the start forward by the time away keeps the measure a plain subtraction.
var cardClockHiddenAt = null;

function shiftCardClocks(st, awayMs) {
  if (!(awayMs > 0)) return;
  if (st.studyCardShownAt) st.studyCardShownAt += awayMs;
  if (st.quizCardShownAt) st.quizCardShownAt += awayMs;
}

if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("visibilitychange", function() {
    if (document.visibilityState === "hidden") { cardClockHiddenAt = Date.now(); return; }
    if (cardClockHiddenAt !== null) shiftCardClocks(state, Date.now() - cardClockHiddenAt);
    cardClockHiddenAt = null;
  });
}

// Each card's misses and longest answer this session, for the end screen's hardest cards.
// Returns the card's tally before this answer, so an undone grade can put it back.
function noteSessionCard(card, missed, ms) {
  var all = state.sessionCards = state.sessionCards || {};
  var before = all[card.id] ? Object.assign({}, all[card.id]) : null;
  var e = all[card.id] || (all[card.id] = { card: card, misses: 0, ms: 0 });
  if (missed) e.misses++;
  if (typeof ms === "number" && ms > 0) e.ms = Math.max(e.ms, Math.min(ms, SESSION_CARD_MAX_MS));
  return before;
}

// The cards that fought back: missed the most, then slowest. A card answered right counts
// only when it took at least twice the session's median and 20 s, so a calm pace shows none.
var SESSION_HARD_MAX = 3, SESSION_SLOW_MIN_MS = 20000;
function sessionHardest(tally, durations) {
  var d = (durations || []).slice().sort(function(a, b) { return a - b; });
  var median = d.length ? d[Math.floor(d.length / 2)] : 0;
  var slow = Math.max(SESSION_SLOW_MIN_MS, 2 * median);
  return Object.keys(tally || {}).map(function(id) { return tally[id]; })
    .filter(function(e) { return needTerm(e.card) && (e.misses > 0 || e.ms >= slow); })
    .sort(function(a, b) { return b.misses - a.misses || b.ms - a.ms; })
    .slice(0, SESSION_HARD_MAX);
}

function sessionHardHtml(list) {
  if (!list.length) return "";
  return '<p class="session-hard-title">' + escHtml(t("hard.title")) + '</p><ul class="session-hard-list">' +
    list.map(function(e) {
      var why = e.misses > 1 ? t("hard.missed", { n: e.misses }) : e.misses ? t("hard.missedOnce")
        : t("hard.slow", { n: Math.round(e.ms / 1000) });
      return '<li class="session-hard-item' + (e.misses ? ' is-missed' : '') + '"><b title="' + escHtml(needTerm(e.card)) + '">' + escHtml(needTerm(e.card)) + '</b>' +
        '<span>' + escHtml(why) + '</span></li>';
    }).join("") + '</ul>';
}

function renderSessionHard(id) {
  var box = document.getElementById(id);
  if (!box) return;
  var html = sessionHardHtml(sessionHardest(state.sessionCards, state.sessionDurations));
  box.innerHTML = html;
  box.classList.toggle("hidden", !html);
}

function addSessionTime(ms) {
  if (typeof ms !== "number" || !(ms > 0)) return 0;
  ms = Math.min(ms, SESSION_CARD_MAX_MS);
  state.sessionMs = (state.sessionMs || 0) + ms;
  (state.sessionDurations = state.sessionDurations || []).push(ms);
  return ms;
}

// Brainscape's "estimated time left". Seconds per card come from this session once it has
// three answers (pace varies by lesson and by day), else from the user's own history for the
// mode, else a guess. A median throughout, so one long pause does not swing it.
var ETA_FALLBACK_MS = { flashcard: 10000, quiz: 15000 };
var ETA_MIN_SAMPLES = 3;

function medianOf(values) {
  if (!values || !values.length) return null;
  var sorted = values.slice().sort(function(a, b) { return a - b; });
  var mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function estimateTimeLeftMs(remaining, source) {
  if (!(remaining > 0)) return 0;
  var own = state.sessionDurations && state.sessionDurations.length >= ETA_MIN_SAMPLES ? medianOf(state.sessionDurations) : null;
  var history = state.sessionTodayAtStart && state.sessionTodayAtStart.medianMs ? state.sessionTodayAtStart.medianMs[source] : null;
  return remaining * (own || history || ETA_FALLBACK_MS[source]);
}

function formatTimeLeft(ms) {
  if (!(ms > 0)) return "";
  return ms < 60000 ? t("eta.underMinute") : t("eta.minutes", { n: Math.round(ms / 60000) });
}

function studyProgressText(position, total, remaining, source) {
  var eta = formatTimeLeft(estimateTimeLeftMs(remaining, source));
  return position + " / " + total + (eta ? " · " + eta : "");
}

// The study bar. Inside a Study now run it spans both halves -- the reviews, then the new
// cards the summary offers next -- with a notch where the new cards start and a tick at the
// middle of each half, so the whole run is in view from the first card. Elsewhere it is one
// session with a tick at its middle.
var PB_MID_MIN_CARDS = 4;

function setStudyProgress(prefix, position, total, remaining, source) {
  var fill = document.getElementById(prefix + "-progress-fill");
  var bar = fill.parentNode;
  var run = state.studyNowRun;
  // A retry of the missed cards reuses the screen with fewer cards: the run no longer fits it.
  var split = run && run.reviews > 0 && run.fresh > 0 && total === (run.phase === "new" ? run.fresh : run.reviews);
  var newFirst = split && run.first === "new";
  var a = newFirst ? run.fresh : split ? run.reviews : 0;  // the half that runs first
  var b = newFirst ? run.reviews : split ? run.fresh : 0;
  var second = split && run.phase !== (newFirst ? "new" : "review");
  var whole = split ? a + b : total;
  var before = second ? a : 0;
  fill.style.transform = scaleXStyle(whole ? (before + position) / whole : 0);
  // A half of a few cards is a sliver; a middle tick in it sat against the notch like a glitch.
  var marks = (split ? [[a / 2, "mid", a], [a, "notch", Infinity], [a + b / 2, "mid", b]] : [[total / 2, "mid", total]])
    .filter(function(m) { return m[2] >= PB_MID_MIN_CARDS; });
  var html = marks.map(function(m) {
    return '<i class="pb-mark is-' + m[1] + '" style="left:' + (whole ? m[0] / whole * 100 : 0).toFixed(2) + '%"></i>';
  }).join("") + (second ? '<i class="pb-done" style="width:' + (a / whole * 100).toFixed(2) + '%"></i>' : "");
  bar.querySelectorAll(".pb-mark, .pb-done").forEach(function(el) { el.remove(); });
  bar.insertAdjacentHTML("beforeend", html);
  bar.classList.toggle("is-split", !!split);
  var labels = document.getElementById(prefix + "-progress-labels");
  if (!labels) {
    labels = document.createElement("div");
    labels.id = prefix + "-progress-labels";
    labels.className = "pb-labels";
    bar.after(labels);
  }
  labels.hidden = !split;
  if (!split) { labels.innerHTML = ""; return; }
  // The count is the part being studied, named, and the time left is the whole run's: "1 / 20"
  // alone read as if the other half were in it. New cards are flashcards, reviews in the run's
  // mode, each at that mode's median.
  var later = 0;
  if (!second) {
    var medians = state.sessionTodayAtStart && state.sessionTodayAtStart.medianMs;
    var laterMode = newFirst ? (run.mode || "flashcard") : "flashcard";
    later = b * ((medians && medians[laterMode]) || ETA_FALLBACK_MS[laterMode]);
  }
  var eta = formatTimeLeft(estimateTimeLeftMs(remaining, source) + later);
  document.getElementById(prefix + "-progress-text").textContent =
    t(run.phase === "new" ? "studyNow.barTextNew" : "studyNow.barTextReview", { i: position, n: total }) + (eta ? " · " + eta : "");
  var now = run.phase;
  var review = now === "review" ? t("studyNow.barReview", { n: run.reviews })
    : newFirst ? t("studyNow.barReview", { n: run.reviews }) : t("studyNow.barReviewDone");
  var fresh = now === "new" ? t("studyNow.barNewAt", { i: position, n: run.fresh })
    : newFirst ? t("studyNow.barNewDone") : t("studyNow.barNew", { n: run.fresh });
  var cls = function(phase) { return phase === now ? "is-now" : second ? "is-done" : ""; };
  var spans = [['<span class="' + cls("review") + '">' + escHtml(review) + '</span>', run.reviews],
               ['<span class="' + cls("new") + '">' + escHtml(fresh) + '</span>', run.fresh]];
  if (newFirst) spans.reverse();
  labels.style.gridTemplateColumns = "minmax(max-content, " + spans[0][1] + "fr) minmax(max-content, " + spans[1][1] + "fr)";
  labels.innerHTML = spans[0][0] + spans[1][0];
}

function formatSessionTime(ms) {
  var sec = Math.round((ms || 0) / 1000);
  return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
}

function sessionHeadline(ratio) {
  return ratio >= 1 ? t("done.perfect") : ratio >= 0.8 ? t("done.great") : t("done.complete");
}

// What changed today because of this session: the streak ticking up on the day's first
// session (a milestone gets its own line), and the daily goal being crossed.
function sessionCheers(before, after, goal) {
  var lines = [];
  if (!before || !after) return lines;
  if (!before.studiedToday && after.studiedToday && after.streak > before.streak) {
    lines.push(STREAK_MILESTONES.indexOf(after.streak) !== -1
      ? { kind: "milestone", text: t("done.streakMilestone", { n: after.streak }) }
      : { kind: "streak", text: t("done.streak", { from: before.streak, to: after.streak }) });
  }
  if (goal > 0 && before.count < goal && after.count >= goal) {
    lines.push({ kind: "goal", text: t("done.goalMet", { n: after.count }) });
  }
  return lines;
}

// A record only counts once there is a record worth beating; on the second day of use any
// session would set one.
var RECORD_MIN_ANSWERS = 20;
var NEAR_MIN_PROGRESS = 0.8;
var SESSION_EXTRAS_MAX = 3;

// What else the session reached, beyond the streak and goal lines: the best new medal as a
// big card and any others as lines, lessons it finished, a new daily record, and, when no
// medal came, the one closest to coming. At most three, so the buttons stay on a phone screen.
function achDecimals(n) {
  var m = typeof n === "number" && isFinite(n) ? /\.(\d+)$/.exec(String(n)) : null;
  return m ? Math.min(m[1].length, 6) : 0;
}

function sessionExtras(earned, lessons, before, after, achBefore, achItems) {
  var medals = earned.slice().sort(function(a, b) {
    return achMedalTier(b.tier) - achMedalTier(a.tier);
  });
  var out = [];
  if (medals.length) out.push({ kind: "badge", item: medals[0] });
  if (lessons && lessons.length) out.push({ kind: "lessons", lessons: lessons });
  var best = after && after.bestDay;
  if (best && before && best.count >= RECORD_MIN_ANSWERS && before.count <= best.count && after.count > best.count) {
    out.push({ kind: "record", count: after.count, old: best.count, day: best.day });
  }
  if (!medals.length && achItems) {
    var near = achNextUp(achItems);
    if (near && near.progress >= NEAR_MIN_PROGRESS) {
      var was = achBefore && achBefore.values ? achBefore.values[near.key] : undefined;
      // Only where the progress line counts the value itself; a streak shown as its current
      // run, or a percentage, has no "+N" that would read right.
      // Rounded to the values' own decimals: hours come as 99.9, and 99.9 - 99.7 in floating
      // point printed "+0.20000000000000284".
      var places = Math.max(achDecimals(near.value), achDecimals(was));
      var gain = typeof was === "number" && near.show && near.show.cur === near.value ? Number((near.value - was).toFixed(places)) : 0;
      out.push({ kind: "near", item: near, gain: gain > 0 ? gain : 0 });
    }
  }
  medals.slice(1).forEach(function(it) { out.push({ kind: "medal", item: it }); });
  return out.slice(0, SESSION_EXTRAS_MAX);
}

// The class this session took the last new cards from, and the one Study now moves on to.
// Study now takes new cards top class first, so the first to run out is the one worth naming.
function classDoneExtra(before, after) {
  if (!before || !after) return null;
  var had = {};
  before.forEach(function(c) { if (c.available > 0) had[c.id] = true; });
  var done = after.filter(function(c) { return had[c.id] && !c.available; })[0];
  if (!done) return null;
  var next = after.filter(function(c) { return c.available > 0; })[0];
  return { kind: "classDone", name: done.name, next: next ? next.name : null };
}

var SESSION_SPARKS = [[-64, -18], [64, -22], [-46, 30], [50, 32], [0, -44], [-76, 8], [78, 6], [0, 42]];

function sessionExtraHtml(x) {
  if (x.kind === "badge") {
    var it = x.item, medal = achMedalTier(it.tier);
    var name = t("ach." + it.key + ".name") + (it.tiers.length > 1 ? " · " + achTierName(medal) : "");
    return '<div class="session-badge ach-t' + medal + '">' +
      SESSION_SPARKS.map(function(p) { return '<i class="session-spark" style="--x:' + p[0] + 'px;--y:' + p[1] + 'px"></i>'; }).join("") +
      '<span class="ach-medal">' + achIcon(it.key) + '</span>' +
      '<span class="session-badge-kicker">' + escHtml(t("done.newBadge")) + '</span>' +
      '<b>' + escHtml(name) + '</b>' +
      '<small>' + escHtml(t("ach." + it.key + ".desc")) + '</small>' +
      '<button type="button" class="session-badge-link" data-open-achievements>' + escHtml(t("done.seeBadges")) + '</button></div>';
  }
  if (x.kind === "medal") {
    return '<div class="session-cheer cheer-ach"><span class="ach-medal ach-t' + achMedalTier(x.item.tier) + '">' + achIcon(x.item.key) + '</span>' +
      '<span>' + escHtml(achEarnedLineText(x.item)) + '</span></div>';
  }
  var icon, title, sub;
  if (x.kind === "lessons") {
    icon = "✓";
    var one = x.lessons.length === 1;
    title = one ? t("done.lessonDone", { title: x.lessons[0].title }) : t("done.lessonsDone", { n: x.lessons.length });
    sub = one ? t("done.lessonDoneSub", { n: x.lessons[0].cards }) : x.lessons.map(function(l) { return l.title; }).join(", ");
  } else if (x.kind === "classDone") {
    icon = "✓";
    title = t("done.classDone", { name: x.name });
    sub = x.next ? t("done.classDoneNext", { name: x.next }) : t("done.classDoneAll");
  } else if (x.kind === "record") {
    icon = "★";
    title = t("done.record", { n: x.count });
    sub = t("done.recordSub", { old: x.old, date: achDate(Date.parse(x.day + "T00:00:00Z") / 1000) });
  } else {
    return '<div class="session-near"><div class="session-near-row"><span class="ach-medal">' + achIcon(x.item.key) + '</span>' +
      '<span class="session-extra-text"><b>' + escHtml(t("done.near", { name: t("ach." + x.item.key + ".name") })) + '</b>' +
      '<small>' + escHtml(achProgressText(x.item) + (x.gain ? " · " + t("done.nearGain", { n: x.gain }) : "")) + '</small></span></div>' +
      '<span class="session-near-bar" aria-hidden="true"><i style="width:' + Math.round(Math.min(1, x.item.progress) * 100) + '%"></i></span></div>';
  }
  return '<div class="session-milestone"><span class="session-milestone-icon" aria-hidden="true">' + icon + '</span>' +
    '<span class="session-extra-text"><b>' + escHtml(title) + '</b><small>' + escHtml(sub) + '</small></span></div>';
}

function renderSessionDone(id, ratio, tiles, newIds) {
  var box = document.getElementById(id);
  box.innerHTML =
    '<div class="session-done-title">' + escHtml(sessionHeadline(ratio)) + '</div>' +
    '<div class="session-tiles">' + tiles.map(function(tile, i) {
      return '<div class="session-tile tone-' + tile.tone + '" style="animation-delay:' + (i * 90) + 'ms">' +
        '<div class="session-tile-label">' + escHtml(tile.label) + '</div>' +
        '<div class="session-tile-value">' + escHtml(String(tile.value)) + '</div>' +
      '</div>';
    }).join('') + '</div>' +
    '<div class="session-cheers" aria-live="polite"></div>';
  var before = state.sessionTodayAtStart;
  var achBefore = state.sessionAchAtStart;
  var classesBefore = state.sessionClassesAtStart;
  newIds = newIds || [];
  if (!IS_SERVER || !store.getToday || (!before && !achBefore && !newIds.length)) return;
  var token = state.sessionToken;
  // The last answers may still be queued; read today's numbers only once they are written.
  store.writesSettled().then(function() {
    return Promise.all([
      store.getToday().catch(function() { return null; }),
      achBefore ? refreshAchievements().catch(function() { return null; }) : null,
      newIds.length && store.getLessonsDone ? store.getLessonsDone(newIds).catch(function() { return null; }) : null,
      newIds.length && classesBefore ? store.getNewCardEstimate().catch(function() { return null; }) : null
    ]);
  }).then(function(res) {
    if (state.sessionToken !== token) return;
    var after = res[0];
    var lines = after && before ? sessionCheers(before, after, state.dailyGoal) : [];
    var earned = res[1] ? achNewlyEarned(achBefore, res[1].items, 3) : [];
    var extras = sessionExtras(earned, res[2] && res[2].lessons, before, after, achBefore, res[1] && res[1].items);
    var classDone = res[3] && classDoneExtra(classesBefore, res[3].byClass);
    if (classDone) {
      extras.splice(extras[0] && extras[0].kind === "badge" ? 1 : 0, 0, classDone);
      extras = extras.slice(0, SESSION_EXTRAS_MAX);
    }
    if (!lines.length && !extras.length) return;
    box.querySelector(".session-cheers").innerHTML = lines.map(function(l) {
      return '<div class="session-cheer cheer-' + l.kind + '">' +
        (l.kind === "goal" ? dailyGoalRing(after.count, state.dailyGoal) : '<span class="session-flame">' + ICON_FLAME + '</span>') +
        '<span>' + escHtml(l.text) + '</span></div>';
    }).join('') + extras.map(sessionExtraHtml).join('');
    // "Almost there" is a nudge, not an achievement: no fanfare for it alone.
    if (lines.length || extras.some(function(x) { return x.kind !== "near"; })) playSound("combo");
  }).catch(function() {});
}

document.addEventListener("click", function(e) {
  if (e.target.closest("[data-open-achievements]")) openAchievementsScreen();
});

// Shown when a flashcard session finishes normally (not on early Exit) — how many cards
// were graded, the new-vs-review split, and a status breakdown, all from state.studySessionLog.
function showFlashcardSummary() {
  haptic("complete");
  clearResumeSession();
  // Each card once, so the skipped count and "retry the ones you missed" do not see repeats
  // (cram repeats cards, and so does "learn these first").
  state.studyCards = uniqueCards(state.studyCards);
  var log = state.studySessionLog || {};
  var gradedIds = Object.keys(log);
  var total = gradedIds.length;
  var counts = { learning: 0, hard: 0, known: 0, confident: 0 };
  var newCount = 0;
  gradedIds.forEach(function(id) {
    counts[log[id]]++;
    if (state.studySessionNewSet[id]) newCount++;
  });

  var knownCount = counts.hard + counts.known + counts.confident;
  renderSessionDone("summary-done", total > 0 ? knownCount / total : 0, [
    { label: t("done.cards"), value: total, tone: "gold" },
    { label: t("done.known"), value: (total ? Math.round(knownCount / total * 100) : 0) + "%", tone: "green" },
    { label: t("done.time"), value: formatSessionTime(state.sessionMs), tone: "blue" }
  ], gradedIds.filter(function(id) { return state.studySessionNewSet[id]; }));
  renderMemEnd("summary-memend");
  renderSessionHard("summary-hard");
  document.getElementById("summary-new-count").textContent = newCount;
  document.getElementById("summary-review-count").textContent = total - newCount;

  document.getElementById("summary-status-breakdown").innerHTML =
    diffBar(t("study.learning"),  counts.learning,  total, "var(--danger)") +
    diffBar(t("study.hard"),      counts.hard,      total, "var(--warning)") +
    diffBar(t("study.knowIt"),    counts.known,     total, "var(--success)") +
    diffBar(t("study.confident"), counts.confident, total, "var(--primary)");

  var skippedCount = (state.studyCards ? state.studyCards.length : 0) - total;
  var skippedNote = document.getElementById("summary-skipped-note");
  if (skippedCount > 0) {
    skippedNote.textContent = t("summary.skippedNote", { n: skippedCount });
    skippedNote.classList.remove("hidden");
  } else {
    skippedNote.classList.add("hidden");
  }

  setMissedButton("summary", missedFlashcards(state.studyCards, log).length);
  setLearnNewButton("summary");

  var cramNote = document.getElementById("summary-cram-note");
  if (state.cram) {
    var cp = cramProgress(state.cram);
    cramNote.textContent = t("summary.cramNote", { done: cp.done, n: cp.total, misses: cp.misses });
    recordCramRound(state.cram, cp);
  }
  cramNote.classList.toggle("hidden", !state.cram);

  setStudyBackLabels();
  showScreen("flashcard-summary");
}

// "Missed" is what the learner said they did not recall: Learning in flashcards (Hard was
// recalled, with effort), a wrong answer in a quiz. Retrying them straight away is the
// end-of-session relearning pass; each answer still goes to the scheduler as usual, which
// leaves a card that is not due yet where it is (see the not-due hint).
function missedFlashcards(cards, log) {
  return (cards || []).filter(function(c) { return log && log[c.id] === "learning"; });
}

function missedQuizCards(results) {
  return (results || []).filter(function(r) { return !r.correct; }).map(function(r) { return r.card; });
}

function setMissedButton(prefix, n) {
  document.getElementById("btn-" + prefix + "-missed").classList.toggle("hidden", n === 0);
  document.getElementById(prefix + "-missed-label").textContent = n ? t("results.retryMissed", { n: n }) : "";
  setResultsPrimary(prefix);
}

// One filled button per end screen: the first shown of Learn new, Retry missed and Back.
// With two filled the row had no clear next step.
function setResultsPrimary(prefix) {
  var first = true;
  document.querySelectorAll("#screen-" + (prefix === "summary" ? "flashcard-summary" : "results") + " [data-primary]").forEach(function(btn) {
    var primary = first && !btn.classList.contains("hidden");
    if (primary) first = false;
    btn.classList.toggle("btn-primary", primary);
    btn.classList.toggle("btn-outline", !primary);
  });
}

document.getElementById("btn-summary-missed").addEventListener("click", function() {
  var missed = missedFlashcards(state.studyCards, state.studySessionLog);
  if (!missed.length) return;
  state.cram = null;
  state.studyCards = missed;
  state.studyIndex = 0;
  state.studyFlipped = false;
  state.studySessionLog = {};
  state.studySessionNewSet = {};
  startFlashcards();
});

document.getElementById("btn-summary-back").addEventListener("click", function() {
  returnFromStudy();
});

// Lets the user browse back through the session's cards (Prev/Next) instead of only
// being able to leave — useful now that finishing the last card auto-shows this screen
// with no pause to look it over first.
document.getElementById("btn-summary-review").addEventListener("click", function() {
  showScreen("flashcard");
  renderFlashcard();
});

document.getElementById("btn-setup-back").addEventListener("click", function() {
  returnFromStudy();
});

document.getElementById("btn-start-study").addEventListener("click", function() {
  var count   = document.querySelector("#setup-count .pill.active").dataset.value;
  var filter  = document.querySelector("#setup-filter .pill.active").dataset.value;
  var mode    = document.querySelector("#setup-mode .pill.active").dataset.value;
  var orderEl = document.querySelector("#setup-order .pill.active");
  var order   = orderEl ? orderEl.dataset.value : "in-order";
  state.setupSnapshot = true;
  startStudy(count, filter, mode, order);
});

function getDifficultyWeight(stats) {
  if (stats.level === "hard")   return 3;
  if (stats.level === "medium") return 2;
  return 1;
}

function weightedShuffle(cards, statsMap) {
  var pool = [];
  cards.forEach(function(c) {
    var stats = statsMap[c.id] || { level: "new" };
    var w = getDifficultyWeight(stats);
    for (var i = 0; i < w; i++) pool.push(c);
  });
  pool = shuffle(pool);
  // Deduplicate while preserving weighted-front order
  var seen = {};
  var result = [];
  pool.forEach(function(c) {
    if (!seen[c.id]) { seen[c.id] = true; result.push(c); }
  });
  return result;
}

// Takes one card from each group in turn (round-robin), skipping groups once they're
// exhausted — guarantees alternation across groups instead of relying on chance, unlike a
// flat shuffle of the combined list.
/* ============================
   CRAM
   ============================ */

// Cramming for a test, by what the research supports (docs/research.md): self-testing, topics
// mixed, a missed card back a few cards later, and a card out of the round after three correct
// recalls -- Rawson & Dunlosky (2011) found the return falls off after about three. Later
// rounds ask one, or two of a card missed last round. Hard counts as recalled, as it does for
// "missed" at the end of a session. Every answer still goes to the scheduler; a repeat of a
// card that is not due is recorded without moving its schedule (attempts.js, notDue).
var CRAM_MISS_GAP = 3;
var CRAM_HIT_GAP = 8;

function cramTarget(round, missedLastRound) {
  if (!round || round <= 1) return 3;
  return missedLastRound ? 2 : 1;
}

function newCram(cards, opts) {
  opts = opts || {};
  var round = opts.round || 1, missed = opts.missedLast || {};
  var targets = {};
  cards.forEach(function(c) { targets[c.id] = cramTarget(round, !!missed[c.id]); });
  return { ids: cards.map(function(c) { return c.id; }), targets: targets, counts: {}, misses: {},
           round: round, cramId: opts.cramId || null };
}

// Where a just-answered card goes back into the queue, or -1 once it has reached its goal.
// Near the end of the queue it goes last, which with one card left is straight away.
function cramRequeueAt(length, index, correct, count, target) {
  if (correct && count >= target) return -1;
  return Math.min(length, index + 1 + (correct ? CRAM_HIT_GAP : CRAM_MISS_GAP));
}

// Counts the answer and puts the card back in `queue`; returns what undoing it needs.
function cramAnswered(cram, queue, index, card, correct) {
  var id = card.id;
  var prev = { count: cram.counts[id] || 0, misses: cram.misses[id] || 0, at: -1 };
  if (correct) cram.counts[id] = prev.count + 1; else cram.misses[id] = prev.misses + 1;
  prev.at = cramRequeueAt(queue.length, index, correct, cram.counts[id] || 0, cram.targets[id] || 3);
  if (prev.at >= 0) queue.splice(prev.at, 0, card);
  return prev;
}

function cramUndo(cram, queue, card, prev) {
  if (prev.at >= 0 && queue[prev.at] === card) queue.splice(prev.at, 1);
  cram.counts[card.id] = prev.count;
  cram.misses[card.id] = prev.misses;
}

function cramProgress(cram) {
  var done = 0, left = 0, misses = 0;
  cram.ids.forEach(function(id) {
    var need = (cram.targets[id] || 3) - (cram.counts[id] || 0);
    if (need <= 0) done++; else left += need;
    misses += cram.misses[id] || 0;
  });
  return { done: done, total: cram.ids.length, answersLeft: left, misses: misses };
}

function uniqueCards(cards) {
  var seen = {};
  return cards.filter(function(c) { return seen[c.id] ? false : (seen[c.id] = true); });
}

function setOrderHint(order) {
  var el = document.getElementById("setup-order-hint");
  el.textContent = order === "cram" ? t("setup.hintCram") : "";
  el.classList.toggle("hidden", order !== "cram");
}

/* Saved crams: a test date and its lessons (server mode, routes/crams.js). Rounds are spaced
   to the time left -- 15% of it, between 20 minutes and a day; Cepeda et al. (2008) put the best
   gap at 10-20% of the time to the test. Within 12 hours of the test a round is a final review
   of the most-missed cards and nothing new. Late on the eve the screen says sleep is worth more
   than another round: memory consolidates in sleep, and an all-nighter trades that away. */
var CRAM_GAP_SHARE = 0.15;
var CRAM_MIN_GAP_S = 20 * 60;
var CRAM_MAX_GAP_S = 24 * 3600;
var CRAM_FINAL_S = 12 * 3600;
var CRAM_FINAL_CARDS = 20;
var CRAM_SLEEP_HOUR = 22;
var CRAM_WAKE_HOUR = 5;

function cramGap(from, testAt) {
  return Math.min(CRAM_MAX_GAP_S, Math.max(CRAM_MIN_GAP_S, Math.round((testAt - from) * CRAM_GAP_SHARE)));
}

// What the cram screen shows and what the next round holds. `progress` is the server's per-card
// {correct, wrong} since the cram began; `now` is in seconds and `hour` the local hour.
// "Ready" is a card answered in the cram and not missed in the last finished round.
function cramPlan(cram, cards, progress, now, hour) {
  progress = progress || {};
  var missed = {};
  (cram.last_missed || []).forEach(function(id) { missed[id] = true; });
  var ready = cards.filter(function(c) {
    var p = progress[c.id];
    return p && p.correct > 0 && !missed[c.id];
  }).length;
  var plan = { total: cards.length, ready: ready, round: (cram.rounds || 0) + 1, missedLast: missed,
               phase: "rounds", cards: cards, nextAt: null, sleep: false };
  var left = cram.test_at - now;
  if (left <= 0) {
    plan.phase = "over";
    plan.cards = [];
    return plan;
  }
  if (cram.last_round_at) {
    var next = cram.last_round_at + cramGap(cram.last_round_at, cram.test_at);
    if (next > now) plan.nextAt = next;
  }
  plan.sleep = left < 24 * 3600 && (hour >= CRAM_SLEEP_HOUR || hour < CRAM_WAKE_HOUR);
  if (left <= CRAM_FINAL_S) {
    var seen = cards.filter(function(c) { return progress[c.id]; });
    if (seen.length) {
      plan.phase = "final";
      plan.cards = seen.slice().sort(function(a, b) {
        var pa = progress[a.id], pb = progress[b.id];
        return (pb.wrong - pa.wrong) || (pa.correct - pb.correct);
      }).slice(0, CRAM_FINAL_CARDS);
    }
  }
  return plan;
}

// A round's cards, lessons interleaved in the cram's order, shuffled within each.
function cramRoundOrder(cards, lessonIds) {
  var groups = lessonIds.map(function(id) {
    return shuffle(cards.filter(function(c) { return c.lesson_id === id; }));
  });
  return roundRobinMerge(groups);
}

function cramCountdown(left) {
  if (left <= 0) return t("cram.over");
  var m = Math.floor(left / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (d >= 1) return t("cram.inDays", { d: d, h: h % 24 });
  if (h >= 1) return t("cram.inHours", { h: h, m: m % 60 });
  return t("cram.inMinutes", { m: Math.max(1, m) });
}

function cramClock(ts) {
  var d = new Date(ts * 1000);
  var sameDay = d.toDateString() === new Date().toDateString();
  return d.toLocaleString(state.language === "vi" ? "vi-VN" : undefined,
    sameDay ? { hour: "2-digit", minute: "2-digit" } : { weekday: "short", hour: "2-digit", minute: "2-digit" });
}

// datetime-local works in local time, without a zone: "2026-10-07T09:00".
function cramLocalInput(ts) {
  var d = new Date(ts * 1000);
  var pad = function(n) { return String(n).padStart(2, "0"); };
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
}

function cramFromLocalInput(value) {
  if (!value) return NaN;
  return Math.floor(new Date(value).getTime() / 1000);
}

function cramDefaultTestAt() {
  var d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return Math.floor(d.getTime() / 1000);
}

// A finished round is recorded with the cards it missed, which set the next round's goals.
// An abandoned round is not: its misses would stand for a round that never ended.
function recordCramRound(cram, cp) {
  if (!cram.cramId || cram.recorded || cp.done < cp.total) return;
  cram.recorded = true;
  var missed = cram.ids.filter(function(id) { return cram.misses[id] > 0; });
  state.cramRoundSave = store.updateCram(cram.cramId, { round: { missed: missed } }).catch(function(err) {
    cram.recorded = false;
    showToast(t("toast.saveFailed", { message: err.message }), "error");
  });
}

function openCram(id) {
  state.cramOpenId = id;
  showScreen("cram");
  renderCram();
}

function renderCram() {
  var id = state.cramOpenId;
  var token = state.cramRender = {};
  var startBtn = document.getElementById("btn-cram-start");
  startBtn.disabled = true;
  Promise.resolve(state.cramRoundSave).then(function() {
    return Promise.all([store.getCrams(), store.getCramProgress(id)]);
  }).then(function(r) {
    if (state.cramRender !== token) return;
    var cram = r[0].crams.find(function(c) { return c.id === id; });
    if (!cram) {
      showScreen("home");
      renderHome();
      return;
    }
    return store.getBulkCards(cram.lesson_ids).then(function(cards) {
      if (state.cramRender !== token) return;
      var now = Math.floor(Date.now() / 1000);
      var plan = cramPlan(cram, cards, r[1].cards, now, new Date().getHours());
      state.cramCurrent = { cram: cram, plan: plan };
      document.getElementById("cram-title").textContent = cram.name;
      document.getElementById("cram-countdown").textContent = cramCountdown(cram.test_at - now);
      document.getElementById("cram-ready-fill").style.transform = scaleXStyle(plan.total ? plan.ready / plan.total : 0);
      document.getElementById("cram-ready-text").textContent = t("cram.ready",
        { pct: plan.total ? Math.round(100 * plan.ready / plan.total) : 0, n: plan.ready, total: plan.total });
      var status = !plan.total ? t("cram.noCards")
        : plan.phase === "over" ? t("cram.overNote")
        : plan.phase === "final" ? t("cram.finalStatus", { n: plan.cards.length })
        : plan.nextAt ? t("cram.nextAt", { time: cramClock(plan.nextAt) })
        : t("cram.roundReady", { n: plan.round });
      document.getElementById("cram-status").textContent = status;
      startBtn.textContent = plan.phase === "final" ? t("cram.startFinal") : t("cram.startRound", { n: plan.round });
      startBtn.classList.toggle("hidden", plan.phase === "over");
      startBtn.disabled = !plan.cards.length;
      var note = document.getElementById("cram-note");
      note.textContent = plan.sleep ? t("cram.sleep") : "";
      note.classList.toggle("hidden", !plan.sleep);
      document.getElementById("btn-cram-edit").classList.toggle("hidden", plan.phase === "over");
    });
  }).catch(function(err) {
    if (state.cramRender === token) showToast(err.message, "error");
  });
}

function startCramRound(cram, plan) {
  var cards = plan.phase === "final" ? plan.cards.slice() : cramRoundOrder(plan.cards, cram.lesson_ids);
  if (!cards.length) return;
  state.studyScope = { lessonIds: cram.lesson_ids.slice(), lessons: [], returnScreen: "cram", title: cram.name };
  var known = {};
  cards.forEach(function(c) {
    if (c.known !== null && c.known !== undefined) known[c.id] = c.known === 1 || c.known === true;
  });
  state.studyKnownMap = known;
  state.studyStatsMap = {};
  state.studyMode = "flashcard";
  state.typeToCompare = false;
  // A final review asks one correct answer of each card, like any round after the first.
  state.cram = newCram(cards, { round: plan.phase === "final" ? Math.max(2, plan.round) : plan.round,
                                missedLast: plan.missedLast, cramId: cram.id });
  state.studyCards = cards;
  state.studyIndex = 0;
  state.studyFlipped = false;
  state.studySessionLog = {};
  state.studySessionNewSet = {};
  cards.forEach(function(c) { if (!c.last_studied_at) state.studySessionNewSet[c.id] = true; });
  store.markCardsSeen(cards.map(function(c) { return c.id; }));
  startFlashcards();
}

function openCramModal(opts) {
  state.cramModal = opts;
  var cram = opts.cram;
  document.getElementById("cram-name").value = cram ? cram.name : (state.currentClass ? state.currentClass.name : "");
  document.getElementById("cram-date").value = cramLocalInput(cram ? cram.test_at : cramDefaultTestAt());
  document.getElementById("cram-modal-lessons").textContent =
    t("cram.lessons", { n: cram ? cram.lesson_ids.length : opts.lessonIds.length });
  var save = document.getElementById("btn-cram-save");
  save.setAttribute("data-i18n", cram ? "common.save" : "cram.create");
  save.textContent = t(cram ? "common.save" : "cram.create");
  document.getElementById("cram-modal-error").classList.add("hidden");
  openModal("cram");
  document.getElementById("cram-name").focus();
}

function cramModalError(msg) {
  var el = document.getElementById("cram-modal-error");
  el.textContent = msg;
  el.classList.remove("hidden");
}

document.getElementById("btn-cram-save").addEventListener("click", function() {
  var opts = state.cramModal || {};
  var name = document.getElementById("cram-name").value.trim();
  var testAt = cramFromLocalInput(document.getElementById("cram-date").value);
  var now = Math.floor(Date.now() / 1000);
  if (!name) return cramModalError(t("cram.nameRequired"));
  if (!(testAt > now && testAt < now + 366 * 86400)) return cramModalError(t("cram.invalidDate"));
  var btn = this;
  btn.disabled = true;
  var saving = opts.cram ? store.updateCram(opts.cram.id, { name: name, testAt: testAt })
                         : store.createCram({ name: name, lessonIds: opts.lessonIds, testAt: testAt });
  saving.then(function(saved) {
    closeModal("cram");
    if (!opts.cram) setSelectMode(false);
    openCram(saved.id);
  }).catch(function(err) {
    cramModalError(err.message);
  }).then(function() { btn.disabled = false; });
});

document.getElementById("btn-cram-start").addEventListener("click", function() {
  var cur = state.cramCurrent;
  if (cur && cur.cram.id === state.cramOpenId) startCramRound(cur.cram, cur.plan);
});

document.getElementById("btn-cram-edit").addEventListener("click", function() {
  var cur = state.cramCurrent;
  if (cur) openCramModal({ cram: cur.cram });
});

document.getElementById("btn-cram-end").addEventListener("click", function() {
  var id = state.cramOpenId;
  confirmAction(t("cram.confirmEnd"), function() {
    store.updateCram(id, { archived: true }).then(function() {
      showScreen("home");
      renderHome();
    }).catch(function(err) { showToast(t("toast.saveFailed", { message: err.message }), "error"); });
  }, "endCram");
});

document.getElementById("btn-cram-back").addEventListener("click", function() {
  showScreen("home");
  renderHome();
});

function renderHomeCrams() {
  var box = document.getElementById("home-crams");
  if (!IS_SERVER || !store.getCrams) {
    box.classList.add("hidden");
    return;
  }
  store.getCrams().then(function(data) {
    var now = Math.floor(Date.now() / 1000);
    var live = [];
    data.crams.forEach(function(c) {
      // A day after the test the cram is over: archived quietly, its cards carry on in review.
      if (c.test_at + 86400 < now) store.updateCram(c.id, { archived: true }).catch(function() {});
      else live.push(c);
    });
    box.innerHTML = live.length ? '<span class="home-section-title">' + escHtml(t("cram.homeTitle")) + "</span>" +
      live.map(function(c) {
        return '<button type="button" class="cram-home-row" data-cram-id="' + escHtml(c.id) + '">' +
          '<span class="cram-home-name">' + escHtml(c.name) + "</span>" +
          '<span class="cram-home-meta">' + escHtml(cramCountdown(c.test_at - now)) + " · " +
          escHtml(t("cram.rounds", { n: c.rounds })) + "</span></button>";
      }).join("") : "";
    box.classList.toggle("hidden", !live.length);
  }).catch(function() { box.classList.add("hidden"); });
}

document.getElementById("home-crams").addEventListener("click", function(e) {
  var row = e.target.closest("[data-cram-id]");
  if (row) openCram(row.dataset.cramId);
});

function roundRobinMerge(groups) {
  var result = [];
  var maxLen = groups.reduce(function(m, g) { return Math.max(m, g.length); }, 0);
  for (var i = 0; i < maxLen; i++) {
    groups.forEach(function(g) { if (i < g.length) result.push(g[i]); });
  }
  return result;
}

// Caps due/needsRecall cards to the user's remaining daily review budget (Preferences →
// Max reviews per day), prioritizing the most-overdue cards rather than arbitrary DB order.
// "Reviews done today" counts answers to cards first answered before today; new cards'
// first-day answers are not reviews (server/lib/today.js).
function applyReviewCap(dueCards, reviewsToday) {
  // null/undefined means "no limit" — checked explicitly (not a truthy check) so a real
  // cap of 0 ("study nothing today") isn't mistaken for "no limit" set.
  if (state.maxReviewsPerDay === null || state.maxReviewsPerDay === undefined) return dueCards;
  var remaining = Math.max(0, state.maxReviewsPerDay - reviewsToday);
  return dueCards.slice().sort(function(a, b) { return (a.srs_due_at || 0) - (b.srs_due_at || 0); }).slice(0, remaining);
}

// Shared between the live match-count preview on Study Setup and startStudy() itself,
// so the two can never drift out of sync on what counts as a "match".
// Mirrors inStudySql: a card waiting on a KnowledgeApp rewrite sits out until the fixed text
// arrives, and a card the Which cards choice leaves out ("Filtered out") sits out until it changes.
function inStudy(c) { return !c.rewrite_pending && !notStudyingNames(c); }

function filterCardsBySetup(cards, filter, knownMap, statsMap, reviewsToday, ignoreCap) {
  cards = cards.filter(inStudy);
  if (filter === "due") {
    var nowSec2 = Math.floor(Date.now() / 1000);
    var due = cards.filter(function(c) { return c.srs_due_at && c.srs_due_at <= nowSec2; });
    return ignoreCap ? due : applyReviewCap(due, reviewsToday);
  } else if (filter === "needsRecall") {
    // A card "needs recall" if its most recent correct answer came from quiz recognition,
    // never from actively recalling it in Flashcard/Recall mode — the FSRS-era replacement
    // for the old ladder's step-position check (RECOGNITION_CAP_STEP), using the same
    // underlying intent: quiz answers are weaker evidence than active recall.
    var nowSec3 = Math.floor(Date.now() / 1000);
    var needsRecall = cards.filter(function(c) {
      return c.last_correct_source === "quiz" && c.srs_due_at && c.srs_due_at <= nowSec3;
    });
    return ignoreCap ? needsRecall : applyReviewCap(needsRecall, reviewsToday);
  } else if (filter === "learning") {
    return cards.filter(function(c) { return knownMap[c.id] !== true; });
  } else if (filter === "updated") {
    // Removed-from-source cards need a decision on the review screen, not studying.
    return cards.filter(function(c) { return c.upstream_change === "updated"; });
  } else if (filter === "leeches") {
    return cards.filter(function(c) { return c.is_leech; });
  } else if (filter === "mixedUp") {
    var inPair = {};
    mixedPairs(cards).forEach(function(p) { inPair[p.a.id] = inPair[p.b.id] = true; });
    return cards.filter(function(c) { return inPair[c.id]; });
  }
  return cards;
}

function startStudy(count, filter, mode, order) {
  // Reuses the single fetch openSetup() already kicked off (populates state.setupDataPromise)
  // instead of re-fetching — the promise resolves immediately if it already has, or waits if not.
  state.setupDataPromise.then(function(data) {
    var cards = data.cards, knownMap = data.knownMap, statsMap = data.statsMap;
    var ids = state.studyScope ? state.studyScope.lessonIds : [state.currentLesson.id];
    var reviewsToday = data.reviewsToday;

    state.studyKnownMap = knownMap;
    state.studyStatsMap = statsMap;

    // Rebuild per-lesson grouping for blocked mode
    var byLesson = {};
    cards.forEach(function(c) {
      if (!byLesson[c.lesson_id]) byLesson[c.lesson_id] = [];
      byLesson[c.lesson_id].push(c);
    });
    var cardArrays = ids.map(function(id) { return byLesson[id] || []; });

    var filtered = filterCardsBySetup(cards, filter, knownMap, statsMap, reviewsToday);

    if (order === "blocked") {
      // Shuffle within each lesson group, then concatenate
      var grouped = cardArrays.map(function(arr) {
        var g = arr.filter(function(c) { return filtered.some(function(f) { return f.id === c.id; }); });
        return weightedShuffle(g, statsMap);
      });
      filtered = grouped.reduce(function(acc, g) { return acc.concat(g); }, []);
      if (count !== "all") filtered = filtered.slice(0, parseInt(count, 10));
    } else if (order === "shuffle") {
      if (count !== "all") {
        filtered = weightedShuffle(filtered, statsMap).slice(0, parseInt(count, 10));
      } else {
        filtered = weightedShuffle(filtered, statsMap);
      }
    } else if (order === "interleaved") {
      // Round-robin across lesson groups guarantees alternation, unlike a flat shuffle
      // (which is interleaved only in expectation and can still run several same-lesson
      // cards in a row by chance). Each group keeps its own weighted-difficulty ordering.
      var interleaveGroups = cardArrays.map(function(arr) {
        var g = arr.filter(function(c) { return filtered.some(function(f) { return f.id === c.id; }); });
        return weightedShuffle(g, statsMap);
      });
      filtered = roundRobinMerge(interleaveGroups);
      if (count !== "all") filtered = filtered.slice(0, parseInt(count, 10));
    } else if (order === "cram") {
      // Interleaved across lessons, hardest first within each: mixing topics is part of the method.
      filtered = roundRobinMerge(cardArrays.map(function(arr) {
        return weightedShuffle(arr.filter(function(c) { return filtered.some(function(f) { return f.id === c.id; }); }), statsMap);
      }));
      if (count !== "all") filtered = filtered.slice(0, parseInt(count, 10));
    } else {
      // "in-order": keep original DB order
      if (count !== "all") filtered = filtered.slice(0, parseInt(count, 10));
    }

    state.pendingMixedUp = filter === "mixedUp";
    launchStudy(filtered, mode, order);
  });
}

// Starts a session on cards already chosen: Study Setup's Start, and Home's Study now.
function launchStudy(filtered, mode, order) {
  if (filtered.length === 0) {
    showToast(t("study.noCardsMatchFilter"));
    return;
  }
  clearResumeSession();
  state.studyNowNext = null;
  // Set by Study now just before it calls this; any other session starts without one.
  state.studyNowRun = state.pendingStudyNowRun || null;
  state.pendingStudyNowRun = null;
  // Set by Study Setup's Mixed up filter; Study now and the other quizzes ask as usual.
  state.quizMixedUp = !!state.pendingMixedUp && mode === "quiz";
  state.pendingMixedUp = false;

  state.studyMode = mode;
  state.cram = order === "cram" && mode !== "quiz" ? newCram(filtered) : null;

  // Record last_seen_at for all cards in this session (fire-and-forget)
  store.markCardsSeen(filtered.map(function(c) { return c.id; }));

  if (mode === "flashcard" || mode === "flashcard-write") {
    state.studyCards = filtered;
    state.studyIndex = 0;
    state.studyFlipped = false;
    // "Flashcard & Write" is Flashcard mode with the type-before-flip input forced on
    // for the whole session — same cards, same grading buttons, same SRS behavior, only
    // this one cosmetic difference. Previously a standalone Preferences toggle; now
    // chosen per-session as its own mode instead (see docs/decisions.md).
    state.typeToCompare = (mode === "flashcard-write");
    // Session-scoped grading log for the end-of-session summary screen — keyed by
    // cardId so re-grading the same card (via Prev/Next) counts once, at its latest
    // status. "New" is snapshotted now, before any grading in this session can change
    // it — a card with no prior attempts (last_studied_at unset) is new, else review.
    state.studySessionLog = {};
    state.studySessionNewSet = {};
    filtered.forEach(function(c) { if (!c.last_studied_at) state.studySessionNewSet[c.id] = true; });
    var skim = state.cram ? [] : skimCards(filtered);
    if (skim.length && !skimOff(skimClassKey(skim))) showSkim(skim); else startFlashcards();
  } else if (mode === "quiz") {
    state.quizCards  = filtered;
    // Study now holds only the due cards, too few of each book to choose wrong answers from.
    state.quizPool   = state.studyNowRun ? state.studyNowPool : null;
    state.quizIndex  = 0;
    state.quizScore  = 0;
    state.quizResults = [];
    startQuiz();
  }
}

/* ============================
   SKIM THE CHAPTER FIRST
   ============================ */

// Before a flashcard session with new cards, their terms in book order, a section heading per
// lesson and half a line of each definition: seeing the shape of the chapter first makes the
// cards land as parts of one thing. Start and Skip both begin the session; the checkbox turns
// it off for that class, remembered on this device.
var SKIM_MIN = 3, SKIM_SHOW = 40, SKIM_DEF_WORDS = 12, SKIM_OFF_KEY = "fc-skim-off";

function skimCards(cards) {
  // fsrs_last_review_at moves on the client when a card is graded, so a retry of this
  // session's missed cards is not skimmed again; last_studied_at does not.
  var fresh = cards.filter(function(c) { return !c.last_studied_at && !c.fsrs_last_review_at && c.format === "term-def" && c.data && c.data.term; });
  return fresh.length >= SKIM_MIN ? fresh : [];
}

function skimClassKey(cards) {
  var lessons = (state.studyScope && state.studyScope.lessons) || [];
  var l = lessons.find(function(x) { return x.id === cards[0].lesson_id; });
  return String(cards[0].class_id || (l && l.class_id) || "any");
}

// shortcut: per device in localStorage; move to account preferences if it should follow the user.
function skimOff(key) {
  try { return (JSON.parse(localStorage.getItem(SKIM_OFF_KEY) || "[]")).indexOf(key) !== -1; } catch (_) { return false; }
}
function setSkimOff(key, off) {
  try {
    var list = JSON.parse(localStorage.getItem(SKIM_OFF_KEY) || "[]").filter(function(k) { return k !== key; });
    if (off) list.push(key);
    localStorage.setItem(SKIM_OFF_KEY, JSON.stringify(list));
  } catch (_) {}
}

function skimHalfLine(def) {
  var words = String(def || "").replace(/\s+/g, " ").trim().split(" ");
  return words.length > SKIM_DEF_WORDS ? words.slice(0, SKIM_DEF_WORDS).join(" ") + "…" : words.join(" ");
}

function skimHtml(cards, lessons) {
  var byId = {};
  (lessons || []).forEach(function(l) { byId[l.id] = l; });
  var out = [], last = null, sec = 0;
  cards.slice(0, SKIM_SHOW).forEach(function(c) {
    if (c.lesson_id !== last) {
      if (last !== null) out.push('</ol></section>');
      last = c.lesson_id;
      sec++;
      var title = byId[c.lesson_id] ? splitLessonTitle(byId[c.lesson_id].title) : null;
      out.push('<section class="skim-sec"><h3 class="skim-sec-head"><span class="skim-sec-n">' + sec + '</span>' +
        escHtml(title ? (title.topic || title.chapter) : "") + '</h3><ol class="skim-terms">');
    }
    out.push('<li><b>' + escHtml(c.data.term) + '</b><span>' + escHtml(skimHalfLine(c.data.def)) + '</span></li>');
  });
  out.push('</ol></section>');
  if (cards.length > SKIM_SHOW) out.push('<p class="skim-more">' + escHtml(t("skim.more", { n: cards.length - SKIM_SHOW })) + '</p>');
  return out.join("");
}

function showSkim(cards) {
  var key = skimClassKey(cards);
  document.getElementById("skim-lead").textContent = t("skim.lead", { n: cards.length });
  document.getElementById("skim-list").innerHTML = skimHtml(cards, state.studyScope && state.studyScope.lessons);
  var off = document.getElementById("skim-off");
  off.checked = false;
  off.onchange = function() { setSkimOff(key, off.checked); };
  showScreen("skim");
  document.getElementById("btn-skim-start").focus();
}

["btn-skim-start", "btn-skim-skip"].forEach(function(id) {
  document.getElementById(id).addEventListener("click", function() { startFlashcards(); });
});

/* ============================
   FLASHCARD STUDY
   ============================ */

function startFlashcards() {
  state.fcReverse = {};
  applyFcDirection();
  beginStudySession();
  // Screen must become visible before renderFlashcard() runs — it conditionally calls
  // .focus() on #fc-type-input, which is a silent no-op while still inside a display:none
  // ancestor (only matters at session start; subsequent cards render with the screen
  // already visible).
  showScreen("flashcard");
  renderFlashcard();
}

// Until the answer has been seen, the grade row is a single Show answer button, as in Anki:
// four faded grades read as broken, and they took the place where the reveal belongs.
function setAwaitingReveal(awaiting) {
  document.getElementById("fc-mark-btns").classList.toggle("awaiting-reveal", awaiting);
}

function setMarkButtonsEnabled(enabled) {
  ["btn-fc-learning", "btn-fc-hard", "btn-fc-known", "btn-fc-easy"].forEach(function(id) {
    document.getElementById(id).disabled = !enabled;
  });
  if (enabled && state.fcHintSteps > 0) applyHintGradeCap();
}

// A hinted answer was not recalled unaided, so Know It and Confident would tell FSRS the card
// is easier than it is and push the next review too far out. markCard() enforces the same cap
// for the keyboard and swipe paths, which do not go through the disabled buttons.
function applyHintGradeCap() {
  ["btn-fc-known", "btn-fc-easy"].forEach(function(id) {
    var btn = document.getElementById(id);
    btn.disabled = true;
    btn.title = t("hint.usedTitle");
  });
}

// Hints uncover the answer one word at a time, in reading order. Answers are mostly
// definitions, and a letter mask over a whole sentence (the first design) gave a line of
// underscores that changed everywhere at once on each press.
function hintWords(answer) {
  return (answer || "").normalize("NFC").trim().split(/\s+/).filter(Boolean);
}

// Uncovered words as text, the next few as blocks the length of their word, so you can see
// where you are in the sentence. The card face has a fixed height (220px on a phone), so a
// long definition shows only the last HINT_SHOWN_WINDOW words uncovered, HINT_BLOCKS_AHEAD
// blocks, and a count of the rest. Covered words are not in the DOM at all: a block made by
// colouring text transparent could be selected and read.
var HINT_SHOWN_WINDOW = 6;
var HINT_BLOCKS_AHEAD = 3;
function hintRevealHtml(answer, shown) {
  var words = hintWords(answer);
  var from = Math.max(0, shown - HINT_SHOWN_WINDOW);
  var to = Math.min(words.length, shown + HINT_BLOCKS_AHEAD);
  var parts = words.slice(from, to).map(function(w, k) {
    if (from + k < shown) return escHtml(w);
    return '<span class="hint-hid" style="width:' + Math.min(Array.from(w).length, 16) + 'ch" aria-hidden="true"></span>';
  });
  if (from > 0) parts.unshift("…");
  if (to < words.length) parts.push('<span class="hint-rest">' + escHtml(t("hint.moreWords", { n: words.length - to })) + '</span>');
  return parts.join(" ");
}

// Hints need a plain-text answer to mask; a formula would come out as a row of blanked TeX.
function hintAvailable(answer) {
  return !!(answer || "").trim() && !containsLatex(answer);
}

// Locks out everything but Exit (btn-fc-back, deliberately excluded below) while a
// forced-retype drill is pending, so the user can't skip the reinforcement step via
// Prev/Next/Shuffle/Edit/Delete/re-grading. Reaching Exit requires a mouse/tap during the
// drill — the per-screen keyboard shortcuts (1-4, arrows, Escape, etc.) are already inert
// while any <input> is focused (isInputFocused()), same as for the pre-existing
// type-before-flip scratchpad input. The app-wide Ctrl/Cmd+K search shortcut is a documented
// exception to that (it works from inside any text field everywhere in the app, not just
// here) and can still navigate away — unchanged, pre-existing behavior, out of scope here.
function setFlashcardNavLocked(locked) {
  ["btn-fc-prev", "btn-fc-next", "btn-fc-menu", "btn-fc-shuffle", "btn-fc-edit-card", "btn-fc-flag-card", "btn-fc-delete-card",
   "btn-fc-learning", "btn-fc-hard", "btn-fc-known", "btn-fc-easy"].forEach(function(id) {
    document.getElementById(id).disabled = locked;
  });
}

// Instantly (no animation) clears #fc-scene's inline transform left over from a swipe
// gesture's drag/fly-off/cancel (see initSwipeGestures) — shared by renderFlashcard() and
// beginForcedRetype(), the only two places that need the card visible/centered again after a
// swipe grade. Unconditional (no "is there anything to reset" check): a transition/transform
// toggle is a harmless no-op when there's nothing pending, and branching on it is what
// previously let the two call sites' copies quietly drift out of sync with each other.
function resetFlownOffScene(fcSceneEl) {
  fcSceneEl.style.transition = "none";
  fcSceneEl.style.transform = "";
  void fcSceneEl.offsetHeight; // force reflow so transition:none takes effect before it's cleared
  fcSceneEl.style.transition = "";
}

var vocabularySelectionText = "";
var vocabularySelection = null;
var vocabularySavePending = false;

function hideVocabularySelectionAction(clearText) {
  ["fc-selection-action", "quiz-selection-action"].forEach(function(id) {
    var action = document.getElementById(id);
    if (action) action.classList.add("hidden");
  });
  if (clearText) {
    vocabularySelectionText = "";
    vocabularySelection = null;
  }
}

// Where a selection may be saved from on the active study screen, with the card and the
// source text sent as context.
function vocabularySelectionTargets() {
  if (document.getElementById("screen-flashcard").classList.contains("active")) {
    return [{
      root: document.getElementById(state.studyFlipped ? "fc-back-content" : "fc-front-content"),
      card: state.studyCards[state.studyIndex],
      context: state.studyFlipped ? state.studyBackText : state.studyFrontText,
      actionId: "fc-selection-action",
      buttonId: "btn-save-selected-word"
    }];
  }
  if (document.getElementById("screen-quiz").classList.contains("active")) {
    var card = state.quizCards[state.quizIndex];
    if (!card) return [];
    var data = card.data || {};
    var explanation = document.querySelector("#quiz-explanation .explanation-body");
    var question = data.question || data.statement || data.term || (card.format === "cloze" || card.format === "gapfill" ? clozePlain(quizClozeText(card), true) : "");
    var targets = [
      { root: document.getElementById("quiz-question"), context: question },
      { root: explanation, context: data.explanation || "" }
    ];
    document.querySelectorAll("#quiz-options .quiz-opt.answered .opt-text").forEach(function(el) {
      targets.push({ root: el, context: question + "\n" + el.textContent });
    });
    return targets.filter(function(target) { return target.root; }).map(function(target) {
      target.card = card;
      target.actionId = "quiz-selection-action";
      target.buttonId = "btn-quiz-save-selected-word";
      return target;
    });
  }
  return [];
}

// On a phone the grade row is sticky at the bottom and the card runs under it, so a chip in
// its place below the card is hidden behind the grades. The phone CSS floats it instead, and
// this tells it where the grade row starts.
function placeVocabularySelectionAction(action) {
  var nav = action.parentNode && action.parentNode.querySelector(".fc-nav");
  var above = nav ? Math.max(0, window.innerHeight - nav.getBoundingClientRect().top) : 0;
  action.style.setProperty("--selection-action-bottom", above + "px");
}

function updateVocabularySelectionAction() {
  var selection = window.getSelection();
  if (!IS_SERVER || !selection || !selection.rangeCount) {
    hideVocabularySelectionAction(true);
    return;
  }

  var text = selection.toString().trim();
  var target = vocabularySelectionTargets().filter(function(t) {
    return t.root.contains(selection.anchorNode) && t.root.contains(selection.focusNode);
  })[0];
  if (!text || text.length > 1000 || !target || !target.card) {
    hideVocabularySelectionAction(true);
    return;
  }

  vocabularySelectionText = text;
  vocabularySelection = target;
  if (target.actionId === "quiz-selection-action") pauseQuizAdvance();
  var action = document.getElementById(target.actionId);
  var button = document.getElementById(target.buttonId);
  if (!vocabularySavePending) {
    button.disabled = false;
    button.textContent = t("study.saveWord");
  }
  action.classList.remove("hidden");
  placeVocabularySelectionAction(action);
}

function saveSelectedVocabularyWord() {
  if (vocabularySavePending || !vocabularySelectionText || !vocabularySelection) return;
  var card = vocabularySelection.card;
  var button = document.getElementById(vocabularySelection.buttonId);
  var selectedText = vocabularySelectionText;
  var contextText = String(vocabularySelection.context || "").slice(0, 4000);
  vocabularySavePending = true;
  button.disabled = true;
  button.textContent = t("study.savingWord");
  store.saveVocabulary({
    selected_text: selectedText,
    context_text: contextText,
    source_card_id: card.id
  }).then(function() {
    vocabularySelectionText = "";
    button.disabled = true;
    button.textContent = t("study.wordQueued");
    refreshVocabularyQueue(false);
  }).catch(function(err) {
    if (err && (err.code === "duplicateWordQueued" || err.code === "duplicateWordFetched")) {
      vocabularySelectionText = "";
      button.disabled = true;
      button.textContent = t(err.code === "duplicateWordQueued" ? "study.wordAlreadyQueued" : "study.wordAlreadyFetched");
      return;
    }
    button.disabled = false;
    button.textContent = t("study.wordSaveFailed");
  }).then(function() {
    vocabularySavePending = false;
  });
}

document.addEventListener("selectionchange", updateVocabularySelectionAction);
["btn-save-selected-word", "btn-quiz-save-selected-word"].forEach(function(id) {
  var button = document.getElementById(id);
  button.addEventListener("mousedown", function(e) {
    e.preventDefault();
  });
  button.addEventListener("click", saveSelectedVocabularyWord);
});

function clearFlashcardTranslation() {
  state.translationRequestId++;
  state.translationPending = false;
  var el = document.getElementById("fc-translation");
  if (el) {
    el.textContent = "";
    el.removeAttribute("aria-label");
    el.classList.add("hidden");
    el.classList.remove("is-error", "is-pending");
  }
}

function translateVisibleFlashcardSide() {
  var card = state.studyCards[state.studyIndex];
  if (!card || state.translationPending) return;
  var text = state.studyFlipped ? state.studyBackText : state.studyFrontText;
  var targetLanguage = state.language;
  var el = document.getElementById("fc-translation");
  if (!text || !text.trim()) {
    clearFlashcardTranslation();
    el.textContent = t("study.translationEmpty");
    el.setAttribute("aria-label", el.textContent);
    el.classList.remove("hidden", "is-pending");
    el.classList.add("is-error");
    return;
  }
  if (!IS_SERVER) {
    clearFlashcardTranslation();
    el.textContent = t("study.translationUnavailable");
    el.setAttribute("aria-label", el.textContent);
    el.classList.remove("hidden", "is-pending");
    el.classList.add("is-error");
    return;
  }

  var requestId = ++state.translationRequestId;
  var snapshot = { cardId: card.id, index: state.studyIndex, flipped: state.studyFlipped, text: text, language: targetLanguage };
  state.translationPending = true;
  el.textContent = t("study.translating");
  el.setAttribute("aria-label", el.textContent);
  el.classList.remove("hidden", "is-error");
  el.classList.add("is-pending");

  store.translateText(text, targetLanguage).then(function(result) {
    if (requestId !== state.translationRequestId) return;
    var current = state.studyCards[state.studyIndex];
    if (!current || current.id !== snapshot.cardId || state.studyIndex !== snapshot.index ||
        state.studyFlipped !== snapshot.flipped || state.language !== snapshot.language ||
        (state.studyFlipped ? state.studyBackText : state.studyFrontText) !== snapshot.text ||
        !document.getElementById("screen-flashcard").classList.contains("active")) return;
    state.translationPending = false;
    el.textContent = t("study.translationResult") + ": " + result.translation;
    el.setAttribute("aria-label", el.textContent);
    el.classList.remove("is-pending", "is-error");
  }).catch(function() {
    if (requestId !== state.translationRequestId) return;
    state.translationPending = false;
    var current = state.studyCards[state.studyIndex];
    if (!current || current.id !== snapshot.cardId || state.studyIndex !== snapshot.index ||
        state.studyFlipped !== snapshot.flipped || state.language !== snapshot.language ||
        (state.studyFlipped ? state.studyBackText : state.studyFrontText) !== snapshot.text ||
        !document.getElementById("screen-flashcard").classList.contains("active")) return;
    el.textContent = t("study.translationFailed");
    el.classList.remove("is-pending");
    el.classList.add("is-error");
  });
}

// The book passage a KnowledgeApp card was written from (cards.source), collapsed: it is
// there for "why is this the answer?", not to be read on every card. Plain text through
// textContent -- book prose is full of $ amounts that renderLatex would turn into math.
var ICON_BOOK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z"/><path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z"/></svg>';

function sourcePanel(card, id) {
  if (!card || typeof card.source !== "string" || !card.source.trim()) return null;
  var el = document.createElement("details");
  if (id) el.id = id;
  el.className = "explanation-panel source-panel";
  var sum = document.createElement("summary");
  sum.innerHTML = ICON_BOOK + " " + escHtml(t("study.source"));
  sum.title = "B";
  var body = document.createElement("blockquote");
  body.className = "explanation-body source-body";
  fillSource(body, card);
  el.appendChild(sum);
  el.appendChild(body);
  var ask = sourceFeedback(card, body);
  if (ask) el.appendChild(ask);
  var tabs = sourceTabs(card, body, ask);
  if (tabs) el.insertBefore(tabs, body);
  return el;
}

// The passage with the card's own words marked, and the book's text either side of it
// behind "Read more" (cards.source_before / source_after). DOM text nodes only: book prose
// never goes through innerHTML, and its $ amounts never reach renderLatex.
var SOURCE_STOP = ["the", "and", "for", "with", "from", "that", "this", "into", "its"];
function fillSource(body, card) {
  body.textContent = "";
  var re = sourceTermPattern(card), keys = sourceDefPattern(card);
  function part(text, cls) {
    var span = document.createElement("span");
    span.className = cls;
    markSourceWords(span, text, re, keys);
    return span;
  }
  var before = typeof card.source_before === "string" && card.source_before.trim() ? part(card.source_before.trim() + " ", "source-ctx hidden") : null;
  var after = typeof card.source_after === "string" && card.source_after.trim() ? part(" " + card.source_after.trim(), "source-ctx hidden") : null;
  if (before) body.appendChild(before);
  var core = document.createElement("span");
  core.className = "source-core";
  markSourceSentence(core, card.source, re, keys);
  body.appendChild(core);
  if (after) body.appendChild(after);
  if (!before && !after) return;
  var more = document.createElement("button");
  more.type = "button";
  more.className = "source-more";
  more.textContent = t("study.sourceMore");
  more.setAttribute("aria-expanded", "false");
  more.addEventListener("click", function() {
    var open = more.getAttribute("aria-expanded") !== "true";
    [before, after].forEach(function(x) { if (x) x.classList.toggle("hidden", !open); });
    more.textContent = t(open ? "study.sourceLess" : "study.sourceMore");
    more.setAttribute("aria-expanded", String(open));
  });
  body.appendChild(more);
}

// The same concept in other books (cards.source_related, JSON [{book, text}]): one button per
// book above the passage, and the passage shown is the chosen book's. "Did this passage help?"
// and "Read more" are about this card's own passage, so they go while another book's shows.
function sourceRelated(card) {
  var list = card && card.source_related;
  if (typeof list === "string") { try { list = JSON.parse(list); } catch (_) { return []; } }
  if (!Array.isArray(list)) return [];
  return list.filter(function(r) {
    return r && typeof r.book === "string" && r.book.trim() && typeof r.text === "string" && r.text.trim();
  });
}

function sourceTabs(card, body, ask) {
  var related = sourceRelated(card);
  if (!related.length) return null;
  var row = document.createElement("div");
  row.className = "source-tabs";
  [t("study.sourceThisBook")].concat(related.map(function(r) { return r.book; })).forEach(function(name, i) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "source-tab";
    b.textContent = name;
    b.dataset.i = String(i);
    b.setAttribute("aria-pressed", String(i === 0));
    row.appendChild(b);
  });
  row.addEventListener("click", function(e) {
    var b = e.target.closest("button");
    if (!b) return;
    var i = Number(b.dataset.i);
    row.querySelectorAll("button").forEach(function(x) { x.setAttribute("aria-pressed", String(x === b)); });
    if (i === 0) {
      // this card's passage may have been turned down meanwhile: then there is none to show
      if (typeof card.source === "string" && card.source.trim()) fillSource(body, card);
      body.classList.toggle("hidden", !(typeof card.source === "string" && card.source.trim()));
    } else {
      body.textContent = "";
      var span = document.createElement("span");
      span.className = "source-core";
      markSourceWords(span, related[i - 1].text, sourceTermPattern(card), sourceDefPattern(card));
      body.appendChild(span);
      body.classList.remove("hidden");
    }
    body.classList.toggle("source-other", i > 0);
    if (ask) ask.classList.toggle("hidden", i > 0);
  });
  return row;
}

// The term's words (3+ letters, not "the"/"and"…) as a pattern matching the start of a word,
// so "bootstrap" also marks "bootstrapping". Null when there is nothing to mark.
function sourceTermPattern(card) {
  var term = card && card.data && typeof card.data.term === "string" ? card.data.term : "";
  var words = [];
  (term.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) || []).forEach(function(w) {
    if (SOURCE_STOP.indexOf(w) < 0 && words.indexOf(w) < 0) words.push(w);
  });
  if (!words.length) return null;
  return new RegExp("(?<![\\p{L}\\p{N}])(?:" + words.join("|") + ")[\\p{L}\\p{N}]*", "giu");
}

// Words of the answer worth finding in the passage: not the term's (those are marked already),
// not everyday words, so the learner sees where the book says what the card says.
var SOURCE_DEF_STOP = ("about also another because been being between both called cannot could does each " +
  "every from given have having here into just like made make makes many more most much must only other " +
  "over same should some such than that their them then there these they this those through used uses " +
  "using very what when where which while will with within without would your").split(" ");

// The answer's words (4+ letters) cut to a stem, matching the start of a word, so "estimate"
// also marks "estimator". Null when nothing is left.
function sourceDefPattern(card) {
  var def = card && card.data && typeof card.data.def === "string" ? card.data.def : "";
  var term = card && card.data && typeof card.data.term === "string" ? card.data.term.toLowerCase() : "";
  var termWords = term.match(/[\p{L}\p{N}]{3,}/gu) || [];
  var stems = [];
  (def.replace(/\$[^$]*\$/g, " ").toLowerCase().match(/\p{L}{4,}/gu) || []).forEach(function(w) {
    if (SOURCE_DEF_STOP.indexOf(w) >= 0) return;
    var s = w.replace(/(?:ing|ed|es|e|s)$/, "");
    if (s.length < 4) s = w;
    if (termWords.some(function(t) { return t.indexOf(s) === 0 || s.indexOf(t) === 0; })) return;
    if (stems.indexOf(s) < 0) stems.push(s);
  });
  if (!stems.length) return null;
  return new RegExp("(?<![\\p{L}\\p{N}])(?:" + stems.join("|") + ")[\\p{L}\\p{N}]*", "giu");
}

// The term's words get the filled mark; the answer's words a lighter one. Where both match,
// the term wins.
// The sentence of a passage that holds the most of the card's words: the one the card was
// written from, as near as words can tell. Null for a one-sentence passage (all of it is
// that sentence) or when no sentence has two of the card's words.
var SOURCE_SENTENCE_MIN = 2;
function sourceBestSentence(text, re, keys) {
  var parts = String(text).match(/[^.!?]+(?:[.!?]+["'”’)\]]*\s*|$)/g) || [];
  if (parts.length < 2) return null;
  var best = null, at = 0;
  parts.forEach(function(p) {
    var n = 0;
    [re, keys].forEach(function(r) { if (r) { r.lastIndex = 0; n += (p.match(r) || []).length; } });
    if (n >= SOURCE_SENTENCE_MIN && (!best || n > best.n)) best = { at: at, end: at + p.trimEnd().length, n: n };
    at += p.length;
  });
  return best;
}

// The passage with that sentence underlined and the card's words marked throughout.
function markSourceSentence(el, text, re, keys) {
  var s = sourceBestSentence(text, re, keys);
  if (!s) { markSourceWords(el, text, re, keys); return; }
  var span = document.createElement("span");
  span.className = "source-sentence";
  markSourceWords(el, text.slice(0, s.at), re, keys);
  markSourceWords(span, text.slice(s.at, s.end), re, keys);
  el.appendChild(span);
  markSourceWords(el, text.slice(s.end), re, keys);
}

function markSourceWords(el, text, re, keys) {
  var hits = [];
  [[re, "source-mark"], [keys, "source-key"]].forEach(function(p) {
    if (!p[0]) return;
    var m;
    p[0].lastIndex = 0;
    while ((m = p[0].exec(text))) hits.push({ at: m.index, end: m.index + m[0].length, cls: p[1] });
  });
  hits.sort(function(a, b) { return a.at - b.at || (a.cls === "source-mark" ? -1 : 1); });
  var last = 0;
  hits.forEach(function(h) {
    if (h.at < last) return;
    if (h.at > last) el.appendChild(document.createTextNode(text.slice(last, h.at)));
    var mark = document.createElement("mark");
    mark.className = h.cls;
    mark.textContent = text.slice(h.at, h.end);
    el.appendChild(mark);
    last = h.end;
  });
  if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
}

// "Did this passage help?" under a book passage. "Doesn't match" hides it at once and the
// server keeps it aside, so undo can restore it and KnowledgeApp never sends it again; the
// next sync tries the next-best passage or leaves none. Asked until answered: a card judged
// good is not asked again until its passage changes. After "Doesn't match" one optional line
// asks what it should show: a rejection only says where not to look, and the next-best
// sentence is often the same idea restated, which the learner turns down again.
function sourceFeedback(card, body) {
  if (!card || !card.id || card.source_verdict === "good" || typeof store.sourceFeedback !== "function") return null;
  var row = document.createElement("div");
  row.className = "source-ask";
  function ask() {
    row.innerHTML = '<span>' + escHtml(t("study.sourceAsk")) + "</span>" +
      '<button type="button" class="btn btn-sm btn-ghost" data-v="good">' + escHtml(t("study.sourceYes")) + "</button>" +
      '<button type="button" class="btn btn-sm btn-ghost" data-v="bad">' + escHtml(t("study.sourceNo")) + "</button>";
  }
  function removed(msg) {
    return '<span class="source-ask-msg">' + escHtml(t(msg)) + "</span>" +
      '<button type="button" class="btn btn-sm btn-ghost" data-v="undo">' + escHtml(t("study.sourceUndo")) + "</button>";
  }
  function askNote() {
    row.innerHTML = removed("study.sourceRemoved") +
      '<form class="source-note">' +
        '<input type="text" class="form-input source-note-input" maxlength="300" placeholder="' + escHtml(t("study.sourceNoteAsk")) + '" aria-label="' + escHtml(t("study.sourceNoteAsk")) + '">' +
        '<button type="submit" class="btn btn-sm btn-ghost">' + escHtml(t("study.sourceNoteSend")) + "</button>" +
      "</form>";
    var form = row.querySelector("form");
    form.addEventListener("submit", function(e) {
      e.preventDefault();
      var note = form.querySelector("input").value.trim();
      if (!note) return;
      send("bad", function() { row.innerHTML = removed("study.sourceNoteThanks"); }, note);
    });
  }
  function send(verdict, done, note) {
    store.sourceFeedback(card.id, verdict, note).then(function(r) {
      card.source = r.source;
      card.source_verdict = r.source_verdict;
      done();
    }).catch(function() {
      row.innerHTML = '<span class="source-ask-msg">' + escHtml(t("study.sourceFailed")) + "</span>";
      setTimeout(function() { body.classList.remove("hidden"); ask(); }, 2500);
    });
  }
  row.addEventListener("click", function(e) {
    var b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.v === "good") {
      send("good", function() { row.innerHTML = '<span class="source-ask-msg">' + escHtml(t("study.sourceThanks")) + "</span>"; });
    } else if (b.dataset.v === "bad") {
      body.classList.add("hidden");
      row.innerHTML = '<span class="source-ask-msg">' + escHtml(t("study.sourceRemoved")) + "</span>";
      send("bad", askNote);
    } else if (b.dataset.v === "undo") {
      send(null, function() { body.classList.remove("hidden"); ask(); });
    }
  });
  ask();
  return row;
}

// The book passage under a flashcard's answer, open as soon as the answer shows. It used to
// wait behind "Why is this the answer?" and a box for the learner's own reason; the learner
// asked to see the proof at once instead, so the passage is simply there.
function whyPanel(card) {
  if (!card || typeof card.source !== "string" || !card.source.trim()) return null;
  var el = document.createElement("section");
  el.className = "why-panel";
  el.id = "fc-why";
  el.innerHTML =
    '<div class="why-answer" id="fc-why-answer">' +
      '<p class="why-from">' + escHtml(t("study.source")) + "</p>" +
      '<blockquote class="explanation-body source-body why-source" id="fc-why-source"></blockquote>' +
    "</div>";
  // textContent, as in sourcePanel: book prose is full of $ amounts and markup-like text.
  fillSource(el.querySelector("#fc-why-source"), card);
  var feedback = sourceFeedback(card, el.querySelector("#fc-why-source"));
  if (feedback) el.querySelector("#fc-why-answer").appendChild(feedback);
  var whyTabs = sourceTabs(card, el.querySelector("#fc-why-source"), feedback);
  if (whyTabs) el.querySelector("#fc-why-answer").insertBefore(whyTabs, el.querySelector("#fc-why-source"));
  return el;
}

// "Related cards" on a KnowledgeApp card's back: the cards its definition names and the cards
// that name it, folded behind one button like Read more. KnowledgeApp's links are word
// matches, so some are wrong; behind a tap a wrong one costs a line, not the learner's eye on
// every card. Looked up as the card is shown, so the count is there by the time it is turned.
function loadRelatedCards(card, index) {
  if (!IS_SERVER || typeof store.cardRelated !== "function" || !card.external_id) return;
  store.cardRelated(card.id).then(function(res) {
    if (state.studyCards[state.studyIndex] !== card || state.studyIndex !== index ||
        getActiveScreen() !== "flashcard") return;
    var el = relatedPanel(res, card);
    if (!el) return;
    var exp = document.getElementById("fc-explanation");
    exp.appendChild(el);
    exp.classList.toggle("hidden", !state.studyFlipped);
  }, function() {});
}

// A new card whose concept the learner already remembers from another book says so on its
// back (cards.known_from, from KnowledgeApp). It changes nothing: the link is not always
// exact, so the learner compares and rates. Gone once the card has a schedule.
function knownElsewherePanel(card) {
  if (!card || card.srs_due_at != null || state.cram || typeof card.known_from !== "string") return null;
  var from;
  try { from = JSON.parse(card.known_from); } catch (_) { return null; }
  if (!from || !from.book || !from.term || !from.def) return null;
  var el = document.createElement("section");
  el.className = "known-panel";
  el.id = "fc-known";
  var add = function(tag, cls, text, latex) {
    var n = document.createElement(tag);
    n.className = cls;
    // renderLatex and textContent escape: a definition is book-derived text.
    if (latex) renderLatex(text, n); else n.textContent = text;
    el.appendChild(n);
  };
  add("p", "known-title", t("study.knownFrom", { book: from.book }));
  add("p", "known-term", from.term, true);
  add("div", "known-def", from.def, true);
  add("p", "known-hint", t("study.knownHint"));
  return el;
}

// Under the answer, one line of neighbours: the cards this one builds on as chips coloured by
// how well they are remembered, and the other books that explain the same concept. A tap on a
// builds-on chip opens its row in the list below. RELATED_CHIPS keeps it to one line.
var RELATED_CHIPS = 3;
function relatedChips(buildsOn, books, open) {
  if (!buildsOn.length && !books.length) return null;
  var row = document.createElement("div");
  row.className = "related-chips";
  var label = function(key, vars) {
    var s = document.createElement("span");
    s.className = "related-chips-label";
    s.textContent = t(key, vars);
    row.appendChild(s);
  };
  if (buildsOn.length) label("study.chipsBuildsOn");
  buildsOn.slice(0, RELATED_CHIPS).forEach(function(c, i) {
    var chip = document.createElement("button");
    chip.type = "button";
    chip.className = "related-chip is-" + (c.state || (c.weak ? "weak" : "known"));
    chip.textContent = needTerm(c);
    chip.title = t("study.chipState." + (c.state || (c.weak ? "weak" : "known")));
    chip.addEventListener("click", function() { open(i); });
    row.appendChild(chip);
  });
  books.slice(0, RELATED_CHIPS).forEach(function(r, i) {
    if (i === 0) label("study.chipsAlsoIn");
    var chip = document.createElement("span");
    chip.className = "related-chip is-book";
    chip.textContent = r.book;
    row.appendChild(chip);
  });
  return row;
}

function relatedPanel(res, card) {
  var buildsOn = (res && Array.isArray(res.builds_on)) ? res.builds_on : [];
  var usedIn = (res && Array.isArray(res.used_in)) ? res.used_in : [];
  var total = buildsOn.length + Math.max(usedIn.length, (res && res.used_in_total) || 0);
  var books = sourceRelated(card);
  if (!total && !books.length) return null;
  var el = document.createElement("section");
  el.className = "related-panel";
  el.id = "fc-related";
  var chips = relatedChips(buildsOn, books, function(i) {
    if (btn.getAttribute("aria-expanded") !== "true") btn.click();
    var r = list.querySelectorAll(".related-row")[i];
    if (r && r.getAttribute("aria-expanded") !== "true") r.click();
    if (r) r.focus();
  });
  if (chips) el.appendChild(chips);
  if (!total) return el;
  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "source-more related-toggle";
  btn.id = "btn-fc-related";
  btn.setAttribute("aria-expanded", "false");
  btn.textContent = t("study.related", { n: total });
  var list = document.createElement("div");
  list.className = "related-list hidden";
  list.id = "fc-related-list";
  function row(c, dir, weak) {
    var item = document.createElement("button");
    item.type = "button";
    item.className = "related-row";
    item.setAttribute("aria-expanded", "false");
    var head = document.createElement("span");
    head.className = "related-head";
    var name = document.createElement("span");
    name.className = "related-term";
    name.textContent = needTerm(c);
    if (weak) {
      var w = document.createElement("span");
      w.className = "related-weak";
      w.textContent = " · " + t("study.relatedWeak");
      name.appendChild(w);
    }
    var d = document.createElement("span");
    d.className = "related-dir";
    d.textContent = t(dir);
    head.appendChild(name);
    head.appendChild(d);
    var def = document.createElement("span");
    def.className = "related-def hidden";
    var data = c.data || {};
    // textContent, never innerHTML: a definition is book-derived text.
    def.textContent = data.def || data.answer || data.explanation || "";
    item.appendChild(head);
    if (def.textContent) item.appendChild(def);
    item.addEventListener("click", function() {
      var open = item.getAttribute("aria-expanded") !== "true";
      item.setAttribute("aria-expanded", String(open));
      def.classList.toggle("hidden", !open);
    });
    list.appendChild(item);
  }
  buildsOn.forEach(function(c) { row(c, "study.relatedBuildsOn", c.weak); });
  usedIn.forEach(function(c) { row(c, "study.relatedUsedIn", false); });
  var rest = ((res && res.used_in_total) || 0) - usedIn.length;
  if (rest > 0) {
    var more = document.createElement("p");
    more.className = "related-more";
    more.textContent = t("study.relatedMore", { n: rest });
    list.appendChild(more);
  }
  btn.addEventListener("click", function() {
    var open = btn.getAttribute("aria-expanded") !== "true";
    btn.setAttribute("aria-expanded", String(open));
    list.classList.toggle("hidden", !open);
    btn.textContent = open ? t("study.relatedHide") : t("study.related", { n: total });
  });
  el.appendChild(btn);
  el.appendChild(list);
  return el;
}

// The face turned away is only rotated out of sight, so VoiceOver read the answer before
// the flip; inert drops it from Tab and pointer too, aria-hidden from readers that ignore inert.
function setFlashcardFaces(flipped) {
  var card = document.getElementById("fc-card");
  card.classList.toggle("flipped", flipped);
  [[".fc-front", flipped], [".fc-back", !flipped]].forEach(function(f) {
    var face = card.querySelector(f[0]);
    face.inert = f[1];
    face.setAttribute("aria-hidden", f[1] ? "true" : "false");
  });
}

function renderFlashcard() {
  // A menu left open by a key grade (1-4) would cover the next card.
  closeAllDropdowns();
  hideVocabularySelectionAction(true);
  clearFlashcardTranslation();
  var cards = state.studyCards;
  var i     = state.studyIndex;
  var card  = cards[i];
  if (!card) return;

  state.studyCardShownAt = Date.now();
  document.getElementById("fc-notdue-hint").classList.add("hidden");

  // A field hidden while it has focus closes the iPhone keyboard without a blur, and a
  // home-screen app then keeps the keyboard's shorter viewport: the grade row stuck ~300pt
  // up, over a gap-fill's word bank. Write mode refocuses its field below, in the same task,
  // so its keyboard stays up.
  var focused = document.activeElement;
  if (focused && /^(INPUT|TEXTAREA)$/.test(focused.tagName) &&
      document.getElementById("screen-flashcard").contains(focused)) focused.blur();

  // Defensive reset of the forced-retype drill, unconditionally — not just on success/exit —
  // so it can never leak nav-lock state into the next card or a future session. Must run
  // BEFORE setMarkButtonsEnabled(false) below: setFlashcardNavLocked(false) re-enables the
  // same four grading buttons, so the "must flip before grading" disable needs to apply last.
  state.fcForcedRetype = false;
  setFlashcardNavLocked(false);
  document.getElementById("btn-fc-next").title = "";
  document.getElementById("fc-retype-wrap").classList.add("hidden");
  document.getElementById("fc-latex-confirm-wrap").classList.add("hidden");
  var retypeInput = document.getElementById("fc-retype-input");
  retypeInput.value = "";
  retypeInput.disabled = false;
  var retypeFeedback = document.getElementById("fc-retype-feedback");
  retypeFeedback.textContent = "";
  retypeFeedback.classList.add("hidden");

  // Grading buttons stay disabled until the card's been flipped at least once this card —
  // otherwise a grade can be submitted on pure guesswork, without ever seeing the answer.
  state.studyHasFlippedCard = false;
  state.studyCardGraded = false;
  setMarkButtonsEnabled(false);
  setAwaitingReveal(true);

  // Optional "type before flip" scratchpad, on for the whole session in Flashcard & Write
  // mode (state.typeToCompare, set once in startStudy()) — reset per card, not tied to
  // grading in any way; purely a self-comparison aid.
  var isGapfill = card.format === "gapfill";
  var typeInput = document.getElementById("fc-type-input");
  typeInput.classList.toggle("hidden", !state.typeToCompare || isGapfill);
  typeInput.value = "";
  typeInput.disabled = false;
  document.getElementById("fc-your-guess").classList.add("hidden");
  // Auto-focus only when the mode has it on — the user picked Flashcard & Write specifically to type on
  // every card, so this saves a click; when it's off the input isn't even visible.
  if (state.typeToCompare && !isGapfill) typeInput.focus();
  state.fcHintSteps = 0;
  document.getElementById("fc-type-hint-text").innerHTML = "";
  document.getElementById("fc-hint-cap").classList.add("hidden");
  var hintBtn = document.getElementById("btn-fc-type-hint");
  hintBtn.textContent = t("hint.button");
  hintBtn.disabled = false;
  ["btn-fc-known", "btn-fc-easy"].forEach(function(id) {
    var btn = document.getElementById(id);
    btn.title = t(id === "btn-fc-known" ? "study.knowItHint" : "study.confidentHint");
  });

  // Cancel any pending auto-advance from a previous grade — otherwise it fires later
  // against whatever card the user has since navigated to (Prev/Next/dot/shuffle/delete),
  // same race Quiz mode already guards against via state.quizAdvanceTimer.
  clearTimeout(state.fcAdvanceTimer);

  // Progress
  if (state.cram) {
    // The queue grows as cards come back, so its length means nothing; cards at their goal do.
    var cp = cramProgress(state.cram);
    document.getElementById("fc-progress-text").textContent = studyProgressText(cp.done, cp.total, cp.answersLeft, "flashcard");
    state.studyNowRun = null;
    setStudyProgress("fc", cp.done, cp.total);
  } else {
    document.getElementById("fc-progress-text").textContent = studyProgressText(i + 1, cards.length,
      cards.length - Object.keys(state.studySessionLog || {}).length, "flashcard");
    setStudyProgress("fc", i + 1, cards.length, cards.length - Object.keys(state.studySessionLog || {}).length, "flashcard");
  }
  renderMemStrip("fc");

  // Lesson label (multi-lesson sessions)
  setStudyLessonLabel("fc-lesson-label", card);

  // Flip state — reset must be instant, not animated. If the previous card was left
  // flipped (the common case: flip, grade, auto-advance), the faces' fade would otherwise
  // show the back fading out with the NEW card's answer already swapped in. fc-no-anim turns
  // the fade off; the deliberate flip (user clicking/tapping the card) keeps it. Order
  // matters: un-flip while the fade is off, reflow, and only then turn it back on.
  state.studyFlipped = false;
  var fcCardEl = document.getElementById("fc-card");
  fcCardEl.classList.add("fc-no-anim");
  setFlashcardFaces(false);
  void fcCardEl.offsetHeight; // force reflow so the snap lands before the fade returns
  fcCardEl.classList.remove("fc-no-anim");
  // Swipe-to-grade leaves #fc-scene translated off-screen after its fly-off animation (see
  // initSwipeGestures) — reset that here too, so the just-graded card never snaps back to
  // center and flashes stale content before this render's new content is in place.
  resetFlownOffScene(document.getElementById("fc-scene"));

  // Content
  var frontEl = document.getElementById("fc-front-content");
  var backEl  = document.getElementById("fc-back-content");
  var front, back;

  var frontAudioBtn = document.getElementById("btn-fc-audio-front");
  if (fcIsReversed(card)) {
    // Backwards: the blanked definition asks, the term answers. The answer to type, hint
    // and read aloud is the bare headword: a vocabulary term's /IPA/ cannot be typed back.
    var masked = quizMaskTerm(card);
    var headword = window.getVocabularySpeechText ? window.getVocabularySpeechText(card.data.term) : card.data.term;
    state.studyFrontText = masked.split(QUIZ_MASK).join("…");
    state.studyBackText  = headword;
    frontEl.innerHTML = "";
    var askEl = document.createElement("div");
    askEl.className = "quiz-ask fc-ask";
    askEl.textContent = t("quiz.whichTerm");
    var defEl = document.createElement("div");
    defEl.className = "fc-reverse-def";
    renderLatex(masked, defEl);
    frontEl.append(askEl, defEl);
    backEl.innerHTML = "";
    var termEl = document.createElement("div");
    termEl.className = "fc-reverse-term";
    renderVocabularyTerm(card.data.term, termEl, renderLatex);
    var fullEl = document.createElement("div");
    fullEl.className = "fc-reverse-full";
    renderLatex(card.data.def, fullEl);
    backEl.append(termEl, fullEl);
    frontAudioBtn.parentNode.style.visibility = "";
  } else if (card.format === "term-def") {
    front = card.data.term;
    back  = card.data.def;
    state.studyFrontText = front || "";
    state.studyBackText  = back  || "";
    frontEl.innerHTML = "";
    renderVocabularyTerm(front, frontEl, renderLatex);
    renderLatex(back,  backEl);
    frontAudioBtn.parentNode.style.visibility = "";
  } else if (card.format === "true-false") {
    front = card.data.statement;
    back  = card.data.correct === "true" ? t("common.true") : t("common.false");
    state.studyFrontText = front || "";
    state.studyBackText  = back  || "";
    frontEl.innerHTML = "";
    renderLatex(front, frontEl);
    backEl.innerHTML = "";
    backEl.textContent = back;
    frontAudioBtn.parentNode.style.visibility = "";
  } else if (card.format === "image-def") {
    state.studyFrontText = "";
    state.studyBackText  = card.data.def || "";
    frontEl.innerHTML = "";
    var fcImg = document.createElement("img");
    fcImg.src = card.data.imageUrl;
    fcImg.alt = t("card.imageAlt");
    fcImg.style.maxWidth  = "100%";
    fcImg.style.maxHeight = "240px";
    fcImg.style.objectFit = "contain";
    frontEl.appendChild(fcImg);
    renderLatex(card.data.def, backEl);
    frontAudioBtn.parentNode.style.visibility = "hidden";
  } else if (card.format === "cloze") {
    // The back is the whole sentence again with the gap filled, so the answer is read in
    // its place; Write mode and the hint check the hidden words alone.
    state.studyFrontText = clozePlain(card.data.text, true);
    state.studyBackText  = clozeAnswer(card.data.text);
    renderCloze(card.data.text, frontEl, false);
    renderCloze(card.data.text, backEl, true);
    frontAudioBtn.parentNode.style.visibility = "";
  } else if (isGapfill) {
    state.studyFrontText = clozePlain(card.data.text, true, true);
    state.studyBackText  = clozeAnswer(card.data.text, true);
    frontEl.innerHTML = "";
    backEl.innerHTML = "";
  } else {
    front = card.data.question;
    back  = card.data.correct;
    state.studyFrontText = front || "";
    state.studyBackText  = back  || "";
    frontEl.innerHTML = "";
    renderLatex(front, frontEl);
    renderLatex(back,  backEl);
    frontAudioBtn.parentNode.style.visibility = "";
  }

  document.getElementById("fc-type-hint-row").classList.toggle("hidden",
    !state.typeToCompare || isGapfill || !hintAvailable(state.studyBackText));

  // A gap-fill passage replaces the flip card: its front is the exercise, and Check takes
  // the place of Show answer.
  document.getElementById("fc-scene").classList.toggle("hidden", isGapfill);
  document.getElementById("fc-gapfill").classList.toggle("hidden", !isGapfill);
  document.getElementById("fc-reveal-label").textContent = t(isGapfill ? "gapfill.check" : "study.showAnswer");
  ["btn-fc-learning", "btn-fc-hard", "btn-fc-known", "btn-fc-easy"].forEach(function(id) {
    document.getElementById(id).classList.remove("rate-suggest");
  });
  state.gf = isGapfill ? newGapfill(card) : null;
  renderGapfill();

  var expContainer = document.getElementById("fc-explanation");
  expContainer.innerHTML = "";
  expContainer.classList.add("hidden");
  if ((card.format === "mcq" || card.format === "true-false") && card.data.explanation) {
    var expEl = document.createElement("details");
    expEl.className = "explanation-panel";
    expEl.open = true;
    var sum = document.createElement("summary");
    sum.innerHTML = ICON_LIGHTBULB + " " + t("study.explanation");
    var body = document.createElement("div");
    body.className = "explanation-body";
    renderLatex(card.data.explanation, body);
    expEl.appendChild(sum);
    expEl.appendChild(body);
    expContainer.appendChild(expEl);
  }
  var fcKnown = knownElsewherePanel(card);
  if (fcKnown) expContainer.appendChild(fcKnown);
  var fcWhy = whyPanel(card);
  if (fcWhy) expContainer.appendChild(fcWhy);
  if (!isGapfill) loadRelatedCards(card, i);

  // Difficulty badge — read from the already-fetched studyStatsMap (server-backed accuracy
  // history), not localStorage's "fc-attempts" (only ever populated in local/offline mode).
  var badge = document.getElementById("fc-diff-badge");
  var stats = (state.studyStatsMap && state.studyStatsMap[card.id]) || { total: 0, correct: 0, blended: 0, level: "new" };
  badge.className = "fc-difficulty-badge badge-" + (stats.total === 0 ? "new" : stats.level);
  badge.textContent = stats.total === 0 ? t("difficulty.new") :
    difficultyLabel(stats.level) + " · " + stats.correct + "/" + stats.total;

  var upstreamBadge = document.getElementById("fc-upstream-badge");
  upstreamBadge.className = "fc-upstream-badge upstream-pill " + (card.upstream_change || "") + (card.upstream_change ? "" : " hidden");
  upstreamBadge.textContent = card.upstream_change ? t("upstream." + card.upstream_change) : "";
  syncFlagButton(document.getElementById("btn-fc-flag-card"), card);

  requestAnimationFrame(markFcOverflow);

  // Mark buttons reflect known state
  var known = state.studyKnownMap[card.id];
  document.getElementById("btn-fc-learning").classList.toggle("btn-danger-active", known === false);
  document.getElementById("btn-fc-known").classList.toggle("btn-success-active", known === true);

  // Interval preview: how long until the card comes back if graded this way. Precomputed
  // server-side (fsrs_preview_*, seconds-from-now) so this can never drift from the FSRS
  // scheduler's actual math — see server/fsrs.js. A not-yet-due card leaves its schedule
  // untouched regardless of grade (same server-side early-return), so showing a preview
  // there would promise a bump that doesn't actually happen.
  var stillNotDue = card.srs_due_at && card.srs_due_at > Math.floor(Date.now() / 1000);
  document.getElementById("fc-int-learning").textContent = stillNotDue ? "" : formatFsrsDuration(card.fsrs_preview_again);
  document.getElementById("fc-int-hard").textContent = stillNotDue ? "" : formatFsrsDuration(card.fsrs_preview_hard);
  document.getElementById("fc-int-known").textContent = stillNotDue ? "" : formatFsrsDuration(card.fsrs_preview_good);
  document.getElementById("fc-int-easy").textContent = stillNotDue ? "" : formatFsrsDuration(card.fsrs_preview_easy);

  // Prev/Next
  document.getElementById("btn-fc-prev").disabled = i === 0;
  // Icon-only, so the name goes in aria-label and the tooltip; the retype drill borrows the
  // tooltip for its hint and completeForcedRetype() puts the name back.
  var nextBtn = document.getElementById("btn-fc-next");
  var last = i === cards.length - 1;
  nextBtn.innerHTML = last ? ICON_CHECK_LG : ICON_ARROW_RIGHT_LG;
  nextBtn.setAttribute("aria-label", t(last ? "study.finish" : "study.nextCard"));
  nextBtn.title = nextBtn.getAttribute("aria-label");
}

/* ---- Gap fill: a passage whose gaps are filled from a word bank ---- */

function gapfillWords(card) {
  var answers = clozeSegments(card.data.text, true).filter(function(p) { return p.gap; })
    .map(function(p) { return p.answer.trim(); });
  return { answers: answers, bank: shuffle(answers.concat((card.data.distractors || []).map(function(w) { return w.trim(); }))) };
}

function newGapfill(card) {
  var w = gapfillWords(card);
  // fill[k] is the bank index placed in gap k, or -1.
  return { cardId: card.id, answers: w.answers, bank: w.bank,
           fill: w.answers.map(function() { return -1; }), target: 0, checked: false };
}

function gapfillSame(a, b) {
  return a.replace(/\s+/g, " ").trim().toLowerCase() === b.replace(/\s+/g, " ").trim().toLowerCase();
}

// 0 wrong: Know It. 1 wrong: Hard. More: Learning. The learner still picks the grade.
function gapfillSuggestion(wrong) {
  return wrong === 0 ? "btn-fc-known" : wrong === 1 ? "btn-fc-hard" : "btn-fc-learning";
}

function gapfillNextEmpty(st) {
  if (st.fill[st.target] === -1) return st.target;
  return st.fill.indexOf(-1);
}

function placeGapfillWord(bankIndex) {
  var st = state.gf;
  if (!st || st.checked || st.fill.indexOf(bankIndex) !== -1 || bankIndex >= st.bank.length) return;
  var k = gapfillNextEmpty(st);
  if (k === -1) return;
  st.fill[k] = bankIndex;
  haptic("tick");
  st.target = st.fill.indexOf(-1) === -1 ? 0 : st.fill.indexOf(-1);
  renderGapfill();
}

function clearGapfillGap(k) {
  var st = state.gf;
  if (!st || st.checked) return;
  st.fill[k] = -1;
  st.target = k;
  renderGapfill();
}

function checkGapfill() {
  var st = state.gf;
  if (!st || st.checked || st.fill.indexOf(-1) !== -1) return;
  st.checked = true;
  var wrong = st.fill.filter(function(b, k) { return !gapfillSame(st.bank[b], st.answers[k]); }).length;
  st.wrong = wrong;
  // One a day per passage, so checking the same passage again the same day counts once.
  if (!wrong) recordStudyEvent("passage_solved", st.cardId + ":" + new Date().toISOString().slice(0, 10));
  haptic(wrong ? "error" : "success");
  playSound(wrong ? "wrong" : "correct");
  renderGapfill();
  if (!state.studyHasFlippedCard) {
    state.studyHasFlippedCard = true;
    setMarkButtonsEnabled(true);
    setAwaitingReveal(false);
  }
  document.getElementById(gapfillSuggestion(wrong)).classList.add("rate-suggest");
  var expContainer = document.getElementById("fc-explanation");
  expContainer.classList.toggle("hidden", expContainer.innerHTML === "");
}

function gapfillKey(e) {
  var st = state.gf;
  if (!st || st.checked || e.metaKey || e.ctrlKey || e.altKey) return false;
  if (e.key === "Backspace") {
    var last = -1;
    st.fill.forEach(function(b, k) { if (b !== -1) last = k; });
    if (last !== -1) clearGapfillGap(last);
    return true;
  }
  var n = parseInt(e.key, 10);
  if (n >= 1 && n <= 9) { placeGapfillWord(n - 1); return true; }
  return false;
}

function renderGapfill() {
  var el = document.getElementById("fc-gapfill");
  var st = state.gf;
  var revealBtn = document.getElementById("btn-fc-reveal");
  if (!st) { el.innerHTML = ""; revealBtn.disabled = false; return; }
  var card = state.studyCards[state.studyIndex];
  var filled = st.fill.filter(function(b) { return b !== -1; }).length;
  revealBtn.disabled = filled < st.answers.length;
  el.innerHTML = "";

  var head = document.createElement("div");
  head.className = "gf-head";
  var title = document.createElement("span");
  title.textContent = t("gapfill.title");
  var meta = document.createElement("span");
  meta.textContent = (card.data.title ? card.data.title + " · " : "") + t("gapfill.gaps", { n: st.answers.length });
  head.appendChild(title);
  head.appendChild(meta);
  el.appendChild(head);

  var text = document.createElement("div");
  text.className = "gf-text";
  var next = st.checked ? -1 : gapfillNextEmpty(st);
  clozeSegments(card.data.text, true).forEach(function(p) {
    if (!p.gap) {
      var span = document.createElement("span");
      renderLatex(p.text, span);
      text.appendChild(span);
      return;
    }
    var k = p.index, b = st.fill[k];
    var gap = document.createElement(st.checked ? "span" : "button");
    if (!st.checked) { gap.type = "button"; gap.dataset.gap = k; }
    gap.className = "gf-blank";
    if (st.checked) {
      var right = gapfillSame(st.bank[b], st.answers[k]);
      gap.classList.add(right ? "is-right" : "is-wrong");
      if (right) renderLatex(st.answers[k], gap);
      else {
        var was = document.createElement("s");
        renderLatex(st.bank[b], was);
        var fix = document.createElement("b");
        renderLatex(st.answers[k], fix);
        gap.appendChild(was);
        gap.appendChild(fix);
      }
      gap.setAttribute("aria-label", t(right ? "gapfill.right" : "gapfill.wrong", { n: k + 1, word: st.answers[k] }));
    } else if (b !== -1) {
      gap.classList.add("is-filled");
      renderLatex(st.bank[b], gap);
      gap.setAttribute("aria-label", t("gapfill.filled", { n: k + 1, word: st.bank[b] }));
    } else {
      if (k === next) gap.classList.add("is-next");
      gap.textContent = String(k + 1);
      gap.setAttribute("aria-label", t("gapfill.empty", { n: k + 1 }));
    }
    text.appendChild(gap);
  });
  el.appendChild(text);

  if (!st.checked) {
    var bank = document.createElement("div");
    bank.className = "gf-bank";
    st.bank.forEach(function(word, i) {
      var chip = document.createElement("button");
      chip.type = "button";
      chip.className = "gf-chip";
      chip.dataset.word = i;
      var used = st.fill.indexOf(i) !== -1;
      if (used) { chip.classList.add("is-used"); chip.disabled = true; chip.setAttribute("aria-hidden", "true"); }
      renderLatex(word, chip);
      bank.appendChild(chip);
    });
    el.appendChild(bank);
  }

  var foot = document.createElement("div");
  foot.className = "gf-foot";
  if (st.checked) {
    var result = document.createElement("span");
    result.className = "gf-result";
    result.textContent = t("gapfill.result", { n: st.answers.length - st.wrong, total: st.answers.length });
    var hint = document.createElement("span");
    hint.textContent = t("gapfill.suggested", { grade: t({ "btn-fc-known": "study.knowIt", "btn-fc-hard": "study.hard", "btn-fc-learning": "study.learning" }[gapfillSuggestion(st.wrong)]) });
    foot.appendChild(result);
    foot.appendChild(hint);
  } else {
    var progress = document.createElement("span");
    progress.textContent = t("gapfill.progress", { n: filled, total: st.answers.length });
    foot.appendChild(progress);
  }
  el.appendChild(foot);
}

document.getElementById("fc-gapfill").addEventListener("click", function(e) {
  var chip = e.target.closest(".gf-chip");
  if (chip) { placeGapfillWord(parseInt(chip.dataset.word, 10)); return; }
  var gap = e.target.closest("button.gf-blank");
  if (gap) {
    var k = parseInt(gap.dataset.gap, 10);
    if (state.gf && state.gf.fill[k] !== -1) clearGapfillGap(k);
    else if (state.gf) { state.gf.target = k; renderGapfill(); }
  }
});

document.getElementById("fc-scene").addEventListener("click", function() {
  // Forced-retype drill pending — don't let the user flip away from the reinforcement step.
  if (state.fcForcedRetype) return;
  // Show answer and Space arrive here too; for a gap-fill passage they mean Check.
  if (state.gf) { checkGapfill(); return; }
  // A click still fires after a text-selection drag (mousedown+mouseup on the
  // same element) — skip the flip so selecting text to copy/translate doesn't flip the card.
  var sel = window.getSelection();
  if (sel && sel.toString().length > 0) return;
  haptic("tick");
  hideVocabularySelectionAction(true);
  clearFlashcardTranslation();
  state.studyFlipped = !state.studyFlipped;
  setFlashcardFaces(state.studyFlipped);
  if (state.studyFlipped && !state.studyHasFlippedCard) {
    state.studyHasFlippedCard = true;
    setMarkButtonsEnabled(true);
    setAwaitingReveal(false);
    if (state.typeToCompare) {
      var typeInput = document.getElementById("fc-type-input");
      var guess = typeInput.value.trim();
      if (guess) {
        var guessEl = document.getElementById("fc-your-guess");
        guessEl.textContent = t("study.yourGuess", { text: guess });
        guessEl.classList.remove("hidden");
      }
      typeInput.disabled = true;
      document.getElementById("btn-fc-type-hint").disabled = true;
    }
  }
  var expContainer = document.getElementById("fc-explanation");
  expContainer.classList.toggle("hidden", !state.studyFlipped || expContainer.innerHTML === "");
});

document.getElementById("btn-fc-reveal").addEventListener("click", function() {
  document.getElementById("fc-scene").click();
});

document.getElementById("fc-type-input").addEventListener("click", function(e) {
  e.stopPropagation();
});
document.getElementById("fc-type-hint-row").addEventListener("click", function(e) {
  e.stopPropagation(); // a click on the hint row must not flip the card
});
document.getElementById("btn-fc-type-hint").addEventListener("click", function() {
  if (state.studyHasFlippedCard) return;
  var answer = state.studyBackText;
  var max = hintWords(answer).length;
  state.fcHintSteps = Math.min((state.fcHintSteps || 0) + 1, max);
  document.getElementById("fc-type-hint-text").innerHTML = hintRevealHtml(answer, state.fcHintSteps);
  var cap = document.getElementById("fc-hint-cap");
  cap.textContent = t("hint.cap");
  cap.classList.remove("hidden");
  this.textContent = t("hint.more");
  if (state.fcHintSteps >= max) this.disabled = true;
  haptic("tick");
  document.getElementById("fc-type-input").focus();
});
// Enter while an IME is composing (Telex/VNI on a phone keyboard, keyCode 229) confirms the
// syllable, not the answer: answering then sent a half-typed word.
document.getElementById("fc-type-input").addEventListener("keydown", function(e) {
  if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    // Also stop propagation, not just the default action — the flip below disables (and
    // therefore blurs) this input mid-keydown, and the same keystroke would otherwise still
    // bubble to the document-level global handler, whose own Enter-to-flip shortcut no longer
    // sees an input focused and fires a second, undoing flip on the same keypress.
    e.stopPropagation();
    document.getElementById("fc-scene").click();
  }
});

document.getElementById("fc-retype-input").addEventListener("click", function(e) {
  e.stopPropagation(); // mirrors #fc-type-input: don't let a click into the input bubble to #fc-scene and flip
});
document.getElementById("fc-retype-input").addEventListener("keydown", function(e) {
  if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    e.stopPropagation();
    submitForcedRetype();
  }
});

document.getElementById("btn-fc-latex-continue").addEventListener("click", function(e) {
  // stopPropagation matters here: confirmLatexRetype() clears state.fcForcedRetype
  // synchronously, so without this the same click would still bubble to #fc-scene and pass
  // its (now-false) guard, flipping the card back on the same click that just confirmed it.
  e.stopPropagation();
  confirmLatexRetype();
});
document.getElementById("btn-fc-latex-continue").addEventListener("keydown", function(e) {
  // Without this, Enter/Space on this focused button would first hit the global keydown
  // handler (isInputFocused() only exempts INPUT/TEXTAREA/SELECT, not BUTTON) — which
  // preventDefaults the native button activation and routes to #fc-scene's flip instead,
  // itself a no-op while the drill is active, leaving keyboard users with no way to continue.
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    e.stopPropagation();
    confirmLatexRetype();
  }
});

document.getElementById("btn-fc-audio-front").addEventListener("click", function(e) {
  e.stopPropagation();
  speakStudyFront();
});

document.getElementById("btn-quiz-audio").addEventListener("click", function(e) {
  e.stopPropagation();
  speakQuizTerm();
});

document.getElementById("btn-fc-audio-back").addEventListener("click", function(e) {
  e.stopPropagation();
  speakText(state.studyBackText);
});

document.getElementById("btn-fc-prev").addEventListener("click", function() {
  if (state.studyIndex > 0) { haptic("tick"); state.studyIndex--; renderFlashcard(); }
});

// Not inside advanceFlashcard(): the auto-advance timer calls it too, which would add a
// second buzz right after every grade.
document.getElementById("btn-fc-next").addEventListener("click", function() {
  haptic("tick");
  advanceFlashcard();
});

document.getElementById("btn-fc-shuffle").addEventListener("click", function() {
  haptic("tick");
  state.studyCards = shuffle(state.studyCards);
  state.studyIndex = 0;
  renderFlashcard();
});

document.getElementById("btn-fc-flag-card").addEventListener("click", function() {
  var card = state.studyCards[state.studyIndex];
  if (card) openFlagPrompt(card);
});

document.getElementById("btn-fc-edit-card").addEventListener("click", function() {
  var card = state.studyCards[state.studyIndex];
  if (!card) return;
  openEditCard(card.id, card, true);
});

document.getElementById("btn-fc-delete-card").addEventListener("click", function() {
  var card = state.studyCards[state.studyIndex];
  if (!card) return;
  confirmDelete(t("confirm.deleteCard"), function() {
    store.deleteCard(card.id, card.lesson_id).then(function() {
      state.studyCards.splice(state.studyIndex, 1);
      if (state.studyCards.length === 0) {
        returnFromStudy();
        return;
      }
      if (state.studyIndex >= state.studyCards.length) {
        state.studyIndex = state.studyCards.length - 1;
      }
      renderFlashcard();
    });
  });
});


function normalizeAnswerText(str) {
  // NFC first: an IME/OS input path can emit a decomposed form (e.g. some Vietnamese/macOS
  // dead-key sequences produce "e" + a combining accent as two code points) even when the
  // stored card text is precomposed — without unifying to one form first, two code-point
  // arrays that are visually and semantically identical can come out different lengths,
  // which the fuzzy-match code-point comparison below relies on being consistent.
  // iOS types curly quotes and turns "--" into a dash (Smart Punctuation), so "don't" typed
  // on a phone failed against the card's "don't". Fold them to the plain characters.
  return (str || "").normalize("NFC").trim().toLowerCase().replace(/\s+/g, " ")
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'").replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"')
    .replace(/[\u2013\u2014]/g, "-").replace(/\u2026/g, "...");
}

// Splits by Unicode code point rather than UTF-16 code unit — a plain .length/charCodeAt
// walk would see each half of a surrogate pair (any emoji or astral character) as its own
// unit, letting two unrelated emoji that happen to share one half measure as 1 edit apart.
function toCodePoints(str) {
  return Array.from(str);
}

// Checks whether two code-point arrays differ by at most one edit — a dropped, added, or
// substituted character, or one adjacent transposition (swap) — without a general
// Levenshtein/DP matrix: the only threshold this feature ever checks is "within 1 edit" (see
// fuzzyMatchType below — a wider tolerance for longer answers was tried and reverted, see
// docs/decisions.md), so the standard O(n) two-pointer/single-pass check for exactly that
// fixed question is enough. No quadratic blowup is possible regardless of input length —
// unlike an earlier version of this code, there's no need for any length cap: a huge pasted
// string just runs one O(n) scan and returns false. Character comparison is plain === (not
// accent-folding) deliberately — see fuzzyMatchType below.
function isWithinOneEdit(a, b) {
  var m = a.length, n = b.length;
  if (Math.abs(m - n) > 1) return false;
  if (m === n) {
    var diffCount = 0;
    var firstDiffIndex = -1;
    for (var i = 0; i < m; i++) {
      if (a[i] !== b[i]) {
        diffCount++;
        if (diffCount === 1) {
          firstDiffIndex = i;
        } else if (diffCount === 2) {
          var isTransposition = i === firstDiffIndex + 1 &&
            a[firstDiffIndex] === b[i] && a[i] === b[firstDiffIndex];
          if (!isTransposition) return false;
        } else {
          return false;
        }
      }
    }
    return true;
  }
  var longer = m > n ? a : b;
  var shorter = m > n ? b : a;
  var i = 0, j = 0, usedSkip = false;
  while (i < longer.length && j < shorter.length) {
    if (longer[i] === shorter[j]) {
      i++; j++;
    } else {
      if (usedSkip) return false;
      usedSkip = true;
      i++;
    }
  }
  return true;
}

// Tolerance kicks in only once the TRUE answer (expectedCP, not whatever the user typed) is
// long enough that one edit is a small fraction of it, not most of the word — a short answer
// still needs to be exact.
var MIN_LENGTH_FOR_EDIT_TOLERANCE = 4;

// Deliberately does NOT treat accented/unaccented letter pairs as free via a locale collator
// (e.g. Intl.Collator sensitivity:"base") — tried and reverted in code review: verified that
// with no explicit locale, Intl.Collator({sensitivity:"base"}).compare("do", "đo") returns 0,
// silently folding đ and d as equivalent. Those are separate letters in the Vietnamese
// alphabet (along with ă/â/ê/ô/ơ/ư), not a base letter and its accented form — this app ships
// a Vietnamese translation, so that folding would silently accept a different Vietnamese word
// as correct. Plain === means an accent difference just costs 1 edit like any other typo,
// governed by the same tolerance as everything else — see docs/decisions.md for the full
// iteration (including why a per-language collator locale isn't a fix: no per-card language
// metadata exists to pick one). Known, accepted limit either way (unrelated to this specific
// choice): a same-length wrong word exactly one edit from the correct one (e.g. "horse" vs
// "house") is indistinguishable from a real typo and will also pass.
//
// Returns "exact"/"fuzzy"/null so callers needing different feedback for the two success
// cases don't have to re-derive typed === expected themselves.
function fuzzyMatchType(typed, expected) {
  if (!typed) return null;
  if (typed === expected) return "exact";
  var expectedCP = toCodePoints(expected);
  if (expectedCP.length < MIN_LENGTH_FOR_EDIT_TOLERANCE) return null;
  var typedCP = toCodePoints(typed);
  return isWithinOneEdit(typedCP, expectedCP) ? "fuzzy" : null;
}

// Same delimiter pattern as splitLatex() — the retype drill compares against the raw,
// unrendered answer string, which would show the user rendered math but ask them to type
// back its $...$ source, so skip the drill entirely rather than trap them on an unwinnable card.
var LATEX_DELIMITER_RE = /\$\$[\s\S]+?\$\$|\$(?!\$)[\s\S]+?(?<!\$)\$/;
function containsLatex(str) {
  return LATEX_DELIMITER_RE.test(str || "");
}

// Finished — show the session summary rather than jumping straight back (an early Exit via
// btn-fc-back skips this, since bailing out mid-session isn't "completing" it). Shared by
// btn-fc-next and both auto-advance paths out of markCard() (immediate, and after a
// successful forced retype).
function advanceFlashcard() {
  if (state.studyIndex < state.studyCards.length - 1) {
    state.studyIndex++;
    renderFlashcard();
  } else {
    showFlashcardSummary();
  }
}

function scheduleFlashcardAdvance(delay) {
  state.fcAdvanceTimer = setTimeout(advanceFlashcard, delay);
}

// "Learn these first": a card forgotten again and again often rests on another card the
// learner is also shaky on -- its definition names it. From the third time it is forgotten
// (two lapses before this one), the cards it builds on (cards.needs, from KnowledgeApp) are
// looked up, and those still weak are offered straight after, then this card again. Only on
// the server: the links and the weak test live there. Cards already seen this session are
// not offered again; one coming later in it is moved up rather than shown twice.
var NEEDS_AFTER_LAPSES = 2;
function needIds(card) {
  var list = card && card.needs;
  if (typeof list === "string") { try { list = JSON.parse(list); } catch (_) { return []; } }
  return Array.isArray(list) ? list.filter(function(x) { return typeof x === "string"; }) : [];
}

function needsLookup(card, attemptId) {
  if (!IS_SERVER || typeof store.cardNeeds !== "function" || !needIds(card).length) return null;
  if ((card.leech_lapses || 0) < NEEDS_AFTER_LAPSES) return null;
  return { card: card, index: state.studyIndex, attemptId: attemptId, promise: store.cardNeeds(card.id) };
}

function needsToStudy(cards, index) {
  var seen = {};
  state.studyCards.slice(0, index + 1).forEach(function(c) { seen[c.id] = true; });
  return (cards || []).filter(function(c) { return c && c.weak && !seen[c.id]; });
}

function advanceOrOfferNeeds(delay) {
  var offer = state.fcNeedsOffer;
  state.fcNeedsOffer = null;
  if (!offer) { scheduleFlashcardAdvance(delay); return; }
  function stillHere() {
    return state.studyIndex === offer.index && state.studyCards[offer.index] === offer.card &&
      state.fcUndoneAttempt !== offer.attemptId && getActiveScreen() === "flashcard";
  }
  offer.promise.then(function(res) {
    if (!stillHere()) return;
    var weak = needsToStudy(res && res.cards, offer.index);
    if (!weak.length) scheduleFlashcardAdvance(delay);
    else showNeedsOffer(offer.card, weak);
  }, function() {
    if (stillHere()) scheduleFlashcardAdvance(delay);
  });
}

function needTerm(card) {
  var d = card && card.data || {};
  return d.term || d.statement || d.question || "";
}

function showNeedsOffer(card, weak) {
  var box = document.createElement("section");
  box.className = "needs-offer";
  box.id = "fc-needs";
  box.setAttribute("role", "group");
  var names = weak.map(needTerm).filter(Boolean).join(", ");
  box.innerHTML = '<p class="needs-title">' + escHtml(t("study.needsTitle")) + "</p>" +
    '<p class="needs-body">' + escHtml(t("study.needsBody", { n: weak.length, names: names })) + "</p>" +
    '<div class="needs-btns"><button type="button" class="btn btn-sm btn-ghost" id="btn-fc-needs-skip">' + escHtml(t("study.needsSkip")) + "</button>" +
    '<button type="button" class="btn btn-sm btn-primary" id="btn-fc-needs-study">' + escHtml(t("study.needsStudy", { n: weak.length })) + "</button></div>";
  var exp = document.getElementById("fc-explanation");
  exp.insertBefore(box, exp.firstChild);
  exp.classList.remove("hidden");
  box.querySelector("#btn-fc-needs-skip").addEventListener("click", function() {
    box.remove();
    advanceFlashcard();
  });
  box.querySelector("#btn-fc-needs-study").addEventListener("click", function() {
    box.remove();
    insertNeeds(card, weak);
    advanceFlashcard();
  });
  box.querySelector("#btn-fc-needs-study").focus();
}

function insertNeeds(card, weak) {
  var at = state.studyIndex;
  var ids = {};
  weak.forEach(function(c) { ids[c.id] = true; });
  // A prerequisite already coming later in the session moves up, keeping the card object the
  // session holds; one from another lesson joins as fetched.
  var later = {};
  for (var i = state.studyCards.length - 1; i > at; i--) {
    if (ids[state.studyCards[i].id]) later[state.studyCards[i].id] = state.studyCards.splice(i, 1)[0];
  }
  var add = weak.map(function(c) { return later[c.id] || c; });
  state.studyCards.splice.apply(state.studyCards, [at + 1, 0].concat(add, [card]));
  saveResumeSession();
}

function beginForcedRetype(advanceDelay) {
  // A swipe-graded card leaves #fc-scene translated off-screen after its fly-off animation
  // (see initSwipeGestures) — this is the other of the two moments (alongside
  // renderFlashcard()) that need the card visible again, since the retype/confirm UI the
  // user must interact with next lives inside #fc-scene, as a sibling of .fc-card. Reset
  // unconditionally, before any branching below, so it's never skipped on any path out of
  // this function — including a swipe-graded card with malformed/empty back text, which
  // would otherwise sit off-screen for the whole advanceDelay wait below.
  resetFlownOffScene(document.getElementById("fc-scene"));
  // Malformed/empty card data — nothing meaningful to retype or confirm; don't block on it.
  if (!normalizeAnswerText(state.studyBackText)) {
    scheduleFlashcardAdvance(advanceDelay);
    return;
  }
  haptic("warn");
  state.fcForcedRetype = true;
  state.fcRetypeAdvanceDelay = advanceDelay;
  setFlashcardNavLocked(true);
  // A disabled button gives no reason why on its own — a hover tooltip explaining it (desktop)
  // complements the scrollIntoView calls below (mobile/short viewports) so "Next is locked"
  // doesn't read as the app being stuck. Cleared in renderFlashcard()/completeForcedRetype().
  document.getElementById("btn-fc-next").title = t("study.retypeRequiredHint");
  if (containsLatex(state.studyBackText)) {
    // LaTeX source can't be typed back blind — renderFlashcard shows it rendered via KaTeX,
    // not as raw $...$ markup — so a manual confirm swaps in for the typed check, still
    // gating the advance the same way a correct retype would.
    var latexWrap = document.getElementById("fc-latex-confirm-wrap");
    latexWrap.classList.remove("hidden");
    // .focus() alone is not a reliable "scroll this into view" guarantee — a focused element
    // inside a 3D-transformed, backface-hidden face (.fc-back, mid- or just-post-flip) is a
    // documented WebKit trouble spot elsewhere in this file (see docs/decisions.md's Safari
    // face-bleed-through entry) — without an explicit scroll, a user on a short viewport can
    // end up with every grading/nav button correctly locked but no visible reason why, reading
    // as "the app just froze" rather than "type/confirm the answer to continue."
    latexWrap.scrollIntoView({ block: "nearest", behavior: "smooth" });
    // preventScroll: a plain .focus() right after scrollIntoView's smooth animation starts
    // triggers the browser's OWN focus-scroll too, which jumps instantly and cancels the
    // smooth one mid-flight — most visible on exactly the short mobile viewports this is for.
    document.getElementById("btn-fc-latex-continue").focus({ preventScroll: true });
    return;
  }
  var wrap = document.getElementById("fc-retype-wrap");
  var input = document.getElementById("fc-retype-input");
  var feedback = document.getElementById("fc-retype-feedback");
  input.value = "";
  input.disabled = false;
  feedback.textContent = "";
  feedback.classList.add("hidden");
  wrap.classList.remove("hidden");
  wrap.scrollIntoView({ block: "nearest", behavior: "smooth" }); // see comment above
  input.focus({ preventScroll: true }); // see comment above
}

// Shared by a successful retype and the LaTeX manual-confirm button: re-lock grading only
// (Prev/Next/Shuffle/Edit/Delete stay unlocked — this card was already graded once), restore
// Prev's correct first-card state (setFlashcardNavLocked(false) re-enables it unconditionally,
// but renderFlashcard() disables it specifically on the first card), and queue the advance
// that was deferred when the drill began. Re-locking grading matters because the advance timer
// below is already queued — without it, clicking a grade button again during the countdown
// would record a duplicate attempt and queue a second, overlapping advance timer.
function completeForcedRetype() {
  state.fcForcedRetype = false;
  setFlashcardNavLocked(false);
  var nextBtn = document.getElementById("btn-fc-next");
  nextBtn.title = nextBtn.getAttribute("aria-label") || "";
  document.getElementById("btn-fc-prev").disabled = state.studyIndex === 0;
  setMarkButtonsEnabled(false);
  advanceOrOfferNeeds(state.fcRetypeAdvanceDelay);
}

function submitForcedRetype() {
  if (!state.fcForcedRetype) return; // guard against double-submit / stray events
  var input = document.getElementById("fc-retype-input");
  var feedback = document.getElementById("fc-retype-feedback");
  var typed = normalizeAnswerText(input.value);
  var expected = normalizeAnswerText(state.studyBackText);
  var matchType = fuzzyMatchType(typed, expected);
  if (matchType) {
    haptic("success");
    playSound("correct");
    input.disabled = true; // belt-and-suspenders: disabled inputs don't get further keydowns
    feedback.textContent = t(matchType === "exact" ? "study.retypeCorrect" : "study.retypeCloseEnough");
    feedback.className = "fc-retype-feedback fc-retype-feedback-success";
    feedback.classList.remove("hidden");
    completeForcedRetype();
  } else {
    haptic("error");
    playSound("wrong");
    feedback.textContent = t("study.retypeMismatch");
    feedback.className = "fc-retype-feedback fc-retype-feedback-error";
    feedback.classList.remove("hidden");
    input.select();
  }
}

function confirmLatexRetype() {
  if (!state.fcForcedRetype) return; // guard against double-click / stray events
  haptic("success");
  document.getElementById("fc-latex-confirm-wrap").classList.add("hidden");
  completeForcedRetype();
}

/* ---- Memory strip: where each card answered this session will next come back ----
   One dot per card on a log scale from 1 day to 1 year, so a session reads as cards moving
   right. A card answered twice keeps one dot, at its latest place. Cram and not-due answers
   leave the schedule alone, so they move nothing. */
var MEM_STRIP_BINS = 20;
var MONTH_SECONDS = 30 * 86400;
var MEM_STRIP_YEAR_DAYS = 365;

function memStripPos(seconds) {
  var days = seconds / 86400;
  if (!(days > 1)) return 0;
  if (days >= MEM_STRIP_YEAR_DAYS) return 100;
  return Math.log(days) / Math.log(MEM_STRIP_YEAR_DAYS) * 100;
}

function memStripBin(seconds, bins) {
  return Math.min(bins - 1, Math.floor(memStripPos(seconds) / 100 * bins));
}

function memStripBins(entries, bins) {
  var cols = [];
  for (var i = 0; i < bins; i++) cols.push({ ok: 0, again: 0 });
  Object.keys(entries).forEach(function(id) {
    var e = entries[id];
    cols[memStripBin(e.now, bins)][e.again ? "again" : "ok"]++;
  });
  return cols;
}

// The previous interval is the one the card was on before this answer: its last place in
// this session if it already has one, else the server's schedule. A card never scheduled has none.
function memStripPrev(entry, card) {
  if (entry) return entry.now;
  if (card.srs_due_at && card.fsrs_last_review_at) return Math.max(0, card.srs_due_at - card.fsrs_last_review_at);
  return null;
}

// Records an answer; returns the strip as it was before it, for undo.
function memStripRecord(strip, card, seconds, again, attemptId) {
  var before = { entry: strip.entries[card.id], last: strip.last, lastNotDue: strip.lastNotDue };
  var prev = memStripPrev(before.entry, card);
  // Where the card stood when the session began, for the session end's "before" row.
  var start = before.entry ? before.entry.start : prev;
  // A card with a schedule but no last-review time was studied before, so it is not new;
  // its starting place is just unknown.
  var seen = before.entry ? before.entry.seen : !!card.srs_due_at;
  strip.entries[card.id] = { now: Math.max(0, seconds), prev: prev, start: start, seen: seen, again: again, attemptId: attemptId };
  strip.last = card.id;
  strip.lastNotDue = false;
  strip.landing = true;
  return before;
}

// A wrong quiz answer also marks the card whose definition was picked as forgotten, so it
// drops too. Its dot is added quietly: the ring and caption stay on the card that was asked.
function memStripPicked(strip, card, seconds) {
  var keep = { last: strip.last, lastNotDue: strip.lastNotDue, landing: strip.landing };
  memStripRecord(strip, card, seconds, true, null);
  strip.last = keep.last;
  strip.lastNotDue = keep.lastNotDue;
  strip.landing = keep.landing;
}

// A not-due answer moves no dot; it only changes what the caption says.
function memStripNotDue(strip) {
  var before = { last: strip.last, lastNotDue: strip.lastNotDue };
  strip.lastNotDue = true;
  return before;
}

function memStripRestore(strip, card, before) {
  if ("entry" in before) {
    if (before.entry === undefined) delete strip.entries[card.id]; else strip.entries[card.id] = before.entry;
  }
  strip.last = before.last;
  strip.lastNotDue = before.lastNotDue;
}

// The server's due date wins over the preview: it includes load balancing, and the preview
// was worked out when the card was shown. A server that finds the card not due after all
// takes the dot back; the caption follows only if no later answer has replaced it.
function memStripSettle(strip, card, attemptId, before, res) {
  var e = strip.entries[card.id];
  if (!e || e.attemptId !== attemptId || !res) return false;
  if (res.notDue) {
    if (strip.last === card.id) {
      memStripRestore(strip, card, before);
      strip.lastNotDue = true;
    } else if (before.entry === undefined) {
      delete strip.entries[card.id];
    } else {
      strip.entries[card.id] = before.entry;
    }
    return true;
  }
  if (res.srs_due_at == null) return false;
  e.now = Math.max(0, res.srs_due_at - Math.floor(Date.now() / 1000));
  return true;
}

// Puts an answer on the strip: nowhere if the client already knows the card is not due,
// at the preview's place otherwise. Returns the undo record and the reply handler, or null
// when there is no strip or no preview to place the card by.
function memStripAnswer(prefix, card, notDue, preview, again, attemptId) {
  var strip = state.memStrip;
  if (!strip || !IS_SERVER) return null;
  if (notDue) {
    var nd = memStripNotDue(strip);
    renderMemStrip(prefix);
    return { before: nd, settle: function() {} };
  }
  if (preview == null) return null;
  var before = memStripRecord(strip, card, preview, again, attemptId);
  renderMemStrip(prefix);
  return {
    before: before,
    settle: function(res) {
      if (state.memStrip === strip && memStripSettle(strip, card, attemptId, before, res)) renderMemStrip(prefix);
    }
  };
}

function memStripPastMonth(entries) {
  return Object.keys(entries).filter(function(id) { return entries[id].now >= MONTH_SECONDS; }).length;
}

function memStripCaption(strip) {
  if (strip.lastNotDue) return t("memstrip.notDue");
  var e = strip.last != null ? strip.entries[strip.last] : null;
  if (!e) return t("memstrip.empty");
  if (e.prev == null) return t("memstrip.first", { now: formatFsrsDuration(e.now) });
  return t("memstrip.moved", { now: formatFsrsDuration(e.now), prev: formatFsrsDuration(e.prev) });
}

function memStripLayoutAxis(wrap) {
  if (wrap.getAttribute("data-lang") === state.language) return;
  wrap.setAttribute("data-lang", state.language || "");
  wrap.querySelectorAll("[data-memstrip-sec]").forEach(function(tick) {
    var sec = Number(tick.getAttribute("data-memstrip-sec"));
    tick.textContent = formatFsrsDuration(sec);
    tick.style.left = memStripPos(sec) + "%";
  });
  wrap.querySelectorAll(".memstrip-month").forEach(function(line) { line.style.left = memStripPos(MONTH_SECONDS) + "%"; });
}

// Draws one row of dots; `latest` (a bin and whether it was a miss) rings the newest one.
// Skips the redraw when nothing changed: the server's reply usually lands the dot where the
// preview put it, and redrawing the same dots would cut the landing animation short.
function memStripDrawCols(colsEl, cols, latest, landing) {
  var sig = JSON.stringify([cols, latest]);
  if (colsEl.getAttribute("data-sig") === sig) return;
  colsEl.setAttribute("data-sig", sig);
  var most = cols.reduce(function(m, c) { return Math.max(m, c.ok + c.again); }, 0);
  // Smaller dots as a column fills, so a long session still fits the strip's height.
  colsEl.style.setProperty("--memdot", (most <= 10 ? 6 : most <= 24 ? 4 : 3) + "px");
  colsEl.style.gridTemplateColumns = "repeat(" + cols.length + ", minmax(0, 1fr))";
  colsEl.textContent = "";
  cols.forEach(function(c, i) {
    var col = document.createElement("div");
    col.className = "memstrip-col";
    var n = c.again + c.ok;
    for (var k = 0; k < n; k++) {
      var dot = document.createElement("span");
      dot.className = "memstrip-dot" + (k < c.again ? " is-again" : "");
      if (latest && i === latest.bin && k === (latest.again ? c.again - 1 : n - 1)) {
        dot.className += " is-latest" + (landing ? " is-landing" : "");
      }
      col.appendChild(dot);
    }
    colsEl.appendChild(col);
  });
}

function renderMemStrip(prefix) {
  var wrap = document.getElementById(prefix + "-memstrip");
  if (!wrap) return;
  var strip = state.memStrip;
  // Without a server there is no schedule preview to place a card by.
  // Empty, it was a box saying cards will land here, above the card on every first card.
  // It appears with the first answer, whose dot is then the thing to look at.
  var empty = !!strip && !Object.keys(strip.entries).length && !strip.lastNotDue;
  var show = !!strip && !empty && IS_SERVER && !(prefix === "fc" && state.cram);
  wrap.classList.toggle("hidden", !show);
  if (!show) return;
  memStripLayoutAxis(wrap);
  var last = strip.last != null ? strip.entries[strip.last] : null;
  var lastBin = last ? memStripBin(last.now, MEM_STRIP_BINS) : -1;
  memStripDrawCols(document.getElementById(prefix + "-memstrip-cols"), memStripBins(strip.entries, MEM_STRIP_BINS),
    last ? { bin: lastBin, again: !!last.again } : null, strip.landing);
  strip.landing = false;
  var ghost = document.getElementById(prefix + "-memstrip-ghost");
  var trail = document.getElementById(prefix + "-memstrip-trail");
  var moved = !!last && last.prev != null && !strip.lastNotDue;
  ghost.classList.toggle("hidden", !moved);
  trail.classList.toggle("hidden", !moved);
  if (moved) {
    var from = (memStripBin(last.prev, MEM_STRIP_BINS) + 0.5) / MEM_STRIP_BINS * 100;
    var to = (lastBin + 0.5) / MEM_STRIP_BINS * 100;
    ghost.style.left = from + "%";
    trail.style.left = Math.min(from, to) + "%";
    trail.style.width = Math.abs(to - from) + "%";
    trail.classList.toggle("is-again", !!last.again);
    ghost.classList.toggle("is-again", !!last.again);
  }
  document.getElementById(prefix + "-memstrip-caption").textContent = memStripCaption(strip);
  var past = memStripPastMonth(strip.entries);
  document.getElementById(prefix + "-memstrip-count").textContent = past ? t("memstrip.pastMonth", { n: past }) : "";
}

/* ---- Session end: the same strip, before the session and now ---- */

function memStripSummary(entries) {
  var sum = { total: 0, pastNow: 0, pastBefore: 0, further: 0, fresh: 0 };
  Object.keys(entries).forEach(function(id) {
    var e = entries[id];
    sum.total++;
    if (e.start != null && e.start >= MONTH_SECONDS) sum.pastBefore++;
    if (!e.seen && e.start == null) sum.fresh++;
    // A new card has nowhere it was pushed from.
    if (!e.again && e.start != null && e.now > e.start) sum.further++;
  });
  sum.pastNow = memStripPastMonth(entries);
  return sum;
}

// The headline says the most that is true: cards now past a month if there are more than
// before, else cards pushed further out, else that these cards need more goes.
function memStripEndText(sum) {
  if (sum.pastNow > sum.pastBefore) {
    return { title: t("memend.pastMonth", { n: sum.pastNow }), sub: t("memend.before", { n: sum.pastBefore }) };
  }
  if (sum.further > 0) return { title: t("memend.further", { n: sum.further }), sub: "" };
  return { title: t("memend.none"), sub: "" };
}

function memStripStartEntries(entries) {
  var out = {};
  Object.keys(entries).forEach(function(id) {
    if (entries[id].start != null) out[id] = { now: entries[id].start, again: false };
  });
  return out;
}

function renderMemEnd(id) {
  var box = document.getElementById(id);
  if (!box) return;
  var strip = state.memStrip;
  var show = !!strip && IS_SERVER && Object.keys(strip.entries).length > 0;
  box.classList.toggle("hidden", !show);
  if (!show) return;
  var sum = memStripSummary(strip.entries);
  var text = memStripEndText(sum);
  box.querySelector(".memend-title").textContent = text.title;
  var sub = box.querySelector(".memend-sub");
  sub.textContent = text.sub;
  sub.classList.toggle("hidden", !text.sub);
  memStripLayoutAxis(box);
  memStripDrawCols(box.querySelector(".memend-before"), memStripBins(memStripStartEntries(strip.entries), MEM_STRIP_BINS), null, false);
  memStripDrawCols(box.querySelector(".memend-now"), memStripBins(strip.entries, MEM_STRIP_BINS), null, false);
  var note = box.querySelector(".memend-note");
  note.textContent = sum.fresh ? t("memend.fresh", { n: sum.fresh }) : "";
  note.classList.toggle("hidden", !sum.fresh);
}

function markCard(known, grade, forceRetype) {
  var card = state.studyCards[state.studyIndex];
  if (!card || state.studyCardGraded) return;
  if (known && state.fcHintSteps > 0) grade = "hard";
  state.studyCardGraded = true;
  setMarkButtonsEnabled(false);
  haptic("select");
  var undo = { card: card, prevKnown: state.studyKnownMap[card.id], prevLog: state.studySessionLog[card.id],
               prevDue: card.srs_due_at, prevLastReview: card.fsrs_last_review_at, attemptId: store.newClientId ? store.newClientId() : genId("att"),
               index: state.studyIndex };
  if (state.cram) undo.cram = cramAnswered(state.cram, state.studyCards, state.studyIndex, card, known);
  state.studyKnownMap[card.id] = known;
  store.setCardKnown(card.id, known).catch(function() {});
  state.studySessionLog[card.id] = !known ? "learning" : grade === "hard" ? "hard" : grade === "easy" ? "confident" : "known";
  saveResumeSession();
  if (card.upstream_change === "updated") {
    card.upstream_change = null;
    setUpstreamCount((state.upstreamCount || 0) - 1);
  }
  state.fcNeedsOffer = !known ? needsLookup(card, undo.attemptId) : null;
  var attemptFields = { cardId: card.id, correct: known, source: "flashcard", clientId: undo.attemptId };
  if (grade) attemptFields.grade = grade;
  if (state.studyCardShownAt) attemptFields.durationMs = Date.now() - state.studyCardShownAt;
  if (state.typeToCompare && document.getElementById("fc-type-input").value.trim()) attemptFields.typed = true;
  undo.sessionMs = addSessionTime(attemptFields.durationMs);
  undo.tally = { before: noteSessionCard(card, !known, attemptFields.durationMs) };
  var mem = state.cram ? null : memStripAnswer("fc", card,
    card.srs_due_at && card.srs_due_at > Math.floor(Date.now() / 1000),
    !known ? card.fsrs_preview_again : grade === "hard" ? card.fsrs_preview_hard :
      grade === "easy" ? card.fsrs_preview_easy : card.fsrs_preview_good,
    !known, undo.attemptId);
  if (mem) undo.memStrip = mem.before;
  store.recordAttempt(attemptFields).then(function(res) {
    if (res && res.srs_due_at != null && state.fcUndoneAttempt !== undo.attemptId) {
      card.srs_due_at = res.srs_due_at;
      // Keeps the card's last interval honest when it comes back in a later session (Retry
      // missed reuses these objects), so the session end's "before" row is not inflated.
      if (!res.notDue) card.fsrs_last_review_at = Math.floor(Date.now() / 1000);
      if (mem) mem.settle(res);
    }
    if (res && res.became_leech && state.fcUndoneAttempt !== undo.attemptId) offerLeech(card, res);
  }).catch(function(err) {
    showToast(t("toast.saveFailed", { message: err.message }), "error");
  });
  offerGradeUndo(undo, state.studySessionLog[card.id]);

  // Known client-side already (same check renderFlashcard() uses to blank the interval
  // preview) — shown synchronously rather than waiting on the network response, since the
  // normal 400ms auto-advance would otherwise hide it before most people could read it.
  // Cram repeats cards on purpose, so nearly every repeat is not due; saying so each time is noise.
  var stillNotDue = !state.cram && card.srs_due_at && card.srs_due_at > Math.floor(Date.now() / 1000);
  if (stillNotDue) {
    var hintEl = document.getElementById("fc-notdue-hint");
    hintEl.textContent = t("study.notDueHint");
    hintEl.classList.remove("hidden");
  }

  // Auto-advance — extended when the not-due hint is showing so it's actually readable.
  // Grading the last card auto-finishes the session (shows the summary) instead of
  // sitting there waiting for a manual Finish click — the button stays as a fallback for
  // a last card the user navigated to without grading (skipped).
  var advanceDelay = stillNotDue ? 1200 : 400;
  // In Flashcard & Write mode, Learning/Hard triggers a forced retype of the answer before
  // advancing — the two grades signaling the card didn't stick, so it's worth reinforcing.
  if (forceRetype && state.typeToCompare && card.format !== "gapfill") {
    beginForcedRetype(advanceDelay);
  } else {
    advanceOrOfferNeeds(advanceDelay);
  }
}

// Undo for the last flashcard grade (Anki's Undo, Duolingo has none). Long enough to notice a
// misclick after the next card is already up; the server allows ten minutes, so the bar is
// what limits it, and a slow undo still lands.
var GRADE_UNDO_MS = 6000;
var GRADE_LABEL_KEYS = { learning: "study.learning", hard: "study.hard", known: "study.knowIt", confident: "study.confident" };

function offerGradeUndo(undo, log) {
  state.fcUndo = undo;
  showUndoBar(t("undo.graded", { grade: t(GRADE_LABEL_KEYS[log]) }));
  state.undoHandler = undoLastGrade;
  clearTimeout(state.fcUndoTimer);
  state.fcUndoTimer = setTimeout(dismissGradeUndo, GRADE_UNDO_MS);
}

function dismissGradeUndo() {
  clearTimeout(state.fcUndoTimer);
  state.fcUndo = null;
  if (state.undoHandler === undoLastGrade) hideUndoBar();
}

// Puts the session back as it was before the grade; returns the card's index to show again,
// or -1 when it has left the session (deleted meanwhile).
function restoreGradedCard(undo) {
  var id = undo.card.id;
  if (undo.prevKnown === undefined) delete state.studyKnownMap[id]; else state.studyKnownMap[id] = undo.prevKnown;
  if (undo.prevLog === undefined) delete state.studySessionLog[id]; else state.studySessionLog[id] = undo.prevLog;
  saveResumeSession();
  if (undo.tally && state.sessionCards) {
    if (undo.tally.before) state.sessionCards[id] = undo.tally.before; else delete state.sessionCards[id];
  }
  if (undo.sessionMs) {
    state.sessionMs = Math.max(0, (state.sessionMs || 0) - undo.sessionMs);
    var at = (state.sessionDurations || []).lastIndexOf(undo.sessionMs);
    if (at >= 0) state.sessionDurations.splice(at, 1);
  }
  undo.card.srs_due_at = undo.prevDue;
  undo.card.fsrs_last_review_at = undo.prevLastReview;
  if (undo.cram && state.cram) {
    cramUndo(state.cram, state.studyCards, undo.card, undo.cram);
    if (state.studyCards[undo.index] === undo.card) return undo.index;
  }
  return state.studyCards.indexOf(undo.card);
}

function undoLastGrade() {
  var undo = state.fcUndo;
  if (!undo) return;
  dismissGradeUndo();
  clearTimeout(state.fcAdvanceTimer);
  // Wait for the server before changing the screen: a refused undo (the answer is no longer
  // the card's latest) must leave everything as it is.
  store.undoAttempt(undo.attemptId).then(function() {
    state.fcUndoneAttempt = undo.attemptId;
    store.setCardKnown(undo.card.id, undo.prevKnown === undefined ? null : undo.prevKnown).catch(function() {});
    var index = restoreGradedCard(undo);
    if (undo.memStrip && state.memStrip) {
      memStripRestore(state.memStrip, undo.card, undo.memStrip);
      renderMemStrip("fc");
    }
    if (index < 0) return;
    state.studyIndex = index;
    showScreen("flashcard");
    renderFlashcard();
  }).catch(function() {
    showToast(t("undo.failed"), "error");
  });
}

document.getElementById("btn-grade-undo").addEventListener("click", function() {
  if (state.undoHandler) state.undoHandler();
});
watchGradeRow();

document.getElementById("btn-fc-learning").addEventListener("click", function() { markCard(false, null, true); });
document.getElementById("btn-fc-hard").addEventListener("click", function()     { markCard(true, "hard", true); });
document.getElementById("btn-fc-known").addEventListener("click", function()    { markCard(true);  });
document.getElementById("btn-fc-easy").addEventListener("click", function()     { markCard(true, "easy"); });

document.getElementById("btn-fc-back").addEventListener("click", function() {
  returnFromStudy();
});


/* ============================
   QUIZ
   ============================ */

function startQuiz() {
  state.quizGaps = {};
  state.quizReverse = {};
  applyQuizDirection();
  state.quizIndex  = 0;
  state.quizScore  = 0;
  state.quizResults = [];
  state.quizCompleteBuzzed = false;
  state.quizStreak = 0;
  state.quizBestStreak = 0;
  quizMusic.song = null;   // each quiz starts from the plain song
  beginStudySession();
  renderQuizCard();
  showScreen("quiz");
}

// "✓ 3", not "3 / 4": beside the "4 / 10" progress, two x / y numbers read as one.
function setQuizScoreDisplay() {
  var el = document.getElementById("quiz-score-display");
  el.textContent = "✓ " + state.quizScore;
  el.title = t("quiz.scoreTitle", { n: state.quizScore, total: state.quizResults.length });
}

// Where wrong answers come from: the session, the quiz pool and the open lesson, kept to the
// asked card's own book (class). Another book's definition is ruled out by its subject alone.
function quizBookPool(card) {
  var bookOf = {};
  ((state.studyScope && state.studyScope.lessons) || []).forEach(function(l) { bookOf[l.id] = l.class_id; });
  var book = bookOf[card.lesson_id];
  // A partner from a lesson outside the session is still in it: its definition is offered
  // (quizMixRival), so picking it must find it (quizPickedCardId).
  var partner = {};
  (card.mixed_with || []).forEach(function(m) { partner[m.id] = true; });
  return state.quizCards.concat(state.quizPool || [], state.currentLessonCards || [])
    .filter(function(c) { return c.lesson_id === card.lesson_id || (book && bookOf[c.lesson_id] === book) || partner[c.id]; });
}

// Distractors come from the card's book (quizBookPool); with too few, the question
// shows fewer choices rather than "—" padding, which gave the answer away. The likeliest to be
// mistaken go first: a definition from the same lesson, and one about as long as the answer,
// since an option far shorter or longer than the rest can be ruled out without knowing the
// term. A random part keeps the same three from coming back every time.
function quizDistractors(card, field) {
  var value = typeof field === "function" ? field : function(c) { return c.data && c.data[field]; };
  var seen = {};
  seen[value(card)] = true;
  var pool = [];
  quizBookPool(card).forEach(function(c) {
    if (c.id === card.id || c.format !== card.format) return;
    var v = value(c);
    if (!v || seen[v]) return;
    seen[v] = true;
    pool.push({ value: v, score: quizDistractorScore(card, value(card), c, v) + QUIZ_DISTRACTOR_JITTER * Math.random() });
  });
  return pool.sort(function(a, b) { return b.score - a.score; }).slice(0, 3)
    .map(function(p) { return p.value; });
}

var QUIZ_DISTRACTOR_JITTER = 0.35;
function quizDistractorScore(card, answer, other, value) {
  var a = String(answer || "").length, b = String(value).length;
  var sameLength = a && b ? Math.min(a, b) / Math.max(a, b) : 0;
  var sameLesson = card.lesson_id && other.lesson_id === card.lesson_id ? 1 : 0;
  return 0.3 * sameLesson + 0.7 * sameLength;
}

// The card a wrong term-def or image-def answer came from: the first in the same pool, in the
// same order, that quizDistractors drew that definition from. The server counts the answer as
// Again on it too (POST /attempts, pickedCardId).
function quizPickedCardId(card, value, field) {
  field = field || "def";
  if (card.format !== "term-def" && card.format !== "image-def") return null;
  var pool = quizBookPool(card);
  for (var i = 0; i < pool.length; i++) {
    var c = pool[i];
    if (c.id !== card.id && c.format === card.format && c.data && c.data[field] === value) return c.id;
  }
  return null;
}

// A scenario's options are concept names, and the concept cards are rarely in the session
// (Study now keeps a scenario and its concept on different days), so the server finds the two
// for Tell them apart. Shown only if the learner is still on that answer.
function quizScenarioPair(card, picked, resultEntry) {
  if (card.format !== "mcq" || !IS_SERVER || typeof store.scenarioPair !== "function") return;
  store.scenarioPair(card.id, picked).then(function(pair) {
    if (!pair || !pair.own || !pair.other) return;
    resultEntry.picked = { term: picked, def: pair.other.data.def, marked: false,
      compare: { own: pair.own.data, other: pair.other.data, n: 1, cards: [pair.own, pair.other] } };
    if (state.quizCards[state.quizIndex] === card && state.quizResults.indexOf(resultEntry) !== -1)
      showQuizPickedNote(resultEntry.picked);
  }).catch(function() {});
}

function quizPoolCard(id) {
  return state.quizCards.concat(state.quizPool || [], state.currentLessonCards || [])
    .find(function(c) { return c.id === id; }) || null;
}

// Under the options of a wrong answer: whose definition was chosen, and, once the server
// says so, that the card was marked forgotten. The second sentence waits for the server
// because it skips cramming and never-studied cards, and offline it has not decided yet.
// Image cards have no term to name, so they get no note.
function showQuizPickedNote(picked) {
  var old = document.getElementById("quiz-picked-note");
  if (old) old.remove();
  if (!picked || !picked.term) return;
  var el = document.createElement("div");
  el.id = "quiz-picked-note";
  el.className = "quiz-picked-note";
  // Backwards the option was a term; what it means is in the compare panel below.
  var parts = t(picked.def ? "quiz.pickedTerm" : "quiz.pickedOf").split("{term}");
  var term = document.createElement("b");
  term.textContent = picked.term;
  el.append(parts[0], term, parts[1] || "");
  if (picked.marked) el.append(" " + t("quiz.pickedMarked"));
  if (picked.compare) el.appendChild(quizComparePanel(picked.compare, true));
  document.getElementById("quiz-options").after(el);
}

// The two cards side by side. When they share much of their wording, the shared words are
// dimmed so the ones that tell them apart stand out; two unlike definitions are shown plain,
// since marking nearly every word marked nothing. A plain word comparison, no model. LaTeX is
// shown as is: split into words, it breaks.
var QUIZ_COMPARE_OVERLAP = 0.4;
// After a wrong quiz answer (asked), each side is labelled: the asked card is the answer and the
// other is what was picked. The leech panel shows the same pair unlabelled: nothing was picked.
function quizComparePanel(cmp, asked) {
  var wrap = document.createElement("div");
  wrap.className = "quiz-compare";
  var head = document.createElement("div");
  head.className = "quiz-compare-head";
  head.textContent = cmp.n >= 2 ? t("quiz.mixTitleN", { n: cmp.n }) : t("quiz.mixTitle");
  var cols = document.createElement("div");
  cols.className = "quiz-compare-cols";
  var words = function(s) {
    var set = {};
    String(s || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).forEach(function(w) { if (w) set[w] = true; });
    return set;
  };
  // Measured on words of 4+ letters: "the" and "of" are shared by nearly any two sentences.
  var long = function(set) { return Object.keys(set).filter(function(w) { return w.length >= 4; }); };
  var ownLong = long(words(cmp.own.def)), otherWords0 = words(cmp.other.def), otherLong = long(otherWords0);
  var shared = ownLong.filter(function(w) { return otherWords0[w]; }).length;
  var dim = Math.min(ownLong.length, otherLong.length) > 0 &&
    shared / Math.min(ownLong.length, otherLong.length) >= QUIZ_COMPARE_OVERLAP;
  [[cmp.own, cmp.other], [cmp.other, cmp.own]].forEach(function(pair, i) {
    var col = document.createElement("div");
    col.className = "quiz-compare-col" + (asked ? (i ? " is-picked" : " is-answer") : "");
    if (asked) {
      var role = document.createElement("div");
      role.className = "quiz-compare-role";
      role.textContent = t(i ? "quiz.mixPicked" : "quiz.mixAnswer");
      col.appendChild(role);
    }
    var term = document.createElement("div");
    term.className = "quiz-compare-term";
    term.textContent = pair[0].term;
    if (cmp.cards && cmp.cards[i]) col.appendChild(quizCompareMenu(cmp.cards[i], col));
    var def = document.createElement("div");
    def.className = "quiz-compare-def";
    if (containsLatex(pair[0].def)) {
      renderLatex(pair[0].def, def);
    } else if (!dim) {
      def.textContent = pair[0].def || "";
    } else {
      var otherWords = words(pair[1].def);
      String(pair[0].def || "").split(/([\p{L}\p{N}]+)/u).forEach(function(part) {
        if (otherWords[part.toLowerCase()]) {
          var same = document.createElement("span");
          same.className = "quiz-compare-same";
          same.textContent = part;
          def.appendChild(same);
        } else if (part) def.append(part);
      });
    }
    col.append(term, def);
    cols.appendChild(col);
  });
  wrap.append(head, cols);
  return wrap;
}

// Edit, Report and Delete for either card in the panel, so a near-duplicate can be removed
// from here; the card menu above reaches only the asked card. Items are copies of that menu's.
function quizCompareMenu(card, col) {
  var wrap = document.createElement("span");
  wrap.className = "dropdown-wrap quiz-compare-menu";
  var btn = document.getElementById("btn-quiz-card-menu").cloneNode(true);
  btn.removeAttribute("id");
  btn.removeAttribute("aria-controls");
  var label = t("quiz.cardMenu") + ": " + (card.data.term || "");
  btn.title = label;
  btn.setAttribute("aria-label", label);
  var menu = document.createElement("div");
  menu.className = "dropdown-menu hidden";
  var item = function(id, onClick) {
    var el = document.getElementById(id).cloneNode(true);
    el.removeAttribute("id");
    el.addEventListener("click", onClick);
    menu.appendChild(el);
    return el;
  };
  item("btn-quiz-edit-card", function() { openEditCard(card.id, card, true); });
  syncFlagButton(item("btn-quiz-flag-card", function() { openFlagPrompt(card); }), card);
  menu.appendChild(document.createElement("div")).className = "dropdown-divider";
  item("btn-quiz-delete-card", function() {
    confirmDelete(t("confirm.deleteCard"), function() {
      store.deleteCard(card.id, card.lesson_id).then(function() {
        var asked = state.quizCards[state.quizIndex] === card;
        quizForgetCard(card);
        if (asked) return renderQuizCard();
        col.classList.add("is-deleted");
        wrap.remove();
      });
    });
  });
  btn.addEventListener("click", function(e) {
    e.stopPropagation();
    var open = !menu.classList.contains("hidden");
    closeAllDropdowns();
    if (open) return;
    menu.classList.remove("hidden");
    btn.setAttribute("aria-expanded", "true");
  });
  wrap.append(btn, menu);
  return wrap;
}

// A passage is asked one gap at a time: the rest stay filled in as context. The gap is drawn
// once per session and kept, so Prev/Next replays the same question.
function quizGapIndex(card) {
  var gaps = state.quizGaps || (state.quizGaps = {});
  if (gaps[card.id] == null) gaps[card.id] = Math.floor(Math.random() * Math.max(1, clozeSegments(card.data.text, true).filter(function(p) { return p.gap; }).length));
  return gaps[card.id];
}

// The quiz question as a cloze sentence: a passage's chosen gap becomes c1 and the others c2,
// which renderCloze shows as plain text.
function quizClozeText(card) {
  if (card.format !== "gapfill") return card.data.text;
  var k = 0, chosen = quizGapIndex(card);
  return card.data.text.replace(CLOZE_RE, function(_m, _n, answer) {
    return "{{c" + (k++ === chosen ? 1 : 2) + "::" + answer + "}}";
  });
}

// In a Mixed up quiz, the session's card that this one was most often confused with.
function quizMixPartner(card) {
  if (!state.quizMixedUp || card.format !== "term-def") return null;
  var best = null;
  (card.mixed_with || []).forEach(function(m) {
    var other = state.quizCards.find(function(c) { return c.id === m.id; });
    if (other && other.data[quizIsReversed(card) ? "term" : "def"] !== card.data[quizIsReversed(card) ? "term" : "def"] && (!best || m.n > best.n)) best = { card: other, n: m.n };
  });
  return best;
}

// Outside the Mixed up drill: the loaded card this one was most often mixed up with. With it
// always among the options, the two right answers that end a pair (lib/mixups.js) show the
// learner can tell the two apart, not only that random options were easy. Agreed 2026-12-04:
// four options, not the drill's two, which a guess gets right half the time.
function quizMixRival(card) {
  if (card.format !== "term-def" || !(card.mixed_with || []).length) return null;
  var side = quizIsReversed(card) ? "term" : "def";
  var loaded = state.quizCards.concat(state.quizPool || [], state.currentLessonCards || []);
  var best = null;
  card.mixed_with.forEach(function(m) {
    var other = loaded.find(function(c) { return c.id === m.id && c.format === card.format; });
    if (other && other.data && other.data[side] && other.data[side] !== card.data[side] && (!best || m.n > best.n)) best = { card: other, n: m.n };
  });
  return best;
}

// Once answered, the option that is the card this one was mixed up with gets a tag naming it
// (agreed 2026-12-04, option A): never while asking, where it would point at the trap.
function markQuizRival(card, optsEl) {
  var rival = quizMixPartner(card) ? null : quizMixRival(card);
  if (!rival) return;
  var reversed = quizIsReversed(card);
  var idx = (state.quizOptions || []).indexOf(rival.card.data[reversed ? "term" : "def"]);
  var opt = idx >= 0 && optsEl.querySelectorAll(".quiz-opt")[idx];
  var text = opt && opt.querySelector(".opt-text");
  if (!text) return;
  var tag = document.createElement("span");
  tag.className = "quiz-rival-tag";
  // Backwards the option already is the term.
  tag.textContent = reversed ? t("quiz.rivalTagShort") : t("quiz.rivalTag", { term: rival.card.data.term });
  opt.classList.add("rival");
  text.prepend(tag);
}

function buildQuizOptions(card) {
  if (card.format === "true-false") {
    return [t("common.true"), t("common.false")];
  }
  if (card.format === "mcq") {
    return shuffle([card.data.correct].concat(card.data.distractors));
  }
  // Cloze: what fills the other sentences' gaps.
  if (card.format === "cloze") {
    var clozeOf = function(c) { return c.data && clozeAnswer(c.data.text); };
    return shuffle([clozeOf(card)].concat(quizDistractors(card, clozeOf)));
  }
  // Passage: its own wrong words first, topped up with what fills its other gaps, never with
  // another passage's words, which would be wrong for a reason the learner cannot see.
  if (card.format === "gapfill") {
    var answer = clozeAnswer(quizClozeText(card));
    var seen = {}, wrong = [];
    seen[answer.toLowerCase()] = true;
    shuffle((card.data.distractors || []).slice()).concat(shuffle(clozeSegments(card.data.text, true)
      .filter(function(p) { return p.gap; }).map(function(p) { return p.answer.trim(); })))
      .forEach(function(w) { if (wrong.length < 3 && !seen[w.toLowerCase()]) { seen[w.toLowerCase()] = true; wrong.push(w); } });
    return shuffle([answer].concat(wrong));
  }
  // Mixed up: only the card it was confused with, so the question is telling the two apart.
  var mix = quizMixPartner(card);
  var side = quizIsReversed(card) ? "term" : "def";
  if (mix) return shuffle([card.data[side], mix.card.data[side]]);
  // Any other quiz: still four options, one of them always the card it was mixed up with.
  var rival = quizMixRival(card);
  if (rival) {
    var theirs = rival.card.data[side];
    return shuffle([card.data[side], theirs].concat(quizDistractors(card, side)
      .filter(function(v) { return v !== theirs; }).slice(0, 2)));
  }
  // Reversed: the other cards' terms are the wrong answers.
  if (quizIsReversed(card)) return shuffle([card.data.term].concat(quizDistractors(card, "term")));
  // term-def and image-def: the other cards' definitions are the wrong answers.
  return shuffle([card.data.def].concat(quizDistractors(card, "def")));
}

// Tiles left-align their text once any answer is a sentence: centred paragraphs in narrow
// columns were hard to read, and on a phone such answers fall back to the list.
var QUIZ_LONG_OPTION = 80;

function quizLayout() {
  try { return localStorage.getItem("fc-quiz-layout") === "grid" ? "grid" : "list"; } catch (_) { return "list"; }
}

// The button shows the layout it switches TO, like the other header toggles. No aria-pressed:
// with a label that already flips, VoiceOver read "Show answers as a list, pressed".
// Term-def cards can be asked backwards: the definition shown, the term chosen. Recalling a
// term from its meaning is a different, harder retrieval than recognising its meaning, and
// practising both makes the card stick. "mixed" (the default) asks about half of them each
// way. The choice is per device, like the layout; each card's direction is drawn once per
// session so Prev/Next replays the same question.
var QUIZ_DIRECTIONS = ["forward", "reverse", "mixed"];
function quizDirection() {
  try { var d = localStorage.getItem("fc-quiz-direction"); return QUIZ_DIRECTIONS.indexOf(d) >= 0 ? d : "mixed"; }
  catch (_) { return "mixed"; }
}
function quizIsReversed(card) {
  return drawReversed(card, state.quizReverse || (state.quizReverse = {}), quizDirection());
}
function drawReversed(card, memo, direction) {
  if (!card || card.format !== "term-def" || !card.data || !card.data.term || !card.data.def) return false;
  if (memo[card.id] == null) memo[card.id] = direction === "reverse" || (direction === "mixed" && Math.random() < 0.5);
  return memo[card.id];
}
function applyQuizDirection() { applyDirectionMenu("#quiz-settings-menu", quizDirection()); }
function applyDirectionMenu(menu, direction) {
  document.querySelectorAll(menu + " .quiz-dir-item").forEach(function(btn) {
    btn.setAttribute("aria-checked", btn.dataset.dir === direction ? "true" : "false");
  });
}

// Flashcards have their own direction, Term → definition by default: the user wanted the
// quiz mixed but cards kept as they were unless asked (2026-11-27). A backwards card shows
// the blanked definition and asks the learner to recall the term.
function fcDirection() {
  try { var d = localStorage.getItem("fc-card-direction"); return QUIZ_DIRECTIONS.indexOf(d) >= 0 ? d : "forward"; }
  catch (_) { return "forward"; }
}
function fcIsReversed(card) {
  return drawReversed(card, state.fcReverse || (state.fcReverse = {}), fcDirection());
}
function applyFcDirection() { applyDirectionMenu("#fc-card-menu", fcDirection()); }

// A definition often names its own term ("Patience defines the number of…"), which would
// give a reversed question away to anyone matching words. The term's words, as the passage
// panel marks them (sourceTermPattern), are blanked outside LaTeX.
var QUIZ_MASK = "____";
function quizMaskTerm(card) {
  var re = sourceTermPattern(card);
  var def = card.data.def;
  if (!re) return def;
  return splitLatex(def).map(function(p) { return p.type === "text" ? p.content.replace(re, QUIZ_MASK) : p.raw; }).join("");
}

// Once answered, the blanks are filled back in: the book's sentence whole, the term's words
// marked so the learner sees what the blanks were.
function renderQuizReverseDef(card, el, filled) {
  if (!filled) { renderLatex(quizMaskTerm(card), el); return; }
  renderLatex(card.data.def, el);
  var re = sourceTermPattern(card);
  if (!re) return;
  Array.prototype.slice.call(el.childNodes).forEach(function(node) {
    if (node.nodeType !== 3) return;
    var tmp = document.createElement("span");
    markSourceWords(tmp, node.nodeValue, re, null);
    node.replaceWith.apply(node, Array.prototype.slice.call(tmp.childNodes));
  });
}

var STUDY_WIDTHS = ["narrow", "medium", "wide"];
function studyWidth() {
  try { var w = localStorage.getItem("fc-study-width"); return STUDY_WIDTHS.indexOf(w) >= 0 ? w : "medium"; }
  catch (_) { return "medium"; }
}
function applyStudyWidth() {
  var w = studyWidth();
  document.documentElement.setAttribute("data-study-width", w);
  document.querySelectorAll(".study-width-item").forEach(function(btn) {
    btn.setAttribute("aria-checked", btn.dataset.width === w ? "true" : "false");
  });
}

function applyQuizLayout() {
  var grid = quizLayout() === "grid";
  document.getElementById("quiz-options").classList.toggle("grid-mode", grid);
  var btn = document.getElementById("btn-quiz-layout");
  var label = t(grid ? "quiz.layoutList" : "quiz.layoutGrid");
  btn.innerHTML = (grid ? ICON_LAYOUT_LIST : ICON_LAYOUT_GRID) + '<span class="menu-text"></span>';
  setMenuLabel(btn, label);
}

// The quiz's session toggles and card actions sit in menus, where the label is the visible text.
function setMenuLabel(btn, label) {
  btn.title = label;
  btn.setAttribute("aria-label", label);
  var text = btn.querySelector(".menu-text");
  if (text) text.textContent = label;
}

// Hands-free quiz: the browser's own speech recognition (no model call) hears "2", "bê" or
// "tiếp". Per device, like the answer layout. Chrome sends the audio to Google; Safari
// recognises on the device.
var QUIZ_VOICE_IDLE_MS = 120000;
// A right answer moves on after QUIZ_ADVANCE_MS and Chrome delivers a result up to ~1.5s after
// speech, so words said for one card could otherwise answer the next.
var QUIZ_VOICE_SETTLE_MS = 600;
// An interim guess that stays the same this long is acted on; waiting for the final result
// meant waiting for the recogniser to hear 1-2 s of silence after a one-word answer.
var QUIZ_VOICE_STABLE_MS = 250;
var quizVoice = { rec: null, active: false, paused: null, fromGesture: false, startedAt: 0,
  gotStart: false, quickEnds: 0, ttsUntil: 0, idleTimer: null, restartTimer: null, watchdog: null,
  session: 0, done: {}, pending: null, on: false };
// Earlier builds remembered the mic per device; that setting no longer exists.
try { localStorage.removeItem("fc-quiz-voice"); } catch (_) {}

// One spoken answer or command, or null. Never guesses: the words left after the filler must
// be exactly one known answer. Tone marks are kept: "dừng" and "đúng" differ only in them.
function voiceCommand(transcript, optCount, isTrueFalse) {
  var s = String(transcript || "").normalize("NFC").toLowerCase()
    .replace(/[.,!?;:"'“”‘’()]/g, " ").replace(/\s+/g, " ").trim();
  if (!s) return null;
  var filler = { answer: 1, option: 1, number: 1, letter: 1, the: 1, is: 1, choose: 1, pick: 1,
    question: 1, "số": 1, "câu": 1, "chọn": 1, "đáp": 1, "án": 1, "chữ": 1 };
  var p = s.split(" ").filter(function(w) { return !filler[w]; }).join(" ");
  var has = function(o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  var cmds = { next: "next", "tiếp": "next", "tiếp theo": "next", tiep: "next", "tiep theo": "next",
    stop: "stop", "dừng": "stop", "dừng lại": "stop" };
  if (has(cmds, p)) {
    // A misheard "dừng" is "đúng", which would answer True for good.
    if (isTrueFalse && p === "dừng") return null;
    return { cmd: cmds[p] };
  }
  if (isTrueFalse) {
    var tf = { "đúng": 0, "true": 0, "sai": 1, "false": 1 };
    if (has(tf, p)) return { answer: tf[p] };
  }
  // Chrome en-US writes a lone "two" as "to" as often as "2".
  var nums = { "1": 0, "2": 1, "3": 2, "4": 3, "5": 4, one: 0, won: 0, two: 1, to: 1, too: 1,
    three: 2, four: 3, for: 3, five: 4, "một": 0, "hai": 1, "ba": 2, "bốn": 3, "năm": 4, mot: 0, bon: 3, nam: 4 };
  // True/false is answered by number or by true/false; the hint offers no letters there.
  var letters = isTrueFalse ? {} : { a: 0, b: 1, c: 2, d: 3, e: 4, bee: 1, be: 1, "bê": 1, see: 2, sea: 2,
    "xê": 2, xe: 2, dee: 3, "đê": 3, de: 3 };
  var i = has(nums, p) ? nums[p] : has(letters, p) ? letters[p] : -1;
  if (i < 0 || i >= optCount) return null;
  return { answer: i };
}

function quizVoiceHint(optCount) {
  var n = Math.max(1, Math.min(5, optCount));
  return n === 1 ? { nums: "1", letters: "A" } : { nums: "1–" + n, letters: "A–" + "ABCDE".charAt(n - 1) };
}

function quizVoiceSupported() {
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition) && window.isSecureContext !== false;
}

// On for this quiz only: every quiz starts with the mic off until the learner turns it on,
// and leaving the quiz turns it off. The user asked for that over a remembered setting.
function quizVoiceOn() {
  return !!(quizVoice && quizVoice.on);
}

function setQuizVoicePref(on) {
  quizVoice.on = !!on;
}

function quizVoiceOnScreen() {
  var el = document.getElementById("screen-quiz");
  return !!el && el.classList.contains("active");
}

// Writes only on a change, so the live region does not announce "Listening" on every card.
function setQuizVoiceStatus(kind, p) {
  var el = document.getElementById("quiz-voice-status");
  if (!el) return;
  p = p || {};
  var text, sub = "";
  if (kind === "listening") {
    var card = state.quizCards && state.quizCards[state.quizIndex];
    text = card && card.format === "true-false"
      ? t("quiz.voiceListeningTf", { yes: t("common.true"), no: t("common.false") })
      : t("quiz.voiceListening", quizVoiceHint((state.quizOptions || []).length));
  }
  else if (kind === "heard") text = t("quiz.voiceHeard", p);
  else if (kind === "missed") text = t("quiz.voiceMissed", p);
  else if (kind === "next") text = t("quiz.voiceSayNext");
  else if (kind === "idle") text = t("quiz.voicePaused");
  else if (kind === "resume") text = t("quiz.voiceResume");
  else if (kind === "blocked") { text = t("quiz.voiceBlocked"); sub = t("quiz.voiceBlockedSub"); }
  else text = t("quiz.voiceUnavailable");
  var key = kind + "|" + text;
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.dataset.kind = kind;
  el.querySelector(".quiz-voice-text").textContent = text;
  el.querySelector(".quiz-voice-sub").textContent = sub;
}

function applyQuizVoice() {
  var btn = document.getElementById("btn-quiz-voice");
  if (!btn || !quizVoice) return;
  var ok = quizVoiceSupported();
  var on = ok && quizVoiceOn();
  var label = t(on ? "quiz.voiceOff" : "quiz.voiceOn");
  btn.classList.toggle("hidden", !ok);
  btn.classList.toggle("active", on && quizVoice.active);
  setMenuLabel(btn, label);
  document.getElementById("quiz-voice-status").classList.toggle("hidden", !on);
  var nextBtn = document.getElementById("quiz-next-btn");
  var say = document.querySelector("#quiz-sheet .quiz-voice-next");
  if (say && !(on && quizVoice.active)) say.remove();
  if (!say && nextBtn && on && quizVoice.active) {
    say = document.createElement("div");
    say.className = "quiz-voice-next";
    say.textContent = t("quiz.voiceSayNext");
    nextBtn.before(say);
  }
  if (!on) return;
  // Tapping answers is activity too; only silence across cards should pause.
  if (quizVoice.active) armQuizVoiceIdle();
  if (quizVoice.paused) setQuizVoiceStatus(quizVoice.paused);
  else if (!state.quizAnswered) setQuizVoiceStatus("listening");
  else if (nextBtn && document.getElementById("quiz-voice-status").dataset.kind !== "heard") setQuizVoiceStatus("next");
}

function armQuizVoiceIdle() {
  clearTimeout(quizVoice.idleTimer);
  quizVoice.idleTimer = setTimeout(function() { if (quizVoice.active) pauseQuizVoice("idle"); }, QUIZ_VOICE_IDLE_MS);
}

function beginQuizVoice() {
  quizVoice.startedAt = Date.now();
  quizVoice.gotStart = false;
  quizVoice.gotResult = false;
  // Result indexes restart at 0 in each session, so they are keyed by session.
  quizVoice.session++;
  quizVoice.done = {};
  clearTimeout(quizVoice.watchdog);
  // Some iOS home-screen builds never start recognition and never say so.
  quizVoice.watchdog = setTimeout(function() {
    if (quizVoice.active && !quizVoice.gotStart) pauseQuizVoice("unavailable");
  }, 3000);
  try { quizVoice.rec.start(); } catch (_) {}
}

function stopQuizVoice() {
  if (!quizVoice) return;
  quizVoice.active = false;
  clearTimeout(quizVoice.idleTimer);
  clearTimeout(quizVoice.restartTimer);
  clearTimeout(quizVoice.watchdog);
  clearQuizVoicePending();
  if (quizVoice.rec) { try { quizVoice.rec.abort(); } catch (_) {} }
}

function clearQuizVoicePending() {
  if (quizVoice.pending) clearTimeout(quizVoice.pending.timer);
  quizVoice.pending = null;
}

function pauseQuizVoice(kind) {
  stopQuizVoice();
  quizVoice.paused = kind;
  applyQuizVoice();
}

function startQuizVoice(fromGesture) {
  var R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R || quizVoice.active) return;
  var rec = quizVoice.rec;
  if (!rec) {
    rec = quizVoice.rec = new R();
    rec.onstart = function() { quizVoice.gotStart = true; };
    rec.onresult = onQuizVoiceResult;
    rec.onerror = function(e) {
      if (e.error === "no-speech" || e.error === "aborted") return;
      // A start without a tap can be refused on iOS; only a refused tap means blocked.
      if (e.error === "not-allowed" || e.error === "service-not-allowed") pauseQuizVoice(quizVoice.fromGesture ? "blocked" : "resume");
      else pauseQuizVoice("unavailable");
    };
    rec.onend = function() {
      if (!quizVoice.active) return;
      // Safari ends a session after each utterance: a quick end that heard something is fine.
      var quick = Date.now() - quizVoice.startedAt < 1000 && !quizVoice.gotResult;
      quizVoice.quickEnds = quick ? quizVoice.quickEnds + 1 : 0;
      if (quizVoice.quickEnds >= 3) { quizVoice.quickEnds = 0; pauseQuizVoice("resume"); return; }
      quizVoice.fromGesture = false;
      quizVoice.restartTimer = setTimeout(function() { if (quizVoice.active) beginQuizVoice(); }, 250);
    };
  }
  rec.lang = state.language === "vi" ? "vi-VN" : "en-US";
  // WebKit's continuous mode piles up results and drops isFinal; it restarts on end instead.
  rec.continuous = !/Apple/.test(navigator.vendor || "");
  rec.interimResults = true;
  // Only the recogniser's best guess: a second-best "đúng" under a said "dừng" would answer True.
  rec.maxAlternatives = 1;
  quizVoice.active = true;
  quizVoice.paused = null;
  quizVoice.fromGesture = !!fromGesture;
  quizVoice.quickEnds = 0;
  armQuizVoiceIdle();
  beginQuizVoice();
}

function quizVoiceDeaf() {
  if (!quizVoice.active || !quizVoiceOnScreen() || document.hidden || fcAnyOverlayOpen()) return true;
  // The speaker button reads the term aloud, and a term like "one" would answer the card.
  if (window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending)) return true;
  return Date.now() < quizVoice.ttsUntil;
}

function quizVoiceCommand(text) {
  var card = state.quizCards[state.quizIndex];
  return voiceCommand(text, state.quizOptions.length, !!card && card.format === "true-false");
}

// Acts on what was said; false when it was no command.
function runQuizVoice(text) {
  var c = quizVoiceCommand(text);
  if (!c) return false;
  if (c.cmd === "stop") {
    setQuizVoicePref(false);
    stopQuizVoice();
    quizVoice.paused = null;
    applyQuizVoice();
    return true;
  }
  if (c.cmd === "next") {
    var nextBtn = document.getElementById("quiz-next-btn");
    if (nextBtn) nextBtn.click();
    return true;
  }
  if (state.quizAnswered || Date.now() - (state.quizCardShownAt || 0) < QUIZ_VOICE_SETTLE_MS) return true;
  setQuizVoiceStatus("heard", { text: text, n: c.answer + 1 });
  answerQuiz(c.answer);
  return true;
}

// Each utterance is acted on once: from its interim guess once that has held still for
// QUIZ_VOICE_STABLE_MS, or else from its final result. Without the once, the final "tiếp"
// after an interim "tiếp" would press Next on the following card too.
function onQuizVoiceResult(e) {
  if (!quizVoice.active) return;
  quizVoice.gotResult = true;
  armQuizVoiceIdle();
  if (quizVoiceDeaf()) return;
  var heard = "";
  for (var i = e.resultIndex; i < e.results.length; i++) {
    var res = e.results[i];
    if (!res.length) continue;
    var key = quizVoice.session + ":" + i;
    if (quizVoice.done[key]) continue;
    var text = String(res[0].transcript || "").trim();
    if (res.isFinal) {
      if (quizVoice.pending && quizVoice.pending.key === key) clearQuizVoicePending();
      quizVoice.done[key] = true;
      if (!heard) heard = text;
      if (runQuizVoice(text)) return;
      continue;
    }
    var c = quizVoiceCommand(text);
    var sig = c ? JSON.stringify(c) : "";
    if (quizVoice.pending && quizVoice.pending.key === key && quizVoice.pending.sig === sig) continue;
    clearQuizVoicePending();
    if (!c) continue;
    quizVoice.pending = { key: key, sig: sig, text: text, timer: setTimeout(function() {
      var p = quizVoice.pending;
      quizVoice.pending = null;
      if (!p || quizVoiceDeaf()) return;
      quizVoice.done[p.key] = true;
      runQuizVoice(p.text);
    }, QUIZ_VOICE_STABLE_MS) };
  }
  // After an answer, the feedback sound and the room would make this flicker.
  if (heard && !state.quizAnswered) setQuizVoiceStatus("missed", { text: heard });
}

// Listens only on the quiz screen while the page is visible. Leaving the screen forgets a pause,
// so the next quiz tries again.
function syncQuizVoice() {
  if (!quizVoice) return;
  var on = quizVoiceSupported() && quizVoiceOn();
  if (!quizVoiceOnScreen()) quizVoice.on = false;
  if (!on || !quizVoiceOnScreen() || document.hidden) {
    stopQuizVoice();
    if (!on || !quizVoiceOnScreen()) quizVoice.paused = null;
    applyQuizVoice();
    syncQuizMusic();
    return;
  }
  var lang = state.language === "vi" ? "vi-VN" : "en-US";
  if (quizVoice.active && quizVoice.rec && quizVoice.rec.lang !== lang) {
    // Starting in the same tick as abort() lets the old session's end restart the new one.
    stopQuizVoice();
    quizVoice.restartTimer = setTimeout(syncQuizVoice, 300);
    applyQuizVoice();
    return;
  }
  if (!quizVoice.active && !quizVoice.paused) startQuizVoice(false);
  applyQuizVoice();
  syncQuizMusic();
}

// On and listening: off. Off, or on but paused or blocked: on, started from this tap.
function toggleQuizVoice() {
  if (!quizVoiceSupported()) return;
  if (quizVoiceOn() && quizVoice.active) {
    setQuizVoicePref(false);
    stopQuizVoice();
    quizVoice.paused = null;
  } else {
    setQuizVoicePref(true);
    stopQuizVoice();
    startQuizVoice(true);
  }
  applyQuizVoice();
  syncQuizMusic();
}

function findQuizResult(card) {
  return state.quizResults.find(function(r) { return r.card.id === card.id; });
}

function renderQuizCard() {
  // A menu left open by a key answer (1-5) would cover the next question.
  closeAllDropdowns();
  var cards = state.quizCards;
  var i     = state.quizIndex;
  var total = cards.length;

  // Cancel any pending auto-advance from the previous answer — otherwise it fires
  // later against whatever card the user has since navigated to via Prev/Next/delete.
  clearTimeout(state.quizAdvanceTimer);
  state.quizAdvanceTimer = null;
  // A new question starts at the top: left scrolled down from the last answer, the
  // finger that pressed Next landed on whichever option was now under it.
  window.scrollTo(0, 0);

  var prevExp = document.getElementById("quiz-explanation");
  if (prevExp) prevExp.remove();
  var prevSource = document.getElementById("quiz-source");
  if (prevSource) prevSource.remove();
  var prevNext = document.getElementById("quiz-next-btn");
  if (prevNext) prevNext.remove();
  document.querySelectorAll("#quiz-sheet .quiz-voice-next").forEach(function(el) { el.remove(); });
  hideQuizSheet();
  syncFlagButton(document.getElementById("btn-quiz-flag-card"), cards[i] || {});
  var prevCap = document.getElementById("quiz-cap-hint");
  if (prevCap) prevCap.remove();
  var prevNotDue = document.getElementById("quiz-notdue-hint");
  if (prevNotDue) prevNotDue.remove();
  showQuizPickedNote(null);
  removeQuizIdkButton();
  hideVocabularySelectionAction(true);

  if (i >= total) { showQuizResults(); return; }

  var card = cards[i];
  var priorResult = findQuizResult(card);
  // Don't reset the timer on a read-only Prev/Next replay of an already-answered card.
  if (!priorResult) state.quizCardShownAt = Date.now();

  document.getElementById("quiz-progress-text").textContent = studyProgressText(i + 1, total,
    total - state.quizResults.length, "quiz");
  setStudyProgress("quiz", i + 1, total, total - state.quizResults.length, "quiz");
  setQuizScoreDisplay();
  renderMemStrip("quiz");

  // Lesson label (multi-lesson sessions)
  setStudyLessonLabel("quiz-lesson-label", card);

  // Question
  var qEl = document.getElementById("quiz-question");
  qEl.innerHTML = "";
  if (card.format === "mcq") {
    renderLatex(card.data.question, qEl);
  } else if (card.format === "true-false") {
    renderLatex(card.data.statement, qEl);
  } else if (card.format === "image-def") {
    var qImg = document.createElement("img");
    qImg.src = card.data.imageUrl;
    qImg.alt = t("card.imageAlt");
    qImg.style.maxWidth  = "100%";
    qImg.style.maxHeight = "200px";
    qImg.style.objectFit = "contain";
    qEl.appendChild(qImg);
  } else if (card.format === "cloze" || card.format === "gapfill") {
    renderCloze(quizClozeText(card), qEl, false);
  } else if (quizIsReversed(card)) {
    var askEl = document.createElement("div");
    askEl.className = "quiz-ask";
    askEl.textContent = t("quiz.whichTerm");
    var defEl = document.createElement("div");
    defEl.className = "quiz-reverse-def";
    renderQuizReverseDef(card, defEl, !!priorResult);
    qEl.append(askEl, defEl);
  } else {
    renderLatex(card.data.term, qEl);
  }
  // Only the drill says so while asking: elsewhere it would tell the learner one option is a
  // trap. The partner is named once answered (markQuizRival).
  var drillMix = quizMixPartner(card);
  if (drillMix) {
    var mixSub = document.createElement("div");
    mixSub.className = "quiz-mix-sub";
    mixSub.textContent = drillMix.n === 1 ? t("quiz.mixDrillOnce") : t("quiz.mixDrill", { n: drillMix.n });
    qEl.appendChild(mixSub);
  }
  document.getElementById("btn-quiz-audio").classList.toggle("hidden", !window.speechSynthesis || !quizSpeechText(card));
  // A replayed card shows what its answer did; its previews are from before that answer.
  setQuizOutcomes(priorResult && priorResult.notDue ? null : quizOutcomeTimes(card), priorResult ? priorResult.correct : null);

  // Options — replay the exact shuffled set from when this card was first answered
  // (buildQuizOptions() re-shuffles on every call, so a reviewed card must reuse its saved opts)
  var opts = priorResult ? priorResult.opts : buildQuizOptions(card);
  state.quizOptions = opts;
  state.quizAnswered = !!priorResult;
  applyQuizVoice();

  var optsEl = document.getElementById("quiz-options");
  optsEl.innerHTML = "";
  optsEl.classList.toggle("tf-mode", card.format === "true-false");
  optsEl.classList.toggle("long-opts", opts.some(function(o) { return String(o).length > QUIZ_LONG_OPTION; }));
  applyQuizLayout();
  opts.forEach(function(opt, idx) {
    var btn = document.createElement(priorResult ? "div" : "button");
    btn.className = "quiz-opt";
    btn.innerHTML = '<span class="opt-num">' + (idx + 1) + '</span><span class="opt-text"></span>';
    var textEl = btn.querySelector(".opt-text");
    renderLatex(opt, textEl);
    if (priorResult) {
      btn.classList.add("answered", quizOptionResultClass(opt, idx, priorResult.correctVal, priorResult.selectedIdx));
    } else {
      btn.addEventListener("click", function() { answerQuiz(idx); });
    }
    optsEl.appendChild(btn);
  });
  if (!priorResult) showQuizIdkButton();
  else markQuizRival(card, optsEl);

  if (priorResult && (card.format === "mcq" || card.format === "true-false") && card.data.explanation) {
    var expEl  = document.createElement("details");
    expEl.id   = "quiz-explanation";
    expEl.className = "explanation-panel";
    var sumEl  = document.createElement("summary");
    sumEl.innerHTML = ICON_LIGHTBULB + " " + t("study.explanation");
    var bodyEl = document.createElement("div");
    bodyEl.className = "explanation-body";
    renderLatex(card.data.explanation, bodyEl);
    expEl.appendChild(sumEl);
    expEl.appendChild(bodyEl);
    optsEl.after(expEl);
  }
  var replaySource = priorResult && sourcePanel(card, "quiz-source");
  if (replaySource && !priorResult.correct) replaySource.open = true;
  if (replaySource) (document.getElementById("quiz-explanation") || optsEl).after(replaySource);
  if (priorResult) showQuizPickedNote(priorResult.picked);

  if (priorResult && priorResult.notDue) showQuizHint("quiz-notdue-hint", "study.notDueHint");

  document.getElementById("btn-quiz-prev").classList.toggle("hidden", i === 0);
  document.getElementById("btn-quiz-review-next").classList.toggle("hidden", !priorResult);
  scrollQuizToEnd();
}

// On a phone the question and its options run past the bottom of the screen, under the
// header and toolbar, and after an answer under the sheet too. The user asked to have them
// scrolled into view: just far enough that the last thing on the card (the options, or the
// Explanation once answered) clears the bottom, and no further, so as much of the question
// stays on screen as fits. Not the page's end: that ran past into empty padding and pushed
// the question off the top. Next frame, because opening the quiz screen resets the scroll
// after the card is drawn. Only a phone: a desktop window shows it all.
function scrollQuizToEnd() {
  if (!window.matchMedia || !window.matchMedia("(max-width: 767px)").matches) return false;
  requestAnimationFrame(function() {
    var last = ["quiz-source", "quiz-explanation", "quiz-options"].map(function(id) { return document.getElementById(id); })
      .filter(function(el) { return el && el.offsetParent; })[0];
    if (!last) return;
    var sheet = document.getElementById("quiz-sheet");
    var cover = sheet && sheet.classList.contains("on") ? sheet.offsetHeight : 0;
    var over = last.getBoundingClientRect().bottom - (window.innerHeight - cover - 12);
    if (over > 0) window.scrollBy(0, over);
  });
  return true;
}

function showQuizHint(id, textKey) {
  var old = document.getElementById(id);
  if (old) old.remove();
  var hintEl = document.createElement("div");
  hintEl.id = id;
  hintEl.className = "quiz-cap-hint";
  hintEl.textContent = t(textKey);
  document.getElementById("quiz-nav").before(hintEl);
}

// With four options a guess is right one time in four and counts as remembered. "I don't
// know" (key 0) lets the learner say so: Again on this card, like a wrong answer, but no
// option was chosen, so no other card is marked forgotten (§5, step 8) and none turns red.
var QUIZ_IDK = -1;
function showQuizIdkButton() {
  removeQuizIdkButton();
  var btn = document.createElement("button");
  btn.type = "button";
  btn.id = "quiz-idk-btn";
  btn.className = "quiz-idk";
  btn.innerHTML = '<span class="opt-num">0</span><span></span>';
  btn.lastChild.textContent = t("quiz.idk");
  btn.addEventListener("click", function() { answerQuiz(QUIZ_IDK); });
  document.getElementById("quiz-options").after(btn);
}
function removeQuizIdkButton() {
  var old = document.getElementById("quiz-idk-btn");
  if (old) old.remove();
}

function answerQuiz(selectedIdx) {
  if (state.quizAnswered) return;
  state.quizAnswered = true;
  removeQuizIdkButton();
  var dontKnow = selectedIdx === QUIZ_IDK;

  var card    = state.quizCards[state.quizIndex];
  var opts    = state.quizOptions;
  var correct = card.format === "mcq" ? card.data.correct :
    card.format === "true-false" ? (card.data.correct === "true" ? t("common.true") : t("common.false")) :
    card.format === "image-def" ? card.data.def :
    card.format === "cloze" || card.format === "gapfill" ? clozeAnswer(quizClozeText(card)) :
    quizIsReversed(card) ? card.data.term :
    card.data.def;
  var selectedVal = dontKnow ? null : opts[selectedIdx];
  var isCorrect   = !dontKnow && selectedVal === correct;

  state.quizStreak = isCorrect ? (state.quizStreak || 0) + 1 : 0;
  state.quizBestStreak = Math.max(state.quizBestStreak || 0, state.quizStreak);
  var cheer = dontKnow ? { tone: "wrong", title: t("quiz.idkTitle"), sub: t("quiz.idkSub") } :
    quizEncouragement(isCorrect, state.quizStreak, state.quizResults.length + 1,
      state.quizCards.length, state.quizLastPraise);
  if (cheer.praise) state.quizLastPraise = cheer.praise;
  // Saying so is not a mistake: no error buzz or sound for it.
  if (!dontKnow) {
    haptic(isCorrect ? "success" : "error");
    playSound(cheer.tone === "combo" ? "combo" : isCorrect ? "correct" : "wrong", state.quizStreak - 1);
  }
  quizMusicAnswer(isCorrect);
  if (isCorrect) state.quizScore++;

  // Save result (opts + correctVal preserved so a later review re-render shows the same shuffle;
  // selectedIdx — not just the value — is needed to mark "wrong" correctly when two options share text)
  var resultEntry = { card: card, correct: isCorrect, selected: selectedVal, selectedIdx: selectedIdx, opts: opts, correctVal: correct, notDue: false, dontKnow: dontKnow };
  state.quizResults.push(resultEntry);

  if (card.upstream_change === "updated") {
    card.upstream_change = null;
    setUpstreamCount((state.upstreamCount || 0) - 1);
  }
  var quizAttemptFields = { cardId: card.id, correct: isCorrect, source: "quiz" };
  var reversed = quizIsReversed(card);
  var pickedId = !isCorrect && !dontKnow && quizPickedCardId(card, selectedVal, reversed ? "term" : "def");
  if (pickedId) {
    quizAttemptFields.pickedCardId = pickedId;
    var pickedCard = quizPoolCard(pickedId);
    resultEntry.picked = { term: pickedCard && pickedCard.data.term, marked: false };
    // Backwards, the term was the option; what it means is the useful part.
    if (reversed && pickedCard) resultEntry.picked.def = pickedCard.data.def;
    if (pickedCard && card.format === "term-def") {
      var before = (card.mixed_with || []).find(function(m) { return m.id === pickedId; });
      resultEntry.picked.compare = { own: card.data, other: pickedCard.data, n: (before ? before.n : 0) + 1, cards: [card, pickedCard] };
    }
  }
  if (isCorrect) quizAttemptFields.grade = "medium";
  store.setCardKnown(card.id, isCorrect).catch(function() {});
  if (state.quizCardShownAt) quizAttemptFields.durationMs = Date.now() - state.quizCardShownAt;
  addSessionTime(quizAttemptFields.durationMs);
  noteSessionCard(card, !isCorrect, quizAttemptFields.durationMs);
  markQuizOutcome(isCorrect);
  var quizTimes = quizOutcomeTimes(card);
  // A retry later in this quiz is not due: the earlier answer's due date is kept on the strip,
  // not on the card, whose old schedule is what a replay of that answer shows.
  var quizDue = state.memStrip && state.memStrip.dueAt[card.id] || card.srs_due_at;
  var quizNotDue = !!(quizDue && quizDue > Math.floor(Date.now() / 1000));
  var quizMem = memStripAnswer("quiz", card, quizNotDue,
    quizTimes ? (isCorrect ? quizTimes.right : quizTimes.wrong) : null, !isCorrect, genId("mem"));
  store.recordAttempt(quizAttemptFields).then(function(res) {
    if (res && !res.notDue && res.srs_due_at != null && state.memStrip) state.memStrip.dueAt[card.id] = res.srs_due_at;
    if (res && res.picked && state.memStrip) {
      state.memStrip.dueAt[res.picked.cardId] = res.picked.srs_due_at;
      var pickedOnStrip = quizPoolCard(res.picked.cardId);
      if (pickedOnStrip) {
        memStripPicked(state.memStrip, pickedOnStrip, res.picked.srs_due_at - Math.floor(Date.now() / 1000));
        renderMemStrip("quiz");
      }
    }
    if (res && res.picked && resultEntry.picked) {
      resultEntry.picked.marked = true;
      if (state.quizCards[state.quizIndex] === card) showQuizPickedNote(resultEntry.picked);
    }
    if (res && quizMem) quizMem.settle(res);
    if (res && state.quizCards[state.quizIndex] === card) {
      // A retry of a card answered minutes ago is not due on the server: nothing changed.
      if (res.notDue || !res.srs_due_at) setQuizOutcomes(null);
      else setQuizOutcomeTime(isCorrect, res.srs_due_at - Math.floor(Date.now() / 1000));
    }
    if (res && res.notDue) {
      resultEntry.notDue = true;
      if (state.quizCards[state.quizIndex] === card) showQuizHint("quiz-notdue-hint", "study.notDueHint");
    }
    if (res && res.became_leech) offerLeech(card, res);
  }).catch(function(err) {
    showToast(t("toast.saveFailed", { message: err.message }), "error");
  });

  // Visual feedback. Answered options become plain blocks: text inside a <button> can't be
  // drag-selected, and selecting a word to save as vocabulary is useful once the answer is known.
  var optsEl = document.getElementById("quiz-options");
  var btns = optsEl.querySelectorAll(".quiz-opt");
  btns.forEach(function(btn, idx) {
    var block = document.createElement("div");
    block.className = "quiz-opt answered " + quizOptionResultClass(opts[idx], idx, correct, selectedIdx);
    while (btn.firstChild) block.appendChild(btn.firstChild);
    btn.replaceWith(block);
  });
  markQuizRival(card, optsEl);

  var reverseDefEl = reversed && document.querySelector("#quiz-question .quiz-reverse-def");
  if (reverseDefEl) renderQuizReverseDef(card, reverseDefEl, true);

  setQuizScoreDisplay();

  var hasExplanation = (card.format === "mcq" || card.format === "true-false") && !!card.data.explanation;
  if (hasExplanation) {
    var expEl  = document.createElement("details");
    expEl.id   = "quiz-explanation";
    expEl.className = "explanation-panel";
    var sumEl  = document.createElement("summary");
    sumEl.innerHTML = ICON_LIGHTBULB + " " + t("study.explanation");
    var bodyEl = document.createElement("div");
    bodyEl.className = "explanation-body";
    renderLatex(card.data.explanation, bodyEl);
    expEl.appendChild(sumEl);
    expEl.appendChild(bodyEl);
    document.getElementById("quiz-options").after(expEl);
  }
  var answerSource = sourcePanel(card, "quiz-source");
  // A wrong answer waits for Next anyway, so the passage is open while the learner looks:
  // reading the book right after a miss is when it helps most. A right answer keeps it shut.
  if (answerSource && !isCorrect) answerSource.open = true;
  if (answerSource) (document.getElementById("quiz-explanation") || document.getElementById("quiz-options")).after(answerSource);
  if (resultEntry.picked) showQuizPickedNote(resultEntry.picked);
  if (!isCorrect && !dontKnow) quizScenarioPair(card, selectedVal, resultEntry);

  showQuizSheet(cheer);

  // A right answer moves on by itself, even with a passage to read: pressing Next after
  // every question was the user's complaint. A wrong answer waits for Next so the right
  // option can be studied. Opening the explanation or the passage, or selecting a word,
  // stops the timer and shows Next.
  if (isCorrect) {
    state.quizAdvanceTimer = setTimeout(function() {
      state.quizAdvanceTimer = null;
      state.quizIndex++;
      renderQuizCard();
    }, QUIZ_ADVANCE_MS);
    [document.getElementById("quiz-explanation"), answerSource].forEach(function(panel) {
      if (panel) panel.addEventListener("toggle", pauseQuizAdvance);
    });
  } else {
    showQuizNextButton();
  }
  revealRightQuizOption();
}

// The answer sheet slides over the bottom of the screen, which on a phone is often where the
// right option is: after a wrong answer the one thing worth seeing was under the sheet. The
// column's bottom padding follows the sheet's real height so there is room to scroll it up.
// A phone scrolls until the options and the Explanation all clear the sheet; elsewhere only
// far enough for the right option.
function revealRightQuizOption() {
  var sheet = document.getElementById("quiz-sheet");
  var right = document.querySelector("#quiz-options .quiz-opt.correct");
  document.getElementById("screen-quiz").style.setProperty("--quiz-sheet-h", sheet.offsetHeight + "px");
  if (scrollQuizToEnd()) return;
  if (!right) return;
  var limit = window.innerHeight - sheet.offsetHeight - 12;
  var over = right.getBoundingClientRect().bottom - limit;
  if (over > 0) window.scrollBy(0, over);
}

// iOS 26 in the Home Screen app can lay the page out in a viewport shorter than the screen
// (visualViewport.offsetTop stays above 0 after the keyboard closes; the layout viewport can
// come back short after the app resumes), and every bar pinned to the bottom then floats about
// 120px up with the page showing under it. --vv-shift is how far the visible bottom is below
// the layout bottom; the pinned bars move down by it. Full-screen standalone (black-translucent,
// viewport-fit=cover) fills the screen, so there a layout viewport shorter than the screen is
// the bug itself. Zero wherever the sizes agree.
function vvBottomShift() {
  var vv = window.visualViewport;
  var shift = vv ? vv.offsetTop + vv.height - window.innerHeight : 0;
  var standalone = !!window.navigator && window.navigator.standalone === true;
  if (standalone && window.screen && Math.abs(window.innerWidth - window.screen.width) < 2 && window.screen.height > window.innerHeight)
    shift = Math.max(shift, window.screen.height - window.innerHeight);
  return Math.max(0, Math.round(shift));
}
function syncVvShift() {
  document.documentElement.style.setProperty("--vv-shift", vvBottomShift() + "px");
}
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", syncVvShift);
  window.visualViewport.addEventListener("scroll", syncVvShift);
}
window.addEventListener("resize", syncVvShift);
window.addEventListener("pageshow", syncVvShift);
document.addEventListener("visibilitychange", function() { if (!document.hidden) syncVvShift(); });
syncVvShift();

var QUIZ_PRAISE_COUNT = 6, QUIZ_PRAISE_SUB_COUNT = 3, QUIZ_WRONG_COUNT = 3;

function randomPick(count, avoid) {
  var n;
  do { n = 1 + Math.floor(Math.random() * count); } while (count > 1 && n === avoid);
  return n;
}

// The words on the answer sheet. Praise never repeats the previous phrase, and a wrong answer
// gets a calm line rather than a verdict: the red option already says it was wrong. Progress
// notes replace the praise subtitle only, so a combo or a mistake is never talked over.
function quizEncouragement(isCorrect, streak, answered, total, lastPraise) {
  if (!isCorrect) {
    return { tone: "wrong", title: t("enc.wrong" + randomPick(QUIZ_WRONG_COUNT)), sub: t("enc.wrongSub") };
  }
  if (streak === 3 || streak === 5 || (streak >= 10 && streak % 10 === 0)) {
    return { tone: "combo", title: t("enc.combo" + Math.min(streak, 10), { n: streak }), sub: t("enc.comboSub") };
  }
  var praise = randomPick(QUIZ_PRAISE_COUNT, lastPraise);
  var sub = total >= 6 && answered === Math.ceil(total / 2) ? t("enc.half") :
    total >= 3 && answered === total - 1 ? t("enc.oneLeft") :
    t("enc.rightSub" + randomPick(QUIZ_PRAISE_SUB_COUNT));
  return { tone: "correct", title: t("enc.right" + praise), sub: sub, praise: praise };
}

// Under the question, before it is answered: how long until the card comes back if the
// answer is right, and if it is wrong. On the sheet after answering it was gone with a right
// answer's 1.2-second auto-advance before it could be read. From the card's own previews (a
// right quiz answer is rated Good; a wrong one Again); after answering, the outcome that happened is marked and takes the server's due
// date, which may move a review a day to even out the load. A card not due yet keeps its
// schedule whatever the answer, so it shows nothing.
function quizOutcomeTimes(card) {
  if (card.srs_due_at && card.srs_due_at > Math.floor(Date.now() / 1000)) return null;
  var right = card.fsrs_preview_good;
  var wrong = card.fsrs_preview_again;
  return right == null || wrong == null ? null : { right: right, wrong: wrong };
}

function quizOutcomeHtml(ok, seconds) {
  var time = formatFsrsDuration(Math.max(0, seconds));
  var label = t(ok ? "quiz.ifRight" : "quiz.ifWrong", { time: time });
  return '<span class="quiz-out quiz-out-' + (ok ? "ok" : "bad") + '" role="img" aria-label="' + escHtml(label) + '" title="' + escHtml(label) + '">' +
    (ok ? ICON_CHECK : ICON_X) + escHtml(time) + '</span>';
}

function setQuizOutcomes(times, answeredCorrect) {
  var el = document.getElementById("quiz-outcomes");
  // Wrong on the left, right on the right, as the flip card's grade buttons run Again to Easy.
  el.innerHTML = times ? quizOutcomeHtml(false, times.wrong) + quizOutcomeHtml(true, times.right) : "";
  if (times && answeredCorrect != null) markQuizOutcome(answeredCorrect);
}

function markQuizOutcome(isCorrect) {
  document.querySelectorAll("#quiz-outcomes .quiz-out").forEach(function(o) {
    var on = o.classList.contains("quiz-out-ok") === isCorrect;
    o.classList.toggle("is-on", on);
    o.classList.toggle("is-off", !on);
  });
}

function setQuizOutcomeTime(isCorrect, seconds) {
  var o = document.querySelector("#quiz-outcomes .quiz-out-" + (isCorrect ? "ok" : "bad"));
  if (!o) return;
  o.outerHTML = quizOutcomeHtml(isCorrect, seconds);
  markQuizOutcome(isCorrect);
}

function showQuizSheet(cheer) {
  var sheet = document.getElementById("quiz-sheet");
  sheet.className = "study-sheet study-sheet-" + cheer.tone;
  syncVvShift();
  document.getElementById("quiz-sheet-title").textContent = cheer.title;
  document.getElementById("quiz-sheet-sub").textContent = cheer.sub;
  void sheet.offsetWidth; // restart the slide-up when the previous answer's sheet was still open
  sheet.classList.add("on");
  document.getElementById("screen-quiz").classList.add("sheet-open");
}

function hideQuizSheet() {
  document.getElementById("quiz-sheet").classList.remove("on");
  document.getElementById("screen-quiz").classList.remove("sheet-open");
}

function quizOptionResultClass(opt, idx, correctVal, selectedIdx) {
  if (opt === correctVal) return "correct";
  return idx === selectedIdx ? "wrong" : "dimmed";
}

var QUIZ_ADVANCE_MS = 1200;

function pauseQuizAdvance() {
  if (!state.quizAdvanceTimer) return;
  clearTimeout(state.quizAdvanceTimer);
  state.quizAdvanceTimer = null;
  showQuizNextButton();
}

// Replaces the post-answer auto-advance with a manual Next, for when the user stops to read
// the explanation or select a word.
function showQuizNextButton() {
  if (document.getElementById("quiz-next-btn")) return;
  var nextBtn = document.createElement("button");
  nextBtn.id = "quiz-next-btn";
  nextBtn.className = "btn btn-primary btn-full";
  nextBtn.innerHTML = t("study.next") + " " + ICON_ARROW_RIGHT;
  nextBtn.addEventListener("click", function() {
    haptic("tick");
    state.quizIndex++;
    renderQuizCard();
  });
  // Duolingo's placement: Continue lives on the feedback sheet, under the thumb, the same
  // spot after every answer.
  document.getElementById("quiz-sheet").appendChild(nextBtn);
  // Adds "Say next" above it: on a phone the status line has scrolled away by now.
  applyQuizVoice();
}


document.getElementById("btn-quiz-back").addEventListener("click", function() {
  haptic("tick");
  returnFromStudy();
});

document.getElementById("btn-quiz-prev").addEventListener("click", function() {
  if (state.quizIndex === 0) return;
  haptic("tick");
  state.quizIndex--;
  renderQuizCard();
  noteQuizSecondLook();
});

document.getElementById("btn-quiz-review-next").addEventListener("click", function() {
  var card = state.quizCards[state.quizIndex];
  if (!card || !findQuizResult(card)) return;
  haptic("tick");
  state.quizIndex++;
  renderQuizCard();
  noteQuizSecondLook();
});

// A new direction applies from the next question: the one on screen keeps its own, or its
// answer would be checked against a question it was not asked.
// As in the quiz, a new direction applies from the next card, never the one on screen.
document.querySelectorAll("#fc-card-menu .quiz-dir-item").forEach(function(btn) {
  btn.addEventListener("click", function() {
    try { localStorage.setItem("fc-card-direction", btn.dataset.dir); } catch (_) {}
    var current = state.studyCards && state.studyCards[state.studyIndex];
    Object.keys(state.fcReverse || {}).forEach(function(id) {
      if (!(current && current.id === id)) delete state.fcReverse[id];
    });
    applyFcDirection();
  });
});
applyFcDirection();

document.querySelectorAll("#quiz-settings-menu .quiz-dir-item").forEach(function(btn) {
  btn.addEventListener("click", function() {
    try { localStorage.setItem("fc-quiz-direction", btn.dataset.dir); } catch (_) {}
    var current = state.quizCards && state.quizCards[state.quizIndex];
    var answered = {};
    (state.quizResults || []).forEach(function(r) { answered[r.card.id] = true; });
    Object.keys(state.quizReverse || {}).forEach(function(id) {
      if (!answered[id] && !(current && current.id === id)) delete state.quizReverse[id];
    });
    applyQuizDirection();
  });
});
applyQuizDirection();

document.getElementById("btn-quiz-layout").addEventListener("click", function() {
  try { localStorage.setItem("fc-quiz-layout", quizLayout() === "grid" ? "list" : "grid"); } catch (_) {}
  applyQuizLayout();
});

document.querySelectorAll(".study-width-item").forEach(function(btn) {
  btn.addEventListener("click", function() {
    try { localStorage.setItem("fc-study-width", btn.dataset.width); } catch (_) {}
    applyStudyWidth();
  });
});
applyStudyWidth();

document.getElementById("btn-quiz-voice").addEventListener("click", toggleQuizVoice);
document.getElementById("btn-quiz-music").addEventListener("click", toggleQuizMusic);
document.getElementById("quiz-music-volume").addEventListener("input", function() {
  setQuizMusicVolume(+this.value);
});
document.getElementById("btn-quiz-music-reset").addEventListener("click", function() {
  setQuizMusicVolume(QUIZ_MUSIC_DEFAULT_VOLUME);
});
// The settings stay open while they are changed: a click inside would otherwise reach the
// document and close the menu between the music toggle and the volume it reveals.
document.getElementById("quiz-settings-menu").addEventListener("click", function(e) { e.stopPropagation(); });
// The slider can hold the focus, and the screen's key handler ignores keys typed into a
// control, so the menus close themselves on Escape and hand focus back to their button.
["quiz-settings-menu", "quiz-card-menu", "fc-card-menu"].forEach(function(id) {
  document.getElementById(id).addEventListener("keydown", function(e) {
    if (e.key !== "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    closeAllDropdowns();
    document.querySelector('[aria-controls="' + id + '"]').focus();
  });
});
window.addEventListener("pagehide", stopQuizMusic);
applyQuizMusic();
document.addEventListener("visibilitychange", syncQuizVoice);
window.addEventListener("pagehide", stopQuizVoice);

document.getElementById("btn-quiz-flag-card").addEventListener("click", function() {
  var card = state.quizCards[state.quizIndex];
  if (card) openFlagPrompt(card);
});

document.getElementById("btn-quiz-edit-card").addEventListener("click", function() {
  var card = state.quizCards[state.quizIndex];
  if (!card) return;
  openEditCard(card.id, card, true);
});

document.getElementById("btn-quiz-delete-card").addEventListener("click", function() {
  var card = state.quizCards[state.quizIndex];
  if (!card) return;
  confirmDelete(t("confirm.deleteCard"), function() {
    store.deleteCard(card.id, card.lesson_id).then(function() {
      quizForgetCard(card);
      renderQuizCard();
    });
  });
});

// Drops a deleted card from the session: from the questions, the answers so far, and the
// pools wrong options are drawn from, so it is neither asked nor offered again.
function quizForgetCard(card) {
  // Re-locate by reference rather than trusting state.quizIndex — it may have moved
  // (Prev/Next review, or the auto-advance timer) during the confirm-modal/network wait.
  var idx = state.quizCards.indexOf(card);
  if (idx !== -1) {
    state.quizCards.splice(idx, 1);
    if (idx < state.quizIndex) state.quizIndex--;
  }
  var resIdx = state.quizResults.findIndex(function(r) { return r.card.id === card.id; });
  if (resIdx !== -1) {
    if (state.quizResults[resIdx].correct) state.quizScore--;
    state.quizResults.splice(resIdx, 1);
  }
  ["quizPool", "currentLessonCards"].forEach(function(key) {
    if (state[key]) state[key] = state[key].filter(function(c) { return c.id !== card.id; });
  });
}

/* ============================
   QUIZ RESULTS
   ============================ */

function showQuizResults() {
  // renderQuizCard() lands here whenever the index runs past the end — including after the
  // last card is deleted, or Next from the last review card — so the session-over buzz is
  // gated on every card actually having been answered, and fires once per session.
  if (!state.quizCompleteBuzzed && state.quizResults.length === state.quizCards.length) {
    state.quizCompleteBuzzed = true;
    haptic("complete");
  }
  var score  = state.quizScore;
  var total  = state.quizCards.length;
  var pct    = total > 0 ? Math.round(score / total * 100) : 0;

  document.getElementById("results-pct").textContent = pct + "%";
  renderSessionDone("results-done", total > 0 ? score / total : 0, [
    { label: t("done.questions"), value: total, tone: "gold" },
    { label: t("done.bestRun"), value: state.quizBestStreak || 0, tone: "green" },
    { label: t("done.time"), value: formatSessionTime(state.sessionMs), tone: "blue" }
  ], state.quizResults.filter(function(r) { return !r.card.last_studied_at; }).map(function(r) { return r.card.id; }));
  renderMemEnd("results-memend");
  renderSessionHard("results-hard");
  // With the strip to lead, the score is the tiles' and the line's: the ring would be a second headline.
  var ledByStrip = !document.getElementById("results-memend").classList.contains("hidden");
  document.querySelector("#screen-results .results-ring-wrap").classList.toggle("hidden", ledByStrip);
  document.getElementById("results-grade").classList.toggle("hidden", ledByStrip);
  document.getElementById("results-detail").textContent = t("results.correctOutOf", { score: score, total: total });

  var grade;
  if (pct >= 90) grade = "A";
  else if (pct >= 80) grade = "B";
  else if (pct >= 70) grade = "C";
  else if (pct >= 60) grade = "D";
  else grade = "F";
  document.getElementById("results-grade").textContent = grade;

  // Animate ring
  var circumference = 314;
  var offset = circumference - (pct / 100) * circumference;
  setTimeout(function() {
    document.getElementById("results-ring-fill").style.strokeDashoffset = offset;
  }, 100);

  // SRS schedules each card individually based on correct/wrong answers
  var reviewMsg = pct >= 80
    ? t("results.hintGreat")
    : pct >= 50
    ? t("results.hintOk")
    : t("results.hintKeepPracticing");
  document.getElementById("results-review-hint").textContent = reviewMsg;

  // Save session so reminder badges update
  if (state.studyScope) {
    store.saveQuizSession(state.studyScope.lessonIds, score, total);
  }

  setMissedButton("results", missedQuizCards(state.quizResults).length);
  setLearnNewButton("results");

  setStudyBackLabels();
  showScreen("results");
}

document.getElementById("btn-results-missed").addEventListener("click", function() {
  var missed = missedQuizCards(state.quizResults);
  if (!missed.length) return;
  // Keep the whole session as the distractor pool: two missed cards alone would make a
  // two-option question that gives itself away.
  state.quizPool = (state.quizPool || []).concat(state.quizCards);
  state.quizCards = shuffle(missed);
  startQuiz();
});

document.getElementById("btn-results-retry").addEventListener("click", function() {
  var snap = state.setupSnapshot;
  if (!snap) { returnFromStudy(); return; }
  state.quizCards  = shuffle(state.quizCards);
  state.quizIndex  = 0;
  state.quizScore  = 0;
  state.quizResults = [];
  startQuiz();
});

document.getElementById("btn-results-change").addEventListener("click", function() {
  openSetup(state.studyScope);
});

document.getElementById("btn-results-back").addEventListener("click", function() {
  returnFromStudy();
});

/* ============================
   STATS
   ============================ */

function openStats(type, id, title) {
  // Back returns to the screen Stats was opened from, at the same scroll position (the
  // Dashboard keeps its period and charts, since its DOM isn't re-rendered).
  state.statsFrom = { screen: getActiveScreen(), scrollY: window.scrollY };
  cardHistoryRequestId++;
  statsListRequestId++;
  var historyPanel = document.getElementById("stats-history-panel");
  if (historyPanel) historyPanel.remove();
  resetStatsPanel(document.getElementById("stats-hardest"));
  resetStatsPanel(document.getElementById("stats-all"));
  document.getElementById("stats-title").textContent = t("stats.titlePrefix", { title: title });
  // Reset tabs
  setStatsTab("overview");

  renderStatsOverview(type, id);
  renderStatsHardest(type, id);
  renderStatsAll(type, id);
  showScreen("stats");
}

var statsOverviewRequestId = 0;

function renderStatsOverview(type, id) {
  var panel = document.getElementById("stats-overview");
  var requestId = ++statsOverviewRequestId;

  // In server mode use getLessonStats / getHardestCards for aggregated data
  var statsPromise;
  if (IS_SERVER) {
    var scope = { type: type, id: id };
    statsPromise = store.getHardestCards({ scope: scope, limit: 9999 }).then(function(items) {
      // getHardestCards only returns attempted cards; we still need total count
      var cardsP = type === "lesson"
        ? store.getCards(id)
        : store.getLessons(id).then(function(lessons) {
            return Promise.all(lessons.map(function(l) { return store.getCards(l.id); }))
              .then(function(all) { return all.reduce(function(a,c){return a.concat(c);},[]); });
          });
      return cardsP.then(function(cards) {
        return { cards: cards, statsItems: items };
      });
    });
  } else {
    statsPromise = (type === "lesson"
      ? store.getCards(id).then(function(cards) { return { cards: cards }; })
      : store.getLessons(id).then(function(lessons) {
          return Promise.all(lessons.map(function(l) { return store.getCards(l.id); }))
            .then(function(all) { return { cards: all.reduce(function(a,c){return a.concat(c);},[])}; });
        })
    ).then(function(r) { return Object.assign(r, { statsItems: null }); });
  }

  statsPromise.then(function(result) {
    var cards = result.cards;
    var statsItems = result.statsItems; // server: [{card, stats}], local: null

    var totalCards = cards.length;
    var attempted, totalAttempts, correctAttempts, accuracy, diffCounts;

    if (IS_SERVER && statsItems) {
      var statsMap = {};
      statsItems.forEach(function(x) { statsMap[x.card.id] = x.stats; });
      attempted = statsItems.length;
      totalAttempts  = statsItems.reduce(function(n,x){return n+x.stats.total;},0);
      correctAttempts = statsItems.reduce(function(n,x){return n+x.stats.correct;},0);
      accuracy = totalAttempts > 0 ? Math.round(correctAttempts/totalAttempts*100) : 0;
      diffCounts = { new: 0, easy: 0, medium: 0, hard: 0 };
      cards.forEach(function(c) {
        var s = statsMap[c.id] || { level: "new" };
        diffCounts[s.level]++;
      });
    } else {
      var allAttempts = JSON.parse(localStorage.getItem("fc-attempts") || "[]");
      var cardIds = new Set(cards.map(function(c) { return c.id; }));
      var attempts = allAttempts.filter(function(a) { return cardIds.has(a.card_id); });
      attempted       = new Set(attempts.map(function(a) { return a.card_id; })).size;
      totalAttempts   = attempts.length;
      correctAttempts = attempts.filter(function(a) { return a.correct === 1; }).length;
      accuracy = totalAttempts > 0 ? Math.round(correctAttempts/totalAttempts*100) : 0;
      diffCounts = { new: 0, easy: 0, medium: 0, hard: 0 };
      cards.forEach(function(c) {
        var ca = attempts.filter(function(a) { return a.card_id === c.id; });
        var s = computeStats(ca);
        diffCounts[s.level]++;
      });
    }

    panel.innerHTML =
      '<div class="stats-overview-grid">' +
        statCard(totalCards, t("stats.totalCards")) +
        statCard(attempted, t("stats.attempted")) +
        statCard(totalAttempts > 0 ? accuracy + "%" : t("stats.noDataYet"), t("stats.accuracy")) +
        statCard(totalAttempts, t("stats.totalAttempts")) +
      '</div>' +
      '<div class="diff-bar-label">' + t("stats.difficultyBreakdown") + '</div>' +
      diffBar(t("difficulty.new"), diffCounts.new, totalCards, "#9ca3af") +
      diffBar(t("difficulty.easy"), diffCounts.easy, totalCards, "#16a34a") +
      diffBar(t("difficulty.medium"), diffCounts.medium, totalCards, "#d97706") +
      diffBar(t("difficulty.hard"), diffCounts.hard, totalCards, "#dc2626") +
      (IS_SERVER ? '<div class="diff-bar-label">' + t("stats.accuracyTrend") + '</div><div id="stats-trend-wrap"></div>' : "");

    // No server-side attempt history to bucket by week in local/offline mode.
    if (IS_SERVER) {
      store.getTrend(type, id).then(function(rows) {
        // Ignore if the user has since navigated to a different lesson/class's stats —
        // otherwise this stale response can render into the new panel's same-id element.
        if (requestId !== statsOverviewRequestId) return;
        var trendWrap = document.getElementById("stats-trend-wrap");
        if (trendWrap) renderAccuracyTrend(rows, trendWrap);
      });
    }
  });
}

function statCard(val, label, hint) {
  var titleAttr = hint ? ' title="' + escHtml(hint) + '"' : "";
  return '<div class="stat-card"' + titleAttr + '><div class="stat-value">' + val + '</div><div class="stat-label">' + label + '</div></div>';
}

function _formatHoursMinutes(totalMinutes) {
  var h = Math.floor(totalMinutes / 60);
  var m = totalMinutes % 60;
  if (!h) return t("unit.min", { n: m });
  return m ? t("unit.hMin", { h: h, m: m }) : t("unit.h", { n: h });
}

// Under a minute shows seconds, so a short study day doesn't read as "0 min".
function formatStudyDuration(ms) {
  var sec = Math.round((ms || 0) / 1000);
  if (sec > 0 && sec < 60) return t("unit.s", { n: sec });
  return _formatHoursMinutes(Math.round((ms || 0) / 60000));
}

// Streak/stats "today" is a UTC calendar date server-side (server/routes/stats.js
// groups by date(created_at, 'unixepoch'), which has no local-time offset applied).
// This countdown targets that same UTC midnight so it never disagrees with the
// moment the streak actually rolls over.
function _msUntilUtcMidnight() {
  var now = new Date();
  var next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0, 0);
  return Math.max(0, next - now.getTime());
}

function _formatCountdownDuration(ms) {
  return _formatHoursMinutes(Math.max(0, Math.ceil(ms / 60000)));
}

function _streakResetCountdownText() {
  return t("stat.streakResetsIn", { time: _formatCountdownDuration(_msUntilUtcMidnight()) });
}


function _dashMetricHint(key, studyTime, newCardEstimate) {
  if (key === "studyTime" || key === "avgDaily" || key === "minDaily" || key === "maxDaily") {
    var st = studyTime || { trackedDays: 0, windowDays: null };
    var base = t("stat.studyTimeTrackedHint", { n: st.trackedDays });
    return st.windowDays ? base + " — " + t("stat.studyTimeWindowHint", { n: st.windowDays }) : base;
  }
  if (key === "newCardEstimate") {
    if (!newCardEstimate) return null;
    if (newCardEstimate.availableNewCards === 0) return t("setup.newCardEstimateNoneLeft");
    if (!newCardEstimate.personalized) return t("setup.newCardEstimateDefaultNote");
    if (newCardEstimate.estimatedNewCards === 0) return t("setup.newCardEstimateZeroNote");
    return t("setup.newCardEstimatePersonalizedNote");
  }
  return null;
}


// Home's card (2026-12-09): one line about today's goal, the session's two halves, one button,
// and the stats as a line at the foot. The tiles made Home a board to read before studying,
// and the Dashboard dropped them on 2026-12-10. The metric settings still hide a stat from
// the foot line.
function homeRitualCard(streak, studyTime, summary, newCardEstimate, today) {
  state._dashHeroData = { streak: streak, studyTime: studyTime, summary: summary, newCardEstimate: newCardEstimate, today: today };
  var config = Object.assign({}, DEFAULT_DASH_METRIC_CONFIG, state.dashMetricConfig);
  function on(key) { return config[key] !== "hidden"; }
  today = today || { count: 0 };
  var goal = state.dailyGoal;
  var plan = state.studyNowDue == null ? null : studyNowPlan(today, newCardEstimate, state.studyNowDue);
  var noCards = !!summary && summary.cards === 0;
  var n = plan ? plan.reviews + plan.newCards : 0;
  var resume = resumeSessionHtml(today);
  var head = goal > 0
    ? (today.count >= goal ? t("goal.met", { goal: goal }) : t("goal.left", { n: goal - today.count }))
    : t("hero.cardsToday", { n: today.count });
  var sub = "", body = "", done = false;
  if (resume) {
    body = '<div class="ritual-resume">' + resume + '</div>';
  } else if (plan && n > 0) {
    body = ritualHalvesHtml(plan, today, newCardEstimate);
  } else if (plan && noCards) {
    head = t("studyNow.noCardsTitle");
    sub = t("studyNow.noCardsSub");
    body = '<button type="button" class="study-now-more" data-new-class>' + escHtml(t("sidebar.newClass")) + '</button>';
  } else if (plan) {
    var capped = plan.dueLeft > 0;
    done = !capped;
    head = t(capped ? "studyNow.capTitle" : "studyNow.doneTitle");
    sub = capped ? t("studyNow.capSub", { n: plan.dueLeft }) : t("studyNow.doneSub") + " · " + t("hero.cardsToday", { n: today.count });
    var more = (!capped && plan.extra > 0 ? '<button type="button" class="study-now-more" data-study-now="0,' + plan.extra + '">' + escHtml(t("studyNow.more", { n: plan.extra })) + '</button>' : '') +
      (plan.hidden ? '<button type="button" class="study-now-more" data-sn-clear>' + escHtml(t("studyNow.clearFilter")) + ' (' + escHtml(t("studyNow.hidden", { n: plan.hidden })) + ')</button>' : '');
    if (more) body = '<div class="ritual-more">' + more + '</div>';
  }
  var m = summary && summary.mastery;
  var total = m ? m.new + m.learning + m.known + m.mastered : 0;
  var foot = [];
  if (on("streak") && streak != null) {
    foot.push('<span class="ritual-streak' + (streak > 0 ? ' is-lit' : '') + '" title="' + escHtml(streak > 0 ? _streakResetCountdownText() : t("hero.streak")) + '">' +
      ICON_FLAME + escHtml(t("hero.streakDays", { n: streak })).replace(String(streak), '<b>' + streak + '</b>') + '</span>');
  }
  if (on("avgDaily") && studyTime && studyTime.windowDays) {
    foot.push('<span>' + escHtml(t("hero.perDayLast", { time: "\u0000", n: studyTime.windowDays })).replace("\u0000", '<b>' + escHtml(formatStudyDuration(studyTime.avgDailyMs)) + '</b>') + '</span>');
  }
  if (on("library") && total) {
    foot.push('<span title="' + escHtml(t("stat.libraryTooltip", { mastered: m.mastered, known: m.known, learning: m.learning, fresh: m.new })) + '">' +
      escHtml(t("hero.masteredOf", { n: "\u0000", total: total.toLocaleString() })).replace("\u0000", '<b>' + m.mastered.toLocaleString() + '</b>') + '</span>');
  }
  if (plan && !noCards) foot.push(studyNowSettingsLinkHtml(plan).replace(/^<div class="study-now-set">(<span>[^<]*<\/span>)?/, "").replace(/<\/div>$/, ""));
  var date = new Date().toLocaleDateString(state.language === "vi" ? "vi-VN" : "en-GB", { weekday: "long", day: "numeric", month: "long" });
  return '<div class="dash-hero-card ritual' + (done ? ' is-done' : '') + '"><div class="ritual-in">' +
    '<span class="ritual-date">' + escHtml(date) + '</span>' +
    (goal > 0 ? '<div class="ritual-goal' + (today.count >= goal ? ' is-met' : '') + '" role="img" aria-label="' + escHtml(t("goal.progress", { done: today.count, goal: goal })) + '">' +
      '<i style="width:' + Math.min(100, today.count / goal * 100).toFixed(1) + '%"></i></div>' : '') +
    '<h2 class="ritual-head">' + escHtml(head) + '</h2>' +
    (sub ? '<p class="ritual-sub">' + escHtml(sub) + '</p>' : '') +
    body +
    (foot.length ? '<div class="ritual-foot">' + foot.join("") + '</div>' : '') +
  '</div></div>';
}

// The session's two halves in the order they run, each as wide as its share of the cards, then
// the one button. The reviews take the chosen mode; new cards are always flashcards and come
// from the top class of Learn priority.
function ritualHalvesHtml(plan, today, est) {
  var median = function(m) { return (today.medianMs && today.medianMs[m]) || ETA_FALLBACK_MS[m]; };
  var mins = function(ms) { return ms < 60000 ? t("studyNow.underMinute") : t("studyNow.minutes", { n: Math.round(ms / 60000) }); };
  var top = ((est && est.byClass) || []).filter(function(c) { return c.available; })[0];
  var halves = [];
  if (plan.reviews) halves.push({ k: "r", n: plan.reviews, what: t("studyNow.reviews", { n: plan.reviews }), how: t("studyNow." + studyNowMode()),
    ms: { flashcard: plan.reviews * median("flashcard"), quiz: plan.reviews * median("quiz") } });
  if (plan.newCards) halves.push({ k: "n", n: plan.newCards, what: t("studyNow.new", { n: plan.newCards }), how: top ? top.name : t("studyNow.flashcard"),
    ms: { flashcard: plan.newCards * median("flashcard"), quiz: plan.newCards * median("flashcard") } });
  var mode = studyNowMode();
  var times = {};
  STUDY_NOW_MODES.forEach(function(md) { times[md] = mins(halves.reduce(function(s, h) { return s + h.ms[md]; }, 0)); });
  state.studyNowPlan = plan;
  // With both halves, each is a choice of which goes first (the same setting as Study order on
  // the settings screen). They keep their places, reviews on the left; the first is outlined.
  // Swapping places on a click felt jumpy (2026-12-09).
  var pick = halves.length === 2;
  var firstK = !pick || studyNowFirst() !== "new" ? halves[0].k : "n";
  return '<div class="ritual-halves"' + (pick ? ' role="radiogroup" aria-label="' + escHtml(t("studyNow.orderLabel")) + '"' : '') + '>' + halves.map(function(h, i) {
      var tag = pick ? 'button' : 'div';
      var first = h.k === firstK;
      return '<' + tag + (pick ? ' type="button" role="radio" aria-checked="' + first + '" data-study-now-first="' + (h.k === "n" ? "new" : "review") + '"' : '') +
        ' class="ritual-half is-' + h.k + (first ? ' is-first' : '') + '" style="flex-grow:' + h.n + '">' +
        '<span class="ritual-half-when">' + escHtml(pick ? t(first ? "hero.first" : "hero.then") : t("hero.today")) + '</span>' +
        '<b>' + escHtml(h.what) + '</b><span class="ritual-half-how">' + escHtml(mins(h.ms[mode]) + " · " + h.how) + '</span></' + tag + '>';
    }).join("") + '</div>' +
    '<button type="button" class="study-now ritual-go" data-study-now="' + (plan.uncapped ? "all" : plan.reviews) + ',' + plan.newCards + '"' +
      ' data-time-flashcard="' + escHtml(times.flashcard) + '" data-time-quiz="' + escHtml(times.quiz) + '">' +
      '<span class="study-now-play" aria-hidden="true"></span><b>' + escHtml(t("studyNow.title")) + '</b>' +
      '<span class="study-now-time">' + escHtml(times[mode]) + '</span></button>';
}


var STUDY_NOW_EXTRA = 10;

// What Study now holds today: every due card the review cap still allows, then the new cards
// the daily estimate has left. Built from numbers Home already has, so the button costs no
// request until it is pressed.
function studyNowPlan(today, newCardEstimate, dueTotal) {
  var a = today.activity || { reviews: 0, newCards: 0 };
  var cap = state.maxReviewsPerDay;
  var reviewsLeft = cap === null || cap === undefined ? Infinity : Math.max(0, cap - a.reviews);
  // Cards the learner's "Which cards" choice leaves out ("Filtered out") are already missing from
  // the server's counts; hidden only says how many wait.
  var hidden = (state.cardLabels && state.cardLabels.hidden) || { due: 0, unseen: 0 };
  var reviews = Math.min(dueTotal, reviewsLeft);
  var est = newCardEstimate || { estimatedNewCards: 0, availableNewCards: 0 };
  var available = est.availableNewCards;
  return {
    hidden: hidden.due + hidden.unseen,
    reviews: reviews,
    newCards: Math.min(Math.max(0, est.estimatedNewCards - a.newCards), available),
    dueLeft: dueTotal - reviews,
    extra: Math.min(STUDY_NOW_EXTRA, available),
    uncapped: reviewsLeft === Infinity
  };
}

// An unfinished flashcard session, saved on this device after every grade so that closing
// the app (or iOS closing it in the background) loses nothing. It lasts until the day turns
// (the streak's UTC day), another session starts, or it is finished or dropped. Only card ids
// are kept; resuming reloads the cards, so an edit made meanwhile shows.
var RESUME_MIN_LEFT = 3;

function resumeKey() { return "fc-resume-" + (currentUser ? currentUser.id : "local"); }

function saveResumeSession() {
  var log = state.studySessionLog || {};
  var cards = state.studyCards || [];
  var mode = state.studyMode;
  var left = cards.filter(function(c) { return !log[c.id]; }).length;
  var ok = !state.cram && (mode === "flashcard" || mode === "flashcard-write") && state.studyScope &&
    left >= RESUME_MIN_LEFT && left < cards.length;
  try {
    if (!ok) { localStorage.removeItem(resumeKey()); return; }
    var scope = state.studyScope;
    localStorage.setItem(resumeKey(), JSON.stringify({
      v: 1, day: new Date().toISOString().slice(0, 10), mode: mode,
      ids: cards.map(function(c) { return c.id; }), log: log,
      newIds: Object.keys(state.studySessionNewSet || {}),
      lessonIds: scope.lessonIds, title: scope.title || "",
      lessons: (scope.lessons || []).map(function(l) { return { id: l.id, title: l.title }; }),
      sessionMs: state.sessionMs || 0
    }));
  } catch (_) {}
}

function clearResumeSession() {
  try { localStorage.removeItem(resumeKey()); } catch (_) {}
}

function readResumeSession() {
  var saved = null;
  try { saved = JSON.parse(localStorage.getItem(resumeKey()) || "null"); } catch (_) {}
  if (!saved || saved.v !== 1 || !Array.isArray(saved.ids) || !Array.isArray(saved.lessonIds)) return null;
  if (saved.day !== new Date().toISOString().slice(0, 10)) { clearResumeSession(); return null; }
  saved.left = saved.ids.filter(function(id) { return !saved.log[id]; }).length;
  return saved.left > 0 ? saved : null;
}

function resumeSessionHtml(today) {
  var saved = readResumeSession();
  if (!saved) return "";
  // The lessons say what it was; a Study now session's title is only "Study now".
  var name = saved.lessons.length === 1 ? saved.lessons[0].title :
    saved.lessons.length ? t("resume.lessons", { n: saved.lessons.length }) : saved.title;
  var ms = saved.left * ((today && today.medianMs && today.medianMs.flashcard) || ETA_FALLBACK_MS.flashcard);
  return '<button type="button" class="study-now" data-resume>' +
      '<span class="study-now-play" aria-hidden="true"></span>' +
      '<span class="study-now-lbl"><b>' + escHtml(t("resume.go", { n: saved.left })) + '</b>' +
      '<small>' + escHtml(name + " · " + (ms < 60000 ? t("studyNow.underMinute") : t("studyNow.minutes", { n: Math.round(ms / 60000) }))) + '</small></span></button>' +
    '<button type="button" class="study-now-drop" data-resume-drop>' + escHtml(t("resume.drop")) + '</button>';
}

function resumeStudySession(btn) {
  var saved = readResumeSession();
  if (!saved || btn.classList.contains("is-loading")) return;
  var from = getActiveScreen();
  btn.classList.add("is-loading");
  store.getBulkCards(saved.lessonIds).then(function(cards) {
    var byId = {};
    cards.forEach(function(c) { byId[c.id] = c; });
    var list = saved.ids.map(function(id) { return byId[id]; }).filter(Boolean);
    var log = {};
    list.forEach(function(c) { if (saved.log[c.id]) log[c.id] = saved.log[c.id]; });
    var index = list.findIndex(function(c) { return !log[c.id]; });
    if (index < 0) { clearResumeSession(); _refreshDashHeroCards(); showToast(t("resume.gone")); return; }
    var knownMap = {};
    list.forEach(function(c) { if (c.known !== null && c.known !== undefined) knownMap[c.id] = c.known === 1 || c.known === true; });
    return store.getDifficultyMap(list.map(function(c) { return c.id; })).then(function(statsMap) {
      if (getActiveScreen() !== from) return;
      state.studyScope = { lessonIds: saved.lessonIds, lessons: saved.lessons, returnScreen: from, title: saved.title };
      state.studyKnownMap = knownMap;
      state.studyStatsMap = statsMap;
      state.setupSnapshot = null;
      state.studyMode = saved.mode;
      state.cram = null;
      state.studyCards = list;
      state.studyIndex = index;
      state.studyFlipped = false;
      state.typeToCompare = saved.mode === "flashcard-write";
      state.studySessionLog = log;
      state.studySessionNewSet = {};
      (saved.newIds || []).forEach(function(id) { state.studySessionNewSet[id] = true; });
      store.markCardsSeen(list.map(function(c) { return c.id; }));
      startFlashcards();
      // After beginStudySession(), which zeroes it: the summary counts the time before too.
      state.sessionMs = saved.sessionMs || 0;
    });
  }).catch(function(err) {
    // The bulk load refuses the lot when one lesson was deleted: the session cannot come back.
    // Anything else (offline) leaves it saved for another try.
    if (err && err.status === 404) { clearResumeSession(); _refreshDashHeroCards(); showToast(t("resume.gone")); return; }
    showToast(t("setup.loadFailed"), "error");
  }).then(function() { btn.classList.remove("is-loading"); });
}

document.addEventListener("click", function(e) {
  var btn = e.target.closest("[data-resume]");
  if (btn) { resumeStudySession(btn); return; }
  if (e.target.closest("[data-resume-drop]")) { clearResumeSession(); _refreshDashHeroCards(); }
});

// Study now's two ways to go through the same cards. The choice is remembered in the account,
// so the phone and the laptop agree; flashcards stay the default for anyone who never picks.
var STUDY_NOW_MODES = ["flashcard", "quiz"];

function studyNowMode() { return state.studyNowMode === "quiz" ? "quiz" : "flashcard"; }

// One setting on the Study now settings screen: its name, a line on what it does, and its
// choices as pills, in the Preferences screen's own rows.
function studyNowPillsHtml(attr, role, label, hint, items) {
  // A two-way choice sits beside its label; a long list of kinds goes under it.
  return '<div class="pref-row' + (items.length > 3 ? ' pref-row-wrap' : '') + '"><div class="pref-label"><span class="form-label">' + escHtml(label) + '</span>' +
      (hint ? '<p class="pref-hint">' + escHtml(hint) + '</p>' : '') + '</div>' +
    '<div class="pill-group" role="' + (role === "checkbox" ? "group" : "radiogroup") + '" aria-label="' + escHtml(label) + '">' +
    items.map(function(it) {
      return '<button type="button" class="pill" role="' + role + '" ' + attr + '="' + escHtml(it[0]) + '" aria-checked="' + !!it[2] + '">' +
        escHtml(it[1]) + (it[3] == null ? '' : ' <span class="pill-badge">' + it[3] + '</span>') + '</button>';
    }).join("") + '</div></div>';
}

function studyNowModeHtml(mode) {
  return studyNowPillsHtml("data-study-now-mode", "radio", t("studyNow.modeLabel"), t("studyNow.modeHint"),
    STUDY_NOW_MODES.map(function(m) { return [m, t("studyNow." + m), m === mode]; }));
}

// "Which cards": the kinds of card (Definition, Proof...) and the style (Intuitive, Formal)
// KnowledgeApp labels its cards with, set on the Study now settings screen.
function studyNowFilter() { return state.studyNowFilter || { skip: [], style: null }; }

// The names a card is left out of study for by the Which cards choice ("Filtered out"): its
// style, or its kinds; null when it is studied. Mirrors studiedSql in server/lib/labels.js,
// which keeps these cards out of every count.
function notStudyingNames(card) {
  var l = card && card.labels;
  if (typeof l === "string") { try { l = JSON.parse(l); } catch (_) { l = null; } }
  if (!l || typeof l !== "object") return null;
  var f = studyNowFilter();
  if (f.style && l.style !== f.style) return [l.style || f.style];
  var kinds = Array.isArray(l.kinds) ? l.kinds : [];
  var skip = f.skip || [];
  return kinds.some(function(k) { return skip.indexOf(k) < 0; }) ? null : kinds;
}

function hasCardLabels() { return !!(state.cardLabels && state.cardLabels.kinds && state.cardLabels.kinds.length); }

function studyNowKindsText(f) {
  return f.skip.length ? (f.skip.length <= 2 ? t("studyNow.skipKinds", { names: f.skip.join(", ") }) : t("studyNow.skipCount", { n: f.skip.length })) : t("studyNow.allKinds");
}

// The settings screen. Every choice is on it at once, so no list opens inside another; the
// kinds and styles come from the cards, so a kind KnowledgeApp adds later shows up by itself.
function studyNowSettingsHtml() {
  var f = studyNowFilter(), labels = state.cardLabels || { kinds: [], styles: [] };
  var hidden = state.studyNowPlan && state.studyNowPlan.hidden;
  var which = hasCardLabels()
    ? '<h5 class="pref-sec">' + escHtml(t("studyNow.whichCards") + (hidden ? " · " + t("studyNow.hidden", { n: hidden }) : "")) + '</h5>' +
      '<div class="pref-card">' +
        studyNowPillsHtml("data-sn-style", "radio", t("studyNow.style"), t("studyNow.styleHint"),
          [["", t("studyNow.bothStyles"), !f.style]].concat(labels.styles.map(function(x) { return [x.name, x.name, f.style === x.name, x.n]; }))) +
        studyNowPillsHtml("data-sn-kind", "checkbox", t("studyNow.kinds"), t("studyNow.kindsHint"),
          labels.kinds.map(function(k) { return [k.name, k.name, f.skip.indexOf(k.name) < 0, k.n]; })) +
      '</div>'
    : '';
  return '<h5 class="pref-sec">' + escHtml(t("studyNow.secHow")) + '</h5>' +
    '<div class="pref-card">' + studyNowModeHtml(studyNowMode()) + studyNowFirstHtml(studyNowFirst()) + '</div>' + which;
}

function setStudyNowFilter(filter) {
  state.studyNowFilter = filter;
  // The server counts read the saved choice, so Home refreshes only once it is saved.
  state.studyNowFilterChanged = saveStudyNowPref("studyNowFilter", filter);
}

// Home's counts read the saved choice, so they are fetched again once it is saved.
function studyNowFilterApplied() {
  var saved = state.studyNowFilterChanged;
  state.studyNowFilterChanged = null;
  if (saved) saved.then(function() { renderHomeCharts(); });
  return !!saved;
}

function setStudyNowMode(mode) {
  if (STUDY_NOW_MODES.indexOf(mode) < 0 || mode === studyNowMode()) return;
  state.studyNowMode = mode;
  document.querySelectorAll("[data-study-now-mode]").forEach(function(b) {
    b.setAttribute("aria-checked", String(b.dataset.studyNowMode === mode));
  });
  document.querySelectorAll(".study-now[data-time-" + mode + "] .study-now-time").forEach(function(el) {
    el.textContent = el.closest(".study-now").getAttribute("data-time-" + mode);
  });
  saveStudyNowPref("studyNowMode", mode);
}

// Which half of Study now runs first. Reviews first is the default: an overdue card is the
// one closest to being forgotten. Learning first suits a day spent on a new class.
var STUDY_NOW_FIRSTS = ["review", "new"];

function studyNowFirst() { return state.studyNowFirst === "new" ? "new" : "review"; }

function studyNowFirstHtml(first) {
  return studyNowPillsHtml("data-study-now-first", "radio", t("studyNow.orderLabel"), t("studyNow.firstHint"),
    STUDY_NOW_FIRSTS.map(function(f) { return [f, t(f === "new" ? "studyNow.newFirst" : "studyNow.reviewFirst"), f === first]; }));
}

function setStudyNowFirst(first) {
  if (STUDY_NOW_FIRSTS.indexOf(first) < 0 || first === studyNowFirst()) return;
  state.studyNowFirst = first;
  document.querySelectorAll("[data-study-now-first]").forEach(function(b) {
    b.setAttribute("aria-checked", String(b.dataset.studyNowFirst === first));
  });
  saveStudyNowPref("studyNowFirst", first);
}

function saveStudyNowPref(key, value) {
  try {
    var cached = JSON.parse(localStorage.getItem("fc-preferences") || "{}");
    cached[key] = value;
    localStorage.setItem("fc-preferences", JSON.stringify(cached));
  } catch (_) {}
  if (IS_SERVER) {
    var body = {};
    body[key] = value;
    return fetch("/api/auth/preferences", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    }).catch(function() {});
  }
  return Promise.resolve();
}

// Under Study now: what is set, in one line, and the way to the settings screen.
function studyNowSettingsLinkHtml(plan) {
  var f = studyNowFilter(), parts = [];
  if (plan.reviews) parts.push(t("studyNow." + studyNowMode()));
  if (plan.reviews && plan.newCards) parts.push(t(studyNowFirst() === "new" ? "studyNow.newFirst" : "studyNow.reviewFirst"));
  if (hasCardLabels() && f.skip.length) parts.push(studyNowKindsText(f));
  if (f.style) parts.push(f.style);
  return '<div class="study-now-set">' + (parts.length ? '<span>' + escHtml(parts.join(" · ")) + '</span>' : '') +
    '<button type="button" class="study-now-set-link" data-sn-settings>' + escHtml(t("studyNow.settings")) + ' ›</button></div>';
}

// The settings are a screen of their own: in the hero they pushed the card down, and as
// chips they wrapped into a ragged second row. Learn priority is on it as the list itself.
function openStudySettings() {
  state.studySettingsFrom = getActiveScreen();
  document.getElementById("study-settings-body").innerHTML = studyNowSettingsHtml();
  var est = state._dashHeroData && state._dashHeroData.newCardEstimate;
  var many = !!(est && est.byClass && est.byClass.length > 1);
  document.getElementById("study-settings-order").classList.toggle("hidden", !many);
  showScreen("study-settings");
  if (many) fillStudyOrder(est);
}

function closeStudySettings() {
  showScreen(state.studySettingsFrom || "home");
  if (!studyNowFilterApplied()) _refreshDashHeroCards();
}

// A class with no new cards left is Completed and sinks below the rest, out of the drag:
// there is nothing left for its place to decide.
function studyOrderListHtml(classes, etas) {
  var row = function(c) {
    var done = !c.available;
    return '<li class="study-now-pick' + (done ? ' is-done' : '') + '" data-class-id="' + escHtml(c.id) + '">' +
      (done ? '<span class="sn-handle" aria-hidden="true"></span>' :
        '<button type="button" class="sn-handle" data-sn-handle aria-label="' + escHtml(t("studyNow.move", { name: c.name })) + '">' + ICON_GRIP + '</button>') +
      '<span class="sn-name">' + escHtml(c.name) + '</span>' +
      '<small>' + studyOrderEtaText(c, etas && etas[c.id], memoryDate) + '</small>' +
      (done ? '' : '<button type="button" class="sn-top" data-sn-top aria-label="' + escHtml(t("studyNow.toTop", { name: c.name })) + '" title="' + escHtml(t("studyNow.toTop", { name: c.name })) + '">' + ICON_TO_TOP + '</button>') +
      '</li>';
  };
  return classes.filter(function(c) { return c.available; }).map(row).join("") +
    classes.filter(function(c) { return !c.available; }).map(row).join("");
}

function fillStudyOrder(est) {
  document.getElementById("study-order-list").innerHTML = studyOrderListHtml(est.byClass);
  document.getElementById("study-order-saved").textContent = "";
  if (!IS_SERVER || !store.getClassEta) return;
  // Pace and time to master barely move within a sitting; the sheet is often opened a few times
  // while deciding, and the request seeks once per card.
  if (state._studyOrderEta && Date.now() - state._studyOrderEtaAt < 10 * 60000) { refreshStudyOrderEtas(); return; }
  state._studyOrderEta = null;
  // A late answer for a sheet since closed or reopened is dropped.
  var token = state._studyOrderEtaReq = (state._studyOrderEtaReq || 0) + 1;
  store.getClassEta().catch(function() { return null; }).then(function(eta) {
    if (!eta || token !== state._studyOrderEtaReq) return;
    if (getActiveScreen() !== "study-settings") return;
    state._studyOrderEta = eta;
    state._studyOrderEtaAt = Date.now();
    refreshStudyOrderEtas();
  });
}

// When each class should be Completed and Mastered (GET /stats/class-eta). Study now drains the
// order from the top, so a class is done once every class above it and itself are: their new
// cards, in order, at the learner's pace. It is then mastered masterDays after its last new card,
// and never before its learned cards can be (readyAt). Computed here so a drag moves the dates.
function studyOrderEtas(byClass, eta, nowSec) {
  var out = {};
  if (!eta || !eta.classes) return out;
  var info = {};
  eta.classes.forEach(function(c) { info[c.id] = c; });
  var pace = eta.pacePerDay || 0, lag = (eta.masterDays || 0) * 86400, cum = 0;
  byClass.forEach(function(c) {
    var i = info[c.id];
    if (!i) return;
    var ready = i.readyAt == null ? null : Math.max(i.readyAt, nowSec);
    if (c.available) {
      if (!pace) return;
      cum += c.available;
      // Today's session takes the first day's cards, so a class within today's pace is done today.
      var doneAt = nowSec + (Math.ceil(cum / pace) - 1) * 86400;
      out[c.id] = { doneAt: doneAt, masteredAt: Math.max(doneAt + lag, ready || 0), mastered: false };
    } else if (i.total > 0 && !i.unmastered) {
      out[c.id] = { mastered: true };
    } else if (ready != null) {
      out[c.id] = { masteredAt: ready, mastered: false };
    }
  });
  return out;
}

// The row's cells. Each keeps its words ("done", "new left") in a .sn-lbl: a phone shows them
// stacked under the name, while a wide screen hides them under a column heading and lines the
// values up as a table.
function studyOrderCell(cls, text, value) {
  var i = value == null ? -1 : text.indexOf(value);
  if (i < 0) return '<span class="' + cls + '">' + escHtml(text) + '</span>';
  var lbl = function(s) { return s ? '<span class="sn-lbl">' + escHtml(s) + '</span>' : ""; };
  return '<span class="' + cls + '">' + lbl(text.slice(0, i)) + escHtml(value) + lbl(text.slice(i + value.length)) + '</span>';
}

function studyOrderEtaText(c, e, fmt) {
  var mastered = function(at) { var d = fmt(at); return studyOrderCell("sn-eta sn-mast", t("studyNow.etaMastered", { date: d }), d); };
  if (!c.available) {
    if (e && e.mastered) return studyOrderCell("sn-n", t("studyNow.mastered"));
    return studyOrderCell("sn-n", t("studyNow.completed")) + (e && e.masteredAt ? mastered(e.masteredAt) : "");
  }
  var n = String(c.available), done = e && e.doneAt ? fmt(e.doneAt) : null;
  return studyOrderCell("sn-n", t("studyNow.newLeft", { n: c.available }), n) + (done
    ? studyOrderCell("sn-eta sn-done", t("studyNow.etaDone", { date: done }), done) + mastered(e.masteredAt) : "");
}

// Rewrites each row's small text in place: rebuilding the list would drop the handle's focus
// and any drag in progress.
function refreshStudyOrderEtas() {
  var est = state._dashHeroData && state._dashHeroData.newCardEstimate;
  if (!est || !est.byClass || !state._studyOrderEta) return;
  var etas = studyOrderEtas(est.byClass, state._studyOrderEta, Math.floor(Date.now() / 1000));
  var byId = {};
  est.byClass.forEach(function(c) { byId[c.id] = c; });
  document.querySelectorAll("#study-order-list li[data-class-id]").forEach(function(li) {
    var c = byId[li.dataset.classId], small = li.querySelector("small");
    if (c && small) small.innerHTML = studyOrderEtaText(c, etas[c.id], memoryDate);
  });
}

// The whole order to save: the dragged classes fill the places classes with new cards held,
// and a Completed class keeps its own place. Sending them at the bottom would lose where the
// user had it, and new cards synced into it later should bring it back there.
function studyOrderMerged(byClass, active) {
  var next = 0;
  return byClass.map(function(c) { return c.available ? active[next++] : c.id; });
}

document.addEventListener("click", function(e) {
  if (e.target.closest("[data-sn-settings]")) openStudySettings();
  if (e.target.closest("#btn-study-settings-back")) closeStudySettings();
  // A class far down a long list would take a long drag to reach the top.
  var top = e.target.closest("[data-sn-top]");
  if (top) {
    var li = top.closest("li"), list = li.parentNode;
    list.insertBefore(li, list.firstElementChild);
    saveStudyOrder(list);
    li.querySelector("[data-sn-handle]").focus({ preventScroll: true });
    li.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
});

// Every move is saved as it lands, so closing the screen any way keeps the order. Saves
// are chained: two quick moves must reach the server in the order they were made.
var studyOrderSaving = Promise.resolve();
function saveStudyOrder(list) {
  var est = state._dashHeroData && state._dashHeroData.newCardEstimate;
  if (!est) return;
  var active = [].filter.call(list.children, function(li) { return !li.classList.contains("is-done"); })
    .map(function(li) { return li.dataset.classId; });
  var order = studyOrderMerged(est.byClass, active);
  if (order.join("\n") === est.byClass.map(function(c) { return c.id; }).join("\n")) return;
  est.byClass.sort(function(a, b) { return order.indexOf(a.id) - order.indexOf(b.id); });
  refreshStudyOrderEtas();
  var savedNote = document.getElementById("study-order-saved");
  savedNote.textContent = "";
  studyOrderSaving = studyOrderSaving.then(function() { return store.setClassOrder(order); })
    .then(function() { savedNote.textContent = t("pref.saved") + " ✓"; })
    .catch(function() { showToast(t("studyNow.orderFailed"), "error"); });
  // Home's "Study order" sort reads sort_order from the cached list; mirror the server's rewrite.
  if (state.homeClasses) {
    var rest = state.homeClasses.filter(function(c) { return order.indexOf(c.id) < 0; })
      .sort(function(x, y) { return (x.sort_order || 0) - (y.sort_order || 0) || (x.created_at || 0) - (y.created_at || 0); });
    state.homeClasses.forEach(function(c) { var i = order.indexOf(c.id); if (i >= 0) c.sort_order = i; });
    rest.forEach(function(c, i) { c.sort_order = order.length + i; });
    if (state.currentClassSort === "study_order") _renderHomeClassList();
  }
  _refreshDashHeroCards();
}

// Drag by the handle, with a finger or a mouse; arrow keys on the handle do the same. Only
// among the classes still being learnt: Completed ones stay at the bottom.
function moveStudyNowRow(li, target, after) {
  if (!target || target === li || target.classList.contains("is-done")) return;
  target.parentNode.insertBefore(li, after ? target.nextSibling : target);
}

document.addEventListener("pointerdown", function(e) {
  var handle = e.target.closest && e.target.closest("[data-sn-handle]");
  if (!handle) return;
  e.preventDefault();
  var li = handle.closest("li");
  var list = li.parentNode;
  li.classList.add("is-dragging");
  // Listened for on the document, not captured on the handle: moving the row in the DOM
  // detaches the handle for a moment, and that releases a pointer capture mid-drag.
  function move(ev) {
    if (ev.pointerId !== e.pointerId) return;
    var rows = [].filter.call(list.children, function(r) { return r !== li && !r.classList.contains("is-done"); });
    for (var k = 0; k < rows.length; k++) {
      var box = rows[k].getBoundingClientRect();
      if (ev.clientY < box.top || ev.clientY > box.bottom) continue;
      moveStudyNowRow(li, rows[k], ev.clientY > box.top + box.height / 2);
      break;
    }
  }
  function up(ev) {
    if (ev.pointerId !== e.pointerId) return;
    li.classList.remove("is-dragging");
    saveStudyOrder(list);
    document.removeEventListener("pointermove", move);
    document.removeEventListener("pointerup", up);
    document.removeEventListener("pointercancel", up);
  }
  document.addEventListener("pointermove", move);
  document.addEventListener("pointerup", up);
  document.addEventListener("pointercancel", up);
});

document.addEventListener("keydown", function(e) {
  var handle = e.target.closest && e.target.closest("[data-sn-handle]");
  if (!handle || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
  e.preventDefault();
  var li = handle.closest("li");
  if (e.key === "ArrowUp") moveStudyNowRow(li, li.previousElementSibling, false);
  else moveStudyNowRow(li, li.nextElementSibling, true);
  handle.focus();
  saveStudyOrder(li.parentNode);
});


// The session skips Study Setup. It runs in two halves: reviews, most overdue first, in the
// chosen mode, and new cards, in course order, always as flashcards (the user quizzes to review
// and uses flashcards to learn). The half chosen to go first starts; the other is offered on its
// summary as a session of its own. With only one half there is nothing to choose.
function startStudyNow(btn) {
  if (btn.classList.contains("is-loading")) return;
  var parts = btn.dataset.studyNow.split(",");
  var from = getActiveScreen();
  btn.classList.add("is-loading");
  store.getStudyNowCards(parts[0] === "all" ? null : Number(parts[0]), Number(parts[1]), null, studyNowFilter()).then(function(res) {
    if (!res.cards.length) { showToast(t("studyNow.nothingLeft")); return; }
    // The lessons of the cards each one was mixed up with too, so quizMixRival can offer them.
    var lessonIds = Array.from(new Set(res.cards.map(function(c) { return c.lesson_id; }).concat(
      [].concat.apply([], res.cards.map(function(c) { return (c.mixed_with || []).map(function(m) { return m.lesson_id; }); })))));
    // Without it a quiz still runs, with fewer choices.
    var pool = store.getBulkCards(lessonIds).catch(function() { return []; });
    return Promise.all([store.getDifficultyMap(res.cards.map(function(c) { return c.id; })), pool]).then(function(loaded) {
      var statsMap = loaded[0];
      if (getActiveScreen() !== from) return;  // left while it loaded
      state.studyNowPool = loaded[1];
      var due = res.cards.filter(function(c) { return c.srs_due_at != null; });
      var fresh = res.cards.filter(function(c) { return c.srs_due_at == null; });
      var mode = studyNowMode();
      var first = !due.length ? "new" : !fresh.length ? "review" : studyNowFirst();
      var run = { reviews: due.length, fresh: fresh.length, first: first, mode: mode, phase: first };
      var next = due.length && fresh.length
        ? { cards: first === "new" ? due : fresh, lessons: res.lessons, statsMap: statsMap, run: run }
        : null;
      state.pendingStudyNowRun = run;
      launchStudyNowCards(first === "new" ? fresh : due, res.lessons, statsMap, from, first === "new" ? "flashcard" : mode);
      state.studyNowNext = next;
    });
  }).catch(function() {
    showToast(t("setup.loadFailed"), "error");
  }).then(function() { btn.classList.remove("is-loading"); });
}

function launchStudyNowCards(cards, lessons, statsMap, from, mode) {
  var lessonIds = {};
  cards.forEach(function(c) { lessonIds[c.lesson_id] = true; });
  lessons = lessons.filter(function(l) { return lessonIds[l.id]; });
  var knownMap = {};
  cards.forEach(function(c) {
    if (c.known !== null && c.known !== undefined) knownMap[c.id] = c.known === 1 || c.known === true;
  });
  state.studyScope = { lessonIds: lessons.map(function(l) { return l.id; }), lessons: lessons,
    returnScreen: from, title: t("studyNow.title") };
  state.studyKnownMap = knownMap;
  state.studyStatsMap = statsMap;
  state.setupSnapshot = null;
  launchStudy(cards, mode, "in-order");
}

// On the summary of Study now's first half: go on to the half it held back.
function setLearnNewButton(prefix) {
  var next = state.studyNowNext;
  var btn = document.getElementById("btn-" + prefix + "-learn-new");
  btn.classList.toggle("hidden", !next);
  var today = state.sessionTodayAtStart;
  var ms = next ? next.cards.length * ((today && today.medianMs && today.medianMs.flashcard) || ETA_FALLBACK_MS.flashcard) : 0;
  btn.textContent = !next ? "" :
    t(next.run.first === "new" ? "studyNow.reviewNext" : "studyNow.learnNew", { n: next.cards.length }) + " · " +
    (ms < 60000 ? t("studyNow.underMinute") : t("studyNow.minutes", { n: Math.round(ms / 60000) }));
  setResultsPrimary(prefix);
}

["results", "summary"].forEach(function(prefix) {
  document.getElementById("btn-" + prefix + "-learn-new").addEventListener("click", function() {
    var next = state.studyNowNext;
    if (!next) return;
    var phase = next.run.first === "new" ? "review" : "new";
    state.pendingStudyNowRun = Object.assign({}, next.run, { phase: phase });
    launchStudyNowCards(next.cards, next.lessons, next.statsMap, state.studyScope ? state.studyScope.returnScreen : "home",
      phase === "new" ? "flashcard" : next.run.mode);
  });
});

document.addEventListener("click", function(e) {
  var modeBtn = e.target.closest("[data-study-now-mode]");
  if (modeBtn) { setStudyNowMode(modeBtn.dataset.studyNowMode); return; }
  var firstBtn = e.target.closest("[data-study-now-first]");
  if (firstBtn) {
    setStudyNowFirst(firstBtn.dataset.studyNowFirst);
    // Home's halves stay put: only the outline and First / Then move.
    if (firstBtn.closest(".ritual")) firstBtn.parentNode.querySelectorAll(".ritual-half").forEach(function(h) {
      h.classList.toggle("is-first", h === firstBtn);
      h.querySelector(".ritual-half-when").textContent = t(h === firstBtn ? "hero.first" : "hero.then");
    });
    return;
  }
  var kind = e.target.closest("[data-sn-kind]");
  if (kind) {
    var f = studyNowFilter(), name = kind.dataset.snKind;
    var skip = f.skip.indexOf(name) < 0 ? f.skip.concat(name) : f.skip.filter(function(k) { return k !== name; });
    setStudyNowFilter({ skip: skip, style: f.style });
    kind.setAttribute("aria-checked", String(skip.indexOf(name) < 0));
    return;
  }
  var style = e.target.closest("[data-sn-style]");
  if (style) {
    setStudyNowFilter({ skip: studyNowFilter().skip, style: style.dataset.snStyle || null });
    style.parentNode.querySelectorAll("[data-sn-style]").forEach(function(b) { b.setAttribute("aria-checked", String(b === style)); });
    return;
  }
  if (e.target.closest("[data-sn-clear]")) {
    setStudyNowFilter({ skip: [], style: null });
    studyNowFilterApplied();
    return;
  }
  var btn = e.target.closest("[data-study-now]");
  if (btn) { startStudyNow(btn); return; }
  if (e.target.closest("[data-new-class]")) document.getElementById("btn-new-class").click();
  else if (e.target.closest("[data-new-lesson]")) document.getElementById("btn-new-lesson").click();
});

function heroStudyTimeTile(studyTime, on, today) {
  var st = studyTime || { totalMs: 0, avgDailyMs: 0, minDailyMs: 0, maxDailyMs: 0 };
  var trio = [["studyTime", st.totalMs, "hero.total"], ["minDaily", st.minDailyMs, "hero.shortest"], ["maxDaily", st.maxDailyMs, "hero.longest"]]
    .filter(function(x) { return on(x[0]); })
    .map(function(x) { return '<div><b>' + escHtml(formatStudyDuration(x[1])) + '</b><span>' + escHtml(t(x[2])) + '</span></div>'; });
  if (!on("avgDaily") && !trio.length) return null;
  var hint = _dashMetricHint("studyTime", studyTime, null);
  return '<section class="dash-tile" title="' + escHtml(hint) + '">' +
    '<h3 class="dash-tile-h">' + escHtml(st.windowDays ? t("hero.lastDays", { n: st.windowDays }) : t("stat.allTime")) + '</h3>' +
    (on("avgDaily") ? '<div class="dash-tile-big"><span class="dash-tile-num">' + escHtml(formatStudyDuration(st.avgDailyMs)) + '</span>' +
      '<span class="dash-tile-unit">' + escHtml(t("hero.perDay")) + '</span></div>' : '') +
    studySparkline(st.daily, st.avgDailyMs, !st.windowDays) +
    (today && today.activity ? '<div class="dash-hero-countdown">' + escHtml(t("hero.studiedToday", { time: formatStudyDuration(today.activity.studyMs) })) + '</div>' : '') +
    (trio.length ? '<div class="dash-trio">' + trio.join('') + '</div>' : '') +
  '</section>';
}

// Daily study minutes as a line over an area, today as a dot, and dashed the rolling 30-day
// mean each day was measured against (a flat average from an older server). Days without
// study are drawn at zero: the dips are the information.
function studySparkline(daily, avgMs, allTime) {
  if (!Array.isArray(daily) || daily.length < 2) return '';
  var w = 300, h = 56, pad = 4;
  var rolling = daily.every(function(d) { return typeof d.avgMs === "number"; });
  var max = Math.max.apply(null, daily.map(function(d) { return Math.max(d.ms, rolling ? d.avgMs : 0); }).concat([rolling ? 0 : avgMs || 0, 1]));
  function y(ms) { return (h - pad - (ms / max) * (h - 2 * pad)).toFixed(1); }
  var pts = daily.map(function(d, i) { return (i * w / (daily.length - 1)).toFixed(1) + " " + y(d.ms); });
  var line = "M" + pts.join(" L");
  var last = pts[pts.length - 1].split(" ");
  return '<svg class="dash-spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" role="img" aria-label="' +
      escHtml(t("hero.sparkLabel", { n: daily.length })) + '">' +
    '<path class="dash-spark-area" d="' + line + ' L' + w + ' ' + h + ' L0 ' + h + ' Z"/>' +
    (rolling
      ? '<path class="dash-spark-avg" d="M' + daily.map(function(d, i) { return (i * w / (daily.length - 1)).toFixed(1) + " " + y(d.avgMs); }).join(" L") + '"/>'
      : avgMs > 0 ? '<line class="dash-spark-avg" x1="0" x2="' + w + '" y1="' + y(avgMs) + '" y2="' + y(avgMs) + '"/>' : '') +
    '<path class="dash-spark-line" d="' + line + '"/>' +
    '<circle class="dash-spark-dot" cx="' + last[0] + '" cy="' + last[1] + '" r="3"/>' +
  '</svg>' +
  (allTime ? '<div class="dash-spark-note">' + escHtml(t("hero.sparkLabel", { n: daily.length })) + '</div>' : '');
}

var GOAL_RING_R = 22;

// Home's stats arrive with one entrance: bars fill, the ring draws, done days pop (CSS, keyed
// on .is-entering) and the big numbers count up. Only renderHomeCharts plays it -- a metrics
// config rerender swaps the card in place and stays still, so changing a setting does not
// replay a show. Reduced motion gets the final state at once.
function playHomeEntrance(grid) {
  var hero = grid.querySelector(".dash-hero-card");
  if (!hero) return;
  hero.classList.add("is-entering");
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  hero.querySelectorAll(".dash-tile-num, .goal-ring text").forEach(countUpNumber);
  goalSparkOnce(hero);
}

// Whole numbers only: a duration or the ring's tick is left as it is.
function countUpNumber(el) {
  var end = Number(el.textContent);
  if (!(end > 1) || end % 1 !== 0) return;
  var start = performance.now(), ms = 700;
  el.textContent = "0";
  function step(now) {
    var p = Math.min((now - start) / ms, 1);
    el.textContent = String(Math.round(end * (1 - Math.pow(1 - p, 3))));
    if (p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

// Meeting the goal is celebrated once a day; every later visit that day shows the green
// ring alone, or the burst becomes wallpaper.
function goalSparkOnce(hero) {
  // The Dashboard's ring, or Home's goal bar (homeRitualCard), whose burst sits at its middle.
  var ring = hero.querySelector(".goal-ring.met"), bar = hero.querySelector(".ritual-goal.is-met");
  if (!ring && !bar) return;
  var day = new Date().toDateString();
  try {
    if (localStorage.getItem("fc-goal-spark-day") === day) return;
    localStorage.setItem("fc-goal-spark-day", day);
  } catch (_) { /* storage blocked: celebrate anyway */ }
  var burst = document.createElement("span");
  burst.className = "goal-spark";
  burst.setAttribute("aria-hidden", "true");
  for (var i = 0; i < 8; i++) {
    var dot = document.createElement("i");
    dot.style.setProperty("--a", (i * 45) + "deg");
    burst.appendChild(dot);
  }
  if (ring) ring.parentNode.insertBefore(burst, ring); else bar.appendChild(burst);
  setTimeout(function() { burst.remove(); }, 1200);
}

function dailyGoalRing(done, goal) {
  var c = 2 * Math.PI * GOAL_RING_R;
  var offset = c * (1 - Math.min(done / goal, 1));
  return '<svg class="goal-ring' + (done >= goal ? ' met' : '') + '" viewBox="0 0 56 56" aria-hidden="true">' +
    '<circle class="goal-ring-track" cx="28" cy="28" r="' + GOAL_RING_R + '"/>' +
    '<circle class="goal-ring-arc" cx="28" cy="28" r="' + GOAL_RING_R + '" style="stroke-dasharray:' + c.toFixed(2) +
      ';stroke-dashoffset:' + offset.toFixed(2) + ';--ring-c:' + c.toFixed(2) + '"/>' +
    '<text x="28" y="28">' + (done >= goal ? "✓" : done) + '</text>' +
  '</svg>';
}

function weekdayLabel(day) {
  try {
    return new Date(day + "T00:00:00Z").toLocaleDateString(appLocale(),
      { weekday: "short", timeZone: "UTC" });
  } catch (_) { return day.slice(5); }
}

// A fall is shown in grey, never red: a lighter week is not a mistake.
function weekRecapDelta(cur, prev, percent) {
  var diff = cur - prev;
  if (!diff) return '<span class="recap-delta">' + escHtml(t("recap.same")) + '</span>';
  var text = percent && prev > 0 ? Math.abs(Math.round(diff / prev * 100)) + "%" : String(Math.abs(diff));
  return '<span class="recap-delta' + (diff > 0 ? ' is-up' : '') + '">' + (diff > 0 ? "+" : "−") + escHtml(text) + '</span>';
}

function weekRecapHtml(r) {
  var dots = r.days.map(function(on, i) {
    var day = new Date(Date.parse(r.week + "T00:00:00Z") + i * 86400000).toISOString().slice(0, 10);
    var label = weekdayLabel(day);
    return '<div class="dash-week-day" role="listitem" aria-label="' + escHtml(label + ": " + t(on ? "week.done" : "week.missed")) + '">' +
      '<span class="dash-week-name">' + escHtml(label) + '</span>' +
      '<span class="dash-week-dot is-' + (on ? 'done' : 'missed') + '">' + (on ? "✓" : "") + '</span></div>';
  }).join("");
  function num(value, label, delta) {
    return '<div class="recap-num"><b>' + escHtml(String(value)) + '</b><small>' + escHtml(label) + '</small>' + delta + '</div>';
  }
  return '<h3 class="recap-title" id="week-recap-title">' + escHtml(t("recap.title", { n: r.studyDays })) + '</h3>' +
    '<div class="dash-week" role="list">' + dots + '</div>' +
    '<div class="recap-nums">' +
      num(r.studyDays + "/7", t("recap.days"), weekRecapDelta(r.studyDays, r.prev.studyDays, false)) +
      num(r.answers, t("recap.answers"), weekRecapDelta(r.answers, r.prev.answers, true)) +
      num(r.newCards, t("recap.newCards"), weekRecapDelta(r.newCards, r.prev.newCards, false)) +
    '</div>' +
    '<p class="recap-vs">' + escHtml(t("recap.vs")) + '</p>' +
    (r.topClass ? '<div class="recap-top"><b>' + escHtml(t("recap.top", { name: r.topClass.name })) + '</b>' +
      '<small>' + escHtml(t("recap.topSub", { answers: r.topClass.answers, newCards: r.topClass.newCards })) + '</small></div>' : '');
}

// Once per page load, on Home, with no other dialog open. Closing it any way marks the week
// seen on the account, so it does not come back on this or another device.
function maybeShowWeekRecap() {
  if (!IS_SERVER || state.weekRecapChecked) return;
  state.weekRecapChecked = true;
  store.getWeekRecap().then(function(r) {
    if (!r || r.seen || !r.studyDays) return;
    if (getActiveScreen() !== "home" || modalStack.length) return;
    state.weekRecapWeek = r.week;
    document.getElementById("week-recap-body").innerHTML = weekRecapHtml(r);
    openModal("week-recap");
  }).catch(function() {});
}


// Re-renders any already-rendered hero card(s) in place from the last data used to build
// them, so saving the metrics config updates the board immediately without a network refetch.
function _refreshDashHeroCards() {
  var hero = state._dashHeroData && document.querySelector("#home-summary-grid .dash-hero-card");
  if (hero) {
    var wrap = document.createElement("div");
    var d = state._dashHeroData;
    wrap.innerHTML = homeRitualCard(d.streak, d.studyTime, d.summary, d.newCardEstimate, d.today);
    hero.replaceWith(wrap.firstElementChild);
  }
  renderDashStudyTime();
}

// The Dashboard's study-time tile lives in the Charts tab, under the same metric settings.
function renderDashStudyTime() {
  var card = document.getElementById("dash-studytime-card");
  if (!card || !state._dashStudyTime) return;
  var config = Object.assign({}, DEFAULT_DASH_METRIC_CONFIG, state.dashMetricConfig);
  var tile = heroStudyTimeTile(state._dashStudyTime, function(key) { return config[key] !== "hidden"; });
  card.innerHTML = tile || '';
  card.classList.toggle("hidden", !tile);
}

// Keeps any rendered streak countdown(s) fresh. A single interval started once at
// script load rather than per-render/per-navigation — screens here are shown via
// CSS class toggling (see getActiveScreen()), not mount/unmount, so there's no
// teardown hook to pair a start/stop with. Each tick just re-queries the DOM for
// whatever countdown element(s) currently exist and is a no-op when none are
// mounted, so it's safe to run indefinitely without ever leaking or duplicating.
function _updateStreakCountdowns() {
  var els = document.querySelectorAll('.dash-hero-countdown[data-countdown="streak"]');
  if (!els.length) return;
  var text = _streakResetCountdownText();
  els.forEach(function(el) { el.textContent = text; });
}
setInterval(_updateStreakCountdowns, 60000);


function diffBar(name, count, total, color) {
  var pct = total > 0 ? (count / total * 100) : 0;
  return '<div class="diff-bar-row">' +
    '<span class="diff-bar-name">' + name + '</span>' +
    '<div class="diff-bar-track"><div class="diff-bar-fill" style="transform:' + scaleXStyle(pct / 100) + ';background:' + color + '"></div></div>' +
    '<span class="diff-bar-count">' + count + '</span>' +
  '</div>';
}

function setStatsPanelContent(panel, html) {
  var historyPanel = document.getElementById("stats-history-panel");
  var keepHistory = historyPanel && historyPanel.parentElement === panel;
  if (keepHistory) historyPanel.remove();
  panel.innerHTML = html;
  if (keepHistory) panel.insertBefore(historyPanel, panel.firstChild);
}

function resetStatsPanel(panel) {
  setStatsPanelContent(panel, "");
}

var statsListRequestId = 0;
function renderStatsHardest(type, id) {
  var panel = document.getElementById("stats-hardest");
  var requestId = statsListRequestId;
  var scope = { type: type, id: id };
  store.getHardestCards({ scope: scope, limit: 30 }).then(function(items) {
    if (requestId !== statsListRequestId) return;
    if (items.length === 0) {
      setStatsPanelContent(panel, '<div class="empty-state"><p>' + t("stats.noAttemptedCards") + '</p></div>');
      return;
    }
    resetStatsPanel(panel);
    items.forEach(function(item) { panel.appendChild(buildStatsCardEl(item.card, item.stats)); });
  });
}

function renderStatsAll(type, id) {
  var panel = document.getElementById("stats-all");
  var requestId = statsListRequestId;

  if (IS_SERVER) {
    // Chronological (most-recently-attempted first) — distinct from the Hardest Cards
    // tab's difficulty sort, which this tab used to silently reuse.
    store.getHardestCards({ scope: { type: type, id: id }, limit: 9999, sort: "recent" }).then(function(items) {
      if (requestId !== statsListRequestId) return;
      if (items.length === 0) {
        setStatsPanelContent(panel, '<div class="empty-state"><p>' + t("stats.noAttemptedCards") + '</p></div>');
        return;
      }
      resetStatsPanel(panel);
      items.forEach(function(item) { panel.appendChild(buildStatsCardEl(item.card, item.stats)); });
    });
    return;
  }

  var cardsPromise = type === "lesson"
    ? store.getCards(id)
    : store.getLessons(id).then(function(lessons) {
        return Promise.all(lessons.map(function(l) { return store.getCards(l.id); }))
          .then(function(all) { return all.reduce(function(a,c){return a.concat(c);},[]); });
      });

  var allAttempts = JSON.parse(localStorage.getItem("fc-attempts") || "[]");
  cardsPromise.then(function(cards) {
    if (requestId !== statsListRequestId) return;
    var attempted = cards.filter(function(c) {
      return allAttempts.some(function(a) { return a.card_id === c.id; });
    });
    if (attempted.length === 0) {
      setStatsPanelContent(panel, '<div class="empty-state"><p>' + t("stats.noAttemptedCards") + '</p></div>');
      return;
    }
    resetStatsPanel(panel);
    attempted.forEach(function(card) {
      var ca = allAttempts.filter(function(a) { return a.card_id === card.id; });
      var stats = computeStats(ca);
      panel.appendChild(buildStatsCardEl(card, stats));
    });
  });
}

function buildStatsCardEl(card, stats) {
  var item = document.createElement("div");
  item.className = "stats-card-item";
  var qEl = document.createElement("div");
  var aEl = document.createElement("div");
  qEl.className = "stats-card-q";
  aEl.className = "stats-card-a";
  if (card.format === "term-def") {
    renderLatex(card.data.term, qEl);
    renderLatex(card.data.def,  aEl);
  } else if (card.format === "true-false") {
    renderLatex(card.data.statement, qEl);
    aEl.textContent = card.data.correct === "true" ? t("common.true") : t("common.false");
  } else if (card.format === "image-def") {
    qEl.textContent = t("card.imagePlaceholder");
    renderLatex(card.data.def, aEl);
  } else if (card.format === "cloze" || card.format === "gapfill") {
    renderCloze(card.data.text, qEl, false, card.format === "gapfill");
    renderLatex(clozeAnswer(card.data.text, card.format === "gapfill"), aEl);
  } else {
    renderLatex(card.data.question, qEl);
    renderLatex(card.data.correct,  aEl);
  }
  var header = document.createElement("div");
  header.className = "stats-card-header";
  header.appendChild(qEl);
  var pill = document.createElement("span");
  pill.className = "diff-pill " + stats.level;
  pill.textContent = difficultyLabel(stats.level);
  header.appendChild(pill);
  item.appendChild(header);
  item.appendChild(aEl);
  var acc = document.createElement("div");
  acc.className = "stats-accuracy";
  acc.textContent = t("stats.correctOutOfPct", {
    correct: stats.correct, total: stats.total,
    pct: (stats.total > 0 ? Math.round(stats.correct / stats.total * 100) : 0)
  });
  item.appendChild(acc);
  if (IS_SERVER && card.id) {
    var historyBtn = document.createElement("button");
    historyBtn.type = "button";
    historyBtn.className = "btn btn-sm btn-ghost stats-history-btn";
    historyBtn.textContent = t("stats.reviewHistory");
    var cardId = card.id;
    historyBtn.addEventListener("click", function() { renderCardHistory(cardId); });
    item.appendChild(historyBtn);
  }
  return item;
}

var cardHistoryRequestId = 0;
function renderCardHistory(cardId) {
  var panel = document.getElementById("stats-hardest").classList.contains("active")
    ? document.getElementById("stats-hardest") : document.getElementById("stats-all");
  var requestId = ++cardHistoryRequestId;
  var historyPanel = document.getElementById("stats-history-panel");
  if (!historyPanel) {
    historyPanel = document.createElement("div");
    historyPanel.id = "stats-history-panel";
    historyPanel.className = "stats-history-panel";
  }
  if (historyPanel.parentElement !== panel) panel.insertBefore(historyPanel, panel.firstChild);
  historyPanel.textContent = t("common.loadingEllipsis");
  store.getCardHistory(cardId).then(function(result) {
    if (requestId !== cardHistoryRequestId) return;
    var card = result.card;
    var promptEl = document.createElement("div");
    promptEl.className = "stats-card-q";
    var data = typeof card.data === "string" ? JSON.parse(card.data) : card.data;
    if (card.format === "term-def") renderLatex(data.term, promptEl);
    else if (card.format === "true-false") renderLatex(data.statement, promptEl);
    else if (card.format === "image-def") promptEl.textContent = t("card.imagePlaceholder");
    else if (card.format === "cloze" || card.format === "gapfill") renderCloze(data.text, promptEl, false, card.format === "gapfill");
    else renderLatex(data.question || "", promptEl);
    historyPanel.innerHTML = "";
    var heading = document.createElement("div");
    heading.className = "stats-history-heading";
    heading.textContent = t("stats.reviewHistory");
    historyPanel.appendChild(heading);
    historyPanel.appendChild(promptEl);
    if (result.hasMore) {
      var omitted = document.createElement("div");
      omitted.className = "dash-empty-note";
      omitted.textContent = t("stats.historyOlderOmitted", { n: result.attempts.length });
      historyPanel.appendChild(omitted);
    }
    if (!result.attempts.length) {
      var empty = document.createElement("div");
      empty.className = "dash-empty-note";
      empty.textContent = t("stats.noReviewHistory");
      historyPanel.appendChild(empty);
      return;
    }
    var list = document.createElement("div");
    list.className = "stats-history-list";
    result.attempts.slice().reverse().forEach(function(attempt) {
      var row = document.createElement("div");
      row.className = "stats-history-row";
      var date = new Date(attempt.created_at * 1000);
      var grade = attempt.grade === "hard" ? t("dashboard.gradeHard")
        : attempt.grade === "medium" ? t("dashboard.gradeMedium")
        : attempt.grade === "easy" ? t("dashboard.gradeEasy")
        : attempt.grade == null && attempt.source !== "quiz" ? (attempt.correct ? "—" : t("dashboard.gradeAgain"))
        : attempt.grade == null ? t("stats.notApplicable")
        : t("dashboard.gradeUngraded");
      var duration = attempt.duration_ms == null ? "—" : attempt.duration_ms < 60000
        ? t("unit.s", { n: Math.round(attempt.duration_ms / 1000) }) : formatStudyDuration(attempt.duration_ms);
      row.textContent = date.toLocaleString(appLocale()) + " · " +
        (attempt.correct ? t("stats.correct") : t("stats.incorrect")) + " · " +
        t("stats.mode." + attempt.source) + " · " + grade + " · " + duration;
      list.appendChild(row);
    });
    historyPanel.appendChild(list);
  }).catch(function() {
    if (requestId === cardHistoryRequestId) historyPanel.textContent = t("common.networkError");
  });
}

// Stats tab switching
function setStatsTab(name) {
  document.querySelectorAll(".stats-tabs .tab").forEach(function(t) {
    t.classList.toggle("active", t.dataset.tab === name);
    t.setAttribute("aria-selected", String(t.dataset.tab === name));
  });
  document.querySelectorAll(".stats-panel").forEach(function(p) { p.classList.toggle("active", p.id === "stats-" + name); });
}
document.querySelectorAll(".stats-tabs .tab").forEach(function(tab) {
  tab.addEventListener("click", function() { setStatsTab(this.dataset.tab); });
});

document.getElementById("btn-stats-back").addEventListener("click", function() {
  var from = state.statsFrom;
  state.statsFrom = null;
  if (from && from.screen && from.screen !== "stats") {
    showScreen(from.screen);
    window.scrollTo(0, from.scrollY);
    return;
  }
  if (state.currentLesson) {
    showScreen("lesson");
  } else if (state.currentClass) {
    showScreen("class");
  } else {
    showScreen("home");
  }
});

/* ============================
   DASHBOARD
   ============================ */

var dashboardAnalyticsRequestId = 0;
var dashboardPeriodRequestId = 0;
function renderDashboard() {
  dashboardAnalyticsRequestId++;
  dashboardPeriodRequestId++;
  var requestId = dashboardAnalyticsRequestId;
  var periodRequestId = dashboardPeriodRequestId;
  var loadEl  = document.getElementById("dash-loading");
  var errEl   = document.getElementById("dash-error");
  loadEl.classList.remove("hidden");
  errEl.classList.add("hidden");
  ["dash-chart-kpis","dash-trend-wrap","dash-newcards-trend-wrap","dash-srs-wrap","dash-future-due-wrap","dash-retention-wrap","dash-grade-wrap","dash-reviewtime-wrap",
   "dash-studytime-card"].forEach(function(id) {
    document.getElementById(id).innerHTML = "";
  });

  // Isolated .catch so a new-card-estimate failure can't blank out the rest of the dashboard.
  var newCardEstimatePromise = store.getNewCardEstimate().catch(function() { return null; });
  Promise.all([store.getDashboard(state.studyTimeWindowDays), store.getAnalytics(state.dashPeriod), store.getSrsDistribution(state.dashPeriod), store.getFutureDue(), newCardEstimatePromise]).then(function(results) {
    if (requestId !== dashboardAnalyticsRequestId) return;
    if (periodRequestId !== dashboardPeriodRequestId) { renderDashboard(); return; }
    var d = results[0], analytics = results[1], srs = results[2], futureDue = results[3], newCardEstimate = results[4];
    var days = analytics.days || state.dashPeriod || 60;
    loadEl.classList.add("hidden");

    state.studyNowDue = dueTotal(d.dueForReview);
    state.studyNowDueLessons = d.dueForReview || [];
    state._dashStudyTime = d.studyTime;
    renderDashStudyTime();

    // Charts (from analytics)
    state.dashFutureDue = futureDue;
    state.dashSrs = srs;
    renderStudyCharts(analytics);
    renderYearOfStudy(true);
    renderSrsDistribution(srs, document.getElementById("dash-srs-wrap"));
    var futureDueTitle = document.getElementById("dash-future-due-title");
    if (futureDueTitle) futureDueTitle.textContent = t("dashboard.futureDue", { n: futureDue.windowDays });
    renderFutureDue(futureDue, document.getElementById("dash-future-due-wrap"));
  }).catch(function() {
    if (requestId !== dashboardAnalyticsRequestId) return;
    if (periodRequestId !== dashboardPeriodRequestId) { renderDashboard(); return; }
    loadEl.classList.add("hidden");
    errEl.classList.remove("hidden");
  });
}

function redrawDashCharts() {
  if (state.dashAnalytics) renderStudyCharts(state.dashAnalytics);
  if (state.dashYear) renderYearOfStudy(false);
  if (state.dashSrs) renderSrsDistribution(state.dashSrs, document.getElementById("dash-srs-wrap"));
  if (state.dashFutureDue) renderFutureDue(state.dashFutureDue, document.getElementById("dash-future-due-wrap"));
}

function openDashboard() {
  renderDashboard();
  showScreen("dashboard");
}

document.getElementById("btn-dashboard-back").addEventListener("click", function() {
  dashboardAnalyticsRequestId++;
  dashboardPeriodRequestId++;
  showScreen("home");
});

(function initDashPeriodPills() {
  var bar = document.getElementById("dash-period-bar");
  if (!bar) return;
  function updatePills() {
    bar.querySelectorAll(".pill").forEach(function(btn) {
      btn.classList.toggle("active", parseInt(btn.dataset.period, 10) === state.dashPeriod);
    });
  }
  updatePills();
  bar.addEventListener("click", function(e) {
    var btn = e.target.closest(".pill");
    if (!btn) return;
    state.dashPeriod = parseInt(btn.dataset.period, 10);
    var requestId = ++dashboardPeriodRequestId;
    try { localStorage.setItem("fc-dash-period", state.dashPeriod); } catch (_) {}
    updatePills();
    document.getElementById("dash-trend-wrap").innerHTML = "";
    document.getElementById("dash-newcards-trend-wrap").innerHTML = "";
    document.getElementById("dash-srs-wrap").innerHTML = "";
    document.getElementById("dash-retention-wrap").innerHTML = "";
    document.getElementById("dash-grade-wrap").innerHTML = "";
    document.getElementById("dash-reviewtime-wrap").innerHTML = "";
    store.getSrsDistribution(state.dashPeriod).then(function(srs) {
      if (requestId !== dashboardPeriodRequestId) return;
      state.dashSrs = srs;
      renderSrsDistribution(srs, document.getElementById("dash-srs-wrap"));
    }).catch(function() {
      if (requestId !== dashboardPeriodRequestId) return;
      document.getElementById("dash-srs-wrap").textContent = t("common.networkError");
    });
    store.getAnalytics(state.dashPeriod).then(function(analytics) {
      if (requestId !== dashboardPeriodRequestId) return;
      var days = analytics.days || state.dashPeriod;
      renderStudyCharts(analytics);
    }).catch(function() {
      if (requestId !== dashboardPeriodRequestId) return;
      ["dash-trend-wrap", "dash-newcards-trend-wrap", "dash-retention-wrap", "dash-grade-wrap", "dash-reviewtime-wrap"].forEach(function(id) {
        document.getElementById(id).textContent = t("common.networkError");
      });
    });
  });
}());

// Dashboard accuracy per week, as a line: accuracy is a rate, so a bar's length would claim
// a quantity. The Stats screen's lesson/class trend keeps renderAccuracyTrend's rows.
function renderRetentionTrend(rows, wrap, maxWeeksAgo, days) {
  if (!wrap) return;
  var map = {};
  (rows || []).forEach(function(r) { map[r.weeks_ago] = r; });
  var weeks = chartWeeks(maxWeeksAgo);
  var pcts = weeks.map(function(w) { var r = map[w]; return r && r.total > 0 ? Math.round((r.correct || 0) / r.total * 100) : null; });
  var known = pcts.filter(function(p) { return p != null; });
  // The window is the last few weeks: older answers exist for a class studied months ago,
  // and "No attempted cards yet" beside "Attempted: 5" read as a bug.
  if (!known.length) {
    wrap.innerHTML = '<div class="dash-empty-note">' + t("dashboard.noAnswersIn", { n: days }) + '</div>';
    return;
  }
  var lo = Math.max(0, Math.min(90, Math.floor((Math.min.apply(null, known) - 5) / 10) * 10));
  wrap.innerHTML = chartLineSvg({
    width: chartWidth(wrap), labels: weeks.map(chartWeekLabel), values: pcts, min: lo, max: 100, cls: "accuracy",
    ticks: [lo, (lo + 100) / 2, 100], fmt: function(v) { return Math.round(v) + "%"; },
    titles: weeks.map(function(w, i) { var r = map[w]; return chartWeekTitle(w) + ": " + (r && r.total > 0 ? pcts[i] + "% (" + r.correct + "/" + r.total + ")" : "—"); })
  });
}

// Answers in the window grouped the way the grade split reads: Again first, then the
// flashcard grades in order, then quiz answers and answers marked known without a grade.
function gradeSegments(rows) {
  var counts = {};
  (rows || []).forEach(function(r) {
    var key;
    if (r.source === "quiz") key = r.correct ? "quiz:correct" : "quiz:incorrect";
    else if (!r.correct) key = "again";
    else if (r.grade === "hard" || r.grade === "medium" || r.grade === "easy") key = r.grade;
    else key = "ungraded";
    counts[key] = (counts[key] || 0) + r.cnt;
  });
  return ["again", "hard", "medium", "easy", "quiz:correct", "quiz:incorrect", "ungraded"].filter(function(k) { return counts[k] > 0; }).map(function(key) {
    var label = key === "again" ? t("dashboard.gradeAgain")
      : key === "hard" ? t("dashboard.gradeHard")
      : key === "medium" ? t("dashboard.gradeMedium")
      : key === "easy" ? t("dashboard.gradeEasy")
      : key === "ungraded" ? t("dashboard.gradeUngraded")
      : t("dashboard.gradeQuiz") + " · " + (key.slice(5) === "correct" ? t("stats.correct") : t("stats.incorrect"));
    return { key: key, cls: key.replace(":", "-"), label: label, cnt: counts[key] };
  });
}

// Bucket 0 is today: the server groups cards due later today and cards already due or
// overdue under today's date.
function futureDueBuckets(data) {
  var map = {};
  (data.days || []).forEach(function(r) { map[r.day] = r.cnt; });
  var now = new Date();
  var buckets = [];
  for (var i = 0; i <= data.windowDays; i++) {
    var d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + i));
    buckets.push({ n: i, cnt: map[d.toISOString().slice(0, 10)] || 0 });
  }
  return buckets;
}

var studyChartResizeTimer = null;
window.addEventListener("resize", function() {
  clearTimeout(studyChartResizeTimer);
  studyChartResizeTimer = setTimeout(function() {
    var wrap = document.getElementById("dash-trend-wrap");
    if (!wrap || !wrap.clientWidth || !state.dashAnalytics) return;
    if (Math.abs(wrap.clientWidth - (state.dashChartWidth || 0)) < 24) return;
    redrawDashCharts();
  }, 200);
});

// ── Study charts: shared drawing ─────────────────────────────────────────────
// Time runs left to right, oldest first. Each chart is drawn at its container's pixel
// width (1 SVG unit = 1px) so its 10px labels stay 10px in a quarter-width card and a
// phone-width one alike; a resize redraws them (see the dashboard's resize handler).

// weeks_ago values for a window, oldest first. A 90-day window reaches back 12 full weeks
// plus six days, so weeks_ago 13 can never hold an answer and is not drawn.
function chartWeeks(maxWeeksAgo) {
  var out = [];
  for (var w = Math.max(0, maxWeeksAgo); w >= 0; w--) out.push(w);
  return out;
}

function chartWeekLabel(weeksAgo) {
  return weeksAgo === 0 ? t("chart.thisWeekShort") : weeksAgo === 1 ? t("chart.lastWeekShort") : t("chart.weeksAgoShort", { n: weeksAgo });
}

function chartWeekTitle(weeksAgo) {
  return weeksAgo === 0 ? t("dashboard.thisWeek") : weeksAgo === 1 ? t("dashboard.lastWeek") : t("time.weeksAgo", { n: weeksAgo });
}

function chartWidth(wrap) {
  var w = wrap && wrap.clientWidth;
  return w > 0 ? w : 300;
}

// A round top for the y axis with at most four steps of 1, 2, 2.5 or 5 times a power of ten.
function chartScale(max) {
  if (!(max > 0)) return { top: 1, step: 1 };
  var mag = Math.pow(10, Math.floor(Math.log10(max)));
  var mults = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10];
  for (var i = 0; i < mults.length; i++) {
    var step = Math.max(1, mults[i] * mag);
    if (Math.ceil(max / step) <= 4) return { top: Math.ceil(max / step) * step, step: step };
  }
  return { top: Math.ceil(max / (10 * mag)) * 10 * mag, step: 10 * mag };
}

function chartTick(v) {
  return v >= 1000 ? (Math.round(v / 100) / 10) + "k" : String(v);
}

// Which x labels fit: every k-th, always the last, and none crowding the last.
function chartLabelIndices(n, width) {
  var fit = Math.max(2, Math.floor(width / 40));
  var k = Math.max(1, Math.ceil(n / fit));
  var out = [];
  for (var i = 0; i < n; i++) {
    if (i === n - 1 || (i % k === 0 && n - 1 - i >= k)) out.push(i);
  }
  return out;
}

var CHART_PAD = { l: 34, r: 6, t: 8, b: 18 };

function chartXAxis(labels, w, h) {
  var cw = (w - CHART_PAD.l - CHART_PAD.r) / labels.length;
  return chartLabelIndices(labels.length, w - CHART_PAD.l).map(function(i) {
    var x = CHART_PAD.l + cw * i + cw / 2;
    var anchor = i === labels.length - 1 && labels.length > 1 ? "end" : "middle";
    if (anchor === "end") x = Math.min(x + cw / 2, w);
    return '<text class="chart-x" x="' + x.toFixed(1) + '" y="' + (h - 4) + '" text-anchor="' + anchor + '">' + escHtml(labels[i]) + '</text>';
  }).join('');
}

// The whole column answers a tap, not just its bar or a 6px dot. Its value shows under the
// chart (chartReadout); the <title> stays for a mouse.
function chartHitRect(x, cw, h, tip) {
  return '<rect class="chart-hit" x="' + x.toFixed(1) + '" y="0" width="' + cw.toFixed(1) + '" height="' + (h - CHART_PAD.b) +
    '" data-tip="' + escHtml(tip) + '"><title>' + escHtml(tip) + '</title></rect>';
}

function chartColumnsSvg(o) {
  var w = Math.max(160, Math.round(o.width)), h = o.height || 150;
  var n = o.values.length, cw = (w - CHART_PAD.l - CHART_PAD.r) / n, bw = Math.max(2, Math.min(cw * 0.66, 28));
  var scale = chartScale(Math.max.apply(null, o.values.concat([0])));
  var plotH = h - CHART_PAD.t - CHART_PAD.b;
  function y(v) { return CHART_PAD.t + plotH * (1 - v / scale.top); }
  var out = '<svg class="chart-svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" role="img">';
  for (var tv = 0; tv <= scale.top + 1e-9; tv += scale.step) {
    out += '<line class="chart-grid" x1="' + CHART_PAD.l + '" x2="' + (w - CHART_PAD.r) + '" y1="' + y(tv).toFixed(1) + '" y2="' + y(tv).toFixed(1) + '"/>' +
      '<text class="chart-y" x="' + (CHART_PAD.l - 6) + '" y="' + (y(tv) + 3).toFixed(1) + '" text-anchor="end">' + escHtml(chartTick(tv)) + '</text>';
  }
  o.values.forEach(function(v, i) {
    if (!v) return;
    var bh = plotH * v / scale.top;
    out += '<rect class="chart-bar chart-bar-' + o.cls + (i === o.hot ? ' is-hot' : '') + '" x="' + (CHART_PAD.l + cw * i + (cw - bw) / 2).toFixed(1) +
      '" y="' + (h - CHART_PAD.b - bh).toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + bh.toFixed(1) + '" rx="2"/>';
  });
  o.values.forEach(function(v, i) {
    out += chartHitRect(CHART_PAD.l + cw * i, cw, h, o.titles ? o.titles[i] : o.labels[i] + ": " + v);
  });
  return out + chartXAxis(o.labels, w, h) + '</svg>';
}

// A line through the weeks that have a value; weeks without one leave a gap in the dots
// and the line runs straight across it.
function chartLineSvg(o) {
  var w = Math.max(160, Math.round(o.width)), h = o.height || 150;
  var n = o.values.length, cw = (w - CHART_PAD.l - CHART_PAD.r) / n, plotH = h - CHART_PAD.t - CHART_PAD.b;
  function x(i) { return CHART_PAD.l + cw * i + cw / 2; }
  function y(v) { return CHART_PAD.t + plotH * (1 - (v - o.min) / (o.max - o.min)); }
  var out = '<svg class="chart-svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '" role="img">';
  o.ticks.forEach(function(tv) {
    out += '<line class="chart-grid" x1="' + CHART_PAD.l + '" x2="' + (w - CHART_PAD.r) + '" y1="' + y(tv).toFixed(1) + '" y2="' + y(tv).toFixed(1) + '"/>' +
      '<text class="chart-y" x="' + (CHART_PAD.l - 6) + '" y="' + (y(tv) + 3).toFixed(1) + '" text-anchor="end">' + escHtml(o.fmt(tv)) + '</text>';
  });
  var pts = [];
  o.values.forEach(function(v, i) { if (v != null) pts.push({ x: x(i), y: y(v), i: i }); });
  if (pts.length) {
    var d = pts.map(function(p) { return p.x.toFixed(1) + " " + p.y.toFixed(1); }).join(" L");
    var floor = (h - CHART_PAD.b).toFixed(1);
    out += '<path class="chart-area chart-area-' + o.cls + '" d="M' + d + ' L' + pts[pts.length - 1].x.toFixed(1) + ' ' + floor + ' L' + pts[0].x.toFixed(1) + ' ' + floor + ' Z"/>' +
      '<path class="chart-line chart-line-' + o.cls + '" d="M' + d + '"/>';
    pts.forEach(function(p) {
      out += '<circle class="chart-dot chart-dot-' + o.cls + '" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3"/>';
    });
    pts.forEach(function(p) {
      out += chartHitRect(CHART_PAD.l + cw * p.i, cw, h, o.titles ? o.titles[p.i] : o.labels[p.i]);
    });
  }
  return out + chartXAxis(o.labels, w, h) + '</svg>';
}

// The headline row: this week against last week, then what is coming due. "This week" is
// the last seven days, the same rolling bucket the charts below call This.
function chartKpisHtml(analytics, futureDue) {
  function byWeek(rows) { var m = {}; (rows || []).forEach(function(r) { m[r.weeks_ago] = r; }); return m; }
  var wk = byWeek(analytics && analytics.weeklyTrend), nw = byWeek(analytics && analytics.newCardsWeeklyTrend), tm = byWeek(analytics && analytics.reviewTimeTrend);
  function delta(now, prev, fmt, tone) {
    if (prev == null) return escHtml(t("chart.noLastWeek"));
    var diff = now - prev;
    var cls = diff === 0 || !tone ? "flat" : diff > 0 ? "up" : "down";
    var arrow = diff > 0 ? "▲ " : diff < 0 ? "▼ " : "";
    return '<span class="chart-delta ' + cls + '">' + arrow + escHtml(diff === 0 ? t("chart.same") : fmt(Math.abs(diff))) + '</span> ' + escHtml(t("chart.vsLastWeek"));
  }
  function kpi(label, value, sub) {
    return '<div class="stat-card chart-kpi"><span class="chart-kpi-label">' + escHtml(label) + '</span>' +
      '<span class="chart-kpi-value">' + escHtml(value) + '</span><span class="chart-kpi-sub">' + sub + '</span></div>';
  }
  var a0 = wk[0] ? wk[0].cnt : 0, a1 = wk[1] ? wk[1].cnt : 0;
  var acc0 = wk[0] && wk[0].cnt ? Math.round((wk[0].correct || 0) / wk[0].cnt * 100) : null;
  var acc1 = wk[1] && wk[1].cnt ? Math.round((wk[1].correct || 0) / wk[1].cnt * 100) : null;
  var n0 = nw[0] ? nw[0].cnt : 0, n1 = nw[1] ? nw[1].cnt : 0;
  var s0 = tm[0] && tm[0].samples ? Math.round(tm[0].avg_ms / 1000) : null;
  var s1 = tm[1] && tm[1].samples ? Math.round(tm[1].avg_ms / 1000) : null;
  var out = [
    // Answers compare as a percentage: 300 more means little against 3,000 and a lot against 100.
    kpi(t("chart.kpiAnswers"), a0.toLocaleString(appLocale()), a1 ? delta(Math.round(a0 / a1 * 100), 100, function(d) { return d + "%"; }, true) : delta(0, null)),
    kpi(t("chart.kpiAccuracy"), acc0 == null ? "—" : acc0 + "%", acc0 != null && acc1 != null ? delta(acc0, acc1, function(d) { return t(d === 1 ? "chart.point" : "chart.points", { n: d }); }, true) : delta(0, null)),
    kpi(t("chart.kpiNewCards"), n0.toLocaleString(appLocale()), wk[1] ? delta(n0, n1, function(d) { return d.toLocaleString(appLocale()); }, false) : delta(0, null)),
    kpi(t("chart.kpiAnswerTime"), s0 == null ? "—" : t("unit.s", { n: s0 }), s0 != null && s1 != null ? delta(s0, s1, function(d) { return t("unit.s", { n: d }); }, false) : delta(0, null))
  ];
  if (futureDue && futureDue.days) {
    var buckets = futureDueBuckets(futureDue);
    var total = buckets.reduce(function(s, b) { return s + b.cnt; }, 0);
    var busiest = buckets.reduce(function(m, b) { return b.cnt > m.cnt ? b : m; }, buckets[0]);
    out.push(kpi(t("chart.kpiDue", { n: futureDue.windowDays }), total.toLocaleString(appLocale()),
      total ? escHtml(t("chart.busiest", { n: busiest.cnt, when: busiest.n === 0 ? t("time.today").toLowerCase() : t("time.inDays", { n: busiest.n }) })) : ''));
  }
  return out.join('');
}

// Every Study chart is drawn over the period pill's window, so an empty one says "nothing in
// the last 60 days": "No study data yet" and "No cards in SRS yet" read as false beside a
// history and cards due.
var DASH_EMPTY_KEYS = { "dash-trend-wrap": "dashboard.noAnswersIn", "dash-newcards-trend-wrap": "dashboard.noNewCardsIn" };

// Everything in Study charts that comes from /analytics, drawn together so the first load
// and a period change cannot drift apart. The forecast and intervals have their own fetches.
function renderStudyCharts(analytics) {
  state.dashAnalytics = analytics;
  var days = analytics.days || state.dashPeriod || 60;
  var weeksBack = Math.floor((days - 1) / 7);
  renderWeeklyTrend(analytics.weeklyTrend, document.getElementById("dash-trend-wrap"), weeksBack, days);
  renderNewCardsTrend(analytics.newCardsWeeklyTrend, document.getElementById("dash-newcards-trend-wrap"), weeksBack, days);
  renderRetentionTrend(analytics.weeklyTrend.map(function(r) { return { weeks_ago: r.weeks_ago, total: r.cnt, correct: r.correct }; }),
    document.getElementById("dash-retention-wrap"), weeksBack, days);
  renderGradeDistribution(analytics.gradeDistribution, document.getElementById("dash-grade-wrap"), days);
  renderReviewTimeTrend(analytics.reviewTimeTrend, document.getElementById("dash-reviewtime-wrap"), weeksBack, days);
  var kpis = document.getElementById("dash-chart-kpis");
  if (kpis) kpis.innerHTML = chartKpisHtml(analytics, state.dashFutureDue);
  var trend = document.getElementById("dash-trend-wrap");
  state.dashChartWidth = trend ? trend.clientWidth : 0;
}

function renderGradeDistribution(rows, wrap, days) {
  if (!wrap) return;
  var segs = gradeSegments(rows);
  var total = segs.reduce(function(sum, s) { return sum + s.cnt; }, 0);
  if (!total) {
    wrap.innerHTML = '<div class="dash-empty-note">' + t("dashboard.noGradedIn", { n: days }) + '</div>';
    return;
  }
  wrap.innerHTML = '<div class="chart-stack" role="img" aria-label="' + escHtml(t("chart.howYouAnswered")) + '">' +
    segs.map(function(s) {
      var tip = s.label + ": " + s.cnt.toLocaleString(appLocale());
      return '<div class="chart-stack-seg grade-' + s.cls + '" style="flex:' + s.cnt + '" title="' + escHtml(tip) + '" data-tip="' + escHtml(tip) + '"></div>';
    }).join('') + '</div>' +
    '<div class="chart-legend">' + segs.map(function(s) {
      return '<span><i class="grade-' + s.cls + '"></i>' + escHtml(s.label) + ' · ' + s.cnt.toLocaleString(appLocale()) +
        ' (' + Math.round(s.cnt / total * 100) + '%)</span>';
    }).join('') + '</div>';
}

function renderReviewTimeTrend(rows, wrap, maxWeeksAgo, days) {
  if (!wrap) return;
  var map = {};
  (rows || []).forEach(function(r) { map[r.weeks_ago] = r; });
  var weeks = chartWeeks(maxWeeksAgo);
  var secs = weeks.map(function(w) { var r = map[w]; return r && r.samples > 0 ? Math.round(r.avg_ms / 1000) : null; });
  var known = secs.filter(function(s) { return s != null; });
  if (!known.length) {
    wrap.innerHTML = '<div class="dash-empty-note">' + t("dashboard.noTimedIn", { n: days }) + '</div>';
    return;
  }
  var lo = Math.max(0, Math.floor(Math.min.apply(null, known) / 10) * 10);
  var hi = Math.ceil(Math.max.apply(null, known) / 10) * 10;
  if (hi <= lo) hi = lo + 10;
  wrap.innerHTML = chartLineSvg({
    width: chartWidth(wrap), labels: weeks.map(chartWeekLabel), values: secs, min: lo, max: hi, cls: "time",
    ticks: [lo, (lo + hi) / 2, hi], fmt: function(v) { return t("unit.s", { n: Math.round(v) }); },
    titles: weeks.map(function(w, i) {
      return chartWeekTitle(w) + ": " + (map[w] && map[w].samples > 0 ? t("dashboard.avgReviewDuration", { duration: t("unit.s", { n: secs[i] }), n: map[w].samples }) : "—");
    })
  });
}

// A year of study: one square per UTC day for the last 365, darker for more minutes. A day
// with no answer after the first studied one is a rest day, outlined; days before it are blank,
// so a new account does not read as a year of rest. The period pills do not change it.
var YEAR_DAYS = 365;
function yearOfStudy(rows, todayKey) {
  var map = {};
  (rows || []).forEach(function(r) { map[r.day] = r; });
  var end = Date.parse(todayKey + "T00:00:00Z");
  var days = [];
  for (var i = YEAR_DAYS - 1; i >= 0; i--) {
    var d = new Date(end - i * 86400000), key = d.toISOString().slice(0, 10), r = map[key];
    days.push({ key: key, cnt: r ? r.cnt : 0, ms: r && r.ms ? r.ms : 0, dow: d.getUTCDay(), month: d.getUTCMonth(), day: d.getUTCDate() });
  }
  var maxMs = days.reduce(function(m, d) { return Math.max(m, d.ms); }, 0);
  var started = false, run = 0, sum = { studied: 0, rest: 0, longest: 0 };
  days.forEach(function(d, i) {
    if (d.cnt > 0) {
      started = true;
      sum.studied++;
      run++;
      sum.longest = Math.max(sum.longest, run);
      // Untimed answers still count as a light day.
      d.level = maxMs && d.ms ? Math.min(4, Math.max(1, Math.ceil(d.ms / maxMs * 4))) : 1;
    } else {
      run = 0;
      d.level = 0;
      // Today is not a rest day yet.
      d.rest = started && i < days.length - 1;
      if (d.rest) sum.rest++;
      d.before = !started;
    }
  });
  return { days: days, sum: sum };
}

function yearOfStudyHtml(year) {
  var MONTHS = t("dashboard.monthAbbrevs").split(",");
  var DAYS = t("dashboard.dayAbbrevs").split(",");
  var cells = [], months = [];
  for (var p = 0; p < year.days[0].dow; p++) cells.push('<i class="year-cell is-pad"></i>');
  year.days.forEach(function(d, i) {
    var tip = t("chart.dayMonth", { month: MONTHS[d.month], day: d.day }) + ": " +
      (d.cnt ? t("year.dayStudied", { duration: formatStudyDuration(d.ms), n: d.cnt }) : d.rest ? t("year.rest") : "—");
    if (d.day === 1 || i === 0) months.push({ col: Math.floor(cells.length / 7), m: d.month });
    cells.push('<i class="year-cell lv-' + d.level + (d.rest ? ' is-rest' : '') + (d.before ? ' is-before' : '') +
      '" title="' + escHtml(tip) + '" data-tip="' + escHtml(tip) + '"></i>');
  });
  var cols = Math.ceil(cells.length / 7);
  // The year starts mid-month: that first label would run into the next one, so it goes.
  if (months.length > 1 && months[1].col - months[0].col < 3) months.shift();
  var head = new Array(cols).fill("");
  months.forEach(function(x) { head[x.col] = MONTHS[x.m]; });
  // Drawn row by row under the month row. The weekday names are a column of their own outside
  // the scroller, so they stay put while a phone scrolls back through the year.
  var grid = head.map(function(m) { return '<span class="year-month">' + escHtml(m) + '</span>'; }).join("");
  var names = '<span></span>';
  for (var r = 0; r < 7; r++) {
    names += '<span class="year-day">' + (r % 2 ? escHtml(DAYS[r]) : "") + '</span>';
    for (var c = 0; c < cols; c++) grid += cells[c * 7 + r] || '<span></span>';
  }
  var s = year.sum;
  return '<p class="year-sum">' + escHtml([t("year.studied", { n: s.studied }), t("year.longest", { n: s.longest }), t("year.restDays", { n: s.rest })].join(" · ")) + '</p>' +
    '<div class="year-row" role="img" aria-label="' + escHtml(t("year.label", { studied: s.studied, rest: s.rest })) + '">' +
      '<div class="year-days" aria-hidden="true">' + names + '</div>' +
      '<div class="year-scroll"><div class="year-grid" style="grid-template-columns:repeat(' + cols + ', var(--year-cell))">' + grid + '</div></div></div>' +
    '<div class="year-key" aria-hidden="true"><span>' + escHtml(t("year.less")) + '</span><i class="year-cell lv-1"></i><i class="year-cell lv-2"></i><i class="year-cell lv-3"></i><i class="year-cell lv-4"></i><span>' +
      escHtml(t("year.more")) + '</span><i class="year-cell lv-0 is-rest"></i><span>' + escHtml(t("year.rest")) + '</span></div>';
}

// fetch: the Dashboard opening; a redraw (tab switch, language) reuses the last answer.
function renderYearOfStudy(fetch) {
  var wrap = document.getElementById("dash-year-wrap");
  if (!wrap) return;
  var card = wrap.closest(".stat-card");
  if (!IS_SERVER || !store.getYear) { card.classList.add("hidden"); return; }
  var draw = function(rows) {
    var year = yearOfStudy(rows, new Date().toISOString().slice(0, 10));
    card.classList.toggle("hidden", !year.sum.studied);
    wrap.innerHTML = year.sum.studied ? yearOfStudyHtml(year) : "";
    // A phone shows a few months at a time: open on this week, scroll back for the rest.
    var sc = wrap.querySelector(".year-scroll");
    if (sc) sc.scrollLeft = sc.scrollWidth;
  };
  if (!fetch && state.dashYear) { draw(state.dashYear); return; }
  store.getYear().then(function(r) { state.dashYear = r.days || []; draw(state.dashYear); }).catch(function() {});
}

// Exact values were only in hover titles, which a phone never shows. A tap writes the
// value into a line under the chart, and marks what was tapped.
function chartReadout(target) {
  var chart = target.closest(".chart-svg, .chart-stack, .year-row");
  if (!chart) return;
  var line = chart.nextElementSibling;
  if (!line || !line.classList.contains("chart-readout")) {
    line = document.createElement("div");
    line.className = "chart-readout";
    line.setAttribute("aria-live", "polite");
    chart.insertAdjacentElement("afterend", line);
  }
  chart.querySelectorAll(".is-picked").forEach(function(el) { el.classList.remove("is-picked"); });
  target.classList.add("is-picked");
  line.textContent = target.getAttribute("data-tip");
}

document.addEventListener("click", function(e) {
  var tip = e.target.closest && e.target.closest("[data-tip]");
  if (tip) chartReadout(tip);
});

function renderWeeklyTrend(rows, wrap, maxWeeksAgo, days) {
  if (maxWeeksAgo === undefined) maxWeeksAgo = 11;
  if (!rows.length) {
    wrap.innerHTML = '<div class="dash-empty-note">' + t(DASH_EMPTY_KEYS[wrap.id] || "dashboard.noAnswersIn", { n: days }) + '</div>';
    return;
  }
  var map = {};
  rows.forEach(function(r) { map[r.weeks_ago] = r; });
  var weeks = chartWeeks(maxWeeksAgo);
  wrap.innerHTML = chartColumnsSvg({
    width: chartWidth(wrap), labels: weeks.map(chartWeekLabel), cls: "answers", hot: weeks.length - 1,
    values: weeks.map(function(w) { return map[w] ? map[w].cnt : 0; }),
    titles: weeks.map(function(w) {
      var r = map[w];
      return chartWeekTitle(w) + ": " + (r ? t("chart.answersTitle", { n: r.cnt, pct: Math.round((r.correct || 0) / r.cnt * 100) }) : "0");
    })
  });
}

function renderNewCardsTrend(rows, wrap, maxWeeksAgo, days) {
  if (maxWeeksAgo === undefined) maxWeeksAgo = 11;
  if (!rows.length) {
    wrap.innerHTML = '<div class="dash-empty-note">' + t(DASH_EMPTY_KEYS[wrap.id] || "dashboard.noAnswersIn", { n: days }) + '</div>';
    return;
  }
  var map = {};
  rows.forEach(function(r) { map[r.weeks_ago] = r.cnt; });
  var weeks = chartWeeks(maxWeeksAgo);
  wrap.innerHTML = chartColumnsSvg({
    width: chartWidth(wrap), labels: weeks.map(chartWeekLabel), cls: "new", hot: weeks.length - 1,
    values: weeks.map(function(w) { return map[w] || 0; }),
    titles: weeks.map(function(w) { return chartWeekTitle(w) + ": " + (map[w] || 0); })
  });
}

// Generic seconds → short duration string, replacing the old fixed-step lookup table now
// that FSRS produces a continuous interval rather than an index into a fixed ladder.
function formatFsrsDuration(seconds) {
  if (seconds == null) return "";
  if (seconds < 60) return t("unit.lessThanMin");
  if (seconds < 3600) return t("unit.min", { n: Math.round(seconds / 60) });
  if (seconds < 86400) return t("unit.h", { n: Math.round(seconds / 3600) });
  var days = Math.round(seconds / 86400);
  if (days < 30) return t("unit.d", { n: days });
  if (days < 365) return t("unit.mo", { n: Math.round(days / 30) });
  return t("unit.y", { n: Math.round(days / 365) });
}

// Same perceptual bucket boundaries the old step ladder used, so the distribution chart's
// shape stays familiar even though the underlying scheduler is now continuous. "learning"
// (FSRS Learning/Relearning state) is a distinct bucket, not a duration — sorted first.
var FSRS_BUCKET_ORDER = ["learning","b_10m","b_1h","b_4h","b_1d","b_3d","b_7d","b_21d","b_42d","b_84d","b_168d","b_336d","b_1yr"];
var FSRS_BUCKET_LABELS = {
  learning: null, // resolved via t("srsBucket.learning") at render time (locale-aware)
  b_10m: ["min", 10], b_1h: ["h", 1], b_4h: ["h", 4], b_1d: ["d", 1], b_3d: ["d", 3], b_7d: ["d", 7],
  b_21d: ["d", 21], b_42d: ["d", 42], b_84d: ["d", 84], b_168d: ["d", 168], b_336d: ["d", 336], b_1yr: ["y", 1]
};

function renderSrsDistribution(rows, wrap) {
  if (!rows || !rows.length) {
    wrap.innerHTML = '<div class="dash-empty-note">' + t("dashboard.noReviewedIn", { n: state.dashPeriod || 60 }) + '</div>';
    return;
  }
  var sorted = rows.slice().sort(function(a, b) {
    return FSRS_BUCKET_ORDER.indexOf(a.bucket) - FSRS_BUCKET_ORDER.indexOf(b.bucket);
  });
  var total = sorted.reduce(function(s, r) { return s + r.cnt; }, 0);
  var labels = sorted.map(function(r) {
    var unit = FSRS_BUCKET_LABELS[r.bucket];
    return r.bucket === "learning" ? t("srsBucket.learning") : unit ? t("unit." + unit[0], { n: unit[1] }) : r.bucket;
  });
  wrap.innerHTML = chartColumnsSvg({
    width: chartWidth(wrap), labels: labels, cls: "srs", values: sorted.map(function(r) { return r.cnt; }),
    titles: sorted.map(function(r, i) { return labels[i] + ": " + r.cnt; })
  }) + '<div class="srs-total-note">' + escHtml(t("dashboard.cardsInSrs", { n: total })) + '</div>';
}

function renderFutureDue(data, wrap) {
  if (!data || !data.days) return;
  var buckets = futureDueBuckets(data);
  if (buckets.every(function(b) { return b.cnt === 0; })) {
    wrap.innerHTML = '<div class="dash-empty-note">' + t("dashboard.noCardsDueSoon", { n: data.windowDays }) + '</div>';
    return;
  }
  wrap.innerHTML = chartColumnsSvg({
    width: chartWidth(wrap), cls: "due", hot: 0,
    labels: buckets.map(function(b) { return b.n === 0 ? t("time.today") : t("chart.dayShort", { n: b.n }); }),
    values: buckets.map(function(b) { return b.cnt; }),
    titles: buckets.map(function(b) { return (b.n === 0 ? t("dashboard.futureDueTodayHint") : t("time.inDays", { n: b.n })) + ": " + b.cnt; })
  });
}

// Lesson/class-scoped weekly accuracy trend (Stats screen) — same trend-row visual
// language as renderWeeklyTrend/renderSrsDistribution, but bar width = accuracy %.
function renderAccuracyTrend(rows, wrap, maxWeeksAgo) {
  if (maxWeeksAgo === undefined) maxWeeksAgo = 7;
  var map = {};
  rows.forEach(function(r) { map[r.weeks_ago] = { total: r.total, correct: r.correct || 0 }; });

  var weeks = [];
  for (var w = maxWeeksAgo; w >= 0; w--) {
    var wk = map[w] || { total: 0, correct: 0 };
    weeks.push({ weeksAgo: w, total: wk.total, correct: wk.correct });
  }

  if (!weeks.some(function(wk) { return wk.total > 0; })) {
    wrap.innerHTML = '<div class="dash-empty-note">' + t("stats.noRecentAnswers", { n: weeks.length }) + '</div>';
    return;
  }

  wrap.innerHTML = "";
  weeks.forEach(function(week) {
    var pct = week.total > 0 ? Math.round(week.correct / week.total * 100) : 0;
    var label = week.weeksAgo === 0 ? t("dashboard.thisWeek") :
                week.weeksAgo === 1 ? t("dashboard.lastWeek") :
                t("time.weeksAgo", { n: week.weeksAgo });
    var rowEl = document.createElement("div");
    rowEl.className = "trend-row";
    rowEl.innerHTML =
      '<span class="trend-label">' + escHtml(label) + '</span>' +
      '<div class="trend-bar-track"><div class="trend-bar-fill" style="transform:' + scaleXStyle(pct / 100) + '"></div></div>' +
      '<span class="trend-count">' + (week.total > 0 ? week.correct + "/" + week.total : "—") + '</span>';
    wrap.appendChild(rowEl);
  });
}

/* ============================
   BULK LESSON + CARD IMPORT
   ============================ */

function parseBulkImport(raw, rejected) {
  var sections = [];
  var current = null;
  raw.split("\n").forEach(function(line, i) {
    var trimmed = line.trim();
    if (!trimmed) return;
    if (trimmed.startsWith("#")) {
      var header = trimmed.slice(1).trim();
      var parts = header.split("|");
      var title  = parts[0].trim();
      var format = (parts[1] || "").trim().toLowerCase();
      if (format !== "mcq" && format !== "true-false") format = "term-def";
      current = { title: title, format: format, lines: [] };
      sections.push(current);
    } else if (current) {
      current.lines.push({ text: trimmed, n: i + 1 });
    } else {
      rejectBulkLine(rejected, i, "bulk.errNoLesson");
    }
  });
  return sections.map(function(s) {
    var text = s.lines.map(function(l) { return l.text; }).join("\n");
    var local = [];
    var cards = s.format === "term-def" ? parseBulkTermDef(text, local)
      : s.format === "true-false" ? parseBulkTF(text, local)
      : parseBulkMCQ(text, local);
    // The section parser numbers lines within the section; map back to the pasted text.
    if (rejected) local.forEach(function(r) { rejected.push({ line: s.lines[r.line - 1].n, reason: r.reason }); });
    return { title: s.title, format: s.format, cards: cards };
  }).filter(function(s) { return s.title; });
}

function renderBulkImportPreview(raw) {
  var preview = document.getElementById("bulk-import-preview");
  preview.innerHTML = "";
  var rejected = [];
  var sections = parseBulkImport(raw, rejected);
  if (sections.length === 0) { renderBulkRejected(preview, rejected); return; }

  sections.forEach(function(section) {
    var block = document.createElement("div");
    block.className = "bi-lesson-block";

    var header = document.createElement("div");
    header.className = "bi-lesson-header";
    var badge = '<span class="format-badge ' + section.format + '" style="margin-left:6px">' + formatLabel(section.format) + '</span>';
    header.innerHTML = escHtml(section.title) + badge +
      '<span class="bi-lesson-count">' + t("count.cards", { n: section.cards.length }) + '</span>';
    block.appendChild(header);

    // Show up to 3 card rows as preview
    section.cards.slice(0, 3).forEach(function(card) {
      var row = document.createElement("div");
      row.className = "bi-card-row";
      var termEl = document.createElement("span");
      termEl.className = "bi-card-term";
      if (card.format === "term-def") {
        renderLatex(card.data.term, termEl);
      } else if (card.format === "true-false") {
        renderLatex(card.data.statement, termEl);
      } else if (card.format === "cloze" || card.format === "gapfill") {
        renderCloze(card.data.text, termEl, false, card.format === "gapfill");
      } else {
        renderLatex(card.data.question, termEl);
      }
      row.appendChild(termEl);
      block.appendChild(row);
    });
    if (section.cards.length > 3) {
      var more = document.createElement("div");
      more.className = "bi-card-row";
      more.textContent = t("bulk.andMore", { n: section.cards.length - 3 });
      block.appendChild(more);
    }
    preview.appendChild(block);
  });

  var total = sections.reduce(function(n, s) { return n + s.cards.length; }, 0);
  var summary = document.createElement("div");
  summary.className = "bulk-preview-count";
  summary.textContent = t("bulk.summary", { lessons: t("count.lessons", { n: sections.length }), cards: t("count.cards", { n: total }) });
  preview.insertBefore(summary, preview.firstChild);
  renderBulkRejected(preview, rejected);
}

var bulkImportTimer = null;
document.getElementById("bulk-import-input").addEventListener("input", function() {
  clearTimeout(bulkImportTimer);
  var val = this.value;
  bulkImportTimer = setTimeout(function() { renderBulkImportPreview(val); }, 300);
});

const AI_EXTRACTION_PROMPT = `You are a knowledge extraction assistant. Your job is to convert source material into a spaced-repetition flashcard set — not a highlights reel.

## Step 0 — Classify the content type (do this before anything else)

Read the text and decide which type it is:

**Type A — Expository** (textbook, non-fiction, science, business framework, how-to, essay)
Content is declarative: facts, definitions, mechanisms, frameworks, processes.
→ Apply all rules below as written.

**Type B — Narrative / Memoir** (autobiography, memoir, biography, narrative non-fiction, personal essay)
Content is story-driven: events, decisions, turning points, personal lessons, quotes.
→ Apply modified rules:
- **Do card:** lessons/principles a story illustrates; key decisions and the reasoning behind them; quotes that encode a transferable idea; turning points that reveal strategy or character
- **Do not card:** dates, names, places, or plot details that carry no transferable lesson
- Stem format: "What principle does [brief story context] illustrate?" / "What did [author] learn from [event]?" / "When should you [action], according to [author]'s experience?"
- Target roughly 1 card per major story or lesson — not per 50–80 words
- All other rules (generalizability, output format, card writing, final audit) still apply

---

## Generalizability rule (apply to every card)

Every card must test a concept that transfers beyond this specific text. Before writing each card, ask: "Would this be a useful card if the student never saw the source text again?" If the answer is no, reframe or skip it.

**Do not card:**
- Specific examples, illustrations, or analogies used to explain a concept (card the concept itself)
- Names, numbers, or details whose only role in the source is to exemplify something
- One-off sentences that are examples of a rule already being carded
- Trivia that only makes sense in context (e.g., "In the passage, what did the author call X?")

**Do card:**
- Definitions, mechanisms, formulas, and principles that apply generally
- Distinctions and comparisons between concepts
- Conditions under which a concept applies or fails
- Step-by-step processes and their purpose

## Two-pass process (do this internally before writing output)

**Pass 1 — Inventory every concept:**
Read the full text and list every named concept, term, mechanism, formula, condition, step, and comparison. For each item, ask whether it is a general principle or a text-specific example. Mark examples — they may inform the card but should not be the card.

**Pass 2 — Card per concept:**
Write at least one card for every general concept on your list. If a concept needs two angles (definition + application), write two cards. Do not merge distinct concepts into one card. Do not write cards that test text-specific examples.

## Output format

Output ONLY raw import text — no explanation, no markdown fences, no commentary.
Every line is either a lesson header or a card:

- Header: \`# Lesson Title | mcq\`
- Card: \`question | correct | wrong1 [| wrong2 | wrong3 | wrong4] [;; explanation]\`

Additional formatting rules:

- Use \`$...$\` for inline math and \`$$...$$\` for display math (LaTeX).
- Write \`$\\lvert x \\rvert$\` instead of \`$|x|$\` to avoid breaking the delimiter.

## Coverage rules

- Every key term, formula, named concept, mechanism, and numbered/named step in the source must appear in at least one card — as a general principle, not as a text example.
- Every section or subsection heading represents a concept cluster — all concepts within it need cards.
- If a concept cannot support a plausible distractor, reframe the question stem — do not skip it.
- Target density: roughly 1 card per 50–80 words of source text. Dense technical material warrants more.

## Lesson organization

- One lesson per major topic or concept cluster; split when a cluster exceeds ~25 cards.
- Name split lessons to reflect progression: "Topic — Foundations", "Topic — Methods", "Topic — Application".
- No two cards in the same lesson test the exact same fact from the same angle.

## Card order (progressive learning)

Order cards within each lesson basic to advanced:

- Tier 1 (~30%): definitions and vocabulary — "What is X?" / "Which best describes X?"
- Tier 2 (~40%): relationships, comparisons, cause-and-effect — "How does X differ from Y?" / "What happens when X?"
- Tier 3 (~30%): application and edge cases — "Under which condition does X apply?" / "What does X indicate?"

## Card writing rules

- One concept per card, written at recall level.
- Use specific stems; avoid "Which of the following is true about X?"
- Avoid grammatical clues in the stem that hint at the correct answer.
- Avoid negation in the correct answer; test what something is, not what it isn't.
- Keep stems and options under ~25 words — split a compound condition ("X and Y") into separate cards rather than packing it into one stem.
- Restate the concept name in the stem instead of pronouns like "it" or "this" — a card must stand alone without the source text in view.
- Use one term per concept throughout a lesson; do not alternate between synonyms for the same thing across cards.
- Prefer simple present tense and active voice in stems that describe a mechanism or process.
- For formulas, ask "Which formula represents X?" with all options as formulas.
- Distractors must be plausible, grammatically parallel, and drawn from concepts in the source text.
- Keep options comparable in length — avoid options so much shorter or longer that length itself signals the answer. Natural phrasing takes priority over exact word-count matching.
- Each distractor must be wrong for a different reason.
- Include 2–4 distractors (3–5 total options). Use fewer only when fewer plausible ones exist.
- Avoid "all of the above" and "none of the above".
- After all options, add \`;;\` followed by a 1–2 sentence explanation of why the correct answer is right and why key distractors are wrong. Keep explanations concise.

## Final audit (before writing output)

Review your Pass 1 inventory. For each card you've written, confirm it tests a transferable concept rather than a text-specific detail. Replace any example-specific card with a card on the underlying principle. Only then write the output.

---

Now extract a comprehensive flashcard set from the following text:

[PASTE YOUR TEXT HERE]`;

document.getElementById("prompt-guide-text").textContent = AI_EXTRACTION_PROMPT;

document.getElementById("btn-prompt-guide").addEventListener("click", function() {
  document.querySelector("#modal-prompt-guide .modal").classList.remove("hidden");
  showLayer(document.getElementById("modal-prompt-guide"));
});

document.getElementById("btn-prompt-guide-close").addEventListener("click", function() {
  hideLayer(document.getElementById("modal-prompt-guide"));
});

document.getElementById("modal-prompt-guide").addEventListener("click", function(e) {
  if (e.target === this) hideLayer(this);
});

// Shared by every "flash a confirmation on this button, then revert" moment (copy prompt,
// copy share link, update preset) — three independent copies of this exact shape had drifted
// (one used textContent for the revert instead of innerHTML, delays ranged 1500-2000ms)
// before being collapsed into this one place.
function flashButtonFeedback(btn, flashHtml, revertHtml, delayMs) {
  btn.innerHTML = flashHtml;
  setTimeout(function() { btn.innerHTML = revertHtml; }, delayMs);
}

document.getElementById("btn-copy-prompt").addEventListener("click", function() {
  navigator.clipboard.writeText(AI_EXTRACTION_PROMPT).then(function() {
    var btn = document.getElementById("btn-copy-prompt");
    flashButtonFeedback(btn, ICON_CHECK + " " + t("common.copied"), ICON_COPY + " " + t("promptGuide.copyPrompt"), 2000);
  });
});

document.getElementById("btn-bulk-import").addEventListener("click", function() {
  if (!state.currentClass) return;
  document.getElementById("bulk-import-input").value = "";
  document.getElementById("bulk-import-preview").innerHTML = "";
  openModal("bulk-import");
  document.getElementById("bulk-import-input").focus();
});

document.getElementById("btn-save-bulk-import").addEventListener("click", function() {
  var raw = document.getElementById("bulk-import-input").value;
  var sections = parseBulkImport(raw);
  if (sections.length === 0) { showFieldError(document.getElementById("bulk-import-input"), t("validate.noLessonsFound")); return; }

  var classId = state.currentClass.id;
  var cardTotal = sections.reduce(function(n, s) { return n + s.cards.length; }, 0);
  // Create lessons sequentially, then their cards
  withBusy(this, function() { return sections.reduce(function(chain, section) {
    return chain.then(function() {
      return store.createLesson({ classId: classId, title: section.title, format: section.format })
        .then(function(lesson) {
          if (section.cards.length === 0) return;
          var withLesson = section.cards.map(function(c) {
            return { lessonId: lesson.id, format: c.format, data: c.data };
          });
          return store.createCards(withLesson);
        });
    });
  }, Promise.resolve()).then(function() {
    closeModal("bulk-import");
    renderLessons();
    showToast(t("toast.lessonsImported", { lessons: t("count.lessons", { n: sections.length }), cards: t("count.cards", { n: cardTotal }) }));
  }); });
});

/* ============================
   UTILITY
   ============================ */

function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

var HAPTIC_PATTERNS = {
  tick:     10,
  select:   18,
  success:  24,
  warn:     30,
  error:    [12, 70, 12],
  danger:   [24, 50, 24],
  complete: [18, 60, 18, 60, 36]
};

// iPad has no Taptic Engine, so only the iPhone gets the switch tick below.
var IPHONE_TAPS = /iPhone|iPod/.test(navigator.userAgent);
var iphoneTapLabel = null;

// iOS Safari has no Vibration API, but since iOS 18 toggling an <input switch> plays a
// system tick, and clicking its label from script does too while a tap is being handled.
// The pattern's pulses become that many ticks; their lengths can't be expressed.
function iphoneTaps(pattern) {
  if (!iphoneTapLabel) {
    iphoneTapLabel = document.createElement("label");
    iphoneTapLabel.setAttribute("aria-hidden", "true");
    iphoneTapLabel.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
    var input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    input.tabIndex = -1;
    iphoneTapLabel.appendChild(input);
    // The synthetic clicks must not reach document-level handlers that close menus on an
    // outside click.
    iphoneTapLabel.addEventListener("click", function(e) { e.stopPropagation(); });
    document.body.appendChild(iphoneTapLabel);
  }
  var pulses = Array.isArray(pattern) ? Math.ceil(pattern.length / 2) : 1;
  for (var i = 0; i < pulses; i++) {
    if (i === 0) iphoneTap(); else setTimeout(iphoneTap, i * 90);
  }
}
function iphoneTap() {
  // A label click focuses its input, which would close the keyboard under a retyped answer.
  var had = document.activeElement;
  iphoneTapLabel.click();
  if (had && had !== document.activeElement && had.focus) had.focus({ preventScroll: true });
}

// Desktop browsers that expose the Vibration API have no vibrator, so it is a no-op there
// and needs no pointer/mobile gate on top.
function haptic(name) {
  if (!state.haptics) return;
  var pattern = HAPTIC_PATTERNS[name];
  if (!pattern) return;
  // Spec'd to return false rather than throw, but it fronts per-OEM Android implementations
  // and a user-activation rule — feedback must never break the interaction that caused it.
  try {
    if (navigator.vibrate) navigator.vibrate(pattern);
    else if (IPHONE_TAPS) iphoneTaps(pattern);
  } catch (_) {}
}

// Answer sounds: the Marimba set the user picked from five previews. Synthesized with Web
// Audio, so there is nothing to download and nothing to cache offline. Only answers the app
// checks get a sound (quiz options, the retype drill); a self-grade on a flashcard is the
// user's own judgement, and a "wrong" sound on it would read as the app disagreeing.
var soundCtx = null;
var SOUND_VOLUME = 0.6;

function soundContext() {
  if (soundCtx && soundCtx.state === "closed") soundCtx = null;
  if (!soundCtx) {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    // Safari 17+: "ambient" makes Web Audio obey the iPhone's silent switch, like other
    // interface sounds. Older iOS has no audioSession and plays through silent mode.
    try { if (navigator.audioSession) navigator.audioSession.type = "ambient"; } catch (_) {}
    soundCtx = new Ctx();
  }
  // iOS reports "interrupted", not "suspended", after a lock, the app switcher or a call, and
  // a context left there plays nothing for the rest of the session.
  if (soundCtx.state !== "running") soundCtx.resume().catch(function() {});
  return soundCtx;
}

// A context brought back from the background on iOS can claim "running" and still be silent,
// so it is dropped on return and the next answer builds a fresh one inside its own tap.
// The sounds are synthesized, so a new context costs nothing. Speech gets the same reset:
// WebKit can come back with its queue stuck "speaking" or paused, and every later speak()
// waits behind it.
function resetAudioAfterBackground() {
  if (soundCtx) {
    try { soundCtx.close().catch(function() {}); } catch (_) {}
    soundCtx = null;
  }
  if (window.speechSynthesis) {
    try { window.speechSynthesis.cancel(); } catch (_) {}
  }
}

if (typeof document !== "undefined" && document.addEventListener) {
  document.addEventListener("visibilitychange", function() {
    if (document.visibilityState === "visible") resetAudioAfterBackground();
  });
  window.addEventListener("pageshow", function(e) { if (e.persisted) resetAudioAfterBackground(); });
}

function soundTone(c, freq, start, dur, gain, attack) {
  var t0 = c.currentTime + start;
  var o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain * SOUND_VOLUME, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(c.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}

// Each mallet strike is a short fundamental plus a faint, very short fourth harmonic: the
// harmonic is the "wood" click.
function soundStrike(c, f, start) {
  soundTone(c, f, start, 0.25, 0.3, 0.003);
  soundTone(c, f * 4, start, 0.06, 0.06, 0.002);
}

// step = right answers in a row before this one. Each raises the pair a whole tone, so a run
// is heard climbing; capped at six steps (an octave less a tone) before it turns shrill.
var SOUNDS = {
  correct: function(c, step) {
    var k = Math.pow(2, Math.min(Math.max(step || 0, 0), 6) * 2 / 12);
    [523.25, 659.25].forEach(function(f, i) { soundStrike(c, f * k, i * 0.08); });
  },
  combo: function(c) {
    [523.25, 659.25, 783.99, 1046.5].forEach(function(f, i) { soundStrike(c, f, i * 0.07); });
  },
  wrong: function(c) {
    soundTone(c, 196, 0, 0.22, 0.35, 0.003);
    soundTone(c, 784, 0, 0.04, 0.05, 0.002);
  }
};

function playSound(name, step) {
  if (!state.sounds || !SOUNDS[name]) return;
  // Like haptic(): feedback must never break the answer that triggered it.
  try {
    var c = soundContext();
    if (c) SOUNDS[name](c, step);
  } catch (_) {}
}

// Quiz music: an original loop synthesized like the sounds above, so there is no file to
// download, cache or license. Off until the learner turns it on (the note button or M), then
// remembered on this device, with its volume. It rewards a run of right answers without ever
// settling: after 3, 4 or 5 correct answers in a row (drawn at random each time, so the next
// change cannot be counted on) one of four elements changes -- drums, bass, melody, chords.
// The first four changes bring each in turn off its plain kind; from then on a random element
// other than the last one moves to another kind, for as long as the run lasts. A wrong answer
// muffles the mix for two seconds, returns the element changed last to its plain kind, and
// slows the tempo to 120; each correct answer brings it 2 BPM back, never above 128.
// The key and the kick on every beat never change. Changes land on the next bar (a new chord
// progression on the next four-bar phrase), the tempo glides over two bars, and a soft
// cymbal marks each change. The tune sits around 250-600 Hz and the mix is cut above 8 kHz,
// which the user asked for after hearing it brighter.
// It plays only on the quiz screen in a visible tab, pauses while hands-free answers listen
// (the microphone would hear it), and steps back while a term is read aloud.
var QUIZ_MUSIC_BPM = 128;
var QUIZ_MUSIC_SLOW_BPM = 120;
var QUIZ_MUSIC_BPM_STEP = 2;
var QUIZ_MUSIC_RAMP_STEPS = 32;      // two bars of sixteenths
var QUIZ_MUSIC_TOP = 8000;           // the mix's lowpass when not muffled
var QUIZ_MUSIC_LEVEL = 0.22;         // the output gain at the default volume
var QUIZ_MUSIC_DEFAULT_VOLUME = 50;  // the slider's middle, so it goes up as well as down
var QUIZ_MUSIC_DUCK = 0.3;
var QUIZ_MUSIC_ELEMENTS = ["drums", "bass", "lead", "harm"];
// Each element is a list of kinds and index 0 is the plain one. Adding a kind is adding an
// entry: the changes pick from however many there are.
var QUIZ_MUSIC_CHORDS = {
  C: { bass: 36, arp: [60, 64, 67, 72] }, G: { bass: 31, arp: [59, 62, 67, 71] },
  Am: { bass: 33, arp: [60, 64, 69, 72] }, F: { bass: 29, arp: [60, 65, 69, 72] },
  Em: { bass: 28, arp: [59, 64, 67, 71] }, Dm: { bass: 26, arp: [62, 65, 69, 74] } };
var QUIZ_MUSIC_KINDS = {
  harm: [["C", "G", "Am", "F"], ["Am", "F", "C", "G"], ["F", "G", "Em", "Am"], ["C", "Am", "Dm", "G"],
    ["Am", "Em", "F", "G"], ["Dm", "G", "C", "Am"]],
  // 16 steps a bar: x loud, o soft, . silent.
  drums: [
    { hat: "..x...x...x...x." },
    { hat: "xoxoxoxoxoxoxoxo", clap: "....x.......x..." },
    { open: "..x...x...x...x.", shaker: "oo.ooo.ooo.ooo.o", clap: "....x.......x..." },
    { hat: "xox.xox.xox.xox.", clap: "....x.......x...", fill: true },
    { hat: "x..x..x..x..x.x.", rim: "......x.......x.", clap: "....x.......x..." },
    { hat: "xoxoxoxoxoxoxoxo", clap: "........x.......", open: "..............x." }],
  // [step, semitones above the chord's root]
  bass: [
    [[0, 0], [4, 0], [8, 0], [12, 0], [14, 12]],
    [[0, 0], [2, 12], [4, 0], [6, 12], [8, 0], [10, 12], [12, 0], [14, 12]],
    [[0, 0], [3, 0], [6, 7], [8, 0], [11, 12], [14, 7]],
    [[0, 0], [2, 0], [4, 7], [6, 12], [8, 0], [10, 7], [12, 12], [14, 7]],
    [[0, 0], [1, 0], [3, 12], [6, 0], [8, 0], [9, 0], [11, 12], [14, 7]],
    [[0, 0], [6, 0], [8, 7], [10, 12], [12, 7], [14, 0]]],
  // Four bars of [step, note, length in steps]. A note is a tone of the bar's chord (0-3, low to
  // high), so any progression fits it, or "u"/"d", a scale step from the note before, so a line
  // can move as a sung one does.
  lead: [null,
    [[[0, 1, 4], [4, 2, 2], [6, 1, 2], [8, 0, 6]], [[0, 1, 4], [4, 0, 2], [6, 1, 2], [8, 2, 6]],
     [[0, 1, 4], [4, 2, 2], [6, 3, 2], [8, 1, 6]], [[0, 1, 4], [4, 0, 2], [6, 1, 2], [8, 0, 8]]],
    quizMusicSame([[0, 2, 2], [2, 3, 2], [4, 2, 2], [6, 1, 6]], [[0, 2, 2], [2, 3, 2], [4, 2, 2], [6, 1, 4], [10, 2, 2], [12, 3, 4]]),
    quizMusicSame([[0, 3, 2], [3, 2, 2], [6, 1, 2], [10, 2, 2], [12, 3, 2]]),
    quizMusicSame([[0, 0, 2], [2, 1, 2], [4, 2, 2], [6, 3, 2], [8, 2, 4], [12, 1, 4]], [[0, 0, 2], [2, 1, 2], [4, 2, 2], [6, 3, 10]]),
    [[[0, 3, 8], [8, 2, 8]], [[0, 1, 8], [8, 0, 8]], [[0, 3, 8], [8, 2, 8]], [[0, 3, 16]]],
    [[[0, 2, 6], [6, "d", 2], [8, 1, 8]], [[0, 1, 6], [6, "u", 2], [8, 2, 8]],
     [[0, 2, 4], [4, "u", 4], [8, 1, 8]], [[0, 1, 4], [4, "d", 4], [8, 0, 8]]],
    [[[0, 0, 4], [4, "u", 2], [6, "u", 2], [8, 2, 8]], [[0, 2, 4], [4, "u", 2], [6, "d", 2], [8, 1, 8]],
     [[0, 1, 4], [4, "u", 2], [6, "u", 2], [8, 3, 8]], [[0, 2, 6], [6, "d", 2], [8, "d", 8]]],
    [[[0, 3, 8], [8, "d", 4], [12, "d", 4]], [[0, 2, 12], [12, "u", 4]],
     [[0, 3, 8], [8, "d", 4], [12, "d", 4]], [[0, 1, 16]]],
    [[[2, 1, 4], [6, 2, 4], [10, "u", 6]], [[2, 2, 4], [6, 1, 4], [10, "d", 6]],
     [[2, 1, 4], [6, 2, 4], [10, 3, 6]], [[2, 2, 6], [8, 1, 8]]],
    quizMusicSame([[0, 1, 3], [3, "u", 3], [6, "d", 2], [8, "d", 4], [12, 0, 4]], [[0, 1, 3], [3, "u", 3], [6, "d", 2], [8, 0, 8]])]
};
var quizMusic = { ctx: null, timer: null, step: 0, next: 0, out: null, filter: null, leadBus: null,
  noise: null, duck: 1, duckTimer: null, song: null };

// Three bars of one line and a fourth, the cadence, that may differ.
function quizMusicSame(bar, last) { return [bar, bar, bar, last || bar]; }

function quizMusicPref() {
  try { return localStorage.getItem("fc-quiz-music") === "on"; } catch (_) { return false; }
}

function quizMusicVolume() {
  var v = NaN;
  try { v = parseInt(localStorage.getItem("fc-quiz-music-volume"), 10); } catch (_) {}
  return isNaN(v) ? QUIZ_MUSIC_DEFAULT_VOLUME : Math.max(0, Math.min(100, v));
}

function quizMusicGain(volume, duck) {
  return QUIZ_MUSIC_LEVEL * volume / QUIZ_MUSIC_DEFAULT_VOLUME * duck;
}

function quizMusicDraw(rand) { return 3 + Math.floor(rand() * 3); }

function quizMusicNewSong(rand) {
  return { kind: { drums: 0, bass: 0, lead: 0, harm: 0 }, pending: {}, toNext: quizMusicDraw(rand),
    last: null, changed: [], bpm: QUIZ_MUSIC_BPM, bpmTarget: QUIZ_MUSIC_BPM, bpmRate: 0, leadPrev: null };
}

function quizMusicSetTempo(song, target) {
  song.bpmTarget = target;
  song.bpmRate = Math.abs(target - song.bpm) / QUIZ_MUSIC_RAMP_STEPS;
}

// The kind an element has, or is about to have at the next bar.
function quizMusicKindNow(song, e) { return e in song.pending ? song.pending[e] : song.kind[e]; }

// Returns the element that changes, or null. rand is Math.random, or a fixed one in tests.
function quizMusicOnAnswer(song, correct, rand) {
  if (!correct) {
    song.toNext = quizMusicDraw(rand);
    quizMusicSetTempo(song, QUIZ_MUSIC_SLOW_BPM);
    var back = song.changed.pop();
    if (back) { song.pending[back] = 0; song.last = null; }
    return null;
  }
  if (song.bpmTarget < QUIZ_MUSIC_BPM)
    quizMusicSetTempo(song, Math.min(QUIZ_MUSIC_BPM, song.bpmTarget + QUIZ_MUSIC_BPM_STEP));
  if (--song.toNext > 0) return null;
  song.toNext = quizMusicDraw(rand);
  var plain = QUIZ_MUSIC_ELEMENTS.filter(function(e) { return quizMusicKindNow(song, e) === 0; });
  var others = QUIZ_MUSIC_ELEMENTS.filter(function(e) { return e !== song.last; });
  var e = plain.length ? plain[0] : others[Math.floor(rand() * others.length)];
  var kinds = [];
  for (var k = 1; k < QUIZ_MUSIC_KINDS[e].length; k++) if (k !== quizMusicKindNow(song, e)) kinds.push(k);
  song.pending[e] = kinds[Math.floor(rand() * kinds.length)];
  song.changed = song.changed.filter(function(x) { return x !== e; }).concat([e]);
  song.last = e;
  return e;
}

// At a bar's first step: pending kinds take over, chords only at a phrase's start. Returns
// whether something moved off its plain kind, which the cymbal marks.
function quizMusicApplyPending(song, step) {
  var marked = false;
  Object.keys(song.pending).forEach(function(e) {
    if (e === "harm" && step % 64 !== 0) return;
    if (song.pending[e] > 0) marked = true;
    song.kind[e] = song.pending[e]; delete song.pending[e];
  });
  return marked;
}

function quizMusicGlide(song) {
  var d = song.bpmTarget - song.bpm;
  if (d) song.bpm = Math.abs(d) <= song.bpmRate ? song.bpmTarget : song.bpm + Math.sign(d) * song.bpmRate;
}

function quizMusicScaleStep(m, dir) {
  var x = m;
  do { x += dir; } while ([0, 2, 4, 5, 7, 9, 11].indexOf(((x % 12) + 12) % 12) < 0);
  return x;
}

function quizMusicLeadNote(song, spec, chord) {
  var prev = song.leadPrev == null ? chord.arp[1] : song.leadPrev;
  var m = typeof spec === "number" ? chord.arp[spec] : quizMusicScaleStep(prev, spec === "u" ? 1 : -1);
  song.leadPrev = m;
  return m;
}

function quizMusicWanted(pref, onScreen, hidden, listening) {
  return !!pref && !!onScreen && !hidden && !listening;
}

function quizMusicHz(m) { return 440 * Math.pow(2, (m - 69) / 12); }

function quizMusicTone(t, freq, dur, type, vol) {
  var c = quizMusic.ctx, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(quizMusic.filter); o.start(t); o.stop(t + dur + 0.02);
}

// A soft sung voice: sine and triangle, a slow attack, a vibrato that comes in late, and an
// echo on its bus. The saw lead it replaced sounded harsh to the user.
function quizMusicLead(t, freq, dur) {
  var c = quizMusic.ctx, f = c.createBiquadFilter(), g = c.createGain();
  var lfo = c.createOscillator(), depth = c.createGain();
  f.type = "lowpass"; f.frequency.value = 1900;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.1, t + 0.05);
  g.gain.setValueAtTime(0.1, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.3);
  lfo.frequency.value = 5.5; depth.gain.setValueAtTime(0, t);
  depth.gain.linearRampToValueAtTime(7, t + Math.min(0.4, dur)); lfo.connect(depth);
  [["sine", 1], ["triangle", 0.5]].forEach(function(w) {
    var o = c.createOscillator(), og = c.createGain();
    o.type = w[0]; o.frequency.value = freq; og.gain.value = w[1];
    depth.connect(o.detune); o.connect(og); og.connect(f); o.start(t); o.stop(t + dur + 0.35);
  });
  lfo.start(t); lfo.stop(t + dur + 0.35);
  f.connect(g); g.connect(quizMusic.leadBus);
}

function quizMusicKick(t) {
  var c = quizMusic.ctx, o = c.createOscillator(), g = c.createGain();
  o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  g.gain.setValueAtTime(0.9, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  o.connect(g); g.connect(quizMusic.filter); o.start(t); o.stop(t + 0.22);
}

function quizMusicNoise(t, dur, vol, type, freq) {
  var c = quizMusic.ctx, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
  src.buffer = quizMusic.noise; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(quizMusic.filter);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.02);
}

// One sixteenth note of the four-bar phrase.
function quizMusicStep(step, t) {
  var song = quizMusicSong(), s = step % 16, bar = Math.floor(step / 16) % 4;
  if (s === 0 && quizMusicApplyPending(song, step)) quizMusicNoise(t, 1.1, 0.07, "highpass", 3500);
  var chord = QUIZ_MUSIC_CHORDS[QUIZ_MUSIC_KINDS.harm[song.kind.harm][bar]];
  var drums = QUIZ_MUSIC_KINDS.drums[song.kind.drums];
  function hit(p) { var ch = drums[p] && drums[p][s]; return ch === "x" ? 1 : ch === "o" ? 0.45 : 0; }
  if (s % 4 === 0) quizMusicKick(t);
  if (hit("hat")) quizMusicNoise(t, 0.035, 0.18 * hit("hat"), "highpass", 5000);
  if (hit("open")) quizMusicNoise(t, 0.18, 0.15 * hit("open"), "highpass", 4500);
  if (hit("shaker")) quizMusicNoise(t, 0.02, 0.12 * hit("shaker"), "highpass", 6000);
  if (hit("clap")) quizMusicNoise(t, 0.12, 0.35 * hit("clap"), "bandpass", 1500);
  if (hit("rim")) quizMusicNoise(t, 0.03, 0.3 * hit("rim"), "bandpass", 3200);
  if (drums.fill && bar === 3 && s >= 12) quizMusicNoise(t, 0.08, 0.18 + (s - 12) * 0.05, "bandpass", 900 + (s - 12) * 200);
  QUIZ_MUSIC_KINDS.bass[song.kind.bass].forEach(function(n) {
    if (n[0] === s) quizMusicTone(t, quizMusicHz(chord.bass + n[1]), song.kind.bass === 1 ? 0.1 : 0.18, "triangle", 0.5);
  });
  if (s % 2 === 0) quizMusicTone(t, quizMusicHz(chord.arp[[0, 1, 2, 1, 3, 2, 1, 2][s / 2]]), 0.12, "triangle", 0.06);
  var lead = QUIZ_MUSIC_KINDS.lead[song.kind.lead];
  if (lead) lead[bar].forEach(function(n) {
    if (n[0] === s) quizMusicLead(t, quizMusicHz(quizMusicLeadNote(song, n[1], chord)), n[2] * 15 / song.bpm);
  });
}

function quizMusicSong() {
  if (!quizMusic.song) quizMusic.song = quizMusicNewSong(Math.random);
  return quizMusic.song;
}

// Notes are scheduled a little ahead on the audio clock; a timer only tops the queue up, so
// a late tick does not put the beat out of time.
function quizMusicTick() {
  var c = quizMusic.ctx, song = quizMusicSong();
  if (!c || c.state === "closed") { stopQuizMusic(); return; }
  try {
    while (quizMusic.next < c.currentTime + 0.12) {
      quizMusicStep(quizMusic.step, quizMusic.next);
      quizMusic.next += 15 / song.bpm; quizMusicGlide(song);
      quizMusic.step = (quizMusic.step + 1) % 64;
    }
  } catch (_) { stopQuizMusic(); }
}

// Its own context, not soundContext(): that one is closed and rebuilt when the app comes back
// from the background, which would cut the loop off mid-bar.
function quizMusicContext() {
  if (quizMusic.ctx && quizMusic.ctx.state === "closed") quizMusic.ctx = null;
  if (!quizMusic.ctx) {
    var Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try { if (navigator.audioSession) navigator.audioSession.type = "ambient"; } catch (_) {}
    var c = quizMusic.ctx = new Ctx();
    quizMusic.out = c.createGain();
    quizMusic.out.gain.value = 0.0001;
    quizMusic.filter = c.createBiquadFilter();
    quizMusic.filter.type = "lowpass"; quizMusic.filter.frequency.value = QUIZ_MUSIC_TOP;
    quizMusic.filter.connect(quizMusic.out); quizMusic.out.connect(c.destination);
    var bus = quizMusic.leadBus = c.createGain(), echo = c.createDelay(), fb = c.createGain(), wet = c.createGain();
    echo.delayTime.value = 0.35; fb.gain.value = 0.3; wet.gain.value = 0.3;
    bus.connect(quizMusic.filter); bus.connect(echo); echo.connect(fb); fb.connect(echo);
    echo.connect(wet); wet.connect(quizMusic.filter);
    var b = quizMusic.noise = c.createBuffer(1, c.sampleRate, c.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (quizMusic.ctx.state !== "running") quizMusic.ctx.resume().catch(function() {});
  return quizMusic.ctx;
}

function quizMusicLevelNow(seconds) {
  if (!quizMusic.ctx || !quizMusic.out) return;
  var g = quizMusic.out.gain, now = quizMusic.ctx.currentTime;
  var to = quizMusic.timer ? quizMusicGain(quizMusicVolume(), quizMusic.duck) : 0.0001;
  g.cancelScheduledValues(now); g.setValueAtTime(Math.max(g.value, 0.0001), now);
  g.linearRampToValueAtTime(Math.max(to, 0.0001), now + seconds);
}

function startQuizMusic() {
  if (quizMusic.timer) return;
  try {
    var c = quizMusicContext();
    if (!c) return;
    quizMusic.step = 0; quizMusic.next = c.currentTime + 0.05;
    quizMusic.timer = setInterval(quizMusicTick, 25);
    quizMusicLevelNow(0.4);
  } catch (_) { stopQuizMusic(); }
}

function stopQuizMusic() {
  if (quizMusic.timer) clearInterval(quizMusic.timer);
  quizMusic.timer = null;
  try { quizMusicLevelNow(0.25); } catch (_) {}
}

function syncQuizMusic() {
  var listening = !!(quizVoice && quizVoiceOn() && quizVoice.active);
  if (quizMusicWanted(quizMusicPref(), quizVoiceOnScreen(), document.hidden, listening)) startQuizMusic();
  else stopQuizMusic();
  applyQuizMusic();
}

function applyQuizMusic() {
  var btn = document.getElementById("btn-quiz-music");
  if (!btn) return;
  var on = quizMusicPref();
  var label = t(on ? "quiz.musicOff" : "quiz.musicOn");
  btn.setAttribute("aria-pressed", on ? "true" : "false");
  setMenuLabel(btn, label);
  var v = quizMusicVolume();
  document.getElementById("quiz-music-volume").value = v;
  document.getElementById("quiz-music-volume-out").textContent = v + "%";
}

function toggleQuizMusic() {
  try { localStorage.setItem("fc-quiz-music", quizMusicPref() ? "off" : "on"); } catch (_) {}
  syncQuizMusic();
}

function setQuizMusicVolume(v) {
  try { localStorage.setItem("fc-quiz-music-volume", String(Math.max(0, Math.min(100, v)))); } catch (_) {}
  quizMusicLevelNow(0.1);
  applyQuizMusic();
}

// Every answer moves the song on, heard or not, so turning the music on mid-run joins it
// where the run is. A wrong one also muffles the mix for about two seconds.
function quizMusicAnswer(correct) {
  quizMusicOnAnswer(quizMusicSong(), correct, Math.random);
  if (correct || !quizMusic.timer || !quizMusic.filter) return;
  try {
    var f = quizMusic.filter.frequency, now = quizMusic.ctx.currentTime;
    f.cancelScheduledValues(now); f.setValueAtTime(700, now);
    f.exponentialRampToValueAtTime(QUIZ_MUSIC_TOP, now + 2.2);
  } catch (_) {}
}

// A speech engine that never fires onend (iOS after an interruption) must not leave the
// music quiet for the rest of the quiz.
function quizMusicDuck(on) {
  quizMusic.duck = on ? QUIZ_MUSIC_DUCK : 1;
  clearTimeout(quizMusic.duckTimer);
  if (on) quizMusic.duckTimer = setTimeout(function() { quizMusicDuck(false); }, 8000);
  try { if (quizMusic.timer) quizMusicLevelNow(0.15); } catch (_) {}
}

function relativeTime(unixSec) {
  if (!unixSec) return t("time.never");
  var diff = Math.floor(Date.now() / 1000) - unixSec;
  if (diff < 60)          return t("time.justNow");
  if (diff < 3600)        return t("time.minutesAgo", { n: Math.floor(diff / 60) });
  if (diff < 86400)       return t("time.hoursAgo", { n: Math.floor(diff / 3600) });
  if (diff < 7 * 86400)   return t("time.daysAgo", { n: Math.floor(diff / 86400) });
  return t("time.weeksAgo", { n: Math.floor(diff / (7 * 86400)) });
}

function futureRelativeTime(unixSec) {
  if (!unixSec) return t("time.notScheduled");
  var diff = unixSec - Math.floor(Date.now() / 1000);
  if (diff <= 0)    return t("time.now");
  if (diff < 3600)  return t("time.inMinutes", { n: Math.floor(diff / 60) });
  if (diff < 86400) return t("time.inHours", { n: Math.floor(diff / 3600) });
  return t("time.inDays", { n: Math.floor(diff / 86400) });
}

/* ============================
   SERVER ADAPTER (Phase 2)
   ============================ */

var SQLiteAdapter = (function() {
  var BASE = "/api";

  // A book or a link sent to My books: the refusals a reader can fix get their own words.
  function bookSent(sent) {
    return sent.catch(function() { throw new Error(t("common.networkError")); }).then(function(r) {
      return r.json().catch(function() { return {}; }).then(function(data) {
        if (r.ok) return data;
        var key = r.status === 413 ? "books.tooBig" : data.code === "bad_type" ? "books.badType"
          : data.code === "too_many_jobs" ? "books.tooMany" : data.code === "bad_language" ? "books.badLanguage" : null;
        var err = new Error(key ? t(key) : serverError(data, t("error.requestFailed", { status: r.status })));
        err.status = r.status;
        throw err;
      });
    });
  }

  function req(method, path, body, timeoutMs) {
    var opts = { method: method, credentials: "same-origin", headers: {} };
    if (body !== undefined) {
      opts.headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(body);
    }
    if (timeoutMs) {
      var controller = new AbortController();
      opts.signal = controller.signal;
      setTimeout(function() { controller.abort(); }, timeoutMs);
    }
    // No status on this error, so the offline queue still treats it as retryable.
    return fetch(BASE + path, opts).catch(function() {
      throw new Error(t("common.networkError"));
    }).then(function(r) {
      if (r.status === 401) {
        showAuthScreen();
        var authErr = new Error("Unauthorized");
        authErr.status = 401;
        return Promise.reject(authErr);
      }
      if (r.status === 204) return null;
      // A proxy error page (e.g. a 502) is HTML, not JSON — keep the status. A 200 that isn't
      // JSON (a captive portal) still fails, so it can't pass for a saved write.
      return r.json().catch(function(parseErr) {
        if (r.ok) throw parseErr;
        return {};
      }).then(function(data) {
        if (!r.ok) {
          var err = new Error(serverError(data, t("error.requestFailed", { status: r.status })));
          err.status = r.status;
          err.code = data.code;
          return Promise.reject(err);
        }
        return data;
      });
    });
  }

  // Answers and known-state writes that couldn't reach the server (offline, a dropped
  // connection, a gateway error, an expired session) are kept per user in localStorage and
  // replayed in order — otherwise a grade on flaky mobile data is silently lost and the SRS
  // schedule drifts. Every such write goes through one promise chain so a replay and a new
  // answer can never interleave. Replayed answers are scheduled at replay time.
  var writeChain = Promise.resolve();
  var offlineNotified = false;
  // A hung request would otherwise hold every later answer in memory only, lost on reload.
  var WRITE_TIMEOUT_MS = 15000;
  // A 500 is usually a brief server hiccup, but one that repeats must not block the queue.
  var MAX_SERVER_ERROR_TRIES = 5;

  function pendingKey() {
    return "fc-pending-writes:" + (currentUser && currentUser.id ? currentUser.id : "");
  }

  function readPending(key) {
    try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch (_) { return []; }
  }

  function keepForRetry(err) {
    return !err.status || [401, 408, 429, 500, 502, 503, 504].indexOf(err.status) !== -1;
  }

  function enqueue(key, item) {
    var list = readPending(key);
    list.push(item);
    localStorage.setItem(key, JSON.stringify(list));
    if (!offlineNotified) {
      offlineNotified = true;
      showToast(t("toast.offlineQueued"));
    }
    return { queued: true };
  }

  // Sends queued writes oldest first; resolves true once the queue is empty, false if it
  // stopped at a write that should be retried later.
  function drain(key, synced, processed) {
    synced = synced || 0;
    processed = processed || 0;
    var list = readPending(key);
    if (!list.length) {
      if (processed) offlineNotified = false;
      if (synced) showToast(t("toast.synced", { n: synced }));
      return Promise.resolve(true);
    }
    var item = list[0];
    return req(item.method, item.path, item.body, WRITE_TIMEOUT_MS).then(function() { return "sent"; }, function(err) {
      if (!keepForRetry(err)) return "dropped";
      if (err.status !== 500) return "keep";
      item.serverErrors = (item.serverErrors || 0) + 1;
      return item.serverErrors >= MAX_SERVER_ERROR_TRIES ? "dropped" : "retry-later";
    }).then(function(outcome) {
      var current = readPending(key);
      var isHead = current.length && current[0].body && item.body &&
        JSON.stringify(current[0].path) === JSON.stringify(item.path) &&
        JSON.stringify(current[0].body) === JSON.stringify(item.body);
      if (outcome === "keep") return false;
      if (outcome === "retry-later") {
        if (isHead) {
          current[0].serverErrors = item.serverErrors;
          try { localStorage.setItem(key, JSON.stringify(current)); } catch (_) {}
        }
        return false;
      }
      if (isHead) {
        current.shift();
        try { localStorage.setItem(key, JSON.stringify(current)); } catch (_) {}
      }
      return drain(key, synced + (outcome === "sent" && item.path === "/attempts" ? 1 : 0), processed + 1);
    });
  }

  function queuedWrite(item) {
    // Chosen now: a 401 signs the user out (currentUser = null) before the failure comes back.
    var key = pendingKey();
    var run = writeChain.then(function() { return drain(key); }).then(function(emptied) {
      if (!emptied) return enqueue(key, item);
      return req(item.method, item.path, item.body, WRITE_TIMEOUT_MS).catch(function(err) {
        if (keepForRetry(err)) return enqueue(key, item);
        throw err;
      });
    });
    writeChain = run.catch(function() {});
    return run;
  }

  function flushPending() {
    if (!currentUser) return;
    var key = pendingKey();
    writeChain = writeChain.then(function() { return drain(key); }).catch(function() {});
  }

  function newClientId() {
    var id = "";
    while (id.length < 20) id += Math.random().toString(36).slice(2);
    return "c" + id.slice(0, 20);
  }

  return {
    getClasses:  function()     { return req("GET",    "/classes"); },
    getClass:    function(id)   { return req("GET",    "/classes/" + id); },
    setLessonLayout: function(id, layout) { return req("PUT", "/classes/" + id + "/lesson-layout", { layout: layout }); },
    createClass: function(f)    { return req("POST",   "/classes", f); },
    updateClass: function(id,f) { return req("PUT",    "/classes/" + id, f); },
    deleteClass: function(id)   { return req("DELETE", "/classes/" + id); },
    suggestClassTags: function(id) { return req("POST", "/classes/" + id + "/suggest-tags"); },
    translateText: function(text, language) { return req("POST", "/translation", { text: text, language: language }); },
    saveVocabulary: function(payload) { return req("POST", "/vocabulary", payload); },
    getVocabularyRequests: function() { return req("GET", "/vocabulary"); },
    getPlan: function() { return req("GET", "/plan"); },
    getBookJobs: function() { return req("GET", "/knowledge/jobs"); },
    cancelBookJob: function(id) { return req("POST", "/knowledge/jobs/" + encodeURIComponent(id) + "/cancel"); },
    retryBookJob: function(id) { return req("POST", "/knowledge/jobs/" + encodeURIComponent(id) + "/retry"); },
    deleteBookJob: function(id) { return req("DELETE", "/knowledge/jobs/" + encodeURIComponent(id)); },
    // Multipart, so not through req(), which sends JSON.
    uploadBook: function(file, choice) {
      var form = new FormData();
      // Before the file: multer fills req.body only with the fields sent ahead of it.
      ["name", "language", "notes"].forEach(function(k) { if (choice && choice[k]) form.append(k, choice[k]); });
      form.append("book", file);
      return bookSent(fetch(BASE + "/knowledge/jobs", { method: "POST", credentials: "same-origin", body: form }));
    },
    addBookLink: function(url, choice) {
      return bookSent(fetch(BASE + "/knowledge/jobs/link", { method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ url: url }, choice)) }));
    },
    adminOverview: function() { return req("GET", "/admin/overview"); },
    adminUsers: function(q, status) { return req("GET", "/admin/users?q=" + encodeURIComponent(q || "") + "&status=" + encodeURIComponent(status || "all")); },
    adminSuspend: function(id, note) { return req("POST", "/admin/users/" + encodeURIComponent(id) + "/suspend", { note: note }); },
    adminRestore: function(id, note) { return req("POST", "/admin/users/" + encodeURIComponent(id) + "/restore", { note: note }); },
    adminDelete: function(id, email, note) { return req("POST", "/admin/users/" + encodeURIComponent(id) + "/delete", { email: email, note: note }); },
    adminAccountLog: function() { return req("GET", "/admin/accounts/log"); },
    adminSetPlan: function(id, plan, expiresOn, note) { return req("POST", "/admin/users/" + encodeURIComponent(id) + "/plan", { plan: plan, expiresOn: expiresOn, note: note }); },
    adminAdjustPages: function(id, delta, note) { return req("POST", "/admin/users/" + encodeURIComponent(id) + "/pages", { delta: delta, note: note }); },
    deleteVocabularyRequest: function(id) { return req("DELETE", "/vocabulary/" + encodeURIComponent(id)); },
    importFlashcards: function(payload) { return req("POST", "/import/flashcards", payload); },

    getLessons:   function(classId) { return req("GET",    "/classes/" + classId + "/lessons"); },
    createLesson: function(f)       { return req("POST",   "/classes/" + f.classId + "/lessons", { title: f.title, format: f.format }); },
    updateLesson: function(id, f)   { return req("PUT",    "/lessons/" + id, f); },
    deleteLesson: function(id)      { return req("DELETE", "/lessons/" + id); },

    getCards:      function(lessonId)   { return req("GET",  "/lessons/" + lessonId + "/cards"); },
    getBulkCards:  function(lessonIds)  { return req("POST", "/cards/by-lessons", { lessonIds: lessonIds }); },
    setClassOrder: function(ids) { return req("POST", "/classes/order", { ids: ids }); },
    getStudyNowCards: function(reviews, newCards, classIds, filter) { return req("POST", "/cards/study-now", { reviews: reviews, newCards: newCards, classIds: classIds || null, filter: filter || null }); },
    getLabelCounts: function(filter) { return req("POST", "/cards/label-counts", { filter: filter }); },
    createCard: function(f)        { return req("POST",   "/lessons/" + f.lessonId + "/cards", { format: f.format, data: f.data }); },
    createCards: function(list) {
      // Group by lessonId, one bulk call per lesson
      var byLesson = {};
      list.forEach(function(f) {
        if (!byLesson[f.lessonId]) byLesson[f.lessonId] = [];
        byLesson[f.lessonId].push({ format: f.format, data: f.data });
      });
      var promises = Object.keys(byLesson).map(function(lessonId) {
        return req("POST", "/lessons/" + lessonId + "/cards/bulk", { cards: byLesson[lessonId] });
      });
      return Promise.all(promises).then(function(results) {
        return results.reduce(function(acc, r) { return acc.concat(r || []); }, []);
      });
    },
    updateCard: function(id, _lessonId, f) { return req("PUT",    "/cards/" + id, f); },
    deleteCard: function(id)               { return req("DELETE", "/cards/" + id); },
    moveCards: function(ids, lessonId)     { return req("POST", "/cards/move", { card_ids: ids, lesson_id: lessonId }); },

    recordAttempt: function(f) {
      var body = { cardId: f.cardId, correct: f.correct, source: f.source, clientId: f.clientId || newClientId() };
      if (f.grade) body.grade = f.grade;
      if (f.durationMs != null) body.durationMs = f.durationMs;
      if (f.typed) body.typed = true;
      if (f.pickedCardId) body.pickedCardId = f.pickedCardId;
      // Load balancing counts days in the user's local time (server/lib/workload.js).
      body.tz = new Date().getTimezoneOffset();
      return queuedWrite({ method: "POST", path: "/attempts", body: body });
    },
    // Queued behind the answer it undoes, so offline the two replay in order. The empty body
    // matters: drain() matches a queued item by path and body.
    undoAttempt: function(id) {
      return queuedWrite({ method: "DELETE", path: "/attempts/" + encodeURIComponent(id), body: {} });
    },
    newClientId: newClientId,
    flushPending: flushPending,
    getCardStats: function() { return Promise.resolve({ total: 0, correct: 0, blended: 0, level: "new" }); },
    getDifficultyMap: function(cardIds) {
      return req("POST", "/stats/difficulty-map", { cardIds: cardIds });
    },
    saveQuizSession: function(lessonIds, score, total) {
      return req("POST", "/review/sessions", { lessonIds: lessonIds, score: score, total: total });
    },
    getDueLessons: function(lessonIds) {
      return req("GET", "/review/due?lessonIds=" + lessonIds.join(","));
    },
    getLessonStats: function(lessonId) { return req("GET", "/stats/lesson/" + lessonId); },
    getHardestCards: function(opts) {
      var scope = opts.scope;
      var qs = "scope=" + scope.type + (scope.id ? "&id=" + scope.id : "") + "&limit=" + (opts.limit || 30);
      if (opts.sort) qs += "&sort=" + opts.sort;
      return req("GET", "/stats/hardest?" + qs);
    },

    setCardKnown: function(cardId, known) {
      return queuedWrite({ method: "PUT", path: "/cards/states/" + cardId, body: { known: known } });
    },
    getKnownMap: function(lessonId) {
      return req("GET", "/lessons/" + lessonId + "/states");
    },

    getProgress: function(type, id) { return req("GET", "/stats/progress/" + type + "/" + id); },
    getClassesProgress: function(ids) { return req("POST", "/stats/progress/classes", { ids: ids }); },
    getLessonsProgress: function(ids) { return req("POST", "/stats/progress/lessons", { ids: ids }); },
    getDashboard: function(days) { return req("GET", "/stats/dashboard" + (days ? "?days=" + days : "")); },
    getAnalytics: function(days) { return req("GET", "/stats/analytics?days=" + (days || 60)); },
    getCardHistory: function(cardId) { return req("GET", "/stats/card-history/" + encodeURIComponent(cardId)); },
    getSrsDistribution: function(days) { return req("GET", "/stats/srs-distribution" + (days ? "?days=" + days : "")); },
    getFutureDue: function(tz) { return req("GET", "/stats/future-due" + (tz != null ? "?tz=" + encodeURIComponent(tz) : "")); },
    getMemory: function() { return req("GET", "/memory"); },
    getReminders: function() { return req("GET", "/reminders"); },
    subscribeReminders: function(subscription, tz) { return req("POST", "/reminders/subscribe", { subscription: subscription, tz: tz }); },
    testReminder: function() { return req("POST", "/reminders/test"); },
    getAchievements: function() { return req("GET", "/achievements"); },
    getLessonsDone: function(newIds) { return req("POST", "/stats/lessons-done", { newIds: newIds }); },
    recordStudyEvent: function(kind, ref) { return req("POST", "/achievements/events", { kind: kind, ref: ref }); },
    getToday: function() { return req("GET", "/stats/today"); },
    getCrams: function() { return req("GET", "/crams"); },
    createCram: function(fields) { return req("POST", "/crams", fields); },
    updateCram: function(id, fields) { return req("PATCH", "/crams/" + encodeURIComponent(id), fields); },
    getCramProgress: function(id) { return req("GET", "/crams/" + encodeURIComponent(id) + "/progress"); },
    writesSettled: function() { return writeChain; },
    getReviewsToday: function() { return req("GET", "/stats/reviews-today"); },
    getNewCardEstimate: function() { return req("GET", "/stats/new-card-estimate"); },
    getClassEta: function() { return req("GET", "/stats/class-eta"); },
    getWeekRecap: function() { return req("GET", "/stats/week-recap"); },
    getYear: function() { return req("GET", "/stats/year"); },
    getMap: function(classId) { return req("GET", "/stats/map" + (classId ? "?class_id=" + encodeURIComponent(classId) : "")); },
    markWeekRecapSeen: function(week) { return req("POST", "/stats/week-recap/seen", { week: week }); },
    getTrend: function(type, id) { return req("GET", "/stats/trend?scope=" + type + "&id=" + id); },
    getClassAccuracy: function() { return req("GET", "/stats/accuracy/classes"); },
    getLessonAccuracy: function(classId) { return req("GET", "/stats/accuracy/lessons?classId=" + classId); },

    acknowledgeCardUpdate: function(id) { return req("POST", "/cards/" + id + "/acknowledge-update"); },
    requestCardRewrite: function(id, flag) { return req("POST", "/cards/" + id + "/rewrite-request", flag); },
    cardRewriteRequest: function(id) { return req("GET", "/cards/" + id + "/rewrite-request"); },
    listRewriteRequests: function() { return req("GET", "/rewrite-requests"); },
    sourceFeedback: function(id, verdict, note) {
      return req("POST", "/cards/" + id + "/source-feedback", note ? { verdict: verdict, note: note } : { verdict: verdict });
    },
    cardNeeds: function(id) { return req("GET", "/cards/" + id + "/needs"); },
    leechCause: function(id) { return req("GET", "/cards/" + id + "/leech-cause"); },
    cardRelated: function(id) { return req("GET", "/cards/" + id + "/related"); },
    scenarioPair: function(id, picked) { return req("GET", "/cards/" + id + "/scenario-pair?picked=" + encodeURIComponent(picked)); },
    // The server caps each request at 1000 ids, so larger selections go in sequential batches.
    acknowledgeCardUpdates: function(ids) {
      var p = Promise.resolve();
      for (var i = 0; i < ids.length; i += 1000) {
        (function(chunk) {
          p = p.then(function() { return req("POST", "/cards/acknowledge-updates", { cardIds: chunk }); });
        })(ids.slice(i, i + 1000));
      }
      return p;
    },
    deleteRemovedCards: function(ids) {
      var p = Promise.resolve();
      for (var i = 0; i < ids.length; i += 1000) {
        (function(chunk) {
          p = p.then(function() { return req("POST", "/cards/delete-removed", { cardIds: chunk }); });
        })(ids.slice(i, i + 1000));
      }
      return p;
    },
    getUpstreamChanges: function() { return req("GET", "/upstream-changes"); },
    listApiTokens:  function()     { return req("GET",    "/tokens"); },
    createApiToken: function(name) { return req("POST",   "/tokens", { name: name }); },
    revokeApiToken: function(id)   { return req("DELETE", "/tokens/" + id); },

    markCardsSeen: function(cardIds) {
      if (!cardIds || !cardIds.length) return Promise.resolve();
      return req("POST", "/cards/seen", { cardIds: cardIds });
    },

    exportAll: function() { return req("GET", "/export"); },
    importAll: function(json) { return req("POST", "/import", json); },
    clearAll:  function() { return Promise.resolve(); },
    search:    function(q) { return req("GET", "/search?q=" + encodeURIComponent(q)); }
  };
})();

/* ============================
   AUTH UI (server mode only)
   ============================ */

var IS_SERVER = typeof window.APP_CONFIG !== "undefined" && window.APP_CONFIG.mode === "server";
var currentUser = IS_SERVER && window.APP_CONFIG.user ? window.APP_CONFIG.user : null;

/* ============================
   DROPDOWN MENUS
   ============================ */

function registerDropdown(btnId, menuId) {
  var btn  = document.getElementById(btnId);
  var menu = document.getElementById(menuId);
  if (!btn || !menu) return;
  btn.addEventListener("click", function(e) {
    e.stopPropagation();
    var open = !menu.classList.contains("hidden");
    closeAllDropdowns();
    if (open) return;
    menu.classList.remove("hidden");
    if (btn.hasAttribute("aria-expanded")) btn.setAttribute("aria-expanded", "true");
    // Menus hang right-aligned from their button; on a phone the header wraps its actions to
    // the left edge, which pushes the menu off-screen, so flip it to left-aligned there.
    menu.style.left = menu.style.right = "";
    if (menu.getBoundingClientRect().left < 8) {
      menu.style.left = "0";
      menu.style.right = "auto";
    }
  });
}

function closeAllDropdowns() {
  document.querySelectorAll(".dropdown-menu").forEach(function(m) { m.classList.add("hidden"); });
  document.querySelectorAll(".dropdown-wrap > [aria-expanded]").forEach(function(b) { b.setAttribute("aria-expanded", "false"); });
}

document.addEventListener("click", closeAllDropdowns);

registerDropdown("btn-class-menu",  "class-dropdown-menu");
registerDropdown("btn-lesson-menu", "lesson-dropdown-menu");
registerDropdown("btn-user-menu",   "user-dropdown-menu");
registerDropdown("btn-quiz-settings", "quiz-settings-menu");
registerDropdown("btn-quiz-card-menu", "quiz-card-menu");
registerDropdown("btn-fc-menu", "fc-card-menu");

/* ============================
   AUTH UI
   ============================ */

function showAuthPanel(which) {
  ["form-login","form-register","form-forgot","form-reset"].forEach(function(id) {
    document.getElementById(id).classList.add("hidden");
  });
  document.getElementById("auth-tabs").classList.toggle("hidden", which === "forgot" || which === "reset");
  document.querySelectorAll(".auth-tab").forEach(function(t) {
    t.classList.toggle("active", t.dataset.auth === which);
  });
  if (which === "login" || which === "register") {
    document.getElementById("form-" + which).classList.remove("hidden");
  } else {
    document.getElementById("form-" + which).classList.remove("hidden");
  }
}

function showAuthScreen() {
  currentUser = null;
  // The next account must not see this one's numbers while its own load.
  document.getElementById("home-summary-grid").innerHTML = "";
  showAuthPanel("login");
  document.getElementById("login-email").value = "";
  document.getElementById("login-password").value = "";
  clearAuthError("login");
  clearAuthError("register");
  clearAuthError("forgot");
  showScreen("auth");
}

function applyDarkMode(enabled) {
  state.darkMode = !!enabled;
  document.documentElement.setAttribute("data-theme", state.darkMode ? "dark" : "light");
  syncThemeColor();
}

// The browser bar takes the page background, which now depends on both palette and mode.
function syncThemeColor() {
  var bg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim();
  if (bg) document.querySelector('meta[name="theme-color"]').content = bg;
}

// Palette is independent of light/dark: each one defines both modes in style.css.
// "parchment" is the default and has no attribute, so an unknown stored value falls back to it.
var PALETTES = ["parchment", "sage", "slate", "sepia", "plum", "harbour", "serika", "nord", "gruvbox", "solarized", "catppuccin", "rosepine", "everforest", "tokyonight", "dracula", "candy", "bubblegum", "meadow", "indigo", "pulse"];

function paletteFromPrefs(prefs) {
  if (prefs.palette === "own") return "own";
  if (PALETTES.indexOf(prefs.palette) >= 0) return prefs.palette;
  return prefs.style === "playful" || prefs.style === "brutal" ? "own" : "parchment";
}

function styleOwnColours() {
  return state.style !== "classic" && state.palette === "own";
}

function applyPalette(palette) {
  state.palette = PALETTES.indexOf(palette) >= 0 || palette === "own" ? palette : "parchment";
  var bare = state.style === "classic" ? (state.palette === "parchment" || state.palette === "own") : state.palette === "own";
  if (bare) document.documentElement.removeAttribute("data-palette");
  else document.documentElement.setAttribute("data-palette", state.palette);
  syncThemeColor();
}

// A style is the shape -- corners, outlines, shadows, type -- and a palette the colours, so
// every palette works under every style. Playful and Neo-brutalism also have colours of their
// own ("own"), shown while no data-palette is set; so under a style even Parchment sets
// data-palette, and "own" sets none. Under Classic "own" means Parchment.
var STYLES = ["classic", "playful", "brutal"];

function styleFromPrefs(prefs) {
  return STYLES.indexOf(prefs.style) >= 0 ? prefs.style : "classic";
}

function applyStyle(style) {
  state.style = STYLES.indexOf(style) >= 0 ? style : "classic";
  if (state.style === "classic") document.documentElement.removeAttribute("data-style");
  else document.documentElement.setAttribute("data-style", state.style);
  applyPalette(state.palette);
  applyContrast(state.highContrast);
}

// Off by default, following Material/Apple/GitHub: the plain dark theme is muted and the
// neon set is opt-in. The attribute is harmless in light mode; style.css only reads it
// alongside data-theme="dark".
function applyContrast(high) {
  state.highContrast = high === true;
  if (state.highContrast && !styleOwnColours()) document.documentElement.setAttribute("data-contrast", "high");
  else document.documentElement.removeAttribute("data-contrast");
}

function applyLanguage(lang) {
  var previousLanguage = state.language;
  state.language = (lang === "vi") ? "vi" : "en";
  if (previousLanguage && previousLanguage !== state.language) clearFlashcardTranslation();
  document.documentElement.setAttribute("lang", state.language);
  applyI18n();
  syncQuizVoice();
  if (!document.getElementById("modal-preferences").classList.contains("hidden")) renderPrefNavValues();
  if (typeof renderTutorialStep === "function" && !document.getElementById("modal-tutorial").classList.contains("hidden")) renderTutorialStep();
  // Static chrome updates everywhere via applyI18n(); refresh the most
  // commonly-visible dynamic list (home) so it doesn't show stale text
  // until the next navigation re-renders it anyway.
  if (state.homeClasses && state.homeClasses.length && document.getElementById("screen-home").classList.contains("active")) {
    renderHome();
  }
}

var TTS_RATE_MIN = 0.5, TTS_RATE_MAX = 1.5, TTS_RATE_STEP = 0.1;
var FONT_SCALE_MIN = 0.7, FONT_SCALE_MAX = 1.5, FONT_SCALE_STEP = 0.1;
function applyFontScale(scale) {
  scale = Math.round(Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, scale)) * 10) / 10;
  state.fontScale = scale;
  document.documentElement.style.setProperty("--font-scale", scale);
}

// theme is "light", "dark" or "system" (follow the phone/OS). Older accounts only have the
// darkMode boolean, and every Preferences save used to write it, so a stored false doesn't
// mean the user chose light; only true is read as a choice.
var systemDark = window.matchMedia("(prefers-color-scheme: dark)");

function themeFromPrefs(prefs) {
  if (prefs.theme === "light" || prefs.theme === "dark" || prefs.theme === "system") return prefs.theme;
  return prefs.darkMode === true ? "dark" : "system";
}

function applyThemePref(theme) {
  state.themePref = theme;
  applyDarkMode(theme === "dark" || (theme === "system" && systemDark.matches));
}

function onSystemThemeChange() {
  if (state.themePref === "system") applyDarkMode(systemDark.matches);
}
// Safari before 14 only has the older addListener.
if (systemDark.addEventListener) systemDark.addEventListener("change", onSystemThemeChange);
else systemDark.addListener(onSystemThemeChange);

function applyPrefs(prefs) {
  state.style = styleFromPrefs(prefs);
  applyPalette(paletteFromPrefs(prefs));
  applyContrast(prefs.highContrast);
  applyStyle(state.style);
  applyThemePref(themeFromPrefs(prefs));
  if (typeof prefs.sounds === "boolean") {
    state.sounds = prefs.sounds;
  }
  if (typeof prefs.haptics === "boolean") {
    state.haptics = prefs.haptics;
  }
  if (prefs.studyNowMode === "quiz" || prefs.studyNowMode === "flashcard") state.studyNowMode = prefs.studyNowMode;
  if (prefs.studyNowFirst === "new" || prefs.studyNowFirst === "review") state.studyNowFirst = prefs.studyNowFirst;
  var f = prefs.studyNowFilter;
  if (f && Array.isArray(f.skip) && f.skip.every(function(k) { return typeof k === "string"; }) && (f.style == null || typeof f.style === "string"))
    state.studyNowFilter = { skip: f.skip, style: f.style || null };
  if (typeof prefs.fontScale === "number") {
    applyFontScale(prefs.fontScale);
  }
  if (typeof prefs.ttsRate === "number") {
    state.ttsRate = prefs.ttsRate;
  }
  if (typeof prefs.language === "string") {
    applyLanguage(prefs.language);
  }
  if (Array.isArray(prefs.studyPresets)) {
    state.studyPresets = prefs.studyPresets;
  }
  if (typeof prefs.maxReviewsPerDay === "number") {
    state.maxReviewsPerDay = prefs.maxReviewsPerDay;
  }
  if (typeof prefs.dailyGoal === "number") {
    state.dailyGoal = prefs.dailyGoal;
  }
  if (typeof prefs.loadBalance === "boolean") {
    state.loadBalance = prefs.loadBalance;
  }
  if (Array.isArray(prefs.easyDays) && prefs.easyDays.length === 7) {
    state.easyDays = prefs.easyDays.map(function(v) { return v === 1 || v === 2 ? v : 0; });
  }
  if (typeof prefs.targetRecall === "number") {
    state.targetRecall = nearestMemoryChoice(prefs.targetRecall);
  }
  if (typeof prefs.adaptMemory === "boolean") {
    state.adaptMemory = prefs.adaptMemory;
  }
  if (prefs.reminders && typeof prefs.reminders === "object") {
    state.reminders = normalizeReminders(prefs.reminders);
  }
  if (prefs.dashMetricConfig && typeof prefs.dashMetricConfig === "object") {
    state.dashMetricConfig = Object.assign({}, DEFAULT_DASH_METRIC_CONFIG, prefs.dashMetricConfig);
  }
}

var _tutorialSteps = [
  { title: "tutorial.step1Title", body: "tutorial.step1Body" },
  { title: "tutorial.step2Title", body: "tutorial.step2Body" },
  { title: "tutorial.step3Title", body: "tutorial.step3Body" },
  { title: "tutorial.step4Title", body: "tutorial.step4Body" },
  { title: "tutorial.step5Title", body: "tutorial.step5Body" }
];
var _tutorialStep = 0;

function tutorialFallbackKey() {
  return "fc-tutorial-seen-" + (currentUser && currentUser.id ? currentUser.id : "");
}

function tutorialWasSeenLocally() {
  if (!currentUser || !currentUser.id) return false;
  try { return localStorage.getItem(tutorialFallbackKey()) === "1"; } catch (_) { return false; }
}

function markTutorialSeen() {
  if (!IS_SERVER || !currentUser) return;
  try { localStorage.setItem(tutorialFallbackKey(), "1"); } catch (_) {}
  var prefs = {};
  try { prefs = JSON.parse(localStorage.getItem("fc-preferences") || "{}"); } catch (_) {}
  prefs.tutorialCompleted = true;
  try { localStorage.setItem("fc-preferences", JSON.stringify(prefs)); } catch (_) {}
  return fetch("/api/auth/preferences", {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tutorialCompleted: true })
  }).then(function(r) {
    if (!r.ok) return;
    try { localStorage.removeItem(tutorialFallbackKey()); } catch (_) {}
  }).catch(function() {});
}

function renderTutorialStep() {
  var step = _tutorialSteps[_tutorialStep];
  document.getElementById("tutorial-progress").textContent = t("tutorial.stepCount", {
    step: _tutorialStep + 1, total: _tutorialSteps.length
  });
  document.getElementById("tutorial-step-title").textContent = t(step.title);
  document.getElementById("tutorial-step-description").textContent = t(step.body);
  document.getElementById("tutorial-back").disabled = _tutorialStep === 0;
  var next = document.getElementById("tutorial-next");
  next.textContent = t(_tutorialStep === _tutorialSteps.length - 1 ? "tutorial.finish" : "tutorial.next");
  next.setAttribute("data-i18n", _tutorialStep === _tutorialSteps.length - 1 ? "tutorial.finish" : "tutorial.next");
}

function openTutorial() {
  _tutorialStep = 0;
  renderTutorialStep();
  openModal("tutorial");
  document.getElementById("tutorial-next").focus();
}

function closeTutorial() {
  closeModal("tutorial");
}

document.getElementById("tutorial-back").addEventListener("click", function() {
  if (_tutorialStep <= 0) return;
  _tutorialStep--;
  renderTutorialStep();
});
document.getElementById("tutorial-next").addEventListener("click", function() {
  if (_tutorialStep >= _tutorialSteps.length - 1) { closeTutorial(); return; }
  _tutorialStep++;
  renderTutorialStep();
});
document.getElementById("tutorial-skip").addEventListener("click", closeTutorial);
document.getElementById("btn-replay-tutorial").addEventListener("click", function() {
  closeModal("preferences");
  openTutorial();
});

function maybeShowFirstRunTutorial(prefs) {
  var cachedPrefs = {};
  try { cachedPrefs = JSON.parse(localStorage.getItem("fc-preferences") || "{}"); } catch (_) {}
  if (!IS_SERVER || !currentUser || !prefs || prefs.tutorialCompleted === true || cachedPrefs.tutorialCompleted === true || tutorialWasSeenLocally()) return;
  setTimeout(function() {
    if (!currentUser || (window.APP_CONFIG && window.APP_CONFIG.shareToken) || tutorialWasSeenLocally()) return;
    if (fcAnyOverlayOpen()) {
      setTimeout(function() { maybeShowFirstRunTutorial(prefs); }, 500);
      return;
    }
    openTutorial();
  }, 150);
}

function loadUserPreferences() {
  if (!IS_SERVER) return;
  // Apply cached prefs immediately so openSetup() sees the right value even before the fetch resolves
  try {
    var cached = localStorage.getItem("fc-preferences");
    if (cached) applyPrefs(JSON.parse(cached));
  } catch (_) {}
  fetch("/api/auth/preferences", { credentials: "same-origin" })
    .then(function(r) { return r.ok ? r.json() : Promise.reject(new Error("Preferences unavailable")); })
    .then(function(prefs) {
      applyPrefs(prefs);
      try { localStorage.setItem("fc-preferences", JSON.stringify(prefs)); } catch (_) {}
      if (prefs.tutorialCompleted === true && currentUser && currentUser.id) {
        try { localStorage.removeItem(tutorialFallbackKey()); } catch (_) {}
      }
      maybeShowFirstRunTutorial(prefs);
    })
    .catch(function() {
      if (!tutorialWasSeenLocally()) maybeShowFirstRunTutorial({});
    });
}

function initUserNav() {
  var nav = document.getElementById("user-nav");
  if (!IS_SERVER || !currentUser) { nav.classList.add("hidden"); return; }
  nav.classList.remove("hidden");
  document.getElementById("user-name-display").textContent = currentUser.name;
  document.getElementById("user-dropdown-email").textContent = currentUser.email || "";
  var circle = document.getElementById("user-initial-circle");
  if (circle) circle.textContent = (currentUser.name || "?")[0].toUpperCase();
  // Sidebar items
  document.getElementById("sidebar-dashboard-link").classList.remove("hidden");
  document.getElementById("sidebar-achievements-link").classList.remove("hidden");
  document.getElementById("sidebar-upstream-link").classList.remove("hidden");
  document.getElementById("sidebar-vocabulary-link").classList.remove("hidden");
  document.getElementById("sidebar-plan-link").classList.remove("hidden");
  // Books to cards is off on a server without a worker token: the list answers 404.
  if (IS_SERVER) store.getBookJobs().then(function(jobs) {
    document.getElementById("sidebar-books-link").classList.remove("hidden");
    document.getElementById("btn-book-to-cards").classList.remove("hidden");
    setBooksBadge(booksActive(jobs));
  }).catch(function() {});
  document.getElementById("sidebar-admin-link").classList.toggle("hidden", !currentUser.isAdmin);
  document.getElementById("sidebar-classes-label").classList.remove("hidden");
  document.getElementById("sidebar-btn-new-class").classList.remove("hidden");
  var linkBtn = document.getElementById("btn-link-google");
  if (linkBtn && window.APP_CONFIG && window.APP_CONFIG.googleEnabled) {
    linkBtn.classList.remove("hidden");
  } else if (linkBtn) {
    linkBtn.classList.add("hidden");
  }
  loadUserPreferences();
  refreshVocabularyQueue(false);
  refreshAchievements().catch(function() {});
  SQLiteAdapter.flushPending();
}

function renderSidebarClasses(classes) {
  var list = document.getElementById("sidebar-class-list");
  if (!list) return;
  state.sidebarClassesLoaded = true;
  list.innerHTML = "";
  (classes || []).forEach(function(cls) {
    var li = document.createElement("li");
    li.className = "sidebar-class-item";
    li.title = cls.name;
    li.tabIndex = 0;
    li.setAttribute("role", "link");
    li.dataset.classId = String(cls.id);
    li.innerHTML =
      '<span class="sidebar-class-icon">' + classIconHtml(cls.icon, 14) + '</span>' +
      '<span class="sidebar-class-name">' + escHtml(cls.name) + '</span>';
    if (cls.due_count > 0) {
      li.innerHTML += '<span class="due-badge" style="font-size:0.65rem;padding:1px 5px">' + cls.due_count + '</span>';
    }
    li.addEventListener("click", function() { closeSidebar(); openClass(cls.id); });
    list.appendChild(li);
  });
}

function openSidebar() {
  document.getElementById("sidebar").classList.add("sidebar-open");
  document.getElementById("sidebar-overlay").classList.add("active");
}
function closeSidebar() {
  document.getElementById("sidebar").classList.remove("sidebar-open");
  document.getElementById("sidebar-overlay").classList.remove("active");
}

(function initSidebar() {
  document.getElementById("btn-sidebar-toggle").addEventListener("click", function() {
    var sidebar = document.getElementById("sidebar");
    if (sidebar.classList.contains("sidebar-open")) { closeSidebar(); } else { openSidebar(); }
  });
  document.getElementById("sidebar-overlay").addEventListener("click", closeSidebar);
  document.getElementById("btn-sidebar-close").addEventListener("click", closeSidebar);
  // The items are <li>s with click handlers; tabindex alone reaches them, this activates them.
  document.getElementById("sidebar").addEventListener("keydown", function(e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var item = e.target.closest(".sidebar-nav-item, .sidebar-class-item");
    if (!item || item !== e.target) return;
    e.preventDefault();
    e.stopPropagation();
    item.click();
  });
  document.getElementById("sidebar-home-link").addEventListener("click", function() {
    closeSidebar();
    renderHome();
    showScreen("home");
  });
  document.getElementById("sidebar-dashboard-link").addEventListener("click", function() {
    closeSidebar();
    openDashboard();
  });
  document.getElementById("sidebar-achievements-link").addEventListener("click", function() {
    closeSidebar();
    openAchievementsScreen();
  });
  document.getElementById("sidebar-upstream-link").addEventListener("click", function() {
    closeSidebar();
    openUpstreamScreen();
  });
  document.getElementById("sidebar-vocabulary-link").addEventListener("click", function() {
    closeSidebar();
    openVocabularyScreen();
  });
  document.getElementById("sidebar-btn-new-class").addEventListener("click", function() {
    closeSidebar();
    document.getElementById("btn-new-class").click();
  });
}());

// Auth tab switching
document.querySelectorAll(".auth-tab").forEach(function(tab) {
  tab.addEventListener("click", function() {
    showAuthPanel(this.dataset.auth);
  });
});

function showAuthError(formId, msg) {
  var el = document.getElementById(formId + "-error");
  if (!el) return;
  el.textContent = msg;
  el.classList.remove("hidden");
}

function clearAuthError(formId) {
  var el = document.getElementById(formId + "-error");
  if (!el) return;
  el.textContent = "";
  el.classList.add("hidden");
}

document.getElementById("form-login").addEventListener("submit", function(e) {
  e.preventDefault();
  clearAuthError("login");
  var email    = document.getElementById("login-email").value.trim();
  var password = document.getElementById("login-password").value;
  fetch("/api/auth/login", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email, password: password })
  }).then(function(r) { return r.json().then(function(d) { return { ok: r.ok, d: d }; }); })
  .then(function(res) {
    if (!res.ok) { showAuthError("login", serverError(res.d, t("auth.loginFailed"))); return; }
    currentUser = res.d;
    initUserNav();
    renderSharedWithMe();
    restoreLastScreen();
  }).catch(function() { showAuthError("login", t("common.networkError")); });
});

document.getElementById("form-register").addEventListener("submit", function(e) {
  e.preventDefault();
  clearAuthError("register");
  var name     = document.getElementById("register-name").value.trim();
  var email    = document.getElementById("register-email").value.trim();
  var password = document.getElementById("register-password").value;
  fetch("/api/auth/register", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: name, email: email, password: password })
  }).then(function(r) { return r.json().then(function(d) { return { ok: r.ok, d: d }; }); })
  .then(function(res) {
    if (!res.ok) { showAuthError("register", serverError(res.d, t("auth.registrationFailed"))); return; }
    currentUser = res.d;
    initUserNav();
    try { localStorage.removeItem("fc-last-screen"); } catch (_) {}
    renderSharedWithMe();
    restoreLastScreen();
  }).catch(function() { showAuthError("register", t("common.networkError")); });
});

// Forgot password
document.getElementById("btn-forgot-password").addEventListener("click", function() {
  showAuthPanel("forgot");
  document.getElementById("forgot-email").value = document.getElementById("login-email").value;
});
document.getElementById("btn-back-to-login").addEventListener("click", function() {
  showAuthPanel("login");
});
document.getElementById("btn-send-reset").addEventListener("click", function() {
  clearAuthError("forgot");
  document.getElementById("forgot-success").classList.add("hidden");
  var email = document.getElementById("forgot-email").value.trim();
  if (!email) { showAuthError("forgot", t("auth.enterEmail")); return; }
  fetch("/api/auth/forgot-password", {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email })
  }).then(function(r) { return r.json(); })
  .then(function(d) {
    var successEl = document.getElementById("forgot-success");
    successEl.classList.remove("hidden");
    if (d._devResetUrl) {
      successEl.textContent = t("auth.devResetLink", { url: d._devResetUrl });
    } else {
      successEl.textContent = t("auth.resetLinkSent");
    }
  }).catch(function() { showAuthError("forgot", t("common.networkError")); });
});

// Reset password (shown when page loaded with ?token=)
(function() {
  var resetToken = IS_SERVER && window.APP_CONFIG && window.APP_CONFIG.resetToken;
  if (!resetToken) return;
  showAuthPanel("reset");
  document.getElementById("btn-do-reset").addEventListener("click", function() {
    clearAuthError("reset");
    var pw  = document.getElementById("reset-password").value;
    var pw2 = document.getElementById("reset-password2").value;
    if (pw.length < 6) { showAuthError("reset", t("auth.minCharsError")); return; }
    if (pw !== pw2)    { showAuthError("reset", t("auth.passwordsNoMatch")); return; }
    fetch("/api/auth/reset-password", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: resetToken, password: pw })
    }).then(function(r) { return r.json().then(function(d) { return { ok: r.ok, d: d }; }); })
    .then(function(res) {
      if (!res.ok) { showAuthError("reset", serverError(res.d, t("auth.resetFailed"))); return; }
      currentUser = res.d;
      initUserNav();
      try { localStorage.removeItem("fc-last-screen"); } catch (_) {}
      renderSharedWithMe();
      history.replaceState(history.state, "", "/");
      restoreLastScreen();
    }).catch(function() { showAuthError("reset", t("common.networkError")); });
  });
})();

// Check URL params for Google auth errors/success
(function() {
  var params = new URLSearchParams(window.location.search);
  if (params.get("auth_error")) {
    var msgs = {
      google_cancelled: t("auth.googleCancelled"),
      google_failed: t("auth.googleFailed"),
      google_already_linked: t("auth.googleAlreadyLinked"),
      google_email_has_password: t("auth.googleEmailHasPassword"),
      google_unverified: t("auth.googleUnverified"),
      account_suspended: t("error.accountSuspended")
    };
    var msg = msgs[params.get("auth_error")] || t("auth.genericError");
    var reason = params.get("reason");
    if (reason && /^[a-z0-9_]{1,40}$/.test(reason)) msg += " (" + reason + ")";
    showAuthError("login", msg);
    showAuthPanel("login");
    history.replaceState(history.state, "", "/");
  }
  if (params.get("google_linked") === "1") {
    history.replaceState(history.state, "", "/");
    showToast(t("auth.googleLinked"));
  }
})();

// Google sign-in section visibility
(function() {
  if (IS_SERVER && window.APP_CONFIG && window.APP_CONFIG.googleEnabled) {
    document.getElementById("google-auth-section").classList.remove("hidden");
  }
})();

document.getElementById("btn-logout").addEventListener("click", function() {
  closeAllDropdowns();
  try { localStorage.removeItem("fc-last-screen"); } catch (_) {}
  try { localStorage.removeItem("fc-preferences"); } catch (_) {}
  showToast(t("toast.signingOut"));
  fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" })
    .then(function() { showAuthScreen(); }, function() { showToast(t("common.networkError"), "error"); });
});

function prefFontLabel() {
  document.getElementById("pref-font-label").textContent = Math.round(state.fontScale * 100) + "%";
}

function prefRateLabel(rate) {
  var el = document.getElementById("pref-rate-label");
  el.textContent = rate.toFixed(1) + "x";
  el.dataset.rate = rate;
}

// Preferences is a list of topics, each opening its own page. On a phone the list and a page
// take turns, so a page is a short screen instead of one long scroll; from 720px wide the
// list stays on the left. The page shown is #modal-preferences[data-page].
var PREFS_WIDE = window.matchMedia("(min-width: 720px)");

function prefsPageOnPhone() {
  return !PREFS_WIDE.matches && !!document.getElementById("modal-preferences").dataset.page;
}

function showPrefsPage(page) {
  var modal = document.getElementById("modal-preferences");
  var left = modal.dataset.page;
  if (page) modal.dataset.page = page; else delete modal.dataset.page;
  modal.querySelectorAll(".pref-nav-row").forEach(function(row) {
    if (row.dataset.page === page) row.setAttribute("aria-current", "page"); else row.removeAttribute("aria-current");
  });
  modal.querySelector(".modal-body").scrollTop = 0;
  modal.querySelector(".pref-pages").scrollTop = 0;
  if (PREFS_WIDE.matches) return;
  if (page) document.getElementById("pref-back").focus();
  else if (left) document.getElementById("pref-nav-" + left).focus();
}

PREFS_WIDE.addEventListener("change", function() {
  var modal = document.getElementById("modal-preferences");
  if (PREFS_WIDE.matches && !modal.dataset.page) showPrefsPage("appearance");
});

document.getElementById("pref-home").addEventListener("click", function(e) {
  var row = e.target.closest(".pref-nav-row");
  if (row) showPrefsPage(row.dataset.page);
});

// Each topic in the list shows its one headline value on the same line, read from the form
// so it follows a change at once. A second summary line under each topic was tried and
// dropped (2026-10-08): it crowded the rows; one short value on the row itself does not.
function renderPrefNavValues() {
  var active = function(id) { var el = document.querySelector("#" + id + " .pill.active"); return el ? el : null; };
  var theme = active("pref-theme"), goal = active("pref-daily-goal");
  document.getElementById("pref-val-appearance").textContent = theme ? theme.textContent : "";
  document.getElementById("pref-val-plan").textContent = !goal ? "" :
    goal.dataset.value === "0" ? goal.textContent : t("pref.valGoal").replace("{n}", goal.dataset.value);
  var on = document.getElementById("pref-reminders-on");
  document.getElementById("pref-val-reminders").textContent = !IS_SERVER ? "" :
    on.checked ? document.getElementById("pref-reminder-time").value : t("pref.dailyGoalOff");
  updatePaletteMore();
}

// Ten colour themes show at first; the chosen one always shows, even from the rest.
function updatePaletteMore() {
  var grid = document.getElementById("pref-palette");
  var hidden = grid.classList.contains("show-all") ? 0 :
    grid.querySelectorAll(".palette-pill:nth-child(n+12):not(.active)").length;
  var more = document.getElementById("pref-palette-more");
  more.textContent = t("pref.paletteMore").replace("{n}", hidden);
  more.classList.toggle("hidden", !hidden);
}
document.getElementById("pref-palette-more").addEventListener("click", function() {
  document.getElementById("pref-palette").classList.add("show-all");
  updatePaletteMore();
});
["click", "change", "input"].forEach(function(type) {
  document.getElementById("modal-preferences").addEventListener(type, function() { setTimeout(renderPrefNavValues, 0); });
});
document.getElementById("pref-back").addEventListener("click", function() { showPrefsPage(null); });

document.getElementById("btn-open-preferences").addEventListener("click", function() {
  closeAllDropdowns();
  setPillGroup("pref-theme", state.themePref);
  setPillGroup("pref-daily-goal", String(state.dailyGoal));
  document.getElementById("pref-contrast").checked = state.highContrast;
  setPillGroup("pref-palette", state.palette);
  setPillGroup("pref-style", state.style);
  document.getElementById("pref-haptics").checked = state.haptics;
  document.getElementById("pref-sounds").checked = state.sounds;
  if (IS_SERVER) { openWorkloadPrefs(); openMemoryPrefs(); openReminderPrefs(); }
  document.getElementById("pref-haptics-hint").classList.toggle("hidden", !!navigator.vibrate || IPHONE_TAPS);
  prefFontLabel();
  prefRateLabel(state.ttsRate);
  setPrefLang(state.language === "vi" ? "vi" : "en");
  var ttsSupported = !!window.speechSynthesis;
  document.getElementById("pref-rate-decrease").disabled = !ttsSupported;
  document.getElementById("pref-rate-increase").disabled = !ttsSupported;
  document.getElementById("pref-tts-test").disabled = !ttsSupported;
  renderVoicePicker();
  document.getElementById("pref-max-reviews").value =
    (state.maxReviewsPerDay === null || state.maxReviewsPerDay === undefined) ? "" : state.maxReviewsPerDay;
  if (IS_SERVER) {
    document.getElementById("pref-token-reveal").classList.add("hidden");
    document.getElementById("pref-token-value").value = "";
    renderApiTokens();
    renderFeedbackList();
  }
  clearTimeout(prefsSaveTimer);
  prefsLastSent = JSON.stringify(readPrefsForm());
  document.getElementById("pref-palette").classList.remove("show-all");
  renderPrefNavValues();
  showPrefsPage(PREFS_WIDE.matches ? "appearance" : null);
  openModal("preferences");
});

// Tokens are not part of the preferences blob: create and revoke are their own requests.
function renderApiTokens() {
  var list = document.getElementById("pref-token-list");
  store.listApiTokens().then(function(tokens) {
    list.innerHTML = "";
    if (!tokens.length) {
      var none = document.createElement("li");
      none.className = "pref-token-empty";
      none.textContent = t("pref.noTokens");
      list.appendChild(none);
      return;
    }
    tokens.forEach(function(tok) {
      var li = document.createElement("li");
      li.className = "pref-token-item";
      var info = document.createElement("span");
      info.className = "pref-token-info";
      info.textContent = tok.name + " · " + tok.prefix + "… · " +
        (tok.last_used_at ? t("pref.lastUsed", { date: relativeTime(tok.last_used_at) }) : t("pref.neverUsed"));
      var revoke = document.createElement("button");
      revoke.type = "button";
      revoke.className = "btn btn-sm btn-ghost btn-toolbar-danger";
      revoke.textContent = t("pref.revoke");
      revoke.addEventListener("click", function() {
        revoke.disabled = true;
        store.revokeApiToken(tok.id).then(renderApiTokens, function(err) {
          revoke.disabled = false;
          showToast(err.message, "error");
        });
      });
      li.appendChild(info);
      li.appendChild(revoke);
      list.appendChild(li);
    });
  }).catch(function(err) { list.textContent = err.message; });
}

document.getElementById("pref-token-create").addEventListener("click", function() {
  var btn = this;
  var nameEl = document.getElementById("pref-token-name");
  btn.disabled = true;
  store.createApiToken(nameEl.value).then(function(tok) {
    btn.disabled = false;
    nameEl.value = "";
    document.getElementById("pref-token-value").value = tok.token;
    document.getElementById("pref-token-copy").textContent = t("pref.copy");
    document.getElementById("pref-token-reveal").classList.remove("hidden");
    renderApiTokens();
  }, function(err) {
    btn.disabled = false;
    showToast(err.message, "error");
  });
});

document.getElementById("btn-download-backup").addEventListener("click", function() {
  downloadFromApi("/api/export");
});

document.getElementById("pref-token-copy").addEventListener("click", function() {
  var btn = this;
  var input = document.getElementById("pref-token-value");
  var done = function() { btn.textContent = t("pref.copied"); };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(input.value).then(done, function() { input.select(); });
  } else {
    input.select();
  }
});

function setPrefLang(lang) {
  ["en", "vi"].forEach(function(l) {
    var pill = document.getElementById("pref-lang-" + l);
    pill.classList.toggle("active", l === lang);
    pill.setAttribute("aria-pressed", String(l === lang));
  });
}
document.getElementById("pref-lang-en").addEventListener("click", function() { setPrefLang("en"); });
document.getElementById("pref-lang-vi").addEventListener("click", function() { setPrefLang("vi"); });

// Shown at once; savePrefsNow() keeps it a moment later.
document.getElementById("pref-theme").addEventListener("click", function(e) {
  var pill = e.target.closest(".pill");
  if (!pill) return;
  setPillGroup("pref-theme", pill.dataset.value);
  applyThemePref(pill.dataset.value);
});

// Load balancing and easy days (server/lib/workload.js). The scheduler does the work at
// answer time; this is only the settings and a 14-day forecast in the user's local days,
// so a day marked light can be seen against how many cards already fall on it.
var EASY_LEVEL_KEYS = ["pref.easyNormal", "pref.easyLight", "pref.easyMinimum"];
var EASY_DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
var easyDaysDraft = [0, 0, 0, 0, 0, 0, 0];
var workloadForecast = null;

function weekdayName(dow, style) {
  // 2023-01-01 was a Sunday.
  var d = new Date(2023, 0, 1 + dow);
  try { return d.toLocaleDateString(appLocale(), { weekday: style }); }
  catch (_) { return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][dow]; }
}

function renderEasyDays() {
  document.getElementById("pref-easy-days").innerHTML = EASY_DAY_ORDER.map(function(dow) {
    var level = easyDaysDraft[dow];
    return '<button type="button" class="easy-day level-' + level + '" data-day="' + dow + '" data-value="' + level +
      '" data-dirty-text aria-label="' + escHtml(t("pref.easyDayLabel", { day: weekdayName(dow, "long"), level: t(EASY_LEVEL_KEYS[level]) })) + '">' +
      escHtml(weekdayName(dow, "short")) + '<small>' + escHtml(t(EASY_LEVEL_KEYS[level])) + '</small></button>';
  }).join("");
}

// days: [{ day: "YYYY-MM-DD", cnt }] from /stats/future-due, already in local days.
function workloadBars(days, easyDays, today) {
  var byDay = {};
  (days || []).forEach(function(r) { byDay[r.day] = r.cnt; });
  var out = [];
  for (var i = 0; i < 14; i++) {
    var d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    var key = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
    out.push({ date: d, n: byDay[key] || 0, level: easyDays[d.getDay()] });
  }
  return out;
}

function renderWorkloadForecast() {
  var bars = document.getElementById("pref-forecast-bars");
  var axis = document.getElementById("pref-forecast-axis");
  if (!workloadForecast) { bars.innerHTML = ""; axis.innerHTML = ""; document.getElementById("pref-forecast-total").textContent = ""; return; }
  var list = workloadBars(workloadForecast, easyDaysDraft, new Date());
  var max = Math.max.apply(null, list.map(function(b) { return b.n; }).concat([1]));
  var total = list.reduce(function(s, b) { return s + b.n; }, 0);
  document.getElementById("pref-forecast-total").textContent = String(total);
  bars.innerHTML = list.map(function(b) {
    var label = t("pref.forecastBar", { date: b.date.toLocaleDateString(appLocale(), { weekday: "short", month: "short", day: "numeric" }), n: b.n });
    return '<span class="workload-bar level-' + b.level + '" style="height:' + Math.max(2, Math.round(b.n / max * 100)) + '%" title="' + escHtml(label) + '"></span>';
  }).join("");
  axis.innerHTML = list.map(function(b) {
    return '<span class="level-' + b.level + '">' + escHtml(weekdayName(b.date.getDay(), "narrow")) + '</span>';
  }).join("");
}

function openWorkloadPrefs() {
  document.getElementById("pref-load-balance").checked = state.loadBalance;
  easyDaysDraft = state.easyDays.slice();
  renderEasyDays();
  renderWorkloadForecast();
  store.getFutureDue(new Date().getTimezoneOffset()).then(function(r) {
    workloadForecast = (r && r.days) || [];
    renderWorkloadForecast();
  }).catch(function() {});
}

document.getElementById("pref-easy-days").addEventListener("click", function(e) {
  var btn = e.target.closest(".easy-day");
  if (!btn) return;
  var dow = parseInt(btn.dataset.day, 10);
  easyDaysDraft[dow] = (easyDaysDraft[dow] + 1) % 3;
  renderEasyDays();
  renderWorkloadForecast();
  var again = document.querySelector('#pref-easy-days [data-day="' + dow + '"]');
  if (again) again.focus();
});

// How much to remember, and adapting to the learner (server/lib/memory.js). Three named
// choices rather than a percentage, each with what it costs a day and how often you forget;
// adapting runs on the server after answers, and the line under the switch says what it did.
var MEMORY_CHOICES = [
  { value: 85, key: "pref.memoryFewer", forget: 7 },
  { value: 90, key: "pref.memoryBalanced", forget: 10, recommended: true },
  { value: 95, key: "pref.memoryMore", forget: 20, exam: true }
];
var memoryInfo = null;
var memoryChoiceDraft = 90;

// A value saved by the earlier 80-95% slider maps to the nearest choice, as on the server.
function nearestMemoryChoice(v) {
  if (typeof v !== "number" || !isFinite(v) || v < 70 || v > 99) return 90;
  return [85, 95].reduce(function(best, c) { return Math.abs(c - v) < Math.abs(best - v) ? c : best; }, 90);
}

function memoryPerDay(n) {
  return n >= 10 ? String(Math.round(n)) : String(Math.round(n * 10) / 10);
}

function memoryDate(ts) {
  try {
    var d = new Date(ts * 1000), opts = { day: "numeric", month: "short" };
    if (d.getFullYear() !== new Date().getFullYear()) opts.year = "numeric";
    return d.toLocaleDateString(appLocale(), opts);
  } catch (_) { return ""; }
}

function memoryChoicesHtml(info, chosen) {
  var showLoad = !!(info && info.reviewCards && info.load);
  return MEMORY_CHOICES.map(function(c) {
    var on = c.value === chosen;
    var load = showLoad ? info.load[c.value] : null;
    return '<button type="button" class="memory-choice' + (on ? " on" : "") + '" role="radio" aria-checked="' + on +
      '" data-value="' + c.value + '"><span class="memory-radio"></span><b>' + escHtml(t(c.key)) +
      (c.recommended ? '<span class="memory-rec">' + escHtml(t("pref.memoryRecommended")) + "</span>" : "") + "</b>" +
      (load != null ? '<span class="memory-per">' + escHtml(t("pref.memoryPerDay", { n: memoryPerDay(load) })) + "</span>" : "<span></span>") +
      "<small>" + escHtml(t("pref.memoryForget", { n: c.forget })) + (c.exam ? " " + escHtml(t("pref.memoryExam")) : "") + "</small></button>";
  }).join("");
}

// The line under the switch. adapt is the switch as it stands, saved or not.
function memoryStatusHtml(info, adapt) {
  if (!info) return "";
  if (!adapt) return '<p class="pref-hint">' + escHtml(t("pref.adaptOff")) + "</p>";
  var line = function(text, good) { return '<p class="memory-line' + (good ? " good" : "") + '">' + escHtml(text) + "</p>"; };
  if (info.model) return line("✓ " + t("pref.adaptDone", { date: memoryDate(info.model.trainedAt), n: info.model.reviews.toLocaleString(appLocale()) }), true);
  if (info.reviews < info.minReviews) {
    var pct = Math.round(info.reviews / info.minReviews * 100);
    return '<div class="memory-progress" role="progressbar" aria-valuemin="0" aria-valuemax="' + info.minReviews +
      '" aria-valuenow="' + info.reviews + '"><i style="width:' + pct + '%"></i></div>' +
      line(t("pref.adaptWaiting", { n: info.minReviews - info.reviews }));
  }
  var f = info.lastFit;
  if (f && f.result === "standard") return line(t("pref.adaptStandard", { date: memoryDate(f.at) }));
  if (f) return line(t("pref.adaptRetry", { n: Math.max(1, info.nextFitAt - info.reviews) }));
  return line(t("pref.adaptSoon"));
}

function renderMemory() {
  document.getElementById("pref-memory-choices").innerHTML = memoryChoicesHtml(memoryInfo, memoryChoiceDraft);
  document.getElementById("pref-memory-status").innerHTML = memoryStatusHtml(memoryInfo, document.getElementById("pref-adapt-memory").checked);
}

function openMemoryPrefs() {
  memoryChoiceDraft = state.targetRecall;
  document.getElementById("pref-adapt-memory").checked = state.adaptMemory;
  memoryInfo = null;
  renderMemory();
  store.getMemory().then(function(info) { memoryInfo = info; renderMemory(); }).catch(function() {});
}

document.getElementById("pref-memory-choices").addEventListener("click", function(e) {
  var b = e.target.closest(".memory-choice");
  if (!b) return;
  memoryChoiceDraft = parseInt(b.dataset.value, 10);
  renderMemory();
  var again = document.querySelector('#pref-memory-choices [data-value="' + memoryChoiceDraft + '"]');
  if (again) again.focus();
});

document.getElementById("pref-adapt-memory").addEventListener("change", renderMemory);

// ── Study reminders (server/lib/reminders.js) ──
// Turning the switch on asks for notification permission and registers this device with
// the server straight away, because the browser only allows the permission prompt inside a
// tap. The settings themselves (on, time, streak) are kept as they change, like the rest.

function normalizeReminders(r) {
  return { on: r.on === true, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) ? r.time : "20:00", streak: r.streak !== false };
}

function readReminderPrefs() {
  return normalizeReminders({
    on: document.getElementById("pref-reminders-on").checked,
    time: document.getElementById("pref-reminder-time").value,
    streak: document.getElementById("pref-reminder-streak").checked
  });
}

function pushSupported() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

// iPhone and iPad Safari only offer push to a web app opened from the Home Screen.
function needsHomeScreen() {
  var ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  var standalone = navigator.standalone === true || (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches);
  return ios && !standalone;
}

function reminderStatus(key) {
  document.getElementById("pref-reminder-status").textContent = key ? t(key) : "";
}

function renderReminderPrefs() {
  var on = document.getElementById("pref-reminders-on").checked;
  document.getElementById("pref-reminder-options").classList.toggle("hidden", !on);
}

function openReminderPrefs() {
  var r = state.reminders;
  var toggle = document.getElementById("pref-reminders-on");
  toggle.checked = r.on;
  document.getElementById("pref-reminder-time").value = r.time;
  document.getElementById("pref-reminder-streak").checked = r.streak;
  reminderStatus(null);
  toggle.disabled = false;
  if (needsHomeScreen()) { toggle.disabled = !r.on; reminderStatus("pref.reminderIphone"); }
  else if (!pushSupported()) { toggle.disabled = !r.on; reminderStatus("pref.reminderUnsupported"); }
  else if (r.on && Notification.permission === "denied") reminderStatus("pref.reminderBlocked");
  renderReminderPrefs();
}

function urlB64ToBytes(b64) {
  var s = (b64 + "===".slice((b64.length + 3) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  var raw = atob(s), out = new Uint8Array(raw.length);
  for (var i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

// Resolves to null when this device is registered, or to the message key explaining why not.
function subscribeThisDevice() {
  if (!pushSupported()) return Promise.resolve("pref.reminderUnsupported");
  return Notification.requestPermission().then(function(perm) {
    if (perm !== "granted") return "pref.reminderBlocked";
    return store.getReminders().then(function(info) {
      if (!info.available || !info.publicKey) return "pref.reminderFailed";
      return navigator.serviceWorker.ready.then(function(reg) {
        return reg.pushManager.getSubscription().then(function(existing) {
          return existing || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlB64ToBytes(info.publicKey) });
        });
      }).then(function(sub) {
        return store.subscribeReminders(sub.toJSON(), new Date().getTimezoneOffset()).then(function() { return null; });
      });
    });
  }).catch(function() { return "pref.reminderFailed"; });
}

document.getElementById("pref-reminders-on").addEventListener("change", function(e) {
  var toggle = e.target;
  renderReminderPrefs();
  reminderStatus(null);
  if (!toggle.checked) return;
  toggle.disabled = true;
  subscribeThisDevice().then(function(problem) {
    toggle.disabled = false;
    if (problem) { toggle.checked = false; renderReminderPrefs(); schedulePrefsSave(0); }
    reminderStatus(problem);
  });
});

document.getElementById("btn-reminder-test").addEventListener("click", function(e) {
  var btn = e.currentTarget;
  btn.disabled = true;
  store.testReminder().then(function(res) {
    reminderStatus(res && res.sent > 0 ? "pref.reminderSent" : "pref.reminderNoDevice");
  }).catch(function() { reminderStatus("pref.reminderFailed"); })
    .then(function() { btn.disabled = false; });
});

document.getElementById("pref-daily-goal").addEventListener("click", function(e) {
  var pill = e.target.closest(".pill");
  if (!pill) return;
  setPillGroup("pref-daily-goal", pill.dataset.value);
});

document.getElementById("pref-palette").addEventListener("click", function(e) {
  var pill = e.target.closest(".pill");
  if (!pill) return;
  setPillGroup("pref-palette", pill.dataset.value);
  applyPalette(pill.dataset.value);
  applyContrast(state.highContrast);
});

document.getElementById("pref-style").addEventListener("click", function(e) {
  var pill = e.target.closest(".pill");
  if (!pill) return;
  setPillGroup("pref-style", pill.dataset.value);
  // Leaving Classic on the default Parchment shows the style's own colours; any other
  // colour theme the learner chose is kept.
  var palette = document.querySelector("#pref-palette .pill.active");
  if (pill.dataset.value !== "classic" && palette && palette.dataset.value === "parchment") {
    setPillGroup("pref-palette", "own");
    state.palette = "own";
  } else if (pill.dataset.value === "classic" && palette && palette.dataset.value === "own") {
    setPillGroup("pref-palette", "parchment");
    state.palette = "parchment";
  }
  applyStyle(pill.dataset.value);
});

document.getElementById("pref-contrast").addEventListener("change", function() {
  applyContrast(this.checked);
});

// A sample only; savePrefsNow() changes the setting.
document.getElementById("pref-sounds").addEventListener("change", function() {
  if (!this.checked) return;
  try { var c = soundContext(); if (c) SOUNDS.correct(c); } catch (_) {}
});

document.getElementById("pref-haptics").addEventListener("change", function() {
  if (!this.checked || !navigator.vibrate) return;
  try { navigator.vibrate(HAPTIC_PATTERNS.select); } catch (_) {}
});

document.getElementById("pref-font-decrease").addEventListener("click", function() {
  applyFontScale(state.fontScale - FONT_SCALE_STEP);
  prefFontLabel();
});
document.getElementById("pref-font-increase").addEventListener("click", function() {
  applyFontScale(state.fontScale + FONT_SCALE_STEP);
  prefFontLabel();
});

document.getElementById("pref-rate-decrease").addEventListener("click", function() {
  var cur = parseFloat(document.getElementById("pref-rate-label").dataset.rate) || 0.9;
  prefRateLabel(Math.round(Math.max(TTS_RATE_MIN, cur - TTS_RATE_STEP) * 10) / 10);
});
document.getElementById("pref-rate-increase").addEventListener("click", function() {
  var cur = parseFloat(document.getElementById("pref-rate-label").dataset.rate) || 0.9;
  prefRateLabel(Math.round(Math.min(TTS_RATE_MAX, cur + TTS_RATE_STEP) * 10) / 10);
});

document.getElementById("pref-tts-test").addEventListener("click", function() {
  var rate = parseFloat(document.getElementById("pref-rate-label").dataset.rate) || 0.9;
  speakWith(t("tts.testPhrase"), rate);
});

var VOICE_SAMPLE = {
  vi: "Xin chào, thẻ của bạn sẽ được đọc bằng giọng này.", en: "Hello, this is how your cards will sound.",
  ja: "こんにちは。カードはこの声で読まれます。", zh: "你好，你的卡片会用这个声音朗读。", ko: "안녕하세요. 카드는 이 목소리로 읽힙니다.",
  fr: "Bonjour, vos cartes seront lues avec cette voix.", es: "Hola, tus tarjetas sonarán con esta voz.", de: "Hallo, so klingen deine Karten."
};

// One group per language read on this device (and the app's language and English), each with
// Automatic and the best voice of up to four accents; the rest wait behind More voices.
function renderVoicePicker() {
  var box = document.getElementById("pref-voices");
  if (!box) return;
  var langs = [state.language === "vi" ? "vi" : "en", "en"].concat(spokenLangs());
  langs = langs.filter(function(l, i) { return SPEECH_LANGS[l] && langs.indexOf(l) === i && voiceShortlist(l).all.length; });
  if (!window.speechSynthesis || !langs.length) { box.innerHTML = ""; return; }
  var chosen = chosenVoices(), anyPlain = false;
  function region(v) {
    try { return _voiceAccent(v) ? new Intl.DisplayNames([appLocale()], { type: "region" }).of(_voiceAccent(v)) : ""; } catch (_) { return _voiceAccent(v); }
  }
  function chip(lang, uri, name, detail, on) {
    return '<button type="button" class="voice-chip" data-lang="' + lang + '" data-voice="' + escHtml(uri) + '" aria-pressed="' + on + '">' +
      '<span class="voice-play" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg></span>' +
      '<span class="voice-who"><b>' + escHtml(name) + '</b><small>' + escHtml(detail) + '</small></span></button>';
  }
  box.innerHTML = langs.map(function(lang) {
    var list = voiceShortlist(lang), auto = autoVoice(lang);
    var pick = list.all.some(function(v) { return v.voiceURI === chosen[lang]; }) ? chosen[lang] : "";
    if (!list.all.some(function(v) { return _voiceRank(v) < 2; })) anyPlain = true;
    function voice(v) {
      var detail = [region(v), _voiceRank(v) < 2 ? t("pref.voiceBetter") : "", v.localService === false ? t("pref.voiceOnline") : ""];
      return chip(lang, v.voiceURI, v.name.replace(/\s*\([^)]*\)$/, ""), detail.filter(Boolean).join(" · "), list.all.length === 1 || pick === v.voiceURI);
    }
    var autoChip = list.all.length > 1 ? chip(lang, "", t("pref.voiceAuto"), auto.name.replace(/\s*\([^)]*\)$/, ""), !pick) : "";
    var restOpen = list.rest.some(function(v) { return v.voiceURI === pick; });
    return '<div class="voice-lang"><span class="form-label">' + escHtml(speechLangName(lang)) + '</span>' +
      '<div class="voice-chips">' + autoChip + list.top.map(voice).join("") +
      (list.rest.length ? '<div class="voice-rest' + (restOpen ? "" : " hidden") + '">' + list.rest.map(voice).join("") + '</div>' : "") + '</div>' +
      (list.rest.length && !restOpen ? '<button type="button" class="voice-more">' + escHtml(t("pref.voiceMore").replace("{n}", list.rest.length)) + '</button>' : "") +
      '</div>';
  }).join("") +
    '<p class="pref-hint">' + escHtml(t("pref.voiceHint")) + (anyPlain ? " " + escHtml(t("pref.voiceBetterTip")) : "") + '</p>';
}

document.getElementById("pref-voices").addEventListener("click", function(e) {
  var more = e.target.closest(".voice-more");
  if (more) {
    more.previousElementSibling.querySelector(".voice-rest").classList.remove("hidden");
    more.remove();
    return;
  }
  var c = e.target.closest(".voice-chip");
  if (!c) return;
  var lang = c.dataset.lang;
  chooseVoice(lang, c.dataset.voice);
  c.closest(".voice-lang").querySelectorAll(".voice-chip").forEach(function(o) { o.setAttribute("aria-pressed", String(o === c)); });
  speakWith(VOICE_SAMPLE[lang], parseFloat(document.getElementById("pref-rate-label").dataset.rate) || 0.9, lang);
});
if (window.speechSynthesis && typeof window.speechSynthesis.addEventListener === "function") {
  // Chrome lists its voices a moment after load, and its Google voices later still.
  window.speechSynthesis.addEventListener("voiceschanged", renderVoicePicker);
}

// Every change is kept as it is made: there is no Save button to forget, and closing
// Preferences never throws anything away. The controls only update the form; this reads the
// whole form after each tap or edit and sends it when something actually changed.
var prefsSaveTimer = null;
var prefsLastSent = null;

// Empty = no limit (null); 0 is a real "study nothing today" cap, so anything else that isn't
// a whole number is rejected rather than quietly becoming 0.
function maxReviewsFieldInvalid() {
  var maxField = document.getElementById("pref-max-reviews");
  var raw = maxField.value.trim();
  return maxField.validity.badInput || (raw !== "" && !/^\d+$/.test(raw));
}

// An invalid Max reviews keeps its saved value; it used to make this return nothing, so no
// other change saved either, and closing the dialog dropped them all.
function readPrefsForm() {
  var maxReviewsRaw = document.getElementById("pref-max-reviews").value.trim();
  var theme = document.querySelector("#pref-theme .pill.active").dataset.value;
  var palette = document.querySelector("#pref-palette .pill.active").dataset.value;
  var stylePill = document.querySelector("#pref-style .pill.active");
  var style = stylePill ? stylePill.dataset.value : state.style;
  var highContrast = document.getElementById("pref-contrast").checked;
  var haptics = document.getElementById("pref-haptics").checked;
  var sounds = document.getElementById("pref-sounds").checked;
  var rate = parseFloat(document.getElementById("pref-rate-label").dataset.rate) || 0.9;
  var lang = document.getElementById("pref-lang-vi").classList.contains("active") ? "vi" : "en";
  var maxReviews = maxReviewsFieldInvalid() ? state.maxReviewsPerDay : maxReviewsRaw === "" ? null : parseInt(maxReviewsRaw, 10);
  var goalPill = document.querySelector("#pref-daily-goal .pill.active");
  var dailyGoal = goalPill ? parseInt(goalPill.dataset.value, 10) : state.dailyGoal;
  var prefs = { theme: theme, style: style, palette: palette, highContrast: highContrast, haptics: haptics, sounds: sounds, fontScale: state.fontScale, ttsRate: rate, language: lang, maxReviewsPerDay: maxReviews, dailyGoal: dailyGoal };
  if (IS_SERVER) {
    prefs.loadBalance = document.getElementById("pref-load-balance").checked;
    prefs.easyDays = easyDaysDraft.slice();
    prefs.targetRecall = memoryChoiceDraft;
    prefs.adaptMemory = document.getElementById("pref-adapt-memory").checked;
    prefs.reminders = readReminderPrefs();
    // Where the user is now, so a reminder set for 8:00 PM follows them when they travel.
    prefs.reminderTz = new Date().getTimezoneOffset();
  }
  return prefs;
}

function flashPrefsSaved() {
  var el = document.getElementById("pref-saved");
  el.textContent = "\u2713 " + t("pref.saved");
  el.classList.add("show");
  clearTimeout(flashPrefsSaved.timer);
  flashPrefsSaved.timer = setTimeout(function() { el.classList.remove("show"); }, 1600);
}

function savePrefsNow() {
  clearTimeout(prefsSaveTimer);
  prefsSaveTimer = null;
  var maxField = document.getElementById("pref-max-reviews");
  var prefs = readPrefsForm();
  if (maxReviewsFieldInvalid()) showFieldError(maxField, t("pref.maxReviewsInvalid"));
  else clearFieldError(maxField);
  var sent = JSON.stringify(prefs);
  if (sent === prefsLastSent) return;
  prefsLastSent = sent;
  applyThemePref(prefs.theme);
  applyStyle(prefs.style);
  applyPalette(prefs.palette);
  applyContrast(prefs.highContrast);
  state.haptics = prefs.haptics;
  state.sounds = prefs.sounds;
  state.ttsRate = prefs.ttsRate;
  if (prefs.language !== state.language) applyLanguage(prefs.language);
  state.maxReviewsPerDay = prefs.maxReviewsPerDay;
  state.dailyGoal = prefs.dailyGoal;
  if (IS_SERVER) {
    state.loadBalance = prefs.loadBalance;
    state.easyDays = prefs.easyDays.slice();
    state.targetRecall = prefs.targetRecall;
    state.adaptMemory = prefs.adaptMemory;
    state.reminders = prefs.reminders;
  }
  _refreshDashHeroCards();
  // A changed review cap changes what Study Setup matches (and whether Start is enabled).
  if (getActiveScreen() === "setup" && state.setupDataPromise) state.setupDataPromise.then(updateSetupMatchCount);
  // Merge into the cached blob rather than overwriting it — a plain overwrite would drop
  // studyPresets (and any other field this handler doesn't know about) from the local cache
  // until the next server fetch re-syncs it.
  try {
    var cachedPrefs = JSON.parse(localStorage.getItem("fc-preferences") || "{}");
    localStorage.setItem("fc-preferences", JSON.stringify(Object.assign({}, cachedPrefs, prefs)));
  } catch (_) {}
  if (!IS_SERVER) { flashPrefsSaved(); return; }
  fetch("/api/auth/preferences", {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: sent
  }).then(function(res) {
    if (!res.ok) throw new Error(res.status);
    flashPrefsSaved();
  }).catch(function() {
    // Not marked as sent, so the next change, or closing Preferences, tries again.
    if (prefsLastSent === sent) prefsLastSent = null;
    showToast(t("common.networkError"), "error");
  });
}

function schedulePrefsSave(delay) {
  clearTimeout(prefsSaveTimer);
  prefsSaveTimer = setTimeout(savePrefsNow, delay);
}

// Taps wait a moment so pressing A+ four times sends one request, not four. Typing waits
// longer, so "150" is not saved as 1, then 15.
(function() {
  var modal = document.getElementById("modal-preferences");
  var skip = "[data-no-dirty], .pref-nav-row, #pref-back, .modal-close, #pref-tts-test, #btn-reminder-test, #btn-replay-tutorial";
  ["click", "change"].forEach(function(type) {
    modal.addEventListener(type, function(e) { if (!e.target.closest(skip)) schedulePrefsSave(300); });
  });
  modal.addEventListener("input", function(e) { if (!e.target.closest(skip)) schedulePrefsSave(800); });
})();

/* ============================
   DASHBOARD METRICS MODAL
   ============================ */
var _dashMetricDraft = null;
var _studyTimeWindowDraft = null;

function _renderDashMetricsModalRows() {
  var list = document.getElementById("dash-metrics-list");
  if (!list) return;
  list.innerHTML = DASH_METRICS.map(function(m) {
    var mode = _dashMetricDraft[m.key] === "hidden" ? "hidden" : "show";
    var pills = ["hidden", "show"].map(function(opt) {
      var labelKey = "dashboard.metric" + opt.charAt(0).toUpperCase() + opt.slice(1);
      return '<button type="button" class="pill' + (mode === opt ? " active" : "") + '" data-mode="' + opt + '">' + t(labelKey) + "</button>";
    }).join("");
    return '<div class="dash-metric-row">' +
      '<span class="dash-metric-row-label">' + t(m.labelKey) + "</span>" +
      '<div class="dash-metric-mode-group" data-metric="' + m.key + '">' + pills + "</div>" +
    "</div>";
  }).join("");
}

var STUDY_TIME_WINDOW_OPTIONS = [
  { days: null, labelKey: "stat.allTime" },
  { days: 7,    labelKey: "dashboard.days7" },
  { days: 30,   labelKey: "dashboard.days30" },
  { days: 60,   labelKey: "dashboard.days60" },
  { days: 90,   labelKey: "dashboard.days90" }
];

function _renderStudyTimeWindowBar() {
  var bar = document.getElementById("dash-studytime-window-bar");
  if (!bar) return;
  bar.innerHTML = STUDY_TIME_WINDOW_OPTIONS.map(function(o) {
    var isActive = o.days === _studyTimeWindowDraft;
    return '<button type="button" class="pill' + (isActive ? " active" : "") + '" data-window="' + (o.days || "") + '">' +
      escHtml(t(o.labelKey)) + '</button>';
  }).join("");
}

// The metric settings' only way in since the Dashboard lost its hero card (2026-12-10).
document.getElementById("btn-dash-metrics").addEventListener("click", function() {
  _dashMetricDraft = Object.assign({}, DEFAULT_DASH_METRIC_CONFIG, state.dashMetricConfig);
  _studyTimeWindowDraft = state.studyTimeWindowDays;
  _renderDashMetricsModalRows();
  _renderStudyTimeWindowBar();
  openModal("dash-metrics");
});

document.getElementById("dash-metrics-list").addEventListener("click", function(e) {
  var modeBtn = e.target.closest(".pill");
  if (!modeBtn) return;
  var group = modeBtn.closest(".dash-metric-mode-group");
  _dashMetricDraft[group.dataset.metric] = modeBtn.dataset.mode;
  group.querySelectorAll(".pill").forEach(function(p) { p.classList.toggle("active", p === modeBtn); });
});

document.getElementById("dash-studytime-window-bar").addEventListener("click", function(e) {
  var winBtn = e.target.closest(".pill");
  if (!winBtn) return;
  _studyTimeWindowDraft = winBtn.dataset.window ? parseInt(winBtn.dataset.window, 10) : null;
  this.querySelectorAll(".pill").forEach(function(p) { p.classList.toggle("active", p === winBtn); });
});

document.getElementById("btn-save-dash-metrics").addEventListener("click", function() {
  state.dashMetricConfig = Object.assign({}, DEFAULT_DASH_METRIC_CONFIG, _dashMetricDraft);
  var windowChanged = _studyTimeWindowDraft !== state.studyTimeWindowDays;
  state.studyTimeWindowDays = _studyTimeWindowDraft;
  var prefs = { dashMetricConfig: state.dashMetricConfig };
  try {
    var cachedPrefs = JSON.parse(localStorage.getItem("fc-preferences") || "{}");
    localStorage.setItem("fc-preferences", JSON.stringify(Object.assign({}, cachedPrefs, prefs)));
  } catch (_) {}
  try {
    localStorage.setItem("fc-studytime-window", state.studyTimeWindowDays == null ? "" : String(state.studyTimeWindowDays));
  } catch (_) {}
  fetch("/api/auth/preferences", {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(prefs)
  }).catch(function() {});
  if (windowChanged) {
    store.getDashboard(state.studyTimeWindowDays).then(function(dash) {
      if (state._dashHeroData) state._dashHeroData.studyTime = dash.studyTime;
      _refreshDashHeroCards();
    });
  } else {
    _refreshDashHeroCards();
  }
  closeModal("dash-metrics");
});

/* ============================
   INIT
   ============================ */

// Choose adapter
var store = IS_SERVER ? SQLiteAdapter : LocalStorageAdapter;
// Answers kept on the phone go as soon as there is a chance. "online" alone missed most of
// them: iOS rarely fires it for a weak signal coming back, and an app reopened from the
// background fires nothing at all, so they waited for the next answer or launch.
if (IS_SERVER) {
  window.addEventListener("online", SQLiteAdapter.flushPending);
  document.addEventListener("visibilitychange", function() {
    if (document.visibilityState === "visible") SQLiteAdapter.flushPending();
  });
  setInterval(function() {
    if (navigator.onLine !== false && document.visibilityState === "visible") SQLiteAdapter.flushPending();
  }, 60000);
}
try {
  var flashToast = sessionStorage.getItem("fc-flash-toast");
  if (flashToast) { sessionStorage.removeItem("fc-flash-toast"); showToast(flashToast); }
} catch (_) {}
["btn-fc-translate-front", "btn-fc-translate-back"].forEach(function(id) {
  var button = document.getElementById(id);
  button.classList.toggle("hidden", !(IS_SERVER && window.APP_CONFIG.translationEnabled));
  button.addEventListener("click", function(e) {
    // The card itself flips (and clears the translation) on click.
    e.stopPropagation();
    translateVisibleFlashcardSide();
  });
});

document.documentElement.setAttribute("lang", state.language);
applyI18n();
try {
  var cachedStartPrefs = JSON.parse(localStorage.getItem("fc-preferences") || "{}");
  state.style = styleFromPrefs(cachedStartPrefs);
  state.highContrast = cachedStartPrefs.highContrast === true;
  applyPalette(paletteFromPrefs(cachedStartPrefs));
  applyStyle(state.style);
  applyThemePref(themeFromPrefs(cachedStartPrefs));
} catch (_) { applyPalette("parchment"); applyThemePref("system"); }

// Offline shell for the installed app (client/sw.js). Not on plain http other than localhost,
// where browsers refuse service workers anyway.
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  navigator.serviceWorker.register("/sw.js").catch(function() {});
}

if (IS_SERVER && !currentUser) {
  showScreen("auth");
} else {
  initUserNav();
  // Export/import both hit server routes (GET /api/export/flashcards, POST
  // /api/import/flashcards) with no local/offline equivalent — hidden outright rather than
  // shown-then-erroring, same treatment as the image-def format pill and other server-only
  // affordances.
  if (!IS_SERVER) {
    ["btn-export-class", "btn-export-lesson", "btn-export-classes", "btn-import-flashcards", "setup-filter-updated", "setup-filter-leeches", "pref-workload", "pref-memory", "pref-reminders", "pref-api-tokens", "pref-backup", "pref-nav-memory", "pref-nav-reminders", "pref-nav-data", "pref-nav-feedback", "pref-nav-account", "sidebar-upstream-link", "sidebar-vocabulary-link", "sidebar-achievements-link"].forEach(function(id) {
      document.getElementById(id).classList.add("hidden");
    });
  }
  renderSharedWithMe();
  restoreLastScreen();
}

/* ============================
   MY PLAN AND ADMIN (server mode)
   My plan shows the pages left for turning books into cards; nothing else is limited.
   Admin is for the user ids in ADMIN_USER_IDS: the server answers 404 to anyone else, so
   showing the link to them would only lead to an error.
   ============================ */
function planDate(sec) {
  return new Date(sec * 1000).toLocaleDateString(appLocale(), { day: "numeric", month: "numeric", year: "numeric" });
}

function planNum(n) { return Number(n).toLocaleString(appLocale()); }

function planPill(id, name) {
  return '<span class="plan-pill plan-pill-' + escHtml(id) + '">' + escHtml(name) + '</span>';
}

function openPlanScreen() {
  showScreen("plan");
  var loading = document.getElementById("plan-loading");
  var error = document.getElementById("plan-error");
  var body = document.getElementById("plan-body");
  loading.classList.remove("hidden");
  error.classList.add("hidden");
  body.classList.add("hidden");
  store.getPlan().then(function(p) {
    loading.classList.add("hidden");
    renderPlan(p);
    body.classList.remove("hidden");
  }).catch(function(err) {
    loading.classList.add("hidden");
    error.querySelector("p").textContent = t("plan.loadFailed", { message: err.message });
    error.classList.remove("hidden");
  });
}

function planHistoryText(h, ttl) {
  var title = h.title || t("plan.jobUntitled");
  if (h.kind === "adjust") return t("plan.adjusted") + (h.note ? ": " + h.note : "");
  if (h.status === "committed") return t("plan.jobDone", { title: title });
  var stale = h.status === "reserved" && h.created_at <= Date.now() / 1000 - ttl;
  if (h.status === "refunded" || stale) return t("plan.jobRefunded", { title: title });
  return t("plan.jobRunning", { title: title });
}

function planHistoryPages(h, ttl) {
  var counts = h.kind === "adjust" || h.status === "committed" ||
    (h.status === "reserved" && h.created_at > Date.now() / 1000 - ttl);
  if (!counts || !h.pages) return "0";
  return (h.pages > 0 ? "−" : "+") + planNum(Math.abs(h.pages));
}

function renderPlan(p) {
  var byId = {};
  p.tiers.forEach(function(x) { byId[x.id] = x; });
  var pill = document.getElementById("plan-current-pill");
  pill.className = "plan-pill plan-pill-" + p.plan;
  pill.textContent = p.expiresAt ? t("plan.expires", { name: p.name, date: planDate(p.expiresAt) }) : p.name;
  document.getElementById("plan-left-num").textContent = planNum(p.remaining);
  document.getElementById("plan-left-of").textContent =
    t(p.resetsAt ? "plan.leftMonth" : "plan.leftOnce", { limit: planNum(p.limit) });
  var usedPct = p.limit ? Math.min(100, Math.round(p.used / p.limit * 100)) : 100;
  var fill = document.getElementById("plan-bar-fill");
  fill.style.width = usedPct + "%";
  fill.parentNode.classList.toggle("is-empty", p.remaining === 0);
  document.getElementById("plan-reset-line").textContent = p.resetsAt
    ? t("plan.resets", { date: planDate(p.resetsAt), limit: planNum(p.limit) })
    : t("plan.freeOnce", { limit: planNum(p.limit) });
  var pending = document.getElementById("plan-pending-line");
  pending.classList.toggle("hidden", !p.pendingPlan);
  if (p.pendingPlan) pending.textContent = t("plan.pending", { date: planDate(p.pendingAt), name: byId[p.pendingPlan].name });

  document.getElementById("plan-tiers").innerHTML = p.tiers.map(function(x) {
    var cur = x.id === p.plan;
    return '<div class="plan-tier' + (cur ? ' is-current' : '') + '"' + (cur ? ' aria-current="true"' : '') + '>' +
      '<b class="plan-tier-name">' + escHtml(cur ? t("plan.yours", { name: x.name }) : x.name) + '</b>' +
      '<div class="plan-tier-price">$' + x.price + (x.once ? '' : '<span>' + escHtml(t("plan.priceMonth")) + '</span>') + '</div>' +
      '<div class="plan-tier-pages">' + escHtml(t(x.once ? "plan.once" : "plan.perMonth", { n: planNum(x.pages) })) + '</div>' +
      '<div class="plan-tier-blurb">' + escHtml(t("plan.blurb." + x.id)) + '</div></div>';
  }).join("");

  var hist = document.getElementById("plan-history");
  if (!p.history.length) { hist.innerHTML = '<p class="plan-note">' + escHtml(t("plan.historyEmpty")) + '</p>'; return; }
  hist.innerHTML = '<div class="admin-table-wrap"><table class="plan-history-table"><thead><tr><th>' + escHtml(t("plan.colDate")) +
    '</th><th>' + escHtml(t("plan.colWhat")) + '</th><th class="num">' + escHtml(t("plan.colPages")) + '</th></tr></thead><tbody>' +
    p.history.map(function(h) {
      return '<tr><td class="num">' + planDate(h.created_at) + '</td><td>' + escHtml(planHistoryText(h, p.reserveTtl)) +
        '</td><td class="num">' + planHistoryPages(h, p.reserveTtl) + '</td></tr>';
    }).join("") + '</tbody></table></div>';
}

// KnowledgeApp labels each step "n/5 <stage> · <what>" (workflow.py's STAGES), and the sync
// after them "sending cards". Each step lists the parts it always runs, weighted by the share of
// the whole run each took on a 520-page book (Dec 2026): merge and the check against the book
// are most of it. Parts a book may skip (translate, split, shorten) weigh nothing and show only
// while they run.
var BOOK_STEPS = [
  { key: "read", stage: "P1", subs: [["concepts", /inventor/, 7]] },
  { key: "write", stage: "P2", subs: [["define", /^P2$/, 8], ["merge", /merge/, 41]] },
  { key: "clean", stage: "clean", subs: [["trim", /trimming/, 1], ["translate", /translat/, 0], ["ground", /grounding/, 32],
    ["split", /split/, 0], ["tighten", /rewriting|tighten/, 0]] },
  { key: "lessons", stage: "lessons", subs: [["refile", /refiling/, 0], ["group", /./, 9]] },
  { key: "finish", stage: "map", subs: [["order", /./, 1], ["send", /^$/, 1]] }
];

// { step, sub, subs: [[key, state]], pct } for a running job's step text and counts.
function bookProgress(j) {
  var text = j.step || "", m = text.match(/^(\d)\/5 (\w+)(?: · (.*))?$/);
  var step = 0, what = "";
  if (m) { step = Math.max(0, Math.min(4, m[1] - 1)); what = m[3] || ""; }
  else if (/^sending/.test(text)) { step = 4; what = "\u0000send"; }
  var subs = BOOK_STEPS[step].subs, sub = -1;
  if (what === "\u0000send") sub = subs.length - 1;
  else if (m) for (var k = 0; k < subs.length; k++) if (subs[k][1].test(what)) { sub = k; break; }
  var frac = j.total_units ? Math.min(1, (j.done_units || 0) / j.total_units) : 0;
  var pct = 0;
  BOOK_STEPS.forEach(function(st, i) {
    st.subs.forEach(function(x, k) {
      if (i < step || (i === step && k < sub)) pct += x[2];
      else if (i === step && k === sub) pct += x[2] * frac;
    });
  });
  var shown = [];
  subs.forEach(function(x, k) {
    var state = k < sub ? "done" : k === sub ? "cur" : "";
    if (x[2] || state === "cur") shown.push([x[0], state]);
  });
  return { step: step, sub: sub, subs: shown, pct: Math.min(99, pct) };
}

function bookMinutes(sec) {
  var n = Math.max(1, Math.round(sec / 60));
  return n < 60 ? t("books.min", { n: n }) : t("books.hourMin", { h: Math.floor(n / 60), m: n % 60 });
}

// Time left from the pace so far: the run's share done against the time it took. Too early to
// mean anything below 3%.
function bookEta(pct, elapsed) {
  if (pct < 3 || elapsed < 60) return t("books.etaWait");
  var left = elapsed / (pct / 100) - elapsed;
  return left < 90 ? t("books.etaSoon") : t("books.eta", { time: bookMinutes(left) });
}

// A step with no count yet (a new stretch) must not pull the bar back; per job, it only grows.
var bookPctSeen = {};

function renderBookRunning(j) {
  var p = bookProgress(j);
  var pct = Math.max(p.pct, bookPctSeen[j.id] || 0);
  bookPctSeen[j.id] = pct;
  var now = Date.now() / 1000;
  var elapsed = j.started_at ? now - j.started_at : 0;
  var times = [];
  try { times = JSON.parse(j.step_started || "[]") || []; } catch (_) {}
  // A finished step took until the next step began; a later step is its share of the whole run
  // at the pace so far, once there is a pace to go by.
  var total = pct >= 3 && elapsed >= 60 ? elapsed / (pct / 100) : 0;
  function stepTime(i) {
    if (i < p.step) {
      var end = null;
      for (var k = i + 1; k <= p.step && end === null; k++) if (times[k]) end = times[k];
      return times[i] && end ? bookMinutes(end - times[i]) : t("books.stepDone");
    }
    if (i === p.step) return times[i] ? t("books.stepNowFor", { time: bookMinutes(now - times[i]) }) : t("books.stepNow");
    var w = 0;
    BOOK_STEPS[i].subs.forEach(function(x) { w += x[2]; });
    return total ? t("books.stepGuess", { time: bookMinutes(total * w / 100) }) : "";
  }
  var steps = BOOK_STEPS.map(function(st, i) {
    var cls = i < p.step ? "is-done" : i === p.step ? "is-current" : "";
    var name = t("books.step." + st.key);
    return '<li class="book-step ' + cls + '"' + (i === p.step ? ' aria-current="step"' : '') + '>' +
      '<span class="book-step-dot" aria-hidden="true">' + (i < p.step ? '✓' : i + 1) + '</span>' +
      '<span class="book-step-name">' + escHtml(name) + '</span>' +
      '<span class="book-step-state">' + escHtml(stepTime(i)) + '</span></li>';
  }).join("");
  var chips = p.subs.map(function(x) {
    var label = t("books.sub." + x[0]);
    if (x[1] === "cur" && j.total_units) label += " " + t("books.units", { done: planNum(j.done_units || 0), total: planNum(j.total_units) });
    if (x[1] === "done") label += " ✓";
    return '<span class="book-sub' + (x[1] ? " is-" + x[1] : "") + '">' + escHtml(label) + '</span>';
  }).join("");
  var tail = [bookEta(pct, elapsed)];
  if (elapsed >= 60) tail.push(t("books.elapsed", { time: bookMinutes(elapsed) }));
  if (j.pages) tail.push(t("books.pages", { n: planNum(j.pages) }));
  return '<ol class="book-steps" aria-label="' + escHtml(t("books.stepsLabel", { n: p.step + 1, name: t("books.step." + BOOK_STEPS[p.step].key) })) + '">' + steps + '</ol>' +
    '<div class="book-subs">' + chips + '</div>' +
    '<div class="plan-bar book-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(pct) + '"><i style="width:' + pct.toFixed(1) + '%"></i></div>' +
    '<div class="book-totals"><b>' + escHtml(t("books.pct", { n: Math.round(pct) })) + '</b><span>' + escHtml(tail.join(" · ")) + '</span></div>';
}

var booksPoll = null;

function booksActive(jobs) {
  return jobs.filter(function(j) { return j.status === "queued" || j.status === "running"; }).length;
}

function setBooksBadge(n) {
  var b = document.getElementById("sidebar-books-badge");
  b.textContent = n;
  b.classList.toggle("hidden", !n);
}

function openBooksScreen() {
  showScreen("books");
  document.getElementById("books-error").classList.add("hidden");
  store.getPlan().then(renderBooksPages).catch(function() {});
  loadBooks();
}

function loadBooks() {
  clearTimeout(booksPoll);
  return store.getBookJobs().then(function(jobs) {
    renderBooks(jobs);
    // Only while the screen is open and something can still change.
    if (booksActive(jobs) && document.getElementById("screen-books").classList.contains("active"))
      booksPoll = setTimeout(loadBooks, 5000);
  }).catch(function(err) {
    var box = document.getElementById("books-error");
    box.querySelector("p").textContent = t("books.loadFailed", { message: err.message });
    box.classList.remove("hidden");
  });
}

function renderBooksPages(p) {
  document.getElementById("books-left-num").textContent = planNum(p.remaining);
  document.getElementById("books-left-of").textContent =
    t(p.resetsAt ? "plan.leftMonth" : "plan.leftOnce", { limit: planNum(p.limit) });
  var fill = document.getElementById("books-bar-fill");
  fill.style.width = (p.limit ? Math.min(100, Math.round(p.used / p.limit * 100)) : 100) + "%";
  fill.parentNode.classList.toggle("is-empty", p.remaining === 0);
}

function renderBooks(jobs) {
  bookLastJob = jobs[0] || null;
  setBooksBadge(booksActive(jobs));
  document.getElementById("books-empty").classList.toggle("hidden", jobs.length > 0);
  document.getElementById("books-list").innerHTML = jobs.map(function(j) {
    var meta = [], extra = "", action = "", notice = bookNotice(j.notice);
    var del ='<button class="btn btn-ghost btn-sm" data-book-delete="' + escHtml(j.id) + '">' + escHtml(t("books.delete")) + '</button>';
    if (j.status === "running") {
      extra = renderBookRunning(j);
      action = '<button class="btn btn-ghost btn-sm" data-book-cancel="' + escHtml(j.id) + '">' + escHtml(t("books.stop")) + '</button>';
    } else if (j.status === "queued") {
      action = '<button class="btn btn-ghost btn-sm" data-book-cancel="' + escHtml(j.id) + '">' + escHtml(t("books.cancel")) + '</button>';
    } else if (j.status === "done") {
      if (j.pages) meta.push(t("books.pages", { n: planNum(j.pages) }));
      meta.push(planDate(j.finished_at));
      if (j.class_id) action = '<button class="btn btn-outline btn-sm" data-book-class="' + escHtml(j.class_id) + '">' + escHtml(t("books.openClass")) + '</button>';
      action += del;
    } else if (j.status === "failed") {
      if (j.pages && j.pages_status === "refunded") meta.push(t("books.refunded", { n: planNum(j.pages) }));
      meta.push(planDate(j.finished_at));
      if (j.error) extra = '<p class="book-error">' + escHtml(j.error) + '</p>';
      if (j.retryable) action = '<button class="btn btn-outline btn-sm" data-book-retry="' + escHtml(j.id) + '">' + escHtml(t("books.retry")) + '</button>';
      action += del;
    } else {
      meta.push(planDate(j.finished_at || j.created_at));
      action = del;
    }
    return '<div class="book-row book-' + escHtml(j.status) + '"><div class="book-main">' +
      '<div class="book-head"><b class="book-name">' + escHtml(j.name || j.filename) + '</b>' +
      '<span class="book-pill">' + escHtml(t("books.status." + j.status)) + '</span>' +
      (j.language ? '<span class="book-chip">' + escHtml(t("books.lang." + j.language)) + '</span>' : '') +
      (j.notes ? '<span class="book-chip" title="' + escHtml(j.notes) + '">' + escHtml(t("books.hasNotes")) + '</span>' : '') +
      (j.source_url ? '<span class="book-chip" title="' + escHtml(j.source_url) + '">' + escHtml(t(/[?&]list=/.test(j.source_url) ? "books.playlist" : "books.youtube")) + '</span>' : '') +
      (notice.autoCount ? '<span class="book-chip book-chip-warn">' + escHtml(t("books.autoCaptions")) + '</span>' : '') + '</div>' +
      (meta.length ? '<div class="book-meta">' + escHtml(meta.join(" · ")) + '</div>' : '') + extra + bookNoticeHtml(notice) +
      '</div><div class="book-actions">' + action + '</div></div>';
  }).join("");
}

// What KnowledgeApp's worker found opening a YouTube link, as JSON so it is said in the reader's
// language: titles read from auto captions, and playlist videos left out for having none.
function bookNotice(raw) {
  var n = { auto: [], skipped: [], autoCount: 0, skippedCount: 0, playlist: false };
  try {
    var v = JSON.parse(raw || "null");
    if (v && typeof v === "object") {
      n.auto = Array.isArray(v.auto) ? v.auto.map(String) : [];
      n.skipped = Array.isArray(v.skipped) ? v.skipped.map(String) : [];
      // Only the first few titles are sent; the counts are the whole.
      n.autoCount = Math.max(n.auto.length, +v.autoCount || 0);
      n.skippedCount = Math.max(n.skipped.length, +v.skippedCount || 0);
      n.playlist = !!v.playlist;
    }
  } catch (_) {}
  return n;
}

function bookNoticeHtml(n) {
  var lines = [];
  function names(list, count) { return list.join(", ") + (count > list.length ? ", …" : ""); }
  if (n.autoCount) lines.push(n.playlist ? t("books.noticeAutoSome", { n: n.autoCount, names: names(n.auto, n.autoCount) }) : t("books.noticeAuto"));
  if (n.skippedCount) lines.push(t("books.noticeSkipped", { n: n.skippedCount, names: names(n.skipped, n.skippedCount) }));
  return lines.map(function(l) { return '<p class="book-notice">' + escHtml(l) + '</p>'; }).join("");
}

function bookActionFailed(err) {
  var box = document.getElementById("books-error");
  box.querySelector("p").textContent = err.message;
  box.classList.remove("hidden");
  loadBooks();
}

var BOOK_LANGUAGES = ["Vietnamese", "English", "Japanese", "Chinese", "Korean", "French", "Spanish", "German"];
var bookFile = null, bookLink = null, bookLastJob = null;
// Mirrors youtubeUrl in server/lib/knowledgeJobs.js, which decides.
var YOUTUBE_LINK = /^https?:\/\/(?:(?:www|m|music)\.)?(?:youtube\.com|youtu\.be)\/\S*$/i;

// Mirrors nameFromFile in server/lib/knowledgeJobs.js: "Data_Book (z-lib.org).pdf" -> "Data Book".
function bookNameFromFile(name) {
  return String(name || "").replace(/\.[a-z0-9]{1,5}$/i, "").replace(/\s*\([^)]*lib[^)]*\)/gi, "")
    .replace(/_+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
}

function showBookConfirm(show) {
  document.getElementById("books-drop").classList.toggle("hidden", show);
  document.getElementById("books-confirm").classList.toggle("hidden", !show);
  if (!show) { bookFile = null; bookLink = null; }
}

// A chosen book waits here for its name, language and notes; nothing is sent until Make cards.
// The language and notes start as the last book's, since a reader usually wants the same again.
function uploadBookFile(file) {
  if (!file) return;
  bookFile = file;
  bookLink = null;
  openBookConfirm(file.name + " · " + (file.size / 1048576).toLocaleString(appLocale(), { maximumFractionDigits: 1 }) + " MB",
    bookNameFromFile(file.name));
}

// A pasted link: the name may stay empty, and the worker names it from the video's title.
function uploadBookLink(url) {
  bookFile = null;
  bookLink = url;
  openBookConfirm(t("books.youtube") + " · " + url, "");
}

function openBookConfirm(label, name) {
  document.getElementById("books-error").classList.add("hidden");
  document.getElementById("books-confirm-file").textContent = label;
  var nameField = document.getElementById("books-name");
  nameField.value = name;
  nameField.required = !bookLink;
  nameField.placeholder = bookLink ? t("books.nameFromVideo") : "";
  var sel = document.getElementById("books-language");
  sel.innerHTML = [""].concat(BOOK_LANGUAGES).map(function(l) {
    return '<option value="' + l + '">' + escHtml(t(l ? "books.lang." + l : "books.lang.same")) + '</option>';
  }).join("");
  sel.value = (bookLastJob && bookLastJob.language) || "";
  document.getElementById("books-notes").value = (bookLastJob && bookLastJob.notes) || "";
  showBookConfirm(true);
  document.getElementById("books-name").focus();
}

function sendBookFile() {
  var box = document.getElementById("books-error"), go = document.getElementById("books-confirm-go");
  if (!bookFile && !bookLink) return;
  go.disabled = true;
  go.textContent = t("books.uploading", { name: "" }).replace(/\s+…$/, "…");
  var choice = {
    name: document.getElementById("books-name").value.trim(),
    language: document.getElementById("books-language").value,
    notes: document.getElementById("books-notes").value.trim()
  };
  (bookLink ? store.addBookLink(bookLink, choice) : store.uploadBook(bookFile, choice)).then(function() { showBookConfirm(false); return loadBooks(); }).catch(function(err) {
    box.querySelector("p").textContent = err.message;
    box.classList.remove("hidden");
  }).then(function() { go.disabled = false; go.textContent = t("books.make"); });
}

var adminState = { users: [], tiers: [], search: "", status: "all", searchTimer: null, editing: null };

function openAdminScreen() {
  showScreen("admin");
  document.getElementById("admin-error").classList.add("hidden");
  loadAdminOverview();
  loadAdminUsers();
  loadAdminLog();
}

function adminFail(err) {
  var box = document.getElementById("admin-error");
  box.querySelector("p").textContent = t("admin.loadFailed", { message: err.message });
  box.classList.remove("hidden");
}

function loadAdminOverview() {
  return store.adminOverview().then(renderAdminOverview).catch(adminFail);
}

function loadAdminUsers() {
  var q = adminState.search, st = adminState.status;
  return store.adminUsers(q, st).then(function(r) {
    if (q !== adminState.search || st !== adminState.status) return;
    adminState.users = r.users;
    renderAdminUsers(r.total, r.counts);
  }).catch(adminFail);
}

function loadAdminLog() {
  return store.adminAccountLog().then(function(r) { renderAdminLog(r.actions); }).catch(adminFail);
}

// After a suspend, restore or delete every part of the page can change.
function reloadAdmin() {
  loadAdminOverview();
  loadAdminUsers();
  loadAdminLog();
}

function renderAdminOverview(o) {
  adminState.tiers = o.tiers;
  var share = function(n) { return o.registered ? t("admin.share", { pct: Math.round(n / o.registered * 100) }) : ""; };
  var stats = [
    ["admin.registered", o.registered, t("admin.newInWeek", { n: o.new7 })],
    ["admin.activeToday", o.activeToday, share(o.activeToday)],
    ["admin.active7", o.active7, share(o.active7)],
    ["admin.active30", o.active30, share(o.active30)],
    ["admin.new7", o.new7, ""]
  ];
  document.getElementById("admin-stats").innerHTML = stats.map(function(s) {
    return '<div class="admin-stat"><span class="admin-stat-k">' + escHtml(t(s[0])) + '</span><b>' + planNum(s[1]) +
      '</b><span class="admin-stat-sub">' + escHtml(s[2]) + '</span></div>';
  }).join("");
  document.getElementById("admin-byplan").innerHTML = o.tiers.map(function(x) {
    return '<div class="admin-planrow">' + planPill(x.id, x.name) + '<b>' + planNum(o.byPlan[x.id] || 0) + '</b></div>';
  }).join("");
  document.getElementById("admin-chart").innerHTML = adminChartSvg(o.weeks);
  var sus = document.getElementById("admin-suspended-line");
  sus.classList.toggle("hidden", !o.suspended);
  if (o.suspended) sus.innerHTML = '<b>' + escHtml(t("admin.suspendedLine", { n: planNum(o.suspended) })) + '</b>';
}

// Two lines on one scale: registered (cumulative) and active that week. The top of the
// scale is the next round number over the registered count, so both always fit.
function adminChartSvg(weeks) {
  var W = 640, H = 220, L = 36, R = 14, T = 14, B = 26;
  var top = Math.max(5, weeks.reduce(function(m, w) { return Math.max(m, w.registered, w.active); }, 0));
  var step = Math.pow(10, Math.floor(Math.log10(top)));
  var unit = [1, 2, 5, 10].map(function(k) { return k * step; }).find(function(u) { return top / u <= 5; });
  var max = Math.ceil(top / unit) * unit;
  var x = function(i) { return L + i * (W - L - R) / (weeks.length - 1); };
  var y = function(v) { return T + (H - T - B) * (1 - v / max); };
  var s = '<svg class="admin-chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + escHtml(t("admin.chartAria")) + '">';
  for (var v = 0; v <= max; v += unit) {
    s += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '" class="admin-chart-grid"/>' +
      '<text x="' + (L - 6) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + '</text>';
  }
  weeks.forEach(function(w, i) {
    // Every other week, and not the one before "this week", whose label would run into it.
    if (i !== weeks.length - 1 && (i % 2 === 1 || i === weeks.length - 2)) return;
    var label = i === weeks.length - 1 ? t("admin.thisWeek")
      : new Date(w.end * 1000).toLocaleDateString(appLocale(), { day: "numeric", month: "numeric" });
    s += '<text x="' + x(i) + '" y="' + (H - 8) + '" text-anchor="' + (i === weeks.length - 1 ? 'end' : 'middle') + '">' + escHtml(label) + '</text>';
  });
  ["registered", "active"].forEach(function(k) {
    var pts = weeks.map(function(w, i) { return x(i) + "," + y(w[k]); }).join(" ");
    var last = weeks[weeks.length - 1][k];
    s += '<polyline points="' + pts + '" class="admin-chart-line is-' + k + '"/>' +
      '<circle cx="' + x(weeks.length - 1) + '" cy="' + y(last) + '" r="4" class="admin-chart-dot is-' + k + '"/>' +
      '<text x="' + (x(weeks.length - 1) - 8) + '" y="' + (y(last) - 8) + '" text-anchor="end" class="admin-chart-end is-' + k + '">' + last + '</text>';
  });
  return s + '</svg>';
}

function adminLastStudied(sec) {
  if (!sec) return t("admin.never");
  var day = function(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  var n = Math.round((day(new Date()) - day(new Date(sec * 1000))) / 86400000);
  if (n <= 0) return t("admin.today");
  if (n === 1) return t("admin.yesterday");
  return t("admin.daysAgo", { n: n });
}

function adminByName(name, id) {
  return currentUser && id === currentUser.id ? t("admin.you") : (name || "?");
}

function adminActs(u, i) {
  var b = function(attr, cls, key) {
    return '<button type="button" class="btn btn-sm ' + cls + '" ' + attr + '="' + i + '">' + escHtml(t(key)) + '</button>';
  };
  if (u.isAdmin) return '<span class="admin-sub">' + escHtml(t("admin.adminRow")) + '</span>';
  if (u.suspended_at) return b("data-admin-restore", "btn-ghost", "admin.restore") + b("data-admin-delete", "btn-ghost admin-btn-danger", "admin.deleteMenu");
  return b("data-admin-plan", "btn-ghost", "admin.changePlan") + b("data-admin-pages", "btn-ghost", "admin.pagesBtn") +
    b("data-admin-suspend", "btn-ghost admin-btn-danger", "admin.suspend");
}

function renderAdminUsers(total, counts) {
  if (counts) {
    document.querySelectorAll("#admin-filter [data-count]").forEach(function(el) { el.textContent = planNum(counts[el.dataset.count] || 0); });
  }
  document.querySelectorAll("#admin-filter button").forEach(function(btn) {
    btn.setAttribute("aria-pressed", String(btn.dataset.status === adminState.status));
  });
  var names = {};
  adminState.tiers.forEach(function(x) { names[x.id] = x.name; });
  document.getElementById("admin-rows").innerHTML = adminState.users.map(function(u, i) {
    var p = u.plan;
    var pct = p.limit ? Math.min(100, Math.round(p.used / p.limit * 100)) : 100;
    var sub = p.pendingPlan ? t("admin.pendingShort", { name: names[p.pendingPlan] || p.pendingPlan, date: planDate(p.pendingAt) })
      : p.expiresAt ? t("admin.untilShort", { date: planDate(p.expiresAt) }) : "";
    var sus = u.suspended_at ? '<div class="admin-susnote">' + escHtml(t("admin.suspendedBy",
      { date: planDate(u.suspended_at), by: adminByName(u.suspended_by_name, u.suspended_by) }) +
      (u.suspended_note ? ": " + u.suspended_note : "")) + '</div>' : '';
    return '<tr' + (u.suspended_at ? ' class="is-suspended"' : '') + '><td class="admin-who"><b>' + escHtml(u.name) +
      (u.suspended_at ? ' <span class="admin-pill-sus">' + escHtml(t("admin.suspendedPill")) + '</span>' : '') +
      '</b><span>' + escHtml(u.email) + '</span>' + sus + '</td>' +
      '<td class="num">' + planDate(u.created_at) + '</td><td>' + escHtml(adminLastStudied(u.last_at)) + '</td>' +
      '<td class="num">' + planNum(u.answers30) + '</td><td class="num">' + planNum(u.classes) + '</td><td class="num">' + planNum(u.cards) + '</td>' +
      '<td>' + planPill(p.plan, p.name) + (sub ? '<div class="admin-sub">' + escHtml(sub) + '</div>' : '') + '</td>' +
      '<td><div class="admin-pages"><span class="num">' + planNum(p.used) + ' / ' + planNum(p.limit) + '</span>' +
      '<div class="plan-bar' + (p.remaining === 0 ? ' is-empty' : '') + '" aria-hidden="true"><i style="width:' + pct + '%"></i></div></div></td>' +
      '<td class="admin-acts-td"><div class="admin-acts">' + adminActs(u, i) + '</div></td></tr>';
  }).join("");
  var more = document.getElementById("admin-users-more");
  var hidden = !adminState.search && total > adminState.users.length;
  more.classList.toggle("hidden", !hidden);
  if (hidden) more.textContent = t("admin.showing", { n: adminState.users.length, total: total });
}

function renderAdminLog(actions) {
  var box = document.getElementById("admin-log");
  if (!actions.length) { box.innerHTML = '<p class="plan-note">' + escHtml(t("admin.logEmpty")) + '</p>'; return; }
  var label = { suspend: "admin.actSuspend", restore: "admin.actRestore", "delete": "admin.actDelete" };
  box.innerHTML = '<div class="admin-table-wrap"><table class="admin-table admin-log-table"><thead><tr><th>' +
    [t("admin.logWhen"), t("admin.logAccount"), t("admin.logAction"), t("admin.logBy"), t("admin.logWhy")].map(escHtml).join('</th><th>') +
    '</th></tr></thead><tbody>' + actions.map(function(a) {
      return '<tr><td class="admin-when">' + planDate(a.created_at) + '</td><td>' + escHtml(a.email) +
        (a.deleted ? ' <span class="admin-sub">' + escHtml(t("admin.logDeletedTag")) + '</span>' : '') + '</td>' +
        '<td><span class="admin-act admin-act-' + escHtml(a.action) + '">' + escHtml(t(label[a.action])) + '</span>' +
        (a.action === "delete" && a.pages ? '<div class="admin-sub">' + escHtml(t("admin.logPages", { n: planNum(a.pages) })) + '</div>' : '') + '</td>' +
        '<td>' + escHtml(a.by_user_id ? adminByName(a.by_name || a.by_email, a.by_user_id) : "") + '</td><td>' + escHtml(a.note || "") + '</td></tr>';
    }).join("") + '</tbody></table></div>';
}

function adminActionError(id, e) {
  var err = document.getElementById(id);
  err.textContent = e.message;
  err.classList.remove("hidden");
}

function openAdminSuspendModal(u) {
  adminState.editing = u;
  document.getElementById("admin-suspend-title").textContent = t("admin.suspendTitle", { name: u.name || u.email });
  document.getElementById("admin-suspend-note").value = "";
  document.getElementById("admin-suspend-error").classList.add("hidden");
  openModal("admin-suspend");
  document.getElementById("admin-suspend-note").focus();
}

function openAdminRestoreModal(u) {
  adminState.editing = u;
  document.getElementById("admin-restore-title").textContent = t("admin.restoreTitle", { name: u.name || u.email });
  document.getElementById("admin-restore-note").value = "";
  document.getElementById("admin-restore-error").classList.add("hidden");
  openModal("admin-restore");
  document.getElementById("admin-restore-note").focus();
}

function openAdminDeleteModal(u) {
  adminState.editing = u;
  document.getElementById("admin-delete-title").textContent = t("admin.deleteTitle", { name: u.name || u.email });
  document.getElementById("admin-delete-what").textContent = t("admin.deleteWhat", { classes: planNum(u.classes), cards: planNum(u.cards) });
  document.getElementById("admin-delete-type-label").textContent = t("admin.deleteType", { email: u.email });
  document.getElementById("admin-delete-note").value = "";
  document.getElementById("admin-delete-email").value = "";
  document.getElementById("btn-admin-delete-save").disabled = true;
  document.getElementById("admin-delete-error").classList.add("hidden");
  openModal("admin-delete");
  document.getElementById("admin-delete-note").focus();
}

// The server checks the typed email too; this only keeps the button off until it matches.
function adminDeleteTyped() {
  var u = adminState.editing;
  var typed = document.getElementById("admin-delete-email").value.trim().toLowerCase();
  document.getElementById("btn-admin-delete-save").disabled = !u || typed !== String(u.email).toLowerCase();
}

function runAdminAction(btnId, errId, modal, call, done) {
  var btn = document.getElementById(btnId);
  btn.disabled = true;
  document.getElementById(errId).classList.add("hidden");
  call().then(function() {
    closeModal(modal);
    showToast(done, "success");
    reloadAdmin();
  }).catch(function(e) { adminActionError(errId, e); }).then(function() {
    btn.disabled = false;
    if (modal === "admin-delete") adminDeleteTyped();
  });
}

function openAdminPlanModal(u) {
  adminState.editing = u;
  document.getElementById("admin-plan-title").textContent = t("admin.planTitle", { name: u.name });
  document.getElementById("admin-plan-sub").textContent = t("admin.planSub", { email: u.email, plan: u.plan.name });
  var sel = document.getElementById("admin-plan-select");
  sel.innerHTML = adminState.tiers.map(function(x) {
    return '<option value="' + escHtml(x.id) + '"' + (x.id === u.plan.plan ? ' selected' : '') + '>' +
      escHtml(x.name + " · " + t(x.once ? "plan.once" : "plan.perMonth", { n: planNum(x.pages) })) + '</option>';
  }).join("");
  document.getElementById("admin-plan-until").value = "";
  document.getElementById("admin-plan-note").value = "";
  document.getElementById("admin-plan-error").classList.add("hidden");
  openModal("admin-plan");
  sel.focus();
}

function saveAdminPlan() {
  var u = adminState.editing;
  var err = document.getElementById("admin-plan-error");
  var btn = document.getElementById("btn-admin-plan-save");
  var plan = document.getElementById("admin-plan-select").value;
  btn.disabled = true;
  store.adminSetPlan(u.id, plan, document.getElementById("admin-plan-until").value || null,
    document.getElementById("admin-plan-note").value).then(function(r) {
    closeModal("admin-plan");
    var name = (adminState.tiers.find(function(x) { return x.id === plan; }) || {}).name || plan;
    showToast(r.plan.pendingPlan ? t("admin.planScheduled", { name: u.name, plan: name, date: planDate(r.startsAt) })
      : t("admin.planSaved", { name: u.name, plan: name }), "success");
    loadAdminOverview();
    loadAdminUsers();
  }).catch(function(e) {
    err.textContent = e.message;
    err.classList.remove("hidden");
  }).then(function() { btn.disabled = false; });
}

function adminPagesWarn() {
  var u = adminState.editing;
  var v = Number(document.getElementById("admin-pages-delta").value);
  var warn = document.getElementById("admin-pages-warn");
  var over = v < 0 ? -v - u.plan.remaining : 0;
  warn.classList.toggle("hidden", !(over > 0));
  if (over > 0) warn.textContent = t("admin.overLimit", { n: planNum(over) });
}

function openAdminPagesModal(u) {
  adminState.editing = u;
  document.getElementById("admin-pages-sub").textContent = t("admin.pagesSub", { name: u.name, n: planNum(u.plan.remaining) });
  document.getElementById("admin-pages-delta").value = "";
  document.getElementById("admin-pages-note").value = "";
  document.getElementById("admin-pages-error").classList.add("hidden");
  adminPagesWarn();
  openModal("admin-pages");
  document.getElementById("admin-pages-delta").focus();
}

function saveAdminPages() {
  var u = adminState.editing;
  var err = document.getElementById("admin-pages-error");
  var raw = document.getElementById("admin-pages-delta").value.trim();
  var delta = Number(raw);
  if (!raw || !Number.isInteger(delta) || delta === 0) {
    err.textContent = t("admin.deltaInvalid");
    err.classList.remove("hidden");
    return;
  }
  var btn = document.getElementById("btn-admin-pages-save");
  btn.disabled = true;
  store.adminAdjustPages(u.id, delta, document.getElementById("admin-pages-note").value).then(function(r) {
    closeModal("admin-pages");
    showToast(t("admin.pagesSaved", { name: u.name, n: planNum(r.plan.remaining) }), "success");
    loadAdminUsers();
  }).catch(function(e) {
    err.textContent = e.message;
    err.classList.remove("hidden");
  }).then(function() { btn.disabled = false; });
}

if (IS_SERVER) {
  document.getElementById("sidebar-plan-link").addEventListener("click", function() { closeSidebar(); openPlanScreen(); });
  document.getElementById("sidebar-admin-link").addEventListener("click", function() { closeSidebar(); openAdminScreen(); });
  document.getElementById("sidebar-books-link").addEventListener("click", function() { closeSidebar(); openBooksScreen(); });
  document.getElementById("btn-book-to-cards").addEventListener("click", function() { closeAllDropdowns(); openBooksScreen(); });
  document.getElementById("books-input").addEventListener("change", function(e) {
    var file = e.target.files[0];
    e.target.value = "";
    uploadBookFile(file);
  });
  var drop = document.getElementById("books-drop");
  drop.addEventListener("dragover", function(e) { e.preventDefault(); drop.classList.add("is-over"); });
  drop.addEventListener("dragleave", function() { drop.classList.remove("is-over"); });
  drop.addEventListener("drop", function(e) {
    e.preventDefault();
    drop.classList.remove("is-over");
    uploadBookFile(e.dataTransfer.files[0]);
  });
  // The link field is the way in on a phone, which has no paste outside a field; on a desktop a
  // YouTube link pasted anywhere on My books, except into another field, does the same.
  var linkField = document.getElementById("books-link");
  function addBookLink(text) {
    text = String(text || "").trim();
    if (YOUTUBE_LINK.test(text)) { linkField.value = ""; return uploadBookLink(text); }
    var box = document.getElementById("books-error");
    box.querySelector("p").textContent = t("books.notYoutube");
    box.classList.remove("hidden");
  }
  document.getElementById("books-link-add").addEventListener("click", function(e) { e.preventDefault(); addBookLink(linkField.value); });
  linkField.addEventListener("keydown", function(e) { if (e.key === "Enter") { e.preventDefault(); addBookLink(linkField.value); } });
  document.addEventListener("paste", function(e) {
    if (!document.getElementById("screen-books").classList.contains("active")) return;
    if (e.target.closest && e.target.closest("input, textarea, select, [contenteditable]")) return;
    var text = ((e.clipboardData && e.clipboardData.getData("text")) || "").trim();
    if (!/^https?:\/\/\S+$/i.test(text)) return;
    e.preventDefault();
    addBookLink(text);
  });
  document.getElementById("books-confirm").addEventListener("submit", function(e) { e.preventDefault(); sendBookFile(); });
  document.getElementById("books-confirm-cancel").addEventListener("click", function() { showBookConfirm(false); });
  document.getElementById("books-list").addEventListener("click", function(e) {
    var c = e.target.closest("[data-book-cancel]");
    if (c) { c.disabled = true; store.cancelBookJob(c.getAttribute("data-book-cancel")).then(loadBooks, loadBooks); return; }
    var r = e.target.closest("[data-book-retry]");
    if (r) { r.disabled = true; store.retryBookJob(r.getAttribute("data-book-retry")).then(loadBooks, bookActionFailed); return; }
    var d = e.target.closest("[data-book-delete]");
    if (d) { d.disabled = true; store.deleteBookJob(d.getAttribute("data-book-delete")).then(loadBooks, bookActionFailed); return; }
    var o = e.target.closest("[data-book-class]");
    if (o) openClass(o.getAttribute("data-book-class"));
  });
  ["btn-plan-back", "btn-admin-back", "btn-books-back"].forEach(function(id) {
    document.getElementById(id).addEventListener("click", function() { renderHome(); showScreen("home"); });
  });
  document.getElementById("admin-search").addEventListener("input", function(e) {
    clearTimeout(adminState.searchTimer);
    adminState.searchTimer = setTimeout(function() {
      adminState.search = e.target.value.trim().toLowerCase();
      loadAdminUsers();
    }, 250);
  });
  document.getElementById("admin-rows").addEventListener("click", function(e) {
    var b = e.target.closest("button");
    if (!b) return;
    if (b.dataset.adminPlan !== undefined) openAdminPlanModal(adminState.users[b.dataset.adminPlan]);
    else if (b.dataset.adminPages !== undefined) openAdminPagesModal(adminState.users[b.dataset.adminPages]);
    else if (b.dataset.adminSuspend !== undefined) openAdminSuspendModal(adminState.users[b.dataset.adminSuspend]);
    else if (b.dataset.adminRestore !== undefined) openAdminRestoreModal(adminState.users[b.dataset.adminRestore]);
    else if (b.dataset.adminDelete !== undefined) openAdminDeleteModal(adminState.users[b.dataset.adminDelete]);
  });
  document.getElementById("admin-filter").addEventListener("click", function(e) {
    var b = e.target.closest("button[data-status]");
    if (!b || b.dataset.status === adminState.status) return;
    adminState.status = b.dataset.status;
    renderAdminUsers(0);
    loadAdminUsers();
  });
  document.getElementById("btn-admin-suspend-save").addEventListener("click", function() {
    var u = adminState.editing;
    runAdminAction("btn-admin-suspend-save", "admin-suspend-error", "admin-suspend",
      function() { return store.adminSuspend(u.id, document.getElementById("admin-suspend-note").value); },
      t("admin.suspended", { name: u.name || u.email }));
  });
  document.getElementById("btn-admin-restore-save").addEventListener("click", function() {
    var u = adminState.editing;
    runAdminAction("btn-admin-restore-save", "admin-restore-error", "admin-restore",
      function() { return store.adminRestore(u.id, document.getElementById("admin-restore-note").value); },
      t("admin.restored", { name: u.name || u.email }));
  });
  document.getElementById("btn-admin-delete-save").addEventListener("click", function() {
    var u = adminState.editing;
    runAdminAction("btn-admin-delete-save", "admin-delete-error", "admin-delete",
      function() { return store.adminDelete(u.id, document.getElementById("admin-delete-email").value, document.getElementById("admin-delete-note").value); },
      t("admin.deleted", { email: u.email }));
  });
  document.getElementById("admin-delete-email").addEventListener("input", adminDeleteTyped);
  document.getElementById("btn-admin-plan-save").addEventListener("click", saveAdminPlan);
  document.getElementById("btn-admin-pages-save").addEventListener("click", saveAdminPages);
  document.getElementById("admin-pages-delta").addEventListener("input", adminPagesWarn);
}

/* ============================
   SHARE FEATURE
   ============================ */

// ── Shared-with-me section on home screen ──

function renderSharedWithMe() {
  if (!IS_SERVER || !currentUser) return;
  fetch("/api/share/shared-with-me", { credentials: "same-origin" })
    .then(function(r) { return r.json(); })
    .then(function(classes) {
      var section = document.getElementById("shared-with-me-section");
      var grid    = document.getElementById("shared-class-list");
      if (!classes.length) { section.classList.add("hidden"); return; }
      section.classList.remove("hidden");
      grid.innerHTML = "";
      classes.forEach(function(cls) {
        var card = document.createElement("div");
        card.className = "class-card shared-class-card";
        card.innerHTML =
          '<div class="class-card-accent" style="background:' + cls.color + '"></div>' +
          '<span class="class-icon">' + classIconHtml(cls.icon, 28) + '</span>' +
          '<div class="class-name">' + escHtml(cls.name) + '</div>' +
          '<div class="class-meta">by ' + escHtml(cls.owner_name) + '</div>' +
          '<div class="class-card-actions">' +
            '<button class="btn btn-sm btn-outline" data-clone-invite="' + cls.id + '">' + ICON_SAVE + ' Save Copy</button>' +
          '</div>';
        card.addEventListener("click", function(e) {
          if (e.target.closest("[data-clone-invite]")) return;
          openSharedClassStudy(cls);
        });
        card.querySelector("[data-clone-invite]").addEventListener("click", function(e) {
          e.stopPropagation();
          cloneInvitedClass(cls.id, cls.name);
        });
        grid.appendChild(card);
      });
    });
}

function cloneInvitedClass(classId, name) {
  fetch("/api/share/clone-invite/" + classId, { method: "POST", credentials: "same-origin" })
    .then(function(r) { return r.json(); })
    .then(function(d) {
      if (d.classId) {
        renderHome();
        renderSharedWithMe();
        showToast(t("share.savedToClasses", { name: name }));
      }
    });
}

function openSharedClassStudy(cls) {
  // Open the class detail but in read-only view (just lessons list)
  state.currentClass = cls;
  state.lessonFilter = "all";
  state._lessonAccuracyMap = {};
  state.sharedViewMode = true;
  document.getElementById("class-detail-name").innerHTML = classIconHtml(cls.icon) + " " + escHtml(cls.name);
  renderLessons();
  showScreen("class");
}

// ── Public share token view (on page load) ──

var shareToken = IS_SERVER && window.APP_CONFIG.shareToken;
if (shareToken) {
  fetch("/api/share/view/" + shareToken)
    .then(function(r) { return r.json(); })
    .then(function(data) {
      if (data.error) {
        showScreen("home");
        if (data.code === "linkUnavailable") showToast(t("error.linkUnavailable"), "error");
        return;
      }
      renderShareScreen(data, shareToken);
    });
}

function renderShareScreen(data, token) {
  document.getElementById("share-class-name").innerHTML = classIconHtml(data.cls.icon) + " " + escHtml(data.cls.name);
  document.getElementById("share-owner-label").textContent = t("share.byOwner", { name: data.ownerName });

  var lessonList = document.getElementById("share-lesson-list");
  lessonList.innerHTML = "";
  data.lessons.forEach(function(lesson) {
    var cards = data.cards.filter(function(c) { return c.lesson_id === lesson.id; });
    var item = document.createElement("div");
    item.className = "lesson-item";
    item.innerHTML =
      '<div class="lesson-item-info">' +
        '<div class="lesson-title">' + escHtml(lesson.title) + '</div>' +
        '<div class="lesson-meta">' + t("count.cards", { n: cards.length }) + '</div>' +
      '</div>';
    lessonList.appendChild(item);
  });

  var cloneBtn  = document.getElementById("btn-clone-shared");
  var loginNote = document.getElementById("share-login-notice");

  if (currentUser) {
    cloneBtn.classList.remove("hidden");
    loginNote.classList.add("hidden");
    cloneBtn.addEventListener("click", function() {
      fetch("/api/share/clone/" + token, { method: "POST", credentials: "same-origin" })
        .then(function(r) { return r.json(); })
        .then(function(d) {
          if (d.classId) {
            // The toast is shown by the page we navigate to.
            try { sessionStorage.setItem("fc-flash-toast", t("share.savedToClasses", { name: data.cls.name })); } catch (_) {}
            window.location.href = "/";
          } else {
            showToast(serverError(d, t("common.failedToSave")), "error");
          }
        });
    });
  } else {
    cloneBtn.classList.add("hidden");
    loginNote.classList.remove("hidden");
    document.getElementById("btn-share-go-login").addEventListener("click", function() {
      window.location.href = "/";
    });
  }

  showScreen("share");
}

// ── Share modal (owner) ──

var shareModalClassId = null;

document.getElementById("btn-share-class").addEventListener("click", function() {
  if (!state.currentClass) return;
  shareModalClassId = state.currentClass.id;
  openShareModal(shareModalClassId);
});

document.getElementById("btn-share-modal-close").addEventListener("click", closeShareModal);
document.getElementById("modal-share").addEventListener("click", function(e) {
  if (e.target === this) closeShareModal();
});

function openShareModal(classId) {
  document.getElementById("share-invite-input").value = "";
  document.getElementById("share-invite-error").classList.add("hidden");
  document.querySelector("#modal-share .modal").classList.remove("hidden");
  showLayer(document.getElementById("modal-share"));

  // Load existing share link
  loadShareLink(classId);
  // Load invited users
  loadInviteList(classId);
}

function closeShareModal() {
  hideLayer(document.getElementById("modal-share"));
}

function loadShareLink(classId) {
  var linkRow  = document.getElementById("share-link-row");
  var genBtn   = document.getElementById("btn-generate-share-link");
  var input    = document.getElementById("share-link-input");

  linkRow.classList.add("hidden");
  genBtn.classList.add("hidden");
  fetch("/api/share/link/" + classId, { credentials: "same-origin" })
    .then(function(r) { return r.json(); })
    .then(function(d) {
      if (classId !== shareModalClassId) return;
      if (d.token) showShareLinkRow(d.token);
      else genBtn.classList.remove("hidden");
    }, function() {
      if (classId === shareModalClassId) genBtn.classList.remove("hidden");
    });
}

function showShareLinkRow(token) {
  var linkRow = document.getElementById("share-link-row");
  var genBtn  = document.getElementById("btn-generate-share-link");
  var input   = document.getElementById("share-link-input");
  input.value = window.location.origin + "/share/" + token;
  linkRow.classList.remove("hidden");
  genBtn.classList.add("hidden");
}

document.getElementById("btn-generate-share-link").addEventListener("click", function() {
  if (!shareModalClassId) return;
  fetch("/api/share/link/" + shareModalClassId, { method: "POST", credentials: "same-origin" })
    .then(function(r) { return r.json(); })
    .then(function(d) {
      if (!d.token) return;
      showShareLinkRow(d.token);
    });
});

document.getElementById("btn-copy-share-link").addEventListener("click", function() {
  var input = document.getElementById("share-link-input");
  navigator.clipboard.writeText(input.value).then(function() {
    var btn = document.getElementById("btn-copy-share-link");
    flashButtonFeedback(btn, ICON_CHECK + " " + t("common.copied"), t("common.copy"), 2000);
  });
});

document.getElementById("btn-revoke-share-link").addEventListener("click", function() {
  var classId = shareModalClassId;
  if (!classId) return;
  confirmAction(t("share.disableLinkConfirm"), function() {
    fetch("/api/share/link/" + classId, { method: "DELETE", credentials: "same-origin" })
      .then(function(r) {
        if (!r.ok) throw new Error(t("error.requestFailed", { status: r.status }));
        document.getElementById("share-link-row").classList.add("hidden");
        document.getElementById("btn-generate-share-link").classList.remove("hidden");
      })
      .catch(function(err) {
        showToast(err instanceof TypeError ? t("common.networkError") : err.message, "error");
      });
  }, "disableLink");
});

function loadInviteList(classId) {
  fetch("/api/share/invites/" + classId, { credentials: "same-origin" })
    .then(function(r) { return r.json(); })
    .then(function(users) {
      var list = document.getElementById("share-invite-list");
      if (!users.length) {
        list.innerHTML = '<p class="share-empty-text">' + t("share.noOneInvited") + '</p>';
        return;
      }
      list.innerHTML = "";
      users.forEach(function(u) {
        var row = document.createElement("div");
        row.className = "share-user-row";
        row.innerHTML =
          '<span class="share-user-name">' + escHtml(u.name) + '</span>' +
          '<span class="share-user-email">' + escHtml(u.email) + '</span>' +
          '<button class="btn btn-danger btn-sm" data-remove-user="' + u.id + '">' + t("common.remove") + '</button>';
        row.querySelector("[data-remove-user]").addEventListener("click", function() {
          fetch("/api/share/invite/" + classId + "/" + u.id, { method: "DELETE", credentials: "same-origin" })
            .then(function() { loadInviteList(classId); });
        });
        list.appendChild(row);
      });
    });
}

document.getElementById("share-invite-input").addEventListener("keydown", function(e) {
  if (e.key !== "Enter" || e.isComposing || e.keyCode === 229) return;
  e.preventDefault();
  document.getElementById("btn-send-invite").click();
});

document.getElementById("btn-send-invite").addEventListener("click", function() {
  var query = document.getElementById("share-invite-input").value.trim();
  var errEl = document.getElementById("share-invite-error");
  errEl.classList.add("hidden");
  if (!query || !shareModalClassId) return;

  fetch("/api/share/invite/" + shareModalClassId, {
    method: "POST",
    credentials: "same-origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query: query })
  }).then(function(r) { return r.json().then(function(d) { return { ok: r.ok, d: d }; }); })
  .then(function(res) {
    if (!res.ok) {
      errEl.textContent = serverError(res.d, t("share.failedToInvite"));
      errEl.classList.remove("hidden");
      return;
    }
    document.getElementById("share-invite-input").value = "";
    loadInviteList(shareModalClassId);
  });
});

/* ============================
   KEYBOARD SHORTCUTS
   ============================ */

function getActiveScreen() {
  var el = document.querySelector(".screen.active");
  return el ? el.id.replace("screen-", "") : null;
}

function isInputFocused() {
  var tag = document.activeElement && document.activeElement.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
}

/* ============================
   GLOBAL SEARCH
   ============================ */

var _searchDebounceTimer = null;
var _searchActiveIdx     = -1;
var _searchResultItems   = [];
// Each search gets a number so a slow earlier reply can't overwrite newer results, and Enter
// only opens a result that belongs to the text currently typed.
var _searchSeq           = 0;
var _searchRenderedQ     = null;

function openSearchModal() {
  var modalEl = document.getElementById("modal-search");
  var inputEl = document.getElementById("search-input");
  showLayer(modalEl);
  inputEl.value = "";
  _searchActiveIdx   = -1;
  _searchResultItems = [];
  document.getElementById("search-results").innerHTML = "";
  document.getElementById("search-empty").classList.add("hidden");
  _searchSeq++;
  _searchRenderedQ = null;
  // Focus now, not after a delay: keys typed right after Ctrl/Cmd+K would otherwise be lost,
  // and iOS only raises the keyboard for focus inside the tap.
  inputEl.focus();
}

function closeSearchModal() {
  _searchSeq++;
  hideLayer(document.getElementById("modal-search"));
  if (_searchDebounceTimer) { clearTimeout(_searchDebounceTimer); _searchDebounceTimer = null; }
}

function highlightMatch(text, q) {
  if (!text || !q) return escHtml(text || "");
  var ql  = q.toLowerCase();
  var tl  = text.toLowerCase();
  var idx = tl.indexOf(ql);
  if (idx === -1) return escHtml(text);
  return escHtml(text.slice(0, idx)) +
    '<mark class="search-highlight">' + escHtml(text.slice(idx, idx + q.length)) + '</mark>' +
    escHtml(text.slice(idx + q.length));
}

function renderSearchResults(results, q) {
  var container = document.getElementById("search-results");
  var emptyEl   = document.getElementById("search-empty");
  container.innerHTML = "";
  _searchActiveIdx   = -1;
  _searchResultItems = [];
  _searchRenderedQ   = q;

  var total = results.classes.length + results.lessons.length + results.cards.length;
  if (total === 0) { emptyEl.textContent = t("search.noResults"); emptyEl.classList.remove("hidden"); return; }
  emptyEl.classList.add("hidden");

  function makeSection(label, items, type, buildRow) {
    if (!items.length) return;
    var section = document.createElement("div");
    section.className = "search-section";
    var heading = document.createElement("div");
    heading.className = "search-section-title";
    heading.textContent = label;
    section.appendChild(heading);
    items.forEach(function(item) {
      var row = buildRow(item);
      row.setAttribute("role", "option");
      row.setAttribute("tabindex", "-1");
      row.dataset.searchIdx = String(_searchResultItems.length);
      var captured = { type: type, data: item };
      _searchResultItems.push(Object.assign(captured, { el: row }));
      row.addEventListener("click", function() { selectSearchResult(type, item); });
      section.appendChild(row);
    });
    container.appendChild(section);
  }

  makeSection(t("stat.classes"), results.classes, "class", function(cls) {
    var el = document.createElement("div");
    el.className = "search-result-item";
    el.innerHTML =
      '<span class="search-result-icon">' + classIconHtml(cls.icon, 14) + '</span>' +
      '<div class="search-result-main">' +
        '<div class="search-result-title">' + highlightMatch(cls.name, q) + '</div>' +
      '</div>' +
      '<span class="search-result-type">' + t("common.classSingular") + '</span>';
    return el;
  });

  makeSection(t("stat.lessons"), results.lessons, "lesson", function(lesson) {
    var el = document.createElement("div");
    el.className = "search-result-item";
    el.innerHTML =
      '<span class="search-result-icon">' + classIconHtml(lesson.class_icon, 14) + '</span>' +
      '<div class="search-result-main">' +
        '<div class="search-result-title">' + highlightMatch(lesson.title, q) + '</div>' +
        '<div class="search-result-breadcrumb">' + escHtml(lesson.class_name) + '</div>' +
      '</div>' +
      '<span class="search-result-type">' + t("common.lessonSingular") + '</span>';
    return el;
  });

  makeSection(t("stat.cards"), results.cards, "card", function(card) {
    var el = document.createElement("div");
    el.className = "search-result-item";
    el.innerHTML =
      '<span class="search-result-icon">' + classIconHtml(card.class_icon, 14) + '</span>' +
      '<div class="search-result-main">' +
        '<div class="search-result-title">' + highlightMatch(card.display_text || "", q) + '</div>' +
        '<div class="search-result-breadcrumb">' +
          escHtml(card.class_name) + ' › ' + escHtml(card.lesson_title) +
        '</div>' +
      '</div>' +
      '<span class="search-result-type">' + t("common.cardSingular") + '</span>';
    return el;
  });
}

function setSearchActiveIdx(idx) {
  _searchResultItems.forEach(function(item, i) {
    item.el.classList.toggle("search-result-active", i === idx);
    if (i === idx) item.el.scrollIntoView({ block: "nearest" });
  });
  _searchActiveIdx = idx;
}

function selectSearchResult(type, data) {
  closeSearchModal();
  if (type === "class") {
    openClass(data.id);
    return;
  }
  openLessonFromAnywhere(data.class_id, type === "lesson" ? data.id : data.lesson_id);
}

// openLesson() only works once the class and its lesson list are in state.
function openLessonFromAnywhere(classId, lessonId) {
  store.getClass(classId).then(function(cls) {
    if (!cls) return;
    state.currentClass = cls;
    state.lessonFilter = "all";
    state._lessonAccuracyMap = {};
    store.getLessons(classId).then(function(lessons) {
      state.currentClassLessons = lessons;
      openLesson(lessonId);
    });
  });
}

(function initSearch() {
  var modalEl = document.getElementById("modal-search");
  var inputEl = document.getElementById("search-input");

  var navBar = document.getElementById("btn-search");
  navBar.addEventListener("click", openSearchModal);
  navBar.addEventListener("keydown", function(e) {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openSearchModal(); }
  });

  modalEl.addEventListener("click", function(e) {
    if (e.target === modalEl) closeSearchModal();
  });

  inputEl.addEventListener("input", function() {
    var q = this.value.trim();
    if (_searchDebounceTimer) { clearTimeout(_searchDebounceTimer); _searchDebounceTimer = null; }
    if (q.length < 2) {
      _searchSeq++;
      document.getElementById("search-results").innerHTML = "";
      document.getElementById("search-empty").classList.add("hidden");
      _searchResultItems = [];
      _searchActiveIdx   = -1;
      return;
    }
    var seq = ++_searchSeq;
    _searchDebounceTimer = setTimeout(function() {
      store.search(q).then(function(results) {
        if (seq === _searchSeq) renderSearchResults(results, q);
      }, function() {
        if (seq !== _searchSeq) return;
        var emptyEl = document.getElementById("search-empty");
        document.getElementById("search-results").innerHTML = "";
        _searchResultItems = [];
        _searchActiveIdx   = -1;
        _searchRenderedQ   = null;
        emptyEl.textContent = t("search.failed");
        emptyEl.classList.remove("hidden");
      });
    }, 200);
  });

  inputEl.addEventListener("keydown", function(e) {
    if (e.key === "Escape") {
      e.stopPropagation();
      closeSearchModal();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSearchActiveIdx(Math.min(_searchActiveIdx + 1, _searchResultItems.length - 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setSearchActiveIdx(Math.max(_searchActiveIdx - 1, -1));
      return;
    }
    // Enter opens the highlighted result, or the first one when none is highlighted.
    if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229) {
      var hit = _searchResultItems[Math.max(_searchActiveIdx, 0)];
      if (hit && _searchRenderedQ === inputEl.value.trim()) {
        e.preventDefault();
        selectSearchResult(hit.type, hit.data);
      }
    }
  });
}());

function toggleKeymapModal() {
  var km = document.getElementById("modal-keymap");
  if (km.classList.contains("hidden")) showLayer(km);
  else hideLayer(km);
}

document.getElementById("btn-keymap-close").addEventListener("click", function() {
  hideLayer(document.getElementById("modal-keymap"));
});
document.getElementById("modal-keymap").addEventListener("click", function(e) {
  if (e.target === this) hideLayer(this);
});
document.getElementById("btn-show-keymap").addEventListener("click", toggleKeymapModal);

// Number of columns a responsive CSS grid (auto-fill/auto-fit) is actually rendering right
// now — read off the computed style, since it resolves the repeat()/minmax() shorthand into
// the real track count for the current viewport, unlike counting DOM children.
function _gridColumnCount(container) {
  if (!container) return 1;
  var cols = getComputedStyle(container).gridTemplateColumns.split(" ").filter(Boolean).length;
  return cols || 1;
}

function moveFocus(selector, dir) {
  var items = Array.from(document.querySelectorAll(selector));
  if (!items.length) return;
  var focused = document.activeElement;
  var idx = items.indexOf(focused);
  if (idx === -1) idx = dir > 0 ? -1 : items.length;
  var next = items[Math.max(0, Math.min(items.length - 1, idx + dir))];
  next.focus();
}

// The 4 card-format modals (Add and Edit Card both reuse these, retitled) — their term/def/etc.
// fields are <textarea>s, where plain Enter has to stay a newline (a LaTeX answer can be
// multi-line), so saving needs an explicit modifier rather than plain Enter.
var CARD_SAVE_MODALS = [
  { modal: "modal-card-termdef",  btn: "btn-save-card-termdef" },
  { modal: "modal-card-mcq",      btn: "btn-save-card-mcq" },
  { modal: "modal-card-tf",       btn: "btn-save-card-tf" },
  { modal: "modal-card-imagedef", btn: "btn-save-card-imagedef" },
  { modal: "modal-card-cloze",    btn: "btn-save-card-cloze" }
];

document.addEventListener("keydown", function(e) {
  var screen = getActiveScreen();
  if (!screen) return;

  // Ctrl/Cmd+Z → undo the last grade while its bar is up. Not from a field with text in it,
  // where it is the field's own undo; the Write-mode input is empty on the next card.
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === "z" || e.key === "Z") && state.fcUndo &&
      !(isInputFocused() && document.activeElement.value)) {
    e.preventDefault();
    undoLastGrade();
    return;
  }

  // Ctrl/Cmd+K → open search
  if ((e.ctrlKey || e.metaKey) && e.key === "k") {
    e.preventDefault();
    openSearchModal();
    return;
  }

  // Ctrl/Cmd+Enter → save, from inside any Add/Edit Card modal's fields. Checked before the
  // isInputFocused()/anyModalOpen guard below (which exists specifically to block *other*
  // shortcuts while typing) since this one is meant to fire from inside a focused textarea.
  if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
    // Only the top dialog: a confirm open over the editor must not save underneath it.
    var top = modalStack[modalStack.length - 1];
    var openCardModal = top && CARD_SAVE_MODALS.filter(function(m) { return m.modal === "modal-" + top.id; })[0];
    if (openCardModal) {
      e.preventDefault();
      document.getElementById(openCardModal.btn).click();
      return;
    }
  }

  // Escape closes any open modal (search first, then keymap, then overlay, then share/prompt-guide)
  if (e.key === "Escape" && fcAnyOverlayOpen()) {
    fcCloseTopModal();
    return;
  }

  // Alt+T is explicit so it remains available in Flashcard & Write while its answer input has focus.
  var flashcardModalOpen = !document.getElementById("modal-keymap").classList.contains("hidden") ||
    !document.getElementById("modal-overlay").classList.contains("hidden") ||
    !document.getElementById("modal-share").classList.contains("hidden") ||
    !document.getElementById("modal-prompt-guide").classList.contains("hidden") ||
    !document.getElementById("modal-search").classList.contains("hidden");
  if (screen === "flashcard" && e.altKey && !e.ctrlKey && !e.metaKey && !e.repeat && !e.isComposing &&
      (e.key === "t" || e.key === "T") && !flashcardModalOpen) {
    e.preventDefault();
    translateVisibleFlashcardSide();
    return;
  }

  // Block all other shortcuts when any overlay modal is open or focus is in a text field
  var anyModalOpen = !document.getElementById("modal-overlay").classList.contains("hidden") ||
    !document.getElementById("modal-share").classList.contains("hidden") ||
    !document.getElementById("modal-prompt-guide").classList.contains("hidden") ||
    !document.getElementById("modal-search").classList.contains("hidden");
  if (anyModalOpen) return;
  if (isInputFocused()) return;

  // ? toggles keymap modal (only when not typing in a field)
  if (e.key === "?") {
    e.preventDefault();
    toggleKeymapModal();
    return;
  }

  // Global: H = home (any screen except mid-study, where a stray key would end the session)
  if ((e.key === "h" || e.key === "H") && screen !== "flashcard" && screen !== "quiz") {
    renderHome();
    showScreen("home");
    saveScreenState("home");
    return;
  }

  if (screen === "home") {
    if (e.key === "Escape" && state.homeSelectMode) { setHomeSelectMode(false); return; }
    else if (e.key === "x" || e.key === "X") setHomeSelectMode(!state.homeSelectMode);
    else if (e.key === " " && state.homeSelectMode) {
      e.preventDefault();
      var f = document.activeElement;
      if (f && f.dataset.classId) toggleClassSelection(f.dataset.classId);
    }
    else if ((e.key === "a" || e.key === "A") && state.homeSelectMode) {
      var allCheck = document.getElementById("select-all-classes");
      allCheck.checked = !allCheck.checked;
      allCheck.dispatchEvent(new Event("change"));
    }
    else if ((e.key === "s" || e.key === "S") && state.homeSelectMode) document.getElementById("btn-study-classes").click();
    else if (e.key === "n" || e.key === "N") { e.preventDefault(); openNewClass(); }
    else if ((e.key === "a" || e.key === "A") && IS_SERVER) openDashboard();
    else if (e.key === "ArrowRight") { e.preventDefault(); moveFocus("#class-list [data-class-id]", 1); }
    else if (e.key === "ArrowLeft")  { e.preventDefault(); moveFocus("#class-list [data-class-id]", -1); }
    else if (e.key === "ArrowDown")  { e.preventDefault(); moveFocus("#class-list [data-class-id]", _gridColumnCount(document.getElementById("class-list"))); }
    else if (e.key === "ArrowUp")    { e.preventDefault(); moveFocus("#class-list [data-class-id]", -_gridColumnCount(document.getElementById("class-list"))); }
    else if (e.key === "Enter") {
      var f = document.activeElement;
      if (f && f.dataset.classId) {
        if (state.homeSelectMode) toggleClassSelection(f.dataset.classId);
        else openClass(f.dataset.classId);
      } else if (state.homeSelectMode && state.selectedClassIds.length > 0) {
        document.getElementById("btn-study-classes").click();
      }
    }
  }

  else if (screen === "class") {
    if (e.key === "ArrowDown") { e.preventDefault(); moveFocus("#lesson-list .lesson-item", 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); moveFocus("#lesson-list .lesson-item", -1); }
    else if (e.key === "Enter") {
      var f = document.activeElement;
      if (f && f.dataset.lessonId) {
        if (state.selectMode) toggleLessonSelection(f.dataset.lessonId);
        else openLesson(f.dataset.lessonId);
      } else if (state.selectMode && state.selectedLessonIds.length > 0) {
        document.getElementById("btn-study-selected").click();
      }
    }
    else if (e.key === " " && state.selectMode) {
      e.preventDefault();
      var f = document.activeElement;
      if (f && f.dataset.lessonId) toggleLessonSelection(f.dataset.lessonId);
    }
    else if (e.key === "x" || e.key === "X") setSelectMode(!state.selectMode);
    else if ((e.key === "a" || e.key === "A") && state.selectMode) {
      var allCheck = document.getElementById("select-all-lessons");
      allCheck.checked = !allCheck.checked;
      allCheck.dispatchEvent(new Event("change"));
    }
    else if ((e.key === "s" || e.key === "S") && state.selectMode) document.getElementById("btn-study-selected").click();
    else if (e.key === "s" || e.key === "S") document.getElementById("btn-study-class").click();
    else if ((e.key === "d" || e.key === "D") && state.selectMode) document.getElementById("btn-delete-selected-lessons").click();
    else if (e.key === "Escape" && state.selectMode) setSelectMode(false);
    else if (e.key === "n" || e.key === "N") { e.preventDefault(); openNewLesson(); }
    else if (e.key === "e" || e.key === "E") { e.preventDefault(); if (state.currentClass) openEditClass(state.currentClass.id); }
    else if (e.key === "Backspace") { e.preventDefault(); document.getElementById("btn-class-back").click(); }
  }

  else if (screen === "lesson") {
    if (e.key === "n" || e.key === "N") { e.preventDefault(); openAddCard(); }
    else if (e.key === "b" || e.key === "B") { e.preventDefault(); openBulkAdd(); }
    else if (e.key === "s" || e.key === "S") { if (state.currentLesson) openSetup(); }
    else if ((e.key === "d" || e.key === "D") && state.cardSelectMode) document.getElementById("btn-delete-selected-cards").click();
    else if (e.key === "Backspace") { e.preventDefault(); document.getElementById("btn-lesson-back").click(); }
  }

  else if (screen === "setup") {
    // Enter starts the session so the S→Enter path (open setup, then begin) is fully keyboard-driven;
    // preventDefault stops a focused pill's native Enter-click from also firing.
    // A pill focused with Tab takes Enter as "select this"; Enter anywhere else starts the session.
    if (e.key === "Enter" && !e.target.closest(".pill")) { e.preventDefault(); document.getElementById("btn-start-study").click(); }
    else if (e.key === "Escape" || e.key === "Backspace") { e.preventDefault(); document.getElementById("btn-setup-back").click(); }
    else {
      var presetNum = parseInt(e.key, 10);
      if (presetNum >= 1 && presetNum <= 9 && presetNum <= state.studyPresets.length) {
        e.preventDefault();
        applyStudyPreset(state.studyPresets[presetNum - 1]);
      }
    }
  }

  else if (screen === "flashcard") {
    if (e.key === "ArrowLeft")  document.getElementById("btn-fc-prev").click();
    else if (e.key === "ArrowRight") document.getElementById("btn-fc-next").click();
    // A focused speak/translate button on the card handles Enter/Space itself.
    else if ((e.key === " " || e.key === "Enter") && !e.target.closest(".fc-face-actions")) { e.preventDefault(); document.getElementById("fc-scene").click(); }
    // preventDefault matters here specifically for Learning/Hard: grading those in Flashcard &
    // Write mode synchronously focuses #fc-retype-input (markCard -> beginForcedRetype ->
    // input.focus()) within this same keydown's dispatch, before the browser's own default
    // keydown handling runs — without it, the digit that triggered the shortcut gets typed
    // into the just-focused retype box as its default action. Applied to all four grading
    // keys for consistency, though only 1/2 can currently reach a focused input this way.
    // Before Check, digits pick words from the bank and Backspace takes the last one back.
    else if (gapfillKey(e)) e.preventDefault();
    else if (e.key === "1") { e.preventDefault(); document.getElementById("btn-fc-learning").click(); }
    else if (e.key === "2") { e.preventDefault(); document.getElementById("btn-fc-hard").click(); }
    else if (e.key === "3") { e.preventDefault(); document.getElementById("btn-fc-known").click(); }
    else if (e.key === "4") { e.preventDefault(); document.getElementById("btn-fc-easy").click(); }
    else if (e.key === "s" || e.key === "S") document.getElementById("btn-fc-shuffle").click();
    else if (cardToolKey(e, "flashcard")) e.preventDefault();
    else if ((e.key === "t" || e.key === "T") && !e.repeat && !e.altKey && !e.ctrlKey && !e.metaKey && !e.isComposing) {
      e.preventDefault();
      translateVisibleFlashcardSide();
    }
    else if (e.key === "p" || e.key === "P") {
      if (state.studyFlipped) speakText(state.studyBackText);
      else speakStudyFront();
    }
    else if (e.key === "Escape" && document.querySelector("#screen-flashcard .dropdown-menu:not(.hidden)")) closeAllDropdowns();
    else if (e.key === "Escape") confirmLeaveStudy(function() { document.getElementById("btn-fc-back").click(); });
  }

  else if (screen === "quiz") {
    var num = parseInt(e.key, 10);
    // Q W A S answer 1-4 from the left hand, placed as a 2x2 grid of options is; not with a
    // modifier, so Cmd+W and Cmd+Q still close the tab and the browser.
    if (isNaN(num) && !e.ctrlKey && !e.metaKey && !e.altKey) num = QUIZ_LETTER_KEYS.indexOf(e.key.toLowerCase()) + 1 || NaN;
    var quizNextBtn = document.getElementById("quiz-next-btn");
    if (num >= 1 && num <= 5 && num <= state.quizOptions.length) answerQuiz(num - 1);
    else if (num === 0 && document.getElementById("quiz-idk-btn")) answerQuiz(QUIZ_IDK);
    // A focused button or explanation summary handles Enter/Space itself.
    else if ((e.key === "Enter" || e.key === " ") && quizNextBtn && !e.target.closest("button, summary, a") &&
             document.getElementById("modal-keymap").classList.contains("hidden")) {
      e.preventDefault();
      quizNextBtn.click();
    }
    // Escape closes an open menu first, as it would any popover.
    else if (e.key === "Escape" && document.querySelector("#screen-quiz .dropdown-menu:not(.hidden)")) closeAllDropdowns();
    else if (e.key === "Escape") confirmLeaveStudy(returnFromStudy);
    else if (e.key === "ArrowLeft") document.getElementById("btn-quiz-prev").click();
    else if (e.key === "ArrowRight") document.getElementById("btn-quiz-review-next").click();
    else if ((e.key === "p" || e.key === "P") && !e.ctrlKey && !e.metaKey && !e.altKey) speakQuizTerm();
    else if ((e.key === "b" || e.key === "B") && !e.ctrlKey && !e.metaKey && !e.altKey && toggleQuizSource()) e.preventDefault();
    else if ((e.key === "v" || e.key === "V") && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) { e.preventDefault(); toggleQuizVoice(); }
    else if ((e.key === "m" || e.key === "M") && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) { e.preventDefault(); toggleQuizMusic(); }
    else if (cardToolKey(e, "quiz")) e.preventDefault();
  }

  else if (screen === "results") {
    if (e.key === "r" || e.key === "R") document.getElementById("btn-results-retry").click();
    else if (e.key === "m" || e.key === "M") document.getElementById("btn-results-missed").click();
    else if (e.key === "Escape") returnFromStudy();
  }

  else if (screen === "flashcard-summary") {
    if (e.key === "m" || e.key === "M") document.getElementById("btn-summary-missed").click();
    else if (e.key === "Escape") returnFromStudy();
  }

  else if (screen === "stats") {
    if (e.key === "Escape") document.getElementById("btn-stats-back").click();
  }

  else if (screen === "dashboard") {
    if (e.key === "Escape") document.getElementById("btn-dashboard-back").click();
  }
  else if (screen === "upstream") {
    if (e.key === "Escape") document.getElementById("btn-upstream-back").click();
  }
  else if (screen === "vocabulary") {
    if (e.key === "Escape") document.getElementById("btn-vocabulary-back").click();
    else if (e.key === "n" || e.key === "N") { e.preventDefault(); openAddVocabularyModal(); }
  }
  else if (screen === "achievements") {
    if (e.key === "Escape") document.getElementById("btn-achievements-back").click();
  }
  else if (screen === "plan" || screen === "admin") {
    if (e.key === "Escape") document.getElementById("btn-" + screen + "-back").click();
  }

});

function injectKeyHints() {
  var hints = [
    ["btn-select-classes", "[X]"],
    ["btn-study-classes",  "[S]"],
    ["btn-new-class",      "[N]"],
    ["btn-new-lesson",     "[N]"],
    ["btn-study-class",    "[S]"],
    ["btn-edit-class",     "[E]"],
    ["btn-class-back",     "[⌫]"],
    ["btn-lesson-back",    "[⌫]"],
    ["btn-add-card",       "[N]"],
    ["btn-bulk-add",       "[B]"],
    ["btn-study-lesson",   "[S]"],
    ["btn-fc-shuffle",     "[S]"],
    ["btn-results-retry",  "[R]"],
    ["btn-results-missed", "[M]"],
    ["btn-summary-missed", "[M]"],
    ["btn-results-back",   "[Esc]"],
    ["btn-summary-back",   "[Esc]"],
    ["btn-stats-back",     "[Esc]"],
    ["btn-dashboard-back", "[Esc]"],
    ["btn-upstream-back",  "[Esc]"],
    ["btn-vocabulary-back", "[Esc]"],
    ["btn-achievements-back", "[Esc]"],
    ["btn-quiz-back",      "[Esc]"],
    ["btn-fc-reveal",      "[Space]"],
    ["btn-fc-learning",    "[1]"],
    ["btn-fc-hard",        "[2]"],
    ["btn-fc-known",       "[3]"],
    ["btn-fc-easy",        "[4]"],
    ["btn-fc-audio-front", "[P]"],
    ["btn-fc-audio-back",  "[P]"]
  ];
  var iconOnlyBtns = { "btn-new-class": true };
  hints.forEach(function(pair) {
    var btn = document.getElementById(pair[0]);
    if (!btn) return;
    if (iconOnlyBtns[pair[0]]) return; // circle icon buttons — hint would clutter
    var span = document.createElement("span");
    span.className = "btn-key-hint";
    span.textContent = " " + pair[1];
    btn.appendChild(span);
  });
}

injectKeyHints();

/* ============================
   BROWSER BACK BUTTON
   The app is a single URL ("/") with no router, so a native Back press used to leave
   the app entirely. Trap it: navigate one screen back in-app instead, re-arming each
   time so Back stays inside the app. Back also closes an open modal first.
   ============================ */
var SCREEN_BACK_BTN = {
  class:     "btn-class-back",
  lesson:    "btn-lesson-back",
  setup:     "btn-setup-back",
  flashcard: "btn-fc-back",
  quiz:      "btn-quiz-back",
  results:   "btn-results-back",
  stats:     "btn-stats-back",
  dashboard: "btn-dashboard-back",
  upstream:  "btn-upstream-back",
  vocabulary: "btn-vocabulary-back",
  achievements: "btn-achievements-back",
  plan:      "btn-plan-back",
  "study-settings": "btn-study-settings-back",
  books:     "btn-books-back",
  admin:     "btn-admin-back",
  "flashcard-summary": "btn-summary-back",
  cram:      "btn-cram-back"
};

function fcAnyOverlayOpen() {
  return ["modal-search", "modal-keymap", "modal-overlay", "modal-share", "modal-prompt-guide"]
    .some(function(id) { var m = document.getElementById(id); return m && !m.classList.contains("hidden"); });
}

function fcCloseTopModal() {
  var m = document.getElementById("modal-search");
  if (m && !m.classList.contains("hidden")) { closeSearchModal(); return; }
  m = document.getElementById("modal-keymap");
  if (m && !m.classList.contains("hidden")) { hideLayer(m); return; }
  m = document.getElementById("modal-overlay");
  if (m && !m.classList.contains("hidden")) { requestCloseTopModal(); return; }
  m = document.getElementById("modal-share");
  if (m && !m.classList.contains("hidden")) { closeShareModal(); return; }
  m = document.getElementById("modal-prompt-guide");
  if (m && !m.classList.contains("hidden")) { hideLayer(m); return; }
}

// Back trap: one extra history entry, so a browser Back, Android's Back or iOS's edge swipe
// closes the top dialog or leaves the screen instead of the app. It exists only while
// there is somewhere in-app to go back to -- a screen with a Back button, or an open
// dialog. It used to be pushed at load and kept forever, so Home always had an entry
// behind it: iOS then armed its own edge-swipe-back there, slid the page right and showed
// that entry's blank snapshot, a white screen, and preventDefault on the edge cannot stop
// that gesture (decisions.md 2026-07-23). With nothing behind Home, iOS has nothing to
// swipe back to.
// On iPhone and iPad there is no trap at all. Any entry behind a screen gives iOS the same
// gesture: it slid the session summary aside onto a blank page in the theme's background,
// which stayed for seconds, while the app's own edge swipe went back as well. There the
// app's edge swipe (the touch handlers below) is the only Back, and iOS has none to run.
var backTrap = { armed: false, pendingPops: 0,
  off: /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) };
function syncBackTrap() {
  if (!backTrap) return;  // called by showScreen before this file has run this far
  // A history.back() still on its way would pop an entry pushed now; wait for it.
  if (backTrap.pendingPops > 0) return;
  var want = !backTrap.off && (!!SCREEN_BACK_BTN[getActiveScreen()] || fcAnyOverlayOpen());
  if (want && !backTrap.armed) {
    history.pushState({ fc: true }, "");
    backTrap.armed = true;
  } else if (!want && backTrap.armed) {
    backTrap.armed = false;
    backTrap.pendingPops++;
    history.back();
  }
}
window.addEventListener("popstate", function(e) {
  if (backTrap.pendingPops > 0) { backTrap.pendingPops--; syncBackTrap(); return; }
  // Forward onto the trap entry (iOS's swipe from the right edge): nothing to do but
  // step back off it if it is not wanted.
  if (e.state && e.state.fc) { backTrap.armed = true; syncBackTrap(); return; }
  backTrap.armed = false;
  if (fcAnyOverlayOpen()) { fcCloseTopModal(); syncBackTrap(); return; }
  var screen = getActiveScreen();
  var backId = SCREEN_BACK_BTN[screen];
  var b = backId && document.getElementById(backId);
  // iPhone's edge swipe is the easy way to leave a session by accident.
  if (b && (screen === "flashcard" || screen === "quiz")) confirmLeaveStudy(function() { b.click(); });
  else if (b) b.click();
  syncBackTrap();
});
syncBackTrap();

/* ============================
   HOME HEADER AUTO-HIDE (phone)
   ============================ */
// On a phone the Home bar slides away while scrolling down and returns on any scroll up,
// so the class list gets the whole screen without the bar floating over it (style.css,
// .header-away). It stays while its own menu is open or it holds focus, so a keyboard
// user is never left tabbing through a bar they cannot see.
function initHomeHeaderAutoHide() {
  var header = document.querySelector("#screen-home .home-header");
  if (!header) return;
  var phone = window.matchMedia("(max-width: 767px)");
  var last = window.scrollY, ticking = false;
  var STEP = 6;

  function show() { header.classList.remove("header-away"); }
  function update() {
    ticking = false;
    var y = window.scrollY, d = y - last;
    if (!phone.matches || getActiveScreen() !== "home" || y <= header.offsetHeight) { show(); last = y; return; }
    if (Math.abs(d) < STEP) return;
    var menu = document.getElementById("user-dropdown-menu");
    var held = header.contains(document.activeElement) || (menu && !menu.classList.contains("hidden"));
    if (d > 0 && !held) header.classList.add("header-away");
    else if (d < 0) show();
    last = y;
  }
  window.addEventListener("scroll", function() {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  header.addEventListener("focusin", show);
  phone.addEventListener("change", show);
}
initHomeHeaderAutoHide();

/* ============================
   PULL-TO-REFRESH (mobile)
   ============================ */
(function() {
  var ind    = document.getElementById("ptr-indicator");
  var circle = ind.querySelector(".ptr-circle");
  var label  = ind.querySelector(".ptr-label");
  var THRESHOLD = 72;
  var startX = 0, startY = 0, lastDy = 0, pulling = false, busy = false, armed = false;

  function setHeight(px) { ind.style.height = px + "px"; }

  // Only a pull that starts on the bare Home screen counts: not under an open dialog or the
  // sidebar, where a downward swipe means something else.
  document.addEventListener("touchstart", function(e) {
    armed = !(busy || getActiveScreen() !== "home" || window.scrollY > 4 || fcAnyOverlayOpen() ||
      document.getElementById("sidebar").classList.contains("sidebar-open"));
    if (!armed) return;
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    lastDy = 0;
    pulling = false;
    ind.style.transition = "none";
  }, { passive: true });

  document.addEventListener("touchmove", function(e) {
    if (!armed || busy) return;
    if (window.scrollY > 4) { if (pulling) { setHeight(0); pulling = false; } return; }
    var dy = e.touches[0].clientY - startY;
    if (dy <= 0) { if (pulling) { setHeight(0); pulling = false; } return; }
    // A diagonal gesture (e.g. the edge-swipe that opens the sidebar) can otherwise
    // satisfy this threshold too, firing a spurious refresh on top of the sidebar animation.
    var dx = Math.abs(e.touches[0].clientX - startX);
    if (dx > dy) { if (pulling) { setHeight(0); pulling = false; } return; }
    lastDy = dy;
    pulling = true;
    // Rubber-band: full speed until threshold, slow beyond
    var h = dy < THRESHOLD ? dy * 0.6 : THRESHOLD * 0.6 + (dy - THRESHOLD) * 0.15;
    setHeight(Math.min(Math.round(h), 64));
    var ready = dy >= THRESHOLD;
    circle.style.transform = "rotate(" + Math.min(dy / THRESHOLD, 1) * 320 + "deg)";
    label.textContent = ready ? t("common.releaseToRefresh") : t("common.pullToRefresh");
  }, { passive: true });

  document.addEventListener("touchend", function() {
    if (!pulling || busy) { pulling = false; return; }
    pulling = false;
    ind.style.transition = "";
    if (lastDy >= THRESHOLD) {
      haptic("tick");
      busy = true;
      setHeight(56);
      circle.style.transform = "";
      ind.classList.add("ptr-spinning");
      label.textContent = t("common.refreshing");
      renderHome();
      setTimeout(function() {
        setHeight(0);
        ind.classList.remove("ptr-spinning");
        busy = false;
      }, 1200);
    } else {
      setHeight(0);
    }
  }, { passive: true });
}());

// Swipe gestures: flashcard left/right, edge back, search modal dismiss
(function initSwipeGestures() {
  var SWIPE_THRESHOLD = 75;
  var MAX_ROT = 18;
  // Shared "scene returns to its resting transform" motion — used for both the
  // text-selection-interrupt cancel and the under-threshold release snap-back, so the two
  // conceptually similar moments (drag released without a grade) share one feel instead of
  // two different curves/durations. Deliberately NOT reused for the fly-off exit below —
  // that's a distinct "leaving" motion, not a "returning to rest" one.
  var SCENE_SNAP_TRANSITION = "transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)";

  // ─── 1. Flashcard: right = known, left = learning ─────────────────────
  var scene = document.getElementById("fc-scene");
  var fcStartX, fcStartY, fcDragging = false, fcDx = 0, fcArmed = false, fcInFormula = false;

  // A sideways drag on a formula wider than the card is that formula scrolling, not a grade:
  // the two are the same gesture, and the formula was graded instead of read.
  function inWideFormula(el) {
    var d = el && el.closest && el.closest(".katex-display");
    return !!d && d.scrollWidth > d.clientWidth + 1;
  }

  var knownHint = document.createElement("div");
  knownHint.className = "fc-swipe-hint fc-swipe-known";
  knownHint.setAttribute("data-i18n", "study.knowIt");
  knownHint.innerHTML = ICON_CHECK + " " + t("study.knowIt");

  var learnHint = document.createElement("div");
  learnHint.className = "fc-swipe-hint fc-swipe-learning";
  learnHint.setAttribute("data-i18n", "study.learning");
  learnHint.innerHTML = ICON_X + " " + t("study.learning");

  scene.appendChild(knownHint);
  scene.appendChild(learnHint);

  scene.addEventListener("touchstart", function(e) {
    fcStartX = e.touches[0].clientX;
    fcStartY = e.touches[0].clientY;
    fcDragging = false;
    fcDx = 0;
    fcArmed = false;
    fcInFormula = inWideFormula(e.target);
  }, { passive: true });

  scene.addEventListener("touchmove", function(e) {
    // A long-press-to-copy gesture also reports touch coordinate movement (the OS's
    // selection handles / loupe being dragged) — without this check, that movement gets
    // misread as a swipe-to-grade, since the two look identical from raw touch deltas
    // alone. Defer to text selection whenever one is active, rather than guessing via
    // timing: bail out of (and un-arm, if already mid-drag) the swipe entirely.
    if (window.getSelection && window.getSelection().type === "Range") {
      if (fcDragging) {
        fcDragging = false;
        fcDx = 0;
        knownHint.style.opacity = 0;
        learnHint.style.opacity = 0;
        scene.style.transition = SCENE_SNAP_TRANSITION;
        scene.style.transform = "";
      }
      return;
    }
    if (fcInFormula) return;
    var dx = e.touches[0].clientX - fcStartX;
    var dy = e.touches[0].clientY - fcStartY;
    if (!fcDragging) {
      if (Math.abs(dx) < 8) return;
      if (Math.abs(dy) > Math.abs(dx)) return;
      if (!state.studyHasFlippedCard) return;
      // Forced-retype drill pending — don't let swipe-to-grade fire the (now-disabled)
      // grading buttons and fly the card off mid-drill.
      if (state.fcForcedRetype) return;
      fcDragging = true;
    }
    fcDx = dx;
    var rot = (dx / (window.innerWidth * 0.5)) * MAX_ROT;
    scene.style.transition = "none";
    scene.style.transform = "translateX(" + dx + "px) rotate(" + rot + "deg)";
    // One-shot per gesture: tracking the boundary itself would buzz repeatedly on jitter.
    if (!fcArmed && Math.abs(dx) > SWIPE_THRESHOLD) {
      fcArmed = true;
      haptic("tick");
    }
    var pct = Math.min(Math.abs(dx) / SWIPE_THRESHOLD, 1);
    if (dx > 0) {
      knownHint.style.opacity = pct;
      learnHint.style.opacity = 0;
    } else {
      learnHint.style.opacity = pct;
      knownHint.style.opacity = 0;
    }
  }, { passive: true });

  scene.addEventListener("touchend", function() {
    if (!fcDragging) return;
    fcDragging = false;
    knownHint.style.opacity = 0;
    learnHint.style.opacity = 0;
    var dx = fcDx;
    fcDx = 0;
    if (dx > SWIPE_THRESHOLD) {
      scene.style.transition = "transform 0.25s ease-out";
      scene.style.transform = "translateX(" + (window.innerWidth + 100) + "px) rotate(" + MAX_ROT + "deg)";
      // Deliberately don't snap the scene back to center here — it'd show the just-graded,
      // still-flipped card at center for however long markCard()'s auto-advance takes (up to
      // 1200ms), flashing stale content before the real next card is ready. Leaving it flown
      // off-screen (invisible) until renderFlashcard() or beginForcedRetype() resets it —
      // whichever "this card's UI should be visible again" moment actually comes next —
      // means the timing of those two things no longer has to be reconciled with this one.
      setTimeout(function() {
        document.getElementById("btn-fc-known").click();
      }, 250);
    } else if (dx < -SWIPE_THRESHOLD) {
      scene.style.transition = "transform 0.25s ease-out";
      scene.style.transform = "translateX(-" + (window.innerWidth + 100) + "px) rotate(-" + MAX_ROT + "deg)";
      setTimeout(function() {
        document.getElementById("btn-fc-learning").click();
      }, 250);
    } else {
      if (fcArmed) haptic("tick"); // armed, then pulled back: the grade was cancelled
      scene.style.transition = SCENE_SNAP_TRANSITION;
      scene.style.transform = "";
    }
  });

  // ─── 2. Edge back swipe (left edge → swipe right → go back) ───────────

  // iOS's own WKWebView back-navigation gesture watches this same left-edge zone and
  // fires independently of any JS handler below — it isn't triggered by our code, so
  // removing our own response to the gesture (tried first) didn't stop its blank-frame
  // transition. This is the standard mitigation: a non-passive touchmove listener that
  // calls preventDefault() while the drag is still recognizably horizontal, before
  // iOS's gesture recognizer commits to it. Not guaranteed on every iOS version — it's
  // the only lever web content has here — so if the flash persists on a real device,
  // this technique isn't working for that iOS version and the gesture may need to stay
  // off Home entirely (open the sidebar via the hamburger button instead).
  var nativeEdgeStartX = null, nativeEdgeStartY = 0;
  document.addEventListener("touchstart", function(e) {
    var x = e.touches[0].clientX;
    nativeEdgeStartX = x < 24 ? x : null;
    nativeEdgeStartY = e.touches[0].clientY;
  }, { passive: true });
  document.addEventListener("touchmove", function(e) {
    if (nativeEdgeStartX === null) return;
    var dx = e.touches[0].clientX - nativeEdgeStartX;
    var dy = Math.abs(e.touches[0].clientY - nativeEdgeStartY);
    if (dx > 10 && dx > dy) e.preventDefault();
  }, { passive: false });

  var EDGE_ZONE = 30;
  var EDGE_THRESHOLD = 90;
  var edgeStartX, edgeStartY, edgeActive = false;

  document.addEventListener("touchstart", function(e) {
    edgeStartX = e.touches[0].clientX;
    edgeStartY = e.touches[0].clientY;
    edgeActive = edgeStartX < EDGE_ZONE;
  }, { passive: true });

  document.addEventListener("touchend", function(e) {
    if (!edgeActive) return;
    edgeActive = false;
    var dx = e.changedTouches[0].clientX - edgeStartX;
    var dy = e.changedTouches[0].clientY - edgeStartY;
    if (!(dx > EDGE_THRESHOLD && Math.abs(dy) < dx * 0.6)) return;
    // A dialog is what the learner is looking at, so Back closes it, as the browser's Back
    // does -- through the unsaved-changes guard. Going back behind it moved the screen
    // under an open card editor, and its Save then wrote to a lesson no longer shown.
    if (fcAnyOverlayOpen()) { haptic("tick"); fcCloseTopModal(); return; }
    var screen = getActiveScreen();
    if (screen === "flashcard") return;
    if (screen === "home") {
      haptic("tick");
      openSidebar();
      return;
    }
    // Every screen with a Back button: on iOS this is the only Back there is (backTrap.off),
    // so the session summary, results and setup need it as much as the lists.
    var el = SCREEN_BACK_BTN[screen] && document.getElementById(SCREEN_BACK_BTN[screen]);
    if (el) {
      haptic("tick");
      if (screen === "quiz") confirmLeaveStudy(function() { el.click(); });
      else el.click();
    }
  }, { passive: true });

  // ─── 3. Search modal: swipe down to close ─────────────────────────────
  var modal = document.querySelector("#modal-search .search-modal");
  var modalStartY;
  if (modal) {
    modal.addEventListener("touchstart", function(e) {
      modalStartY = e.touches[0].clientY;
    }, { passive: true });
    modal.addEventListener("touchend", function(e) {
      if (e.changedTouches[0].clientY - modalStartY > 80) { haptic("tick"); closeSearchModal(); }
    }, { passive: true });
  }
}());
