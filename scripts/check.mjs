// what-it-is:   the aggregate conformance gate entry point
// what-it-does: loads the plugin, runs every registered check, prints the tier and findings, and exits
//               with a real status code; --json emits a gate-only machine-readable object, --sarif
//               emits a SARIF 2.1.0 document (scripts/lib/sarif-render.mjs), --gha emits GitHub Actions
//               ::error/::warning workflow-command annotations. All three are pure serializations of
//               the same runGate() result the human path already prints - no new verdict, no new
//               severity, and mutually exclusive with each other and with the human text output.
// why:          the deterministic, model-free gate is what lets a plugin prove itself in CI rather than
//               rely on an opinion; the machine-readable modes are what let that same verdict flow into
//               a script, a SARIF-consuming dashboard (e.g. GitHub code scanning), or a PR diff without
//               re-parsing human text or re-judging anything the gate already decided
// used-by:      invoked by contributors and by .github/workflows/ci.yml; the self-hosting (G2) target
import { statSync } from "node:fs";
import { loadPlugin } from "./lib/load-plugin.mjs";
import { runAllChecks, provenanceByReq } from "./lib/registry.mjs";
import { runAdvisoryModules, ADVISORY_MODULES } from "./lib/advisory-registry.mjs";
import { measure as adv4Measure, meta as adv4Meta } from "./advisory/adv4-substance.mjs";
import { SINCE_BY_REQ } from "./lib/standard-gate.mjs";
import { declaresNoTier, publicConfig, resolveRunConfig, ORIGIN } from "./lib/config.mjs";
import { isOperatorFinding } from "./lib/findings.mjs";
import { isProfileName, PROFILES, profileNames } from "./lib/profiles.mjs";
import { resolveFindings, gatingFindings } from "./lib/resolve-config.mjs";
import { computeTierReport, humanLine } from "./tier-report.mjs";
import { describeRules, errorsTheTierHoldsBack, nothingToCheckFinding, resultOf, tierRetirementNotice, verdictLine } from "./lib/run-result.mjs";
import { tierForReq, isAboveDeclaredTier } from "./lib/tier.mjs";
import { parseStandard, compareStandard } from "./lib/standard-version.mjs";
import { shippedStandardEdition } from "./lib/shipped-standard.mjs";
import { normalizeArgPath } from "./lib/fs-utils.mjs";
import { renderSarif } from "./lib/sarif-render.mjs";
// The one check-specific import this module makes. U5 is the only check that can DECLINE to judge its
// subject (ADR 0049), and a decline that prints identically to a pass is the defect the decline was
// introduced to avoid. If a second check ever declines, generalise this into the registry.
import { notScoredCount } from "./checks/description-score.mjs";

/** Filter error severity by declared-tier ceiling. Exported for unit testing. */
export function gateExitFromFindings(findings, declaredTier) {
  const gatedErrors = findings.filter(
    (f) => f.severity === "error" && !isAboveDeclaredTier(f.reqId, declaredTier)
  );
  return {
    errorCount: gatedErrors.length,
    exitCode: gatedErrors.length > 0 ? 1 : 0,
  };
}

/**
 * Compute the advisory layer for one grade: ADR 0063 sec 1's `advisoryLayer` ("on"|"off") and
 * `advisoryFindings` (an array, or `null` when the layer is off). Shared by `runGate()` below AND by
 * `scripts/evaluate.mjs`'s own pipeline (`evaluate()`, `evaluateComponent()`), which builds its report
 * object WITHOUT going through `runGate()` - see ADR 0063's Implementation sites, "Every verdict path",
 * and this file's own "What was considered and refused" precedent against writing the same removal
 * logic separately in more than one place.
 *
 * `profile` is the RESOLVED profile NAME (e.g. `effectiveConfig.profile.value` in runGate, or
 * `cfg.profile.value` in evaluate.mjs) - never a raw, unvalidated CLI string - so the off-set lookup
 * below always resolves to a real entry in PROFILES. `advisoryModules` defaults to the real, shipped
 * ADVISORY_MODULES; a caller (the partition test, in either file) passes its own list to prove the
 * separation without touching the registry file or an environment variable.
 */
