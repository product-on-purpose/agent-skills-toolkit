// what-it-is:   front-door claim drift guard: the README, every PRESENT-TENSE spine-size claim, and the
//               composite action manifest's own advertised tag
// what-it-does: reads library.json (version, tier, skill count) and the check registry (spine
//               size), then fails if the README's version badge, its `## Status` section's
//               version / tier / skill-count / spine-size claims, or a self-referencing
//               `<owner>/<this library>@vX.Y.Z` in action.yml / action.yaml, disagrees with any of
//               them (spine-size comparisons run only when grading this toolkit itself; see the
//               E90 scope note below)
// why:          docs/internal/RELEASE.md promises "README Status matches the declared tier +
//               version (drift = error)". Through v1.10.0 this script covered only the version half
//               of that promise (badge plus the Status prose); the tier half was never read at all,
//               so the README could claim a different Bronze/Silver/Gold grade than library.json.tier
//               declares - or lose its tier claim entirely - and the guard still passed. Both halves
//               are unguarded prose otherwise, which is the same class of unverified claim that left
//               STATUS.md asserting shipped work was open for six weeks. These are the numbers and
//               the grade a stranger reads first.
// used-by:      npm test (prepended to the node --test invocation in package.json)
//
// Scope note: the `## Status` scan requires EVERY three-part version string in that section to be
// the current one. That is deliberate rather than incidental. The section is short and describes
// present state, so a historical version mentioned there is far more likely to be a stale edit
// than an intentional reference. If a genuine historical mention is ever wanted, move it out of
// `## Status` rather than loosening this guard.
//
// Scope note: the tier claim is only enforced when library.json declares a `tier` field. A plugin
// that declares no askit tier makes no tier claim that a README could repeat (tiers are retired, see
// scripts/lib/retired-tier.mjs), so there is nothing for a README tier claim to agree or disagree
// with; requiring one anyway would invent a claim this script has no basis for. Once library.json
// DOES declare a tier, a missing Status tier claim fails rather than silently skipping, for the same
// reason a missing `## Status` section fails: a guard that passes when its subject is absent is
// worse than no guard.
//
// Scope note: every claim (tier, skill count, spine size) is collected with matchAll rather than
// read with the first match only (round-5 adversarial review, Finding 1: a `statusBody.match(...)`
// tier check saw only the first `**Tier**` bullet, so a second, contradictory one passed unseen).
// The tier claim requires EXACTLY ONE occurrence: it is a single labeled field, and a section
// describing present state naming two grades at once is a defect even when both are identical. The
// skill-count and spine-size claims instead require every occurrence to AGREE with the authoritative
// number: neither has a canonical single bullet the way `**Tier**` does, so repeating the same
// correct number twice is not itself an error, only a disagreeing repeat is.
//
// Scope note on number parsing: the skill-count and spine-size claims are extracted with
// scripts/lib/stated-counts.mjs's extractLabeledCounts, not a local `\d+` regex (round-6 adversarial
// review, Finding 3: the local `(\d+)\s+skills\b` / `(\d+)\s+checks\b` patterns had no leading
// numeric boundary, so a contradictory grouped claim like "1,024 skills" was read as the substring
// "024" -> Number("024") === 24, coincidentally matching a real count of 24 and passing as
// agreement). extractLabeledCounts reads the complete grouped number and normalizes the thousands
// separator before comparing.
//
// Scope note, E90 (fixed 2026-10-25): every spine-size comparison - the `## Status` section's "N
// checks" claim above, AND the present-tense SPINE_CLAIM scan over tracked docs below - runs ONLY
// when `lib.name === "agent-skills-toolkit"`, the same gate the "at least 5 files" floor check
// already used. `CHECKS.length` is this toolkit's OWN validation-spine size; it is not a number any
// other plugin's docs are making a claim about. A third-party plugin's own "N-check gate" or "N
// checks" names ITS OWN pipeline or gate step count, which has nothing to do with this registry, so
// comparing the two compares unrelated numbers. Found 2026-10-25 moving product-lifecycle-templates
// to Standard 0.17: its SKILL.md's "an 11-check gate" (its own bundle-gate step count) was reported
// as disagreeing with this registry's 35. For a third-party-plugin repository the comparison is
// skipped entirely, not loosened or redirected at a different number - a third party's own count is
// a claim about its own gate, and this script has no basis for a claim about that.
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { CHECKS } from "./lib/registry.mjs";
import { TIER_NAME, TIER_SUB, TIER_ORDER } from "./lib/retired-tier.mjs";
import { extractLabeledCounts, INT_TOKEN_SRC, normalizeCount } from "./lib/stated-counts.mjs";

