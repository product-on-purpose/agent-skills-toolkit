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
// a plugin that declared a tier, so a waiver may quote them. Each pair is [the words now, the words then].
const FORMER_WORDING = [
  ["(required; ", "(REQUIRED at Convergent+; "],
  ["at the repository root (Standard sec 3.10", "at the repository root at every tier (Standard sec 3.10"],
  ["A plugin may be empty", "A Bronze plugin may be empty"],
  ["INDEX.md is missing; it is generated", "INDEX.md is missing; at Gold it is generated"],
  ["generated file is an error, Standard", "generated file is an error at Gold, Standard"],
  ["; this rule requires ", "; Gold requires "],
  ["at least one eval case - G3", "at least one eval case at Gold - G3"],
];
const formerWording = (message) => FORMER_WORDING.reduce((m, [now, then]) => m.replace(now, () => then), message);

// To a plugin without a tier, v1.24.0 printed every message with the names of the levels taken out, and it took
// them out of the plugin's own words too: a link to "Guide at Gold.md" was reported as "Guide.md". A waiver written
// then quotes the short form.
const withoutLevelNames = (message) => message
  .replace(/\(REQUIRED at Convergent\+; /g, "(required; ")
  .replace(/ at every tier\b/g, "")
  .replace(/\bA Bronze plugin\b/g, "A plugin")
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
 */
export function matchSuppression(finding, suppressions) {
  for (const s of suppressions) {
    if (s.reqId !== finding.reqId) continue;
    const message = finding.message ?? "";
    if (s.message && ![message, formerWording(message), withoutLevelNames(message)].some((m) => m.includes(s.message))) continue;
    if (s.file && s.file !== "**") {
      if (finding.file == null) continue;
      if (!globToRegExp(s.file).test(finding.file)) continue;
    }
    return s;
  }
  return null;
}