export function computeAdvisoryLayer(ctx, { noAdvisory = false, profile, advisoryModules = ADVISORY_MODULES } = {}) {
  const advisoryLayer = noAdvisory ? "off" : "on";
  if (noAdvisory) return { advisoryLayer, advisoryFindings: null, adv4Measurement: null };
  // ADR 0063 sec 1 / ADR 0029: under a profile whose advisoryOff names an ADV id (plain-plugin turns
  // off the house-provenance ones), that signal does not run for this grade AT ALL - filtered out of
  // the MODULE LIST before a single one of them executes, not run and then discarded, so a turned-off
  // module's own work (e.g. ADV4's pairwise description comparison) is never paid for under a profile
  // that will not use it. The same "a warn is still a finding in a published report" reasoning ADR
  // 0029 applied to the spine.
  const activeProfile = PROFILES[profile] ?? PROFILES["askit-library"];
  const advisoryOff = new Set(activeProfile.advisoryOff ?? []);
  const modulesToRun = advisoryModules.filter((m) => !advisoryOff.has(m?.meta?.advisoryId));
  // W6 finding 8 (health recomputes the advisory scans): ADV4's measure() does the SAME O(n^2)
  // pairwise description-similarity work check() just paid for above (ADV4's own check() now calls
  // measure() once internally - see adv4-substance.mjs). Computing it a SECOND time from inside
  // scripts/lib/health-score.mjs would pay for that pass twice per run. Computed here, exactly once,
  // and handed to every caller (runGate(), evaluate.mjs's two scopes, gradeMember()) that wants the
  // substance health category - never recomputed downstream. Only when ADV4 actually ran: under a
  // profile that turns ADV4 off (plain-plugin), the health category's own off-by-profile branch
  // never looks at this field, so there is nothing to compute.
  const adv4Active = modulesToRun.some((m) => m?.meta?.advisoryId === adv4Meta.advisoryId);
  const adv4Measurement = adv4Active ? adv4Measure(ctx) : null;
  return { advisoryLayer, advisoryFindings: runAdvisoryModules(ctx, modulesToRun), adv4Measurement };
}

export function runGate(root, ctx = loadPlugin(root), { strict = false, mode, profile, noAdvisory = false, advisoryModules = ADVISORY_MODULES } = {}) {
  const raw = runAllChecks(ctx);
  // F1 (ADR 0027), now ADR 0044: the pin is honoured by a CEILING applied last inside resolveFindings,
  // not by a pre-pass. As a pre-pass it ran before configuration resolved, so a consumer's
  // `rules.X = "error"` beat it (E26). Under --strict the pin is passed as undefined, which makes every
  // version constraint go inert together - there is no second strict flag to keep in sync.
  const pinned = strict ? undefined : ctx?.library?.data?.standard;
  // F3: load askit.config.json and resolve severities (profile + per-rule override + suppressions +
  // published-verdict clamp). With no config this is a no-op: effectiveSeverity === severity, nothing
  // suppressed, configFindings empty, so the gate exit equals the pre-F3 behavior (test G-BC).
  // CLI --mode / --profile override the file AND are stamped grader-owned (ADR 0044). The marketplace
  // scope reaches this same path through gradeMember(), so a catalogue's caller options are grader-owned
  // for every member without that scope needing a merge of its own. A plugin that declares no tier, and for
  // which nobody chose a profile, runs the core rules (ADR 0067).
  const { config: effectiveConfig, findings: configFindings } = resolveRunConfig(root, ctx?.library, { mode, profile });
  const nothing = nothingToCheckFinding(ctx);
  const resolved = resolveFindings([...configFindings, ...(nothing ? [nothing] : []), ...raw], effectiveConfig, provenanceByReq(), { pinned, sinceByReq: SINCE_BY_REQ });
  // F-011: PARTITION, not a filter. Operator findings stay in `findings` - every --json and SARIF
  // consumer keeps seeing them - but they are removed from the grade, because askit.config.json is the
  // grader's rubric file and a defect in it is not a conformance defect of the plugin.
  const conformance = resolved.filter((f) => !isOperatorFinding(f));
  const operator = resolved.filter(isOperatorFinding);
  // Project effectiveSeverity onto .severity so gateExitFromFindings (the tier ceiling) is UNCHANGED.
  const forGate = gatingFindings(conformance).map((f) => ({ ...f, severity: f.effectiveSeverity }));
  const { errorCount, exitCode: gateExit } = gateExitFromFindings(forGate, ctx?.library?.data?.tier);
  const warnCount = conformance.filter((f) => f.effectiveSeverity === "warn" && !f.suppressed).length;
  const operatorErrorCount = operator.filter((f) => f.effectiveSeverity === "error" && !f.suppressed).length;
  // Exit 2 is this CLI's EXISTING operator-error code (an unknown flag, an invalid --mode or --profile,
  // a root that is not a directory), so a broken rubric joins the family it belongs to rather than
  // inventing a code. It outranks the gate's 1 deliberately: a run whose rubric did not load did not
  // grade what the operator asked for, so it must not report a clean 0 - and reporting 1 would say "the
  // plugin failed", which is the falsehood F-011 is about. Decided HERE, in runGate, so the --json
  // document's own `exitCode` field and the process exit code cannot disagree.
  const exitCode = operatorErrorCount > 0 ? 2 : gateExit;
  // ADR 0063 sec 1: the advisory layer runs BESIDE the spine, never through it - `advisoryFindings` is a
  // separate array, never merged into `resolved`/`findings`, which is the only thing that keeps an
  // advisory finding's `reqId: null` from being misread as a Universal error (tierForReq(null) is
  // "universal"; the null reqId is not itself the protection, a point ADR 0063 makes explicitly).
  // W5a stage B: the computation itself is factored into computeAdvisoryLayer() below so
  // scripts/evaluate.mjs (which does not go through runGate) can share the exact same profile-off-set
  // filtering and module-run logic rather than re-implementing it a second time - the "every consumer
  // must remember" cost ADR 0063 itself warns against (sec 1, "What was considered and refused").
  // W6 finding 8/5: adv4Measurement travels alongside advisoryFindings so a caller that also wants
  // the health number (gradeMember(), via computeHealth()) never reruns ADV4's own scan.
  const { advisoryLayer, advisoryFindings, adv4Measurement } = computeAdvisoryLayer(ctx, {
    noAdvisory, advisoryModules, profile: effectiveConfig.profile.value,
  });
  // `config` is published origin-free: provenance is a resolution input, not a new external contract.
  // `described` (which core and house rules were in force) is internal too: buildJsonReport() drops it, and
  // publishes the sentence made from it instead.
  return {
    findings: resolved, errorCount, warnCount, operatorErrorCount, exitCode,
    result: resultOf({ errors: errorCount, couldNotRun: operatorErrorCount > 0 }),
    described: describeRules(effectiveConfig),
    heldBackByTier: errorsTheTierHoldsBack(resolved, effectiveConfig, ctx?.library),
    config: publicConfig(effectiveConfig), hints: hintsFor(ctx, effectiveConfig, resolved),
    advisoryLayer, advisoryFindings, adv4Measurement,
  };
}

