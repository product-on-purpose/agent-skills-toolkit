// what-it-is:   the suppressions (baseline) matcher (F3)
// what-it-does: tests whether a finding matches a baseline entry (reqId + optional file glob + optional
//               message substring), so a team can durably waive a known finding with a recorded reason
// why:          a persisted, reasoned waiver is the stateful version of "this is intentional, here is why"
//               (linter-vs-judge note); paid once, respected every run, and surfaced (never silent)
// used-by:      scripts/lib/resolve-config.mjs

/**
 * Compile a minimal, dependency-free glob to a RegExp over a slash-normalized path.
 * Supports `**` (any chars including slashes), `*` (any chars except a slash), and literal segments;
 * every other regex metacharacter is escaped. Anchored at both ends so it matches the whole path.
 */
export function globToRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*") {
      if (glob[i + 1] === "*") { re += ".*"; i++; } // ** -> any (crosses slashes)
      else re += "[^/]*";                            // *  -> any non-slash
    } else if (/[.+?^${}()|[\]\\]/.test(c)) {
      re += "\\" + c;                                 // escape regex metacharacters
    } else {
      re += c;
    }
  }
  return new RegExp("^" + re + "$");
}

// Nine house-rule messages named the tier that asked for something. Release v1.24.0 still printed those names to
// a plugin that declared a tier, so a waiver may quote them. Each row is [the rules, the words now, the words then].
const FORMER_WORDING = [
  [["S1", "S2", "S3", "S6"], "(required; ", "(REQUIRED at Convergent+; "],
  [["U2"], "at the repository root (Standard sec 3.10", "at the repository root at every tier (Standard sec 3.10"],
  [["U2"], "A plugin may be empty", "A Bronze plugin may be empty"],
  [["G4"], "INDEX.md is missing; it is generated", "INDEX.md is missing; at Gold it is generated"],
  [["G4"], "generated file is an error, Standard", "generated file is an error at Gold, Standard"],
  [["G2", "G5"], "; this rule requires ", "; Gold requires "],
  [["G3"], "at least one eval case - G3", "at least one eval case at Gold - G3"],
];
const formerWording = (message, reqId) => FORMER_WORDING.reduce((m, [rules, now, then]) => (rules.includes(reqId) ? m.replace(now, () => then) : m), message);

/**
 * The message as v1.24.0 printed it to a plugin WITHOUT a tier: with the names of the levels taken out, and out of
 * the plugin's own words too. A link to "Guide at Gold.md" was reported as "Guide.md", so a waiver written then
 * quotes the short form. runAllChecks() asks for it, because only a plugin without a tier ever saw it. For any other
 * plugin the short form would waive a finding that its author never waived.
 */
export const withoutLevelNames = (message) => message
  .replace(/\(REQUIRED at Convergent\+; /g, "(required; ")
  .replace(/ at every tier\b/g, "")
  .replace(/\bA Bronze plugin\b/g, "A plugin")
  .replace(/([;,]) at Gold it\b/g, "$1 it")
  .replace(/ at Gold\b/g, "")
  .replace(/\bGold requires\b/g, "this rule requires");

/**
 * Return the first suppression entry that matches the finding, or null. A suppression is scoped to one
 * reqId (exact), optionally narrowed by a `file` glob and/or a case-sensitive `message` substring, which may
 * also quote the words the message had while the tiers existed.
 * The default `file` glob `**` matches any finding including a null-file one; any narrower glob requires
 * a non-null file and a path match (so a file-scoped waiver never silently swallows a fileless finding).
 * Pure and synchronous; first match wins.
 * @param {{reqId:string|null, file:string|null, message:string}} finding
 * @param {Array<{reqId:string, file?:string, message?:string, reason?:string}>} suppressions
 * @param {string} [formerMessage] the message as v1.24.0 printed it, when that differs from both forms above
 */
export function matchSuppression(finding, suppressions, formerMessage) {
  for (const s of suppressions) {
    if (s.reqId !== finding.reqId) continue;
    const message = finding.message ?? "";
    if (s.message && ![message, formerWording(message, finding.reqId), formerMessage ?? message].some((m) => m.includes(s.message))) continue;
    if (s.file && s.file !== "**") {
      if (finding.file == null) continue;
      if (!globToRegExp(s.file).test(finding.file)) continue;
    }
    return s;
  }
  return null;
}
