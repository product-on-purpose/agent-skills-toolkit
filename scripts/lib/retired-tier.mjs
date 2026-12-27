// what-it-is:   what is left of the retired tiers: the three old level names, and the test for a `tier` field
// what-it-does: holds the three values a `tier` field could take with the display name of each, and answers
//               whether a library.json still has the field
// why:          tiers are retired (ADR 0067), and nothing here decides which rules run or what a result is. A
//               plugin that still has the field is told that it does nothing, and an INDEX.md that still names
//               a level stays valid. One copy keeps those from drifting apart
// used-by:      config.mjs, registry.mjs, run-result.mjs, checks/index-drift.mjs and generators/gen-index.mjs
export const TIER_ORDER = ["universal", "convergent", "advanced"];

/** The name that an older INDEX.md shows for each value of the field, as in "**Tier:** Gold (advanced)." */
export const TIER_NAME = { universal: "Bronze", convergent: "Silver", advanced: "Gold" };

/**
 * Is there no `tier` field in this library.json? (ADR 0067)
 *
 * PRESENCE, not nullishness: `"tier": null` and `"tier": "banana"` are fields somebody wrote, and the line that
 * says the field does nothing any more is for them too. A library.json that cannot be read answers false,
 * because nobody can know what it contains. No library.json at all has no field, and neither has a single
 * skill folder.
 *
 * The answer never changes a rule, a severity or a count. It decides only whether that line is printed, and
 * whether a setting that v1.24.0 ignored without a word warns or stops the run (resolveRunConfig()).
 */
export function declaresNoTier(library) {
  if (library?.parseError) return false;
  const data = library?.data;
  return data == null || !Object.hasOwn(Object(data), "tier");
}