/**
 * The pre-verdict hints: things a reader needs BEFORE the findings in order to read them correctly.
 *
 * F-037 / B-07 found that pointing the gate at a folder of loose skills held it to every house rule, and that
 * nothing in the output said so. Since ADR 0067 such a folder runs the core rules, so the thing a reader can
 * no longer discover from the output is the opposite: that more rules exist, and how to switch them on.
 *
 * Emitted only when NOBODY CHOSE a profile (origin `default`) or a rule. A grader who passed --profile and a
 * subject whose own askit.config.json names one have both already answered the question this hint asks,
 * and repeating it at them would be noise. A target that still declares a tier runs the full ladder and gets
 * no hint. Exported for unit testing.
 */
export function hintsFor(ctx, config, findings = []) {
  // A rejected setting is a choice somebody made, even though the config in force no longer shows it.
  if (findings.some((f) => isOperatorFinding(f))) return [];
  const nobodyChose = config?.profile?.origin === ORIGIN.DEFAULT && Object.keys(config?.rules ?? {}).length === 0;
  if (!nobodyChose || !declaresNoTier(ctx?.library) || nothingToCheckFinding(ctx)) return [];
  return [
    "Running the core rules, because nobody chose any others. " +
    "To run every house rule too, add `--profile house`. To keep some of them on, list each one under `rules` in askit.config.json.",
  ];
}

/**
 * The operator block: the findings about the grader's own askit.config.json, printed FIRST and in their
 * own vocabulary rather than as `[severity/provenance]` conformance lines.
 *
 * It leads the output because it is the reader's frame for everything under it: if the rubric did not
 * load, the grade below was computed against a rubric nobody selected, and a reader who learns that at
 * the bottom has already misread the top. The "does not affect" sentence is a claim runGate enforces -
 * operator findings are partitioned out of errorCount, warnCount and the tier - not a reassurance.
 * Exported for unit testing.
 */
export function formatOperatorBlock(findings, { noTier = false } = {}) {
  const all = findings.filter(
    (f) => isOperatorFinding(f) && !f.suppressed && (f.effectiveSeverity ?? f.severity) !== "off"
  );
  // The other kind of operator problem is about the TARGET the command was given, not about the rubric
  // (nothingToCheckFinding() in lib/run-result.mjs), so the paragraph below would misdescribe it.
  const wrongTarget = all.filter((f) => f.check === "target").map((f) => `Operator problem - ${f.message}`);
  const ops = all.filter((f) => f.check !== "target");
  if (ops.length === 0) return wrongTarget.join("\n");
  const lines = ops.map(
    (f) => `  [operator/${f.effectiveSeverity ?? f.severity}] ${f.message}${f.file ? "  -> " + f.file : ""}`
  );
  // For a target without a tier an error here can also be ONE setting the tool rejected, with the rest of the
  // file applied, so "computed with DEFAULT configuration" would be false. The message itself says what to do.
  const fatal = !noTier && ops.some((f) => (f.effectiveSeverity ?? f.severity) === "error");
  return (
    "Operator problem - this is YOUR GRADER CONFIGURATION (askit.config.json), not the plugin's content.\n" +
    `It does not affect ${noTier ? "the error count" : "the tier, the error count,"} or the plugin's conformance:\n` +
    lines.join("\n") +
    (fatal ? "\n  The rubric did not load: the grade below was computed with DEFAULT configuration." : "") +
    wrongTarget.map((l) => "\n" + l).join("")
  );
}

/**
 * The --json shape: exactly what runGate() returns (findings already carrying provenance and
 * effectiveSeverity - see resolve-config.mjs), plus the tier report the CLI already computes for its
 * human "Tier: ..." line. Deliberately GATE-ONLY, not evaluate.mjs's report object: byRule and
 * dispositions are evaluate-specific analysis the gate does not compute, and adding them here would be
 * new computation this module has no business doing (the governing constraint of this effort).
 * Pure serialization; exported for unit testing.
 */