const dir = process.argv[2] ? path.resolve(process.argv[2]) : process.cwd();
const libPath = path.join(dir, "library.json");
const readmePath = path.join(dir, "README.md");

// Validate files exist
if (!existsSync(libPath)) {
  process.stderr.write(`check-readme-version: library.json not found at ${libPath}\n`);
  process.exit(1);
}
if (!existsSync(readmePath)) {
  process.stderr.write(`check-readme-version: README.md not found at ${readmePath}\n`);
  process.exit(1);
}

// Read library.json version by key (not line position)
let libVersion;
let lib;
try {
  lib = JSON.parse(readFileSync(libPath, "utf8"));
  libVersion = lib.version;
} catch (e) {
  process.stderr.write(`check-readme-version: failed to parse library.json: ${e.message}\n`);
  process.exit(1);
}
if (!libVersion) {
  process.stderr.write(`check-readme-version: library.json has no version field\n`);
  process.exit(1);
}

// Read README.md and find the version badge by regex pattern (not line position)
const readme = readFileSync(readmePath, "utf8");
const BADGE_RE = /\/badge\/version-([\d]+\.[\d]+\.[\d]+)-/;
const m = readme.match(BADGE_RE);
if (!m) {
  process.stderr.write(`check-readme-version: no version badge found in README.md (expected pattern: /badge/version-X.Y.Z-)\n`);
  process.exit(1);
}

// Collect every disagreement before reporting. An author fixing README drift should see all of it
// in one run rather than discovering the next claim only after correcting the previous one.
const failures = [];

const badgeVersion = m[1];
if (badgeVersion !== libVersion) {
  failures.push(`README.md  version badge is ${badgeVersion} (library.json says ${libVersion})`);
}

// ---------------------------------------------------------------------------
// The `## Status` section: the front-door claims a stranger reads first.
// ---------------------------------------------------------------------------

