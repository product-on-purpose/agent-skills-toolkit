// what-it-is:   the tier mapping
// what-it-does: maps a reqId prefix (U/S/G) to its tier, defines the monotonic tier ordering, and
//               names the public-facing Bronze/Silver/Gold and Universal/Convergent/Advanced display
//               vocabulary for each internal tier string
// why:          the reqId-to-tier mapping is what lets the gate bucket findings into Bronze, Silver,
//               and Gold. The display vocabulary lived only as a private copy inside
//               report-render.mjs until round 3 of the pre-release adversarial review found that
//               check-readme-version.mjs needed the same mapping to validate a README's tier claim
//               against library.json.tier and had no reusable place to get it from; keeping one
//               copy here is what stops the renderer and the README guard from being able to drift.
// used-by:      imported by the aggregate gate, tier-report.mjs, report-render.mjs, and check-readme-version.mjs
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
 * Does this target declare NO tier? (ADR 0067)
 *
 * PRESENCE, not nullishness: `"tier": null` and `"tier": "banana"` are declarations the tool cannot read,
 * and they keep being reported as such. An unreadable library.json is not tierless either - we cannot know
 * what it declares, and reading it as "declares nothing" would drop 22 rules because of a stray comma.
 * No library.json at all declares nothing, and so does a single skill folder, which never has one.
 */
export function declaresNoTier(library) {
  if (library?.parseError) return false;
  const data = library?.data;
  return data == null || !Object.hasOwn(Object(data), "tier");
}

/**
 * A rule message without the name of a level, for a target that has none (ADR 0067). Nine house-rule
 * messages say which level required the thing they ask for. Those sentences stay as they are for a plugin
 * that declares a tier, whose output does not change in this release; release B rewords the messages
 * themselves and deletes this function. tests/unit/no-level-names.test.mjs scans every rule for a level
 * name this function would let through.
 */
export function withoutLevelNames(message) {
  return message
    .replace(/\(REQUIRED at Convergent\+; /g, "(required; ")
    .replace(/ at every tier\b/g, "")
    .replace(/\bA Bronze plugin\b/g, "A plugin")
    .replace(/([;,]) at Gold it\b/g, "$1 it")
    .replace(/ at Gold\b/g, "")
    .replace(/\bGold requires\b/g, "this rule requires");
}

/** Map a declared-tier string to its index in TIER_ORDER. Missing/unknown -> last (no ceiling). */
/**
 * Is this finding ABOVE the tier the plugin declared - a requirement of a rung it has not claimed?
 *
 * The single predicate behind every surface that has to make this distinction: `sectionFindings` in
 * check.mjs for the text output and the GitHub annotations, `buildResults` in sarif-render.mjs for
 * the SARIF document, and, in check.mjs, `gateExitFromFindings` for the exit code and the Standard-debt
 * split. Until 2026-09-28 check.mjs repeated the comparison inline in all three places while this
 * sentence already claimed otherwise; the copies agreed, but nothing kept them agreeing. It lives here rather than in either caller because the surfaces DISAGREEING is
 * the defect it exists to prevent: before this, the text output printed "0 error(s)" for a run whose
 * SARIF document carried three results at level "error", and a Bronze plugin's pull request showed red
 * annotations for Gold requirements that could not affect its grade (2026-09-04 audit, F-032).
 *
 * False when the plugin declares no tier: with nothing declared there is no ceiling to be above, and
 * every finding grades. That is the same reading `ceilingIndex` already takes.
 */
export function isAboveDeclaredTier(reqId, declared) {
  if (!declared) return false;
  return TIER_ORDER.indexOf(tierForReq(reqId)) > ceilingIndex(declared);
}

export function ceilingIndex(declared) {
  const i = TIER_ORDER.indexOf(declared);
  return i >= 0 ? i : TIER_ORDER.length - 1;
}