export function buildJsonReport(root, ctx, r) {
  // W6 finding 8/5: `adv4Measurement` travels on runGate()'s return so a caller computing health
  // (gradeMember()) never reruns ADV4's own scan - it is NOT a public report field (it is not in
  // schemas/report.v1.json, and it carries full skill objects in details.duplicatePairs, O(n^2) in
  // plugin size). Spreading `r` wholesale here would leak that raw internal object into --json's
  // public contract and, on a large enough plugin, balloon the document by orders of magnitude - the
  // exact failure `tests/unit/cli-stdout-drain.test.mjs` caught (400 identically-described skills
  // produce ~79800 duplicate pairs, each carrying two full skill objects, past a 64MB piped stdout).
  const { adv4Measurement, described, heldBackByTier, ...publicGateFields } = r;
  const noTier = declaresNoTier(ctx?.library);
  // `descriptionsNotScored` is PRESENTATION, computed here rather than in runGate() and therefore
  // provably outside the verdict path - the same layering as sectionFindings() below. U5 declines to
  // score a description whose language its lexicons cannot read (ADR 0049), which withdraws a finding
  // rather than adding one, so a consumer counting U5 findings to track description quality would see
  // the number fall with no quality change. Emitting the decline count is what makes that legible.
  return {
    ...publicGateFields,
    descriptionsNotScored: notScoredCount(ctx),
    tierReport: computeTierReport(root, ctx, r.findings),
    // E77: "" (no notice) serializes as null rather than an empty string, so a consumer can branch on
    // truthiness without special-casing "" - the same treatment debt-style text would get if it were
    // machine-readable at all. See newerStandardNotice's own docblock for the four cases that stay null.
    standardEditionNotice: newerStandardNotice(ctx?.library?.data?.standard, shippedStandardEdition()) || null,
    // ADR 0067. `verdict` is the sentence the text output prints for a target without a tier: consumers that
    // only have this document (the Action's job summary) print it instead of a level. A plugin that still
    // declares a tier gets the retirement notice instead, and nothing else about its document changes.
    ...(noTier && r.result !== undefined
      ? { verdict: verdictLine({ result: r.result, warns: r.warnCount, described, library: ctx?.library }) }
      : { tierRetirementNotice: tierRetirementNotice(heldBackByTier) }),
  };
}

/**
 * Split the printable findings into the ones that can affect the grade (at or below the declared-tier
 * ceiling, the same filter gateExitFromFindings applies) and the above-tier ones that structurally
 * cannot. Suppressed and `off` findings belong to neither. PRESENTATION ONLY: no severity, no count,
 * and no exit code is derived from this split. (PSR-7, ADR 0036 - three independent assessors misread
 * a run in one day because above-tier `[error]` lines printed ahead of a "0 error(s)" summary.)
 * Exported for unit testing.
 */
export function sectionFindings(findings, declaredTier) {
  const grading = [];
  const aboveTier = [];
  for (const f of findings) {
    // An operator finding has no tier to be above or below - it is not a requirement of any rung. It
    // prints in its own block (formatOperatorBlock), ahead of both of these sections.
    if (isOperatorFinding(f)) continue;
    if ((f.effectiveSeverity ?? f.severity) === "off" || f.suppressed) continue;
    (isAboveDeclaredTier(f.reqId, declaredTier) ? aboveTier : grading).push(f);
  }
  return { grading, aboveTier };
}

/**
 * The one-line Standard-debt indicator, or "" when the pin is holding nothing back. A plugin pinned to
 * an older Standard prints "no blockers detected" with exit 0 while carrying post-pin findings that all
 * become gate-failing the moment it re-pins; this states that latent debt next to the verdict instead of
 * leaving it to be inferred from the warning stream. Dates are computed SEPARATELY for the gating and
 * above-tier partitions and lead with the EARLIEST due version, compared numerically so 0.10 outranks
 * 0.9. Both parts of that are corrections: one date over the whole set let above-tier debt name the day
 * the gate breaks, and leading with the highest told a plugin holding debt due at 0.13 and 0.14 that it
 * was safe until 0.14. (PSR-6, ADR 0036.)
 * Exported for unit testing.
 */