// Isolate `## Status` up to the next level-2 heading. Split on the heading rather than matching
// with a lookahead for the NEXT `## `, because a lookahead silently finds nothing when Status is
// the last section in the file - a guard that stops guarding when the document is re-ordered is
// the failure mode this whole script exists to prevent.
const sections = readme.split(/^## /m);
const statusSection = sections.find((s) => /^Status\s*$/m.test(s.split("\n")[0]));
const statusMatch = statusSection ? { 1: statusSection, index: readme.indexOf("## Status") } : null;
if (!statusMatch) {
  process.stderr.write(
    `check-readme-version: no "## Status" section found in README.md\n` +
    `  This guard is anchored to that heading. If the section was renamed, update this script;\n` +
    `  do not leave the claims unguarded.\n`
  );
  process.exit(1);
}
const statusBody = statusMatch[1];
const statusStartLine = readme.slice(0, statusMatch.index).split("\n").length;

// 1. Every semver-shaped string in Status must be the current version.
for (const m of statusBody.matchAll(/\b(\d+\.\d+\.\d+)\b/g)) {
  if (m[1] !== libVersion) {
    const line = statusStartLine + statusBody.slice(0, m.index).split("\n").length - 1;
    failures.push(`README.md:${line}  version "${m[1]}" in "## Status" (library.json says ${libVersion})`);
  }
}

// 1b. Every Standard PIN claimed in Status must be the pin library.json actually declares.
//
// Added after review wave 2. This guard already validated the version, the tier, the skill count and
// the spine size, and NOT the Standard pin - so README said "Standard v0.13" while library.json,
// INDEX.md, manifest.generated.json, STATUS.md and STANDARD.md all said 0.14, and the whole suite
// passed clean. A false public claim about which ruleset this plugin adopts would have shipped in the
// npm tarball. A drift guard covering four of five front-door claims READS as complete and is not.
const libStandard = lib.standard;
if (typeof libStandard === "string") {
  for (const sm of statusBody.matchAll(/Standard\s+`?v?(\d+\.\d+)`?/gi)) {
    if (sm[1] !== libStandard) {
      const line = statusStartLine + statusBody.slice(0, sm.index).split("\n").length - 1;
      failures.push(
        `README.md:${line}  "## Status" claims Standard ${sm[1]} (library.json pins ${libStandard})`
      );
    }
  }
}

// 2. The Status section's tier claim must match library.json.tier (Finding B, round-3 adversarial
// review). Only enforced when library.json actually declares a tier; see the "Scope note" above.
//
// The claim must name the declared tier's own vocabulary AND must not also name a DIFFERENT tier's
// vocabulary (round-4 adversarial review, Finding 1: "the tier guard accepts contradictory public
// grades"). The round-3 matcher tested only for presence of either synonym, so "Advanced (Silver)"
// against a declared tier of "advanced" passed - the string contains "Advanced", and the foreign
// token "Silver" was never checked for. That is a contradictory claim, not agreement.
//
// The rule enforced here is "no foreign token", not "exactly the canonical pair". A claim naming
// only one of the two correct synonyms (e.g. "Gold" alone) is accepted as long as it names no other
// tier; requiring both synonyms in the exact "Sub (Name)" order would reject reasonable phrasings a
// maintainer might write and is tighter than the promise in docs/internal/RELEASE.md actually needs.
//
// Every `**Tier**` claim in the section is collected with matchAll, not just the first (round-5
// adversarial review, Finding 1: the round-4 matcher used `statusBody.match(...)`, which returns
// only the first match, so a Status section carrying a correct claim followed by a second,
// contradictory one passed - the second claim was never inspected). Exactly one claim is required:
// a section describing present state that states two grades at once is a defect in its own right,
// even when both claims happen to be identical, not a parsing inconvenience to tolerate.
const declaredTier = lib?.tier ?? null;
if (declaredTier != null) {
  const wantName = TIER_NAME[declaredTier] ?? declaredTier; // e.g. "Gold"
  const wantSub = TIER_SUB[declaredTier] ?? declaredTier;   // e.g. "Advanced"
  const foreignTokens = TIER_ORDER
    .filter((t) => t !== declaredTier)
    .flatMap((t) => [TIER_NAME[t], TIER_SUB[t]]);
  const tierClaims = [...statusBody.matchAll(/\*\*Tier\*\*\s*[-:]\s*([^\n]+)/gi)].map((m) => m[1].trim());
  if (tierClaims.length === 0) {
    failures.push(
      `README.md  "## Status" has no tier claim (library.json declares tier "${declaredTier}" = ${wantSub} (${wantName}))`
    );
  } else if (tierClaims.length > 1) {
    failures.push(
      `README.md  "## Status" has ${tierClaims.length} tier claims (${tierClaims.map((c) => `"${c}"`).join(", ")}); exactly one is required so the front door cannot state two grades at once`
    );
  } else {
    const claim = tierClaims[0];
    const namesOwnTier = new RegExp(`\\b(${wantName}|${wantSub})\\b`, "i").test(claim);
    const namesForeignTier = foreignTokens.length > 0
      && new RegExp(`\\b(${foreignTokens.join("|")})\\b`, "i").test(claim);
    if (!namesOwnTier) {
      failures.push(
        `README.md  "## Status" tier claim "${claim}" does not match library.json tier "${declaredTier}" (${wantSub} (${wantName}))`
      );
    } else if (namesForeignTier) {
      failures.push(
        `README.md  "## Status" tier claim "${claim}" names both the declared tier "${declaredTier}" (${wantSub} (${wantName})) and a different tier - a contradictory claim`
      );
    }
  }
}

// 3. The declared skill count must match library.json. Every occurrence in the section is checked
// with matchAll, not just the first (round-5 adversarial review: the same first-match-only shape
// that hid a contradictory tier claim was checked for here too, per the round-5 instruction not to
// fix one field and leave its neighbour holding the identical hole). Decision, deliberately
// different from the tier claim's "exactly one" rule: this number has no single canonical labeled
// bullet the way `**Tier**` does, so more than one mention is not itself a defect - only
// DISAGREEMENT among the mentions is. A skill count repeated twice with the same correct value
// passes; a second, contradictory count fails, which is the actual soundness gap Finding 1 named.
const declaredSkills = Array.isArray(lib?.components?.skills) ? lib.components.skills.length : null;
if (declaredSkills != null) {
  for (const c of extractLabeledCounts(statusBody, "skills")) {
    if (c.count !== declaredSkills) {
      failures.push(`README.md  "## Status" claims ${c.raw}; library.json registers ${declaredSkills}`);
    }
  }
}

// 4. The declared spine size must match the check registry. Same matchAll-over-all-occurrences
// treatment as the skill count above, and the same reasoning: disagreement fails, repetition of the
// same correct number does not.
//
// Scoped to this repository by name (E90; see the header docblock's scope note) for the same
// reason the spine-claim floor check below already is: CHECKS.length is this toolkit's own
// validation-spine size, and a third-party plugin's own "N checks" claim is about something else.
const spineSize = CHECKS.length;
if (lib?.name === "agent-skills-toolkit") {
  for (const c of extractLabeledCounts(statusBody, "checks")) {
    if (c.count !== spineSize) {
      failures.push(`README.md  "## Status" claims a ${c.raw} spine; the registry has ${spineSize}`);
    }
  }
}

// 5. PRESENT-TENSE prose states the spine size too, and nothing governed any of it until v1.13.0: ten
// separate places said "30 checks" while the registry held 31, across explanation, reference, tutorial,
// the marketplace source README and the site catalogue. The README is the front door, but these are
// where a reader goes for the mechanism, and a wrong number there is the same class of unverified claim.
//
// The first version of this guard covered exactly the two architecture pages that had already been
// FIXED BY HAND, which is the same partial-coverage shape it exists to prevent - a guard written around
// the instances you happened to notice reports success for the ones you did not. So the scan is defined
// by what a file IS, not by a list of files someone remembered.
//
// HISTORY IS EXCLUDED, and that is the whole design constraint. CHANGELOG, RELEASE-NOTES,
// RELEASE-HISTORY, ADRs, release plans, execution logs and report templates all state older spine sizes
// CORRECTLY - they describe the spine as it was at the time. "Correct" the record and you falsify it.
const HISTORICAL = [
  "CHANGELOG.md", "RELEASE-NOTES.md",
  `docs${path.sep}internal${path.sep}RELEASE-HISTORY.md`,
  `docs${path.sep}internal${path.sep}decisions`,
  `docs${path.sep}internal${path.sep}release-plans`,
  `docs${path.sep}internal${path.sep}execution`,
  `docs${path.sep}internal${path.sep}template`,
  `docs${path.sep}internal${path.sep}eval-runs`,
  `tests${path.sep}fixtures`,
];

// The four canonical shapes a present-tense spine claim is written in. Scoped this tightly on purpose:
// a bare "N checks" also matches legitimate TIER-SUBSET counts ("Universal is 13 checks"), and a guard
// that fails on those would be turned off within a week.
// The number token comes from the SHARED parser, never a local copy. A hand-rolled `(\d+)` matched
// "031" inside "1,031-check spine" and accepted it as 31 - the identical substring-versus-token defect
// a previous release already found in the skill and spine counts, rediscovered here because these
// patterns were written by hand instead of reusing that lesson. A test asserts this file grows no
// local redefinition, and it caught exactly that.
const NUM = INT_TOKEN_SRC;

// The four PROSE shapes, plus the two BADGE shapes. The badge is the first number a stranger reads and
// was stale on main while every prose claim was correct - the guard scanned README.md and simply did not
// recognise a shields.io slug or its alt text as a spine claim.
const SPINE_CLAIM = [
  new RegExp(String.raw`${NUM}-check \w+`, "g"),
  new RegExp(String.raw`${NUM} spine checks`, "g"),
  new RegExp(String.raw`spine is \*{0,2}${NUM} checks`, "g"),
  new RegExp(String.raw`\|\s*Spine\s*\|\s*${NUM} checks`, "g"),
  new RegExp(String.raw`badge/checks-${NUM}-`, "g"),
  new RegExp(String.raw`Validation checks: ${NUM}`, "g"),
  // "one check of 35" - the honesty pages' own phrasing for how much weight a single check carries.
  // Added 2026-09-09 after three tracked pages sat at "one check of thirty" through five spine changes.
  new RegExp(String.raw`check of ${NUM}`, "g"),
];

// A spine count SPELLED OUT is invisible to every pattern above, and that is exactly how the honesty
// pages went stale: they read "one check of thirty" while the spine went 30, 31, 34, 35. The count was
// not wrong once and left behind - it was never readable by the guard that exists to catch it.
//
// This does not convert words to numbers and compare them. It refuses the word form outright in a
// spine-count position, because a number this guard cannot read is a number that will drift again. The
// remedy is one character: write the digit.
const SPELLED_SPINE = /\b(?:check|checks) of (twenty|thirty|forty|fifty)(?:-\w+)?\b/gi;

// Tracked files only. Git already draws the exact authored-versus-generated line this needs: the site's
// generated docs mirror is gitignored (and asserted untracked by its own check), while the site's
// authored catalogue and scripts are tracked and DO state the spine.
// Git when it is available, a filesystem walk when it is not. This script takes a directory argument and
// its own unit tests point it at temp fixtures that are not repositories, so a hard requirement on git
// made the guard fail on every caller except this one - the enumeration was right for this repository
// and wrong for the script's actual contract.
//
// The fallback is a SUPERSET, never a narrowing: it can only include extra files (a locally generated
// site mirror), and those carry the same claims as their sources, so over-scanning costs nothing while
// under-scanning would be the silent failure this section exists to prevent.
let tracked;
try {
  tracked = execFileSync("git", ["ls-files", "-z", "*.md"], { cwd: dir, encoding: "utf8", maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] })
    .split("\0").filter(Boolean);
} catch {
  tracked = walkMarkdown(dir).map((f) => path.relative(dir, f).split(path.sep).join("/"));
}

