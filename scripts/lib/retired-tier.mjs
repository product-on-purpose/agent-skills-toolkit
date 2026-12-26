// what-it-is:   what is left of the retired tiers: the three old level names, and the test for a `tier` field
// what-it-does: holds the three values a `tier` field could take with their two display names, and answers
//               whether a library.json still has the field
// why:          tiers are retired (ADR 0067), and nothing here decides which rules run or what a result is. A
//               plugin that still has the field is told that it does nothing, an INDEX.md that still names a
//               level stays valid, and the README guard still compares a README that names one. One copy keeps
//               those from drifting apart
// used-by:      config.mjs, registry.mjs, run-result.mjs, checks/index-drift.mjs, generators/gen-index.mjs and
//               check-readme-version.mjs; re-exported by lib/tier.mjs while the older report renderers import it
export const TIER_ORDER = ["universal", "convergent", "advanced"];

/** Public-facing level synonyms, keyed by the value a `tier` field held: the Bronze/Silver/Gold grade name
 * and the Universal/Convergent/Advanced subtitle (e.g. README text reads "Advanced (Gold)"). */
export const TIER_NAME = { universal: "Bronze", convergent: "Silver", advanced: "Gold" };
export const TIER_SUB = { universal: "Universal", convergent: "Convergent", advanced: "Advanced" };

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