export function standardDebtLine(findings, declaredTier) {
  // Reads `ceiling`, not the legacy `since`. Debt is now findings held below their severity by a binding
  // INTRODUCTION or TIGHTENING ceiling, and a tightening has no `since` at all - selecting on the legacy
  // field would print an undefined version for every `until`-only hold, which is most of them.
  const held = findings.filter((f) => f.ceiling && !f.suppressed);
  if (held.length === 0) return "";
  // Dates are computed PER PARTITION, below, never once over everything. Reducing across all held
  // findings first and then splitting let an above-tier finding set the date printed in the GATING
  // sentence: a plugin pinned to 0.12 whose gating debt comes due at 0.13, carrying one above-tier
  // finding due at 0.14, was told its gate breaks at 0.14. It breaks at 0.13. Under-warning by a
  // version is worse than not stating a date, because the reader plans the upgrade around it.
  const earliest = (set) => set.reduce((lo, f) => (compareStandard(f.ceiling.due, lo) < 0 ? f.ceiling.due : lo), set[0].ceiling.due);
  const latest = (set) => set.reduce((hi, f) => (compareStandard(f.ceiling.due, hi) > 0 ? f.ceiling.due : hi), set[0].ceiling.due);
  // EARLIEST leads the sentence, where the old line led with the highest. "All of them become errors at
  // 0.14 or later" is technically true of the maximum and still reads as safe-until-0.14 to someone
  // holding a finding due at 0.13. The first date is the one that costs them something.
  const span = (set) => {
    const first = earliest(set);
    const last = latest(set);
    return first === last ? `at Standard ${first}` : `from Standard ${first} onwards (the last at ${last})`;
  };

  // The tier ceiling applies here too, and saying otherwise was a live falsehood. `G4` is Advanced, so
  // a plugin declaring Convergent that carries the E35 index migration was told its held finding
  // "becomes a gate-failing error" - it cannot, at any Standard, because gateExitFromFindings filters
  // by the same declared-tier ceiling. That also contradicted this very terminal's own above-tier
  // label, three lines further down. Split rather than dropped: above-tier debt is still real debt and
  // still comes due, it just never gates THIS plugin at THIS declared tier.
  const gating = held.filter((f) => !isAboveDeclaredTier(f.reqId, declaredTier));
  // The above-tier findings themselves, not just how many: they carry their own due dates, and the
  // clause about them has to be computed from those rather than borrowing the gating set's.
  const aboveSet = held.filter((f) => isAboveDeclaredTier(f.reqId, declaredTier));
  const pinned = held[0].ceiling.pinned;

  if (gating.length === 0) {
    return `Standard debt: ${held.length} finding(s) held back by your pinned Standard ${pinned}; ` +
      `all of them are above your declared tier, so they become errors ${span(held)} without affecting this plugin's grade.`;
  }
  const aboveBit = aboveSet.length > 0
    ? ` A further ${aboveSet.length} held finding(s) are above your declared tier and become errors ${span(aboveSet)} without affecting your grade.`
    : "";
  return `Standard debt: ${gating.length} finding(s) held back by your pinned Standard ${pinned}; ` +
    `they become gate-failing errors ${span(gating)}.${aboveBit}`;
}

/**
 * The E77 informational line: the graded plugin's library.json declares a `standard` edition NEWER
 * than the edition THIS TOOLKIT ships, so the grade did not check any rule introduced after its own
 * edition. This is E77's recommended FIRST option, deliberately not a finding and not a warning: it
 * changes no severity, no count, no tier, and no exit code - the same presentation-only status as
 * standardDebtLine above, which states the OPPOSITE direction (a pin older than what the plugin could
 * adopt, and findings already held back by it). This notice states the direction nothing else covers:
 * a pin newer than this toolkit's own edition, where a clean grade could otherwise be read as having
 * checked everything the plugin's chosen edition requires.
 *
 * `declared` must be the plugin's OWN `library.json.standard`, read directly - never the `pinned` value
 * runGate() passes into resolveFindings, because `--strict` nulls that out to make every version
 * ceiling inert. The notice is about what the plugin DECLARED, not about which ceiling is binding.
 *
 * Returns "" for every case except "a real, parseable declared edition strictly newer than a real,
 * parseable shipped edition":
 *   - no `standard` declared at all (parseStandard(undefined) is null)
 *   - a malformed declared edition ("banana", "1", the BASELINE sentinel) - "banana" and "1" parse to
 *     null and are caught by the null check above; the BASELINE sentinel parses to a real, non-null
 *     tuple ([-Infinity, -Infinity]), so it needs the Number.isFinite check instead. That check is
 *     redundant on the declared side (compareStandard already sorts a declared BASELINE below any real
 *     shipped edition), but it is the only thing stopping a hypothetical shipped BASELINE from sorting
 *     below every real declared edition and printing as "newer than unknown" - unreachable today, since
 *     shippedStandardEdition() never returns the literal BASELINE string, but kept so the function's own
 *     contract does not depend on that caller's behaviour
 *   - an equal or older declared edition - the older direction is standardDebtLine's job already
 *   - the toolkit's own shipped edition failed to resolve (null) - never print "newer than unknown"
 * Exported for unit testing.
 */
export function newerStandardNotice(declared, shipped) {
  const d = parseStandard(declared);
  const s = parseStandard(shipped);
  if (d === null || !Number.isFinite(d[0]) || s === null || !Number.isFinite(s[0])) return "";
  if (compareStandard(declared, shipped) <= 0) return "";
  return (
    `Note: this plugin declares Standard ${declared}, newer than the ${shipped} this toolkit ships; ` +
    `the grade did not check any rule introduced after Standard ${shipped}.`
  );
}

/**
 * The per-finding ceiling annotation, branched on CAUSE.
 *
 * The old text was `since`-shaped ("introduced in Standard X, after pinned Y") and is simply wrong for a
 * tightening: it would report a `U13` cap as due at 0.12 when it is due at 0.13. Both causes can be
 * active at once, so all three shapes are spelled out rather than inferred from whichever constraint
 * happened to come first.
 */