/** Every .md under `root`, for the no-git fallback. Skips node_modules and .git, which are never ours. */
function walkMarkdown(root) {
  const out = [];
  const stack = [root];
  while (stack.length > 0) {
    const cur = stack.pop();
    let entries;
    try {
      entries = readdirSync(cur, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      if (e.name === "node_modules" || e.name === ".git") continue;
      const full = path.join(cur, e.name);
      if (e.isDirectory()) stack.push(full);
      else if (e.name.toLowerCase().endsWith(".md")) out.push(full);
    }
  }
  return out;
}

// Scoped to this repository by name, same reasoning as the spine-claim floor check below (and the
// Status-section spine check above): see the E90 scope note in the header docblock. Third-party
// counts are about their own gate, not this toolkit's spine, so the comparison is skipped entirely
// for them, reusing the same `lib.name` scoping the floor check below already uses rather than
// inventing a second scoping mechanism.
const spineClaimFiles = [];
if (lib?.name === "agent-skills-toolkit") {
  for (const rel of tracked) {
    const native = rel.split("/").join(path.sep);
    if (HISTORICAL.some((h) => native === h || native.startsWith(h + path.sep))) continue;
    const full = path.join(dir, native);
    if (!existsSync(full)) continue;
    const text = readFileSync(full, "utf8");
    let sawClaim = false;
    for (const re of SPINE_CLAIM) {
      for (const m of text.matchAll(re)) {
        sawClaim = true;
        if (normalizeCount(m[1]) !== spineSize) {
          failures.push(`${rel}  claims "${m[0]}"; the registry has ${spineSize}`);
        }
      }
    }
    for (const m of text.matchAll(SPELLED_SPINE)) {
      sawClaim = true;
      failures.push(`${rel}  spells a spine count as a word ("${m[0]}"); write the digit so this guard can read it`);
    }
    if (sawClaim) spineClaimFiles.push(rel);
  }
}

// Guard the guard. If the scan silently matches nothing - a rephrase that drifts out of all four canonical
// shapes, a change to how files are enumerated - it would report success over an unread repository, which
// is indistinguishable from success over a correct one.
//
// Applied ONLY to this project, by name. The floor is a fact about THIS repository's documentation, not a
// requirement on any plugin this script is pointed at: demanding five spine claims from someone else's
// plugin would invent a rule they never agreed to, which is the same error as the tier claim's
// only-when-declared scope note above.
if (lib?.name === "agent-skills-toolkit" && spineClaimFiles.length < 5) {
  failures.push(
    `the spine-claim scan found claims in only ${spineClaimFiles.length} file(s) (${spineClaimFiles.join(", ") || "none"}); ` +
    `at least 5 present-tense pages state the spine size, so this means the scan stopped seeing them, not that the claims went away. ` +
    `Write a spine claim as "N-check spine", "N spine checks", or "the spine is N checks" so it stays visible to this guard.`
  );
}

// ---------------------------------------------------------------------------
// The universal-checks page's stated RANGE must match the registry.
//
// This page has now drifted twice, and the second time is why this guard exists rather than a third hand
// fix. v1.15.0 found it listing checks only to `U13` and repaired the TABLE; the prose two paragraphs above
// the table still read "the Universal set is `U1-U9` and `U11-U13`" while the page's own frontmatter said
// sixteen. **A page contradicting itself about its own subject is worse than one that is merely stale**,
// and this one is public.
//
// **The first version of this guard could not fail, and its mutation test is what said so.** It compared
// the highest `U<n>` named ANYWHERE on the page against the registry - but the table lists every check, so
// the table saturates that maximum and stale prose sails past. Exactly the class this repository grades
// others on, caught before it shipped only because reverting the fix was tried.
//
// The rule that works targets the shape the page actually uses. `U10` was retired in Standard v0.11, so the
// set is described as two ranges either side of it, and it is the SECOND that goes stale: every
// `U11-U<n>` on the page must end at the registry's highest universal check. Narrow on purpose - it polices
// one number, the one a reader uses to decide whether the page is complete. Scoped to this repository by
// name, on the same reasoning as the spine-claim floor above.
if (lib?.name === "agent-skills-toolkit") {
  const ucPath = path.join(dir, "docs", "reference", "universal-checks.md");
  if (existsSync(ucPath)) {
    const highest = Math.max(
      ...CHECKS.filter((c) => c.meta?.tier === "universal").map((c) => Number(String(c.meta.reqId).slice(1)))
    );
    const ranges = [...readFileSync(ucPath, "utf8").matchAll(/\bU11\s*-\s*U?(\d+)\b/g)].map((m) => Number(m[1]));
    if (ranges.length === 0) {
      failures.push(
        `docs/reference/universal-checks.md no longer states the universal range as "U11-U<n>", so the guard ` +
        `that keeps it matching the registry cannot see it. Restore the range, or update this check.`
      );
    }
    for (const end of new Set(ranges.filter((n) => n !== highest))) {
      failures.push(
        `docs/reference/universal-checks.md states the universal range ending at U${end} while the registry ` +
        `carries universal checks up to U${highest}. A public page that stops short of the spine tells a ` +
        `reader the set is smaller than it is. Fix EVERY statement of the range - the last repair fixed the ` +
        `table and left the prose, which is why this is a guard rather than a third hand correction.`
      );
    }
  }
}

// ---------------------------------------------------------------------------
// A composite action manifest that advertises its OWN tag (review finding F13).
//
// `action.yml` is the file a consumer copies from: its USAGE block names the tag to pin. This
// repository's went stale at v1.14.0, was hand-corrected in #238 - which CHANGELOG recorded as "three
// releases stale, in the repository that grades others on currency" - and had drifted AGAIN one release
// later. Nothing covered it: this script read only README, `verify-tag-matches-manifests` reads only JSON
// version fields, and `action-pin-watch` skips `#`-prefixed example lines. A third manual correction is
// not a fix, so this is the guard.
//
// The rule is SELF-REFERENTIAL rather than scoped to a hardcoded project name: a manifest that advertises
// its own tag must advertise the right one. A reference to any OTHER project is somebody else's version
// and none of this guard's business - holding a plugin to a rule it never agreed to is the same error the
// spine-claim scope note above avoids.
//
// EVERY occurrence must agree, the same rule the counts above use, because documenting two usages and
// hand-correcting only one is precisely how a stale line survives a fix.
//
// Matched with a FIXED pattern and compared in JavaScript, never by compiling `lib.name` into a regex:
// partially escaping a value into a pattern reads as sanitised while handling one metacharacter.
// The leading `v` is OPTIONAL, which is the same lesson the pin watch's comment parser learned on the same
// day: requiring it meant a manifest advertising `@1.15.0` matched nothing and this guard reported clean -
// the reports-clean-over-nothing class, reintroduced inside the fix for it. A ref that names no version at
// all (`@main`, a sha) is deliberately not covered: there is no version claim there for a version guard to
// check. The owner is captured but not compared, and that is a stated trade - flagging a same-named foreign
// project would need this manifest to reference one, which no real manifest does.
const SELF_REF_RE = /([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)@(v?)(\d+\.\d+\.\d+)/g;
for (const manifestName of ["action.yml", "action.yaml"]) {
  const manifestPath = path.join(dir, manifestName);
  if (!existsSync(manifestPath)) continue;
  readFileSync(manifestPath, "utf8")
    .split(/\r?\n/)
    .forEach((line, i) => {
      for (const [, , repo, prefix, ver] of line.matchAll(SELF_REF_RE)) {
        if (repo !== lib?.name || ver === libVersion) continue;
        failures.push(
          `${manifestName}:${i + 1} advertises \`${repo}@${prefix}${ver}\` while library.json says ${libVersion}. ` +
          `This manifest is the file a consumer copies from, so a stale tag here hands every user a wrong pin. ` +
          `Update it to ${prefix}${libVersion}.`
        );
      }
    });
}

if (failures.length > 0) {
  process.stderr.write(
    `check-readme-version: front-door claim drift detected\n` +
    failures.map((f) => `  ${f}\n`).join("") +
    `  Update the file named on each line so its claims match the repository.\n`
  );
  process.exit(1);
}

// The spine-size figure in this line is THIS toolkit's own registry count (see the E90 scope note
// above); for a third-party plugin it was never compared against anything, so the line says so
// instead of printing a number that reads as a verified claim about that plugin's own docs.
const spineSuffix = lib?.name === "agent-skills-toolkit"
  ? `, ${spineSize} checks`
  : ", spine-size claims not checked (not agent-skills-toolkit)";
process.stdout.write(
  `check-readme-version: OK (version ${libVersion}, ${declaredSkills ?? "?"} skills${spineSuffix})\n`
);
