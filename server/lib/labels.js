"use strict";

// Which labelled cards the learner studies (cards.labels, {kinds, style} from KnowledgeApp):
// `skip` is the kinds left out, `style` the one style kept or null for both. The names are
// KnowledgeApp's and can change, so only their shape is checked. A card with no labels is
// always studied, and one with two kinds is studied while either is still on.
const MAX_NAME = 40;
const MAX_SKIP = 50;
const okName = (s) => typeof s === "string" && s.length > 0 && s.length <= MAX_NAME;

// null when malformed; no filter at all reads as "everything".
function parseLabelFilter(f) {
  if (f === undefined || f === null) return { skip: [], style: null };
  if (typeof f !== "object" || Array.isArray(f)) return null;
  const skip = f.skip === undefined ? [] : f.skip;
  const style = f.style === undefined ? null : f.style;
  if (!Array.isArray(skip) || skip.length > MAX_SKIP || !skip.every(okName)) return null;
  if (style !== null && !okName(style)) return null;
  return { skip, style };
}

// " AND ..." over the cards table aliased `alias`, and its arguments in order.
function labelFilterSql(alias, filter) {
  const parts = [], args = [];
  if (filter.style) {
    parts.push(`json_extract(${alias}.labels, '$.style') = ?`);
    args.push(filter.style);
  }
  if (filter.skip.length) {
    parts.push(`EXISTS (SELECT 1 FROM json_each(${alias}.labels, '$.kinds') k ` +
      `WHERE k.value NOT IN (${filter.skip.map(() => "?").join(",")}))`);
    args.push(...filter.skip);
  }
  if (!parts.length) return { sql: "", args: [] };
  return { sql: ` AND (${alias}.labels IS NULL OR (${parts.join(" AND ")}))`, args };
}

// Whether the card's owner studies it, by the Which cards choice saved in their preferences
// (studyNowFilter). A card they do not study ("Not studying") is treated as deleted by every
// count -- due, new, mastered, done -- but keeps its schedule and comes back when the choice
// changes. It is read from the preferences inside the query rather than stored per card, so a
// relabelled card or a changed choice is right at once; it takes no arguments, like
// notHeldSql. Unlabelled cards short-circuit before the lookup.
function studiedSql(alias) {
  const prefs = "(SELECT CASE WHEN json_valid(u9.preferences) THEN u9.preferences END FROM lessons l9 " +
    `JOIN classes c9 ON c9.id = l9.class_id JOIN users u9 ON u9.id = c9.user_id WHERE l9.id = ${alias}.lesson_id)`;
  return `(${alias}.labels IS NULL OR ((json_extract(${prefs}, '$.studyNowFilter.style') IS NULL ` +
    `OR json_extract(${alias}.labels, '$.style') = json_extract(${prefs}, '$.studyNowFilter.style')) ` +
    `AND EXISTS (SELECT 1 FROM json_each(${alias}.labels, '$.kinds') k ` +
    `WHERE k.value NOT IN (SELECT value FROM json_each(${prefs}, '$.studyNowFilter.skip')))))`;
}

module.exports = { parseLabelFilter, labelFilterSql, studiedSql };