function ceilingAnnotation(c) {
  const since = c.constraints.find((x) => x.cause === "since");
  const until = c.constraints.find((x) => x.cause === "until");
  if (since && until) return `held at ${c.to}: introduced in Standard ${since.due} and capped until Standard ${until.due}, after pinned ${c.pinned}`;
  if (until) return `held at ${c.to}: capped until Standard ${until.due}, after pinned ${c.pinned}`;
  return `downgraded: introduced in Standard ${since.due}, after pinned ${c.pinned}`;
}

function findingLine(f) {
  const sev = f.effectiveSeverity ?? f.severity;
  // Provenance (E9/E23): resolveFindings already stamps every resolved finding with `provenance`
  // ("objective" | "vendor-cited" | "house"); it was computed but invisible in this text before. Shown
  // next to severity so a reader scanning the gate's own output can tell a portable, defensible failure
  // from an askit-house convention without leaving it. The "objective" fallback mirrors
  // resolve-config.mjs's own default for a finding whose reqId provenance is not on record.
  const prov = f.provenance ?? "objective";
  return `  [${sev}/${prov}] ${f.check}${f.reqId ? " (" + f.reqId + ")" : ""}: ${f.message}` +
    `${f.ceiling ? ` [${ceilingAnnotation(f.ceiling)}]` : ""}` +
    // The deprecated clamp annotation is suppressed when a trust notice already explains the same
    // action; it stays in the DATA for external --json readers.
    `${f.clampNotice && !f.trustNotice ? ` [clamped to warn: published-verdict, ${f.provenance}]` : ""}` +
    // A trust action must be VISIBLE, or a published verdict fails with no explanation that the
    // subject's own configuration was overruled - which is the promise ADR 0044 makes.
    `${f.trustNotice ? ` [${f.trustNotice}]` : ""}` +
    `${f.migrationNotice ? ` [${f.migrationNotice}]` : ""}` +
    `${f.file ? "  -> " + f.file : ""}`;
}

export function format(findings, declaredTier) {
  const { grading, aboveTier } = sectionFindings(findings, declaredTier);
  const parts = [];
  if (grading.length) parts.push(grading.map(findingLine).join("\n"));
  if (aboveTier.length) {
    parts.push(
      "\n  Above your declared tier (informational; these cannot affect the grade or the exit code):\n" +
      aboveTier.map(findingLine).join("\n")
    );
  }
  return parts.join("\n");
}

/**
 * The advisory section of the text output: ADR 0063 sec 1's table, "a section of its own, after the
 * conformance findings". `advisoryFindings` is `null` when the layer is off (see runGate), and this
 * returns "" for both that case and an empty array - a reader running `--no-advisory` sees nothing
 * printed, and a clean run with the layer on and nothing found also prints nothing, which is the
 * distinction `advisoryLayer` on the --json/--sarif surfaces exists to make machine-readable; the human
 * text output has no equivalent need, since silence already reads as "nothing to report" either way.
 *
 * Deliberately NOT reusing findingLine(): an advisory finding carries `advisoryId`, never `reqId`, and
 * printing it through the `(reqId)` branch of findingLine would either print nothing where a reader
 * expects the ADV id or require findingLine to special-case a shape it should never see.
 * Exported for unit testing.
 */
export function formatAdvisorySection(advisoryFindings, { noTier = false } = {}) {
  if (!advisoryFindings || advisoryFindings.length === 0) return "";
  const lines = advisoryFindings.map(
    (f) => `  [advisory/${f.provenance ?? "house"}] ${f.advisoryId}: ${f.message}${f.file ? "  -> " + f.file : ""}`
  );
  return (
    `\nAdvisory (informational; never affects ${noTier ? "" : "the tier, "}the error count${noTier ? "" : ","} or the exit code):\n` +
    lines.join("\n")
  );
}

// GitHub Actions workflow-command escaping (docs.github.com/actions: "Workflow commands for GitHub
// Actions"), matching @actions/toolkit's own escapeData/escapeProperty: percent MUST be escaped first,
// so it does not double-escape the percent signs the other substitutions introduce.
const ghaEscapeData = (s) => String(s ?? "").replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const ghaEscapeProperty = (s) => ghaEscapeData(s).replace(/:/g, "%3A").replace(/,/g, "%2C");

/**
 * GitHub Actions annotations: one `::error file=...,line=...::message` / `::warning ...` workflow
 * command per printable finding, so a finding lands inline on a PR diff. `line=` appears only when the
 * finding carries one (findings.mjs `line`, optional - see its docblock); no other property is
 * invented. Reuses sectionFindings' own grading+aboveTier split (the same set `format()` already
 * prints, in the same order) rather than re-deriving which findings are printable - a pure
 * re-serialization of already-computed data, exactly like `format()` itself.
 *
 * Implemented as a plain function here rather than a separate CLI/emitter: it needs nothing that
 * check.mjs does not already compute (resolved findings, declaredTier), and a second binary would only
 * duplicate the loadPlugin/runGate wiring this file already owns.
 *
 * `advisoryFindings` (ADR 0063 sec 1) is a SEPARATE array, defaulting to empty, never merged into
 * `findings` before this call - the same partition runGate keeps. Each one becomes a `::notice`, never
 * an `::error` or `::warning` whatever its own severity, because it is informational by construction and
 * must read that way on a PR diff the same way an above-tier finding already does.
 * Exported for unit testing.
 */
