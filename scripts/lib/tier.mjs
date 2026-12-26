// what-it-is:   the names of the retired tiers, and the test for a `tier` field that is still there
// what-it-does: maps a reqId prefix (U/S/G) to the tier it used to belong to, keeps the old display names, and
//               answers whether a library.json still has a `tier` field
// why:          tiers are retired (ADR 0067), and nothing here decides which rules run or what a result is. The
//               migration report, the older report renderer, gen-index and the README guard still print the old
//               names, and one copy keeps them from drifting apart until each of them stops
// used-by:      config.mjs, run-result.mjs, check.mjs, migrate-report.mjs, report-render.mjs, gen-index.mjs and
//               check-readme-version.mjs
export const TIER_ORDER = ["universal", "convergent", "advanced"];

/** Public-facing tier synonyms, keyed by the internal tier string: the Bronze/Silver/Gold grade name
 * and the Universal/Convergent/Advanced subtitle (e.g. README/report text reads "Advanced (Gold)"). */
export const TIER_NAME = { universal: "Bronze", convergent: "Silver", advanced: "Gold" };
export const TIER_SUB = { universal: "Universal", convergent: "Convergent", advanced: "Advanced" };

/** Map a reqId prefix to its tier. Null/empty -> universal (the safest default). */
export function tierForReq(reqId) {
  if (!reqId) return "universal";
  if (reqId.startsWith("U")) return "universal";
  if (reqId.startsWith("S")) return "convergent";
  return "advanced"; // A-prefix and anything else (e.g. Gold G-prefix) maps to advanced
}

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