export function formatGithubAnnotations(findings, declaredTier, advisoryFindings = []) {
  const { grading, aboveTier } = sectionFindings(findings, declaredTier);
  const above = new Set(aboveTier);
  // Operator findings are annotated FIRST and labelled as such. sectionFindings no longer returns them,
  // so they are prepended explicitly: dropping them here would turn a broken askit.config.json into a
  // CI run that fails with exit 2 and no annotation on the diff saying why - a silent failure on the one
  // surface a reviewer actually looks at.
  const operatorLines = findings
    .filter((f) => isOperatorFinding(f) && !f.suppressed && (f.effectiveSeverity ?? f.severity) !== "off")
    .map((f) => {
      const cmd = (f.effectiveSeverity ?? f.severity) === "error" ? "error" : "warning";
      const loc = f.file ? ` file=${ghaEscapeProperty(f.file)}` : "";
      const label = f.check === "target" ? "operator problem: " : "operator problem (your grader configuration, not the plugin): ";
      return `::${cmd}${loc}::${ghaEscapeData(label + f.message)}`;
    });
  const findingLines = [...grading, ...aboveTier]
    .map((f) => {
      const sev = f.effectiveSeverity ?? f.severity;
      // A finding ABOVE the declared tier is a `::notice`, never an error or a warning, whatever its
      // own severity says. It is real and it is still emitted - it just cannot affect this plugin's
      // grade, and a reviewer reading the diff should not see it in the same colour as something that
      // can. Before this, a Bronze plugin's pull request carried red error annotations for Gold
      // requirements while the text output for the same run said "0 error(s)": two surfaces describing
      // one run in contradictory severities (2026-09-04 audit, F-032). The label below names the tier,
      // so the annotation says WHY it is only a notice rather than leaving the reader to infer it.
      const cmd = above.has(f) ? "notice" : sev === "error" ? "error" : "warning";
      const params = [];
      if (f.file) params.push(`file=${ghaEscapeProperty(f.file)}`);
      if (f.line != null) params.push(`line=${ghaEscapeProperty(String(f.line))}`);
      const paramStr = params.length ? " " + params.join(",") : "";
      const tierNote = above.has(f) ? `above your declared tier (${tierForReq(f.reqId)}): ` : "";
      const label = f.reqId ? `${tierNote}${f.check} (${f.reqId}): ` : `${tierNote}${f.check}: `;
      // The trust notice is APPENDED to the annotation a reviewer reads on the diff. Without it, a
      // finding the subject had tried to waive looks identical to one nobody touched, which is the
      // opposite of what published-verdict mode exists to show. Already sanitized where the notice is
      // built; ghaEscapeData then handles the workflow-command encoding.
      const notice = f.trustNotice ? ` [${f.trustNotice}]` : "";
      return `::${cmd}${paramStr}::${ghaEscapeData(label + f.message + notice)}`;
    });
  const advisoryLines = (advisoryFindings ?? []).map((f) => {
    const loc = f.file ? ` file=${ghaEscapeProperty(f.file)}` : "";
    const label = `advisory (${f.advisoryId}): `;
    return `::notice${loc}::${ghaEscapeData(label + f.message)}`;
  });
  return [...operatorLines, ...findingLines, ...advisoryLines].join("\n");
}

/**
 * Parse the CLI: the first non-flag token is the root (normalized through normalizeArgPath, so a
 * Windows backslash path is not silently misread - the historical defect); --strict and --mode <val>
 * (or --mode=<val>) are flags. Any other `--flag` is collected in `unknown` so the CLI can refuse it:
 * `--stict` used to be dropped without a word, and the gate ran without the --strict the caller asked
 * for and exited 0. Exported for unit testing (tests/unit/argv-path-normalization.test.mjs).
 */
export function parseArgs(argv) {
  let root, mode, profile, strict = false, json = false, sarif = false, gha = false, noAdvisory = false;
  const unknown = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--strict") strict = true;
    else if (a === "--json") json = true;
    else if (a === "--sarif") sarif = true;
    else if (a === "--gha") gha = true;
    // ADR 0063 sec 1: turns off the ADV advisory layer only. Unrelated to evaluate.mjs's
    // `--advisory <file.json>` (a model's scored review, merged by applyAdvisory()) - the two can both
    // appear in one evaluate.mjs run; this flag is check.mjs's own, and check.mjs has no `--advisory`.
    else if (a === "--no-advisory") noAdvisory = true;
    // A flag at the end has no value. "" is refused like any other wrong name; undefined would mean "not given",
    // and the run would then choose the rules itself.
    else if (a === "--mode") mode = argv[++i] ?? "";
    else if (a.startsWith("--mode=")) mode = a.slice("--mode=".length);
    else if (a === "--profile") profile = argv[++i] ?? "";
    else if (a.startsWith("--profile=")) profile = a.slice("--profile=".length);
    else if (a.startsWith("--")) unknown.push(a);
    else if (root === undefined) root = normalizeArgPath(a);
  }
  return { root: root ?? process.cwd(), mode, profile, strict, json, sarif, gha, noAdvisory, unknown };
}

if (process.argv[1]?.endsWith("check.mjs")) {
  const { root, mode, profile, strict, json, sarif, gha, noAdvisory, unknown } = parseArgs(process.argv.slice(2));
  // The early exits below print one short line to stderr and nothing to stdout, so process.exit() is
  // safe in them; the drain concern at the end of this block only arises once stdout has been written.
  if (unknown.length) {
    for (const f of unknown) console.error(`unknown flag '${f}'`);
    process.exit(2);
  }
  if (mode !== undefined && mode !== "local" && mode !== "published-verdict") {
    console.error(`invalid --mode '${mode}'; expected 'local' or 'published-verdict'`);
    process.exit(2);
  }
  if (profile !== undefined && !isProfileName(profile)) {
    console.error(`invalid --profile '${profile}'; expected one of ${profileNames().join(", ")}`);
    process.exit(2);
  }
  // At most one machine-readable output mode: each emits ONLY its own format on stdout (no human
  // banner), so a consumer piping check.mjs never has to guess which document it is parsing.
  if ([json, sarif, gha].filter(Boolean).length > 1) {
    console.error("only one of --json, --sarif, --gha may be given");
    process.exit(2);
  }
  // A root that does not exist was graded as an EMPTY plugin: "library.json is missing", exit 1 - a
  // confident verdict on a directory that is not there, which is most often a typo in the path.
  let rootIsDir = false;
  try { rootIsDir = statSync(root).isDirectory(); } catch { rootIsDir = false; }
  if (!rootIsDir) {
    console.error(`root '${root}' is not a directory`);
    process.exit(2);
  }
  const ctx = loadPlugin(root);
  const r = runGate(root, ctx, { strict, mode, profile, noAdvisory });
  const noTier = declaresNoTier(ctx.library);

  // In a machine-readable mode stdout must stay ONE document, so the operator block goes to stderr.
  // The findings themselves are still in the document (runGate partitions, it does not drop), and
  // --gha carries its own annotations, so nothing is lost on any surface.
  if (json || sarif) {
    const opBlock = formatOperatorBlock(r.findings, { noTier });
    if (opBlock) console.error(opBlock);
  }
  if (json) {
    console.log(JSON.stringify(buildJsonReport(root, ctx, r), null, 2));
  } else if (sarif) {
    console.log(JSON.stringify(renderSarif(ctx, r), null, 2));
  } else if (gha) {
    const out = formatGithubAnnotations(r.findings, ctx?.library?.data?.tier, r.advisoryFindings ?? []);
    if (out) console.log(out);
  } else {
    // ORDER (F-011, F-037): operator block, then the pre-verdict hints, then the findings, then the tier
    // line and the counts. Both leading blocks are the reader's frame for the findings under them, and
    // both used to be absent entirely - one of them printing after the wall of errors it explains would
    // be the same defect with extra steps.
    const opBlock = formatOperatorBlock(r.findings, { noTier });
    if (opBlock) console.log(opBlock + "\n");
    for (const h of r.hints ?? []) console.log(h + "\n");
    if (r.findings.length) {
      const out = format(r.findings, ctx?.library?.data?.tier);
      if (out) console.log(out);
    }
    const advisoryOut = formatAdvisorySection(r.advisoryFindings, { noTier });
    if (advisoryOut) console.log(advisoryOut);
    console.log(`\n${noTier
      ? verdictLine({ result: r.result, warns: r.warnCount, described: r.described, library: ctx.library })
      : humanLine(computeTierReport(root, ctx, r.findings))}`);
    console.log(`\n${r.errorCount} error(s), ${r.warnCount} warning(s).`);
    if (!noTier) console.log(tierRetirementNotice(r.heldBackByTier));
    // A decline is not a pass, and it must not read like one (ADR 0049).
    // Only where U5 ran: a rule that was never asked for has declined nothing.
    const notScored = noTier && r.described.house.off.includes("U5") ? 0 : notScoredCount(ctx);
    if (notScored > 0) {
      console.log(
        `${notScored} description(s) NOT SCORED: U5 reads English and declines rather than failing what it cannot read (Standard sec 8.1).`
      );
    }
    const debt = standardDebtLine(r.findings, ctx?.library?.data?.tier);
    if (debt) console.log(debt);
    const newerNotice = newerStandardNotice(ctx?.library?.data?.standard, shippedStandardEdition());
    if (newerNotice) console.log(newerNotice);
  }
  // process.exitCode, never process.exit(), once anything has been written to stdout. A pipe is written
  // asynchronously on POSIX, and process.exit() right after a large console.log() ended the process before
  // the write queue had drained: `check.mjs <plugin> --json | jq` received one pipe buffer (65536 bytes)
  // of a 270 KB document while `> file` held all of it. Nothing runs after this line, so the process ends
  // on its own as soon as stdout has drained, carrying the same exit code (tests/unit/cli-stdout-drain.test.mjs).
  process.exitCode = r.exitCode;
}
