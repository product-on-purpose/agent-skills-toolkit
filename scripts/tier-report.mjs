// what-it-is:   the tier report
// what-it-does: reports the highest tier a plugin satisfies plus the burndown (blocked requirements) to the next, keyed by reqId
// why:          the burndown turns the climb into a worklist instead of a guess
// used-by:      run by contributors, askit-capability-advisor, and the docs that show the tier ladder
// ADR 0063 sec 3/Implementation sites: this module is UNCHANGED in behaviour by the health number. The
// health categories (scripts/lib/health-score.mjs) and the report object's `blockedFindings[]`
// (scripts/evaluate.mjs's buildBlockedFindings()) are both recomputed independently from the same
// resolved findings this module already took as an argument - they read computeTierReport()'s output
// (the `blocked` tier name) but never widen or alter what this function returns.
import { loadPlugin } from "./lib/load-plugin.mjs";
import { runAllChecks, provenanceByReq } from "./lib/registry.mjs";
import { SINCE_BY_REQ } from "./lib/standard-gate.mjs";
import { declaresNoTier, MODES, resolveRunConfig } from "./lib/config.mjs";
import { isProfileName, profileNames } from "./lib/profiles.mjs";
import { resolveFindings } from "./lib/resolve-config.mjs";
import { isAboveDeclaredTier, TIER_ORDER, tierForReq } from "./lib/tier.mjs";
import { isOperatorFinding } from "./lib/findings.mjs";
import { normalizeArgPath } from "./lib/fs-utils.mjs";
import { describeRules, errorsTheTierHoldsBack, nothingToCheckFinding, RESULT, resultOf, tierRetirementNotice, verdictLine } from "./lib/run-result.mjs";

// F1 + F3: when no findings are passed, default to the fully resolved set (the standard-aware downgrade,
// then config/profile/suppression resolution), so the burndown agrees with the gate. check.mjs and
// evaluate.mjs pass their already-resolved findings in.
function defaultResolved(root, ctx, options = {}) {
  const { config, findings: configFindings } = resolveRunConfig(root, ctx.library, options);
  return resolveFindings([...configFindings, ...runAllChecks(ctx)], config, provenanceByReq(), {
    pinned: ctx.library?.data?.standard,
    sinceByReq: SINCE_BY_REQ,
  });
}

export function computeTierReport(root, ctx = loadPlugin(root), findings = defaultResolved(root, ctx)) {
  // ADR 0067: a plugin that declares no tier has no level, on any surface and under any profile. This used to
  // fall through to the loop below, which checks every tier when none is declared, so a plugin that asked for
  // nothing was told in six outputs that it had earned Gold. "none" is a TEMPORARY value for readers that
  // require a string here; release B removes the field.
  if (declaresNoTier(ctx.library)) {
    return { tier: "none", satisfies: [], blocked: {}, declaredTier: null, declaredTierValid: true };
  }
  // PRESENCE, not nullishness. `?? null` cannot tell an ABSENT field from an explicit `"tier": null`,
  // so a library.json that declares the field as null was read as "never declared a tier" and fell
  // through to the check-every-tier path - earning Advanced under the plain-plugin profile, which is
  // the precise defect the previous commit set out to close. It closed the "banana" spelling of it and
  // not the null one. A field that is PRESENT is a declaration, whatever it holds; only its absence is
  // the deliberate no-claim case.
  const declared = ctx.library?.data ?? {};
  const tierDeclared = Object.hasOwn(declared, "tier");
  const declaredTier = tierDeclared ? declared.tier : null;
  const declaredIdx = typeof declaredTier === "string" ? TIER_ORDER.indexOf(declaredTier) : -1;
  // A declaration the tool CANNOT READ is not the same as no declaration, and conflating them awarded a
  // top grade for a typo. `tier: "banana"` - or `"ADVANCED"`, which is likelier - is non-null, so it slipped
  // past the null guard in humanLine below, fell through to "no ceiling, check every tier", and printed
  // "Tier: Advanced (no blockers detected)" with exit 0. U1 normally catches the bad enum first, but the
  // plain-plugin profile turns U1 off - and that profile exists for plugins that have NOT adopted this
  // Standard, which is exactly the population most likely to carry a malformed tier.
  //
  // A missing declaration is a choice. An unreadable one is an error, and an error must never earn a grade.
  // TRUE when there is nothing unreadable: either a recognised tier, or no declaration at all. Setting
  // it from `declaredIdx >= 0` alone marked a MISSING tier invalid and swallowed the honest
  // not-graded-against-the-ladder message that case already had.
  const declaredTierValid = tierDeclared ? declaredIdx >= 0 : true;
  if (tierDeclared && !declaredTierValid) {
    return { tier: "none", satisfies: [], blocked: {}, declaredTier, declaredTierValid: false };
  }

  const errorsByTier = { universal: [], convergent: [], advanced: [] };
  for (const f of findings) {
    // F-011: an operator finding is about askit.config.json, the grader's rubric file, and is not
    // evidence about the plugin. It carries a null reqId, and tierForReq(null) buckets a null reqId as
    // `universal` - so a trailing comma in the operator's config landed in the Universal error list and
    // reported "Tier: None" for a plugin whose content had not changed. Filtered HERE rather than in
    // each caller because check.mjs, evaluate.mjs and this file's own CLI all reach the grade through
    // this one loop, and the three of them disagreeing is exactly the defect.
    if (isOperatorFinding(f)) continue;
    const sev = f.effectiveSeverity ?? f.severity; // grade on the resolved severity, not the emitted one
    if (sev !== "error" || f.suppressed) continue;
    const tier = tierForReq(f.reqId);
    errorsByTier[tier].push(`${f.reqId ?? "?"}: ${f.message}`);
  }

  // Accumulate passing tiers up to (and including) the declared tier ceiling.
  // If no declared tier, check all tiers.
  const ceiling = declaredIdx >= 0 ? declaredIdx : TIER_ORDER.length - 1;
  const satisfies = [];
  for (let i = 0; i <= ceiling; i++) {
    const tier = TIER_ORDER[i];
    if (errorsByTier[tier].length === 0) satisfies.push(tier);
    else break;
  }
  const tier = satisfies.length ? satisfies[satisfies.length - 1] : "none";
  const blocked = {};
  const next = TIER_ORDER[satisfies.length <= ceiling ? satisfies.length : ceiling + 1];
  if (next && errorsByTier[next]?.length > 0) blocked[next] = errorsByTier[next];
  return { tier, satisfies, blocked, declaredTier, declaredTierValid };
}

export function humanLine(r) {
  // Only for a plugin that DECLARES a tier. A plugin without one gets verdictLine() (lib/run-result.mjs)
  // from every caller, which names the rules that ran and no level (ADR 0067).
  // An UNREADABLE declaration is reported as the author error it is, never as a grade. This branch is
  // first because the value is non-null, so the null guard below cannot see it - which is how a plugin
  // declaring `tier: "banana"` printed "Tier: Advanced".
  if (r.declaredTierValid === false) {
    return `Tier: not graded - library.json declares tier ${JSON.stringify(r.declaredTier)}, which is not one of ${TIER_ORDER.join(", ")}. Fix the declaration; the tool will not guess which tier you meant.`;
  }
  const next = Object.keys(r.blocked)[0];
  const blockers = next ? r.blocked[next] : [];
  // With blockers and no readable declaration, library.json itself could not be read, and that has to show.
  if (r.declaredTier == null && r.declaredTierValid === true && blockers.length === 0) return "No tier declared.";
  if (!next || blockers.length === 0) return `Tier: ${cap(r.tier)} (no blockers detected)`;
  return `Tier: ${cap(r.tier)} (${cap(next)} blocked: ${blockers.length} issue${blockers.length === 1 ? "" : "s"})`;
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

if (process.argv[1]?.endsWith("tier-report.mjs")) {
  // Normalized through normalizeArgPath so a Windows backslash root is not silently misread (the
  // historical defect: docs/how-to/troubleshoot-the-gate.md). Only the argv-sourced value is
  // normalized; the process.cwd() default is left as the OS gave it.
  // Only a word that starts with "--" is a flag, and an unknown one is ignored, as it always was. Anything else
  // is the path, "-x" included: a mistyped path must not end up as a check of the current folder. For the same
  // reason, a word after --mode or --profile that cannot be its value is the path when the command names no other.
  const accepts = { mode: (v) => MODES.has(v), profile: isProfileName };
  const given = {};
  let rawRoot, stray;
  for (const args = process.argv.slice(2); args.length > 0;) {
    const arg = args.shift();
    const flag = /^--(mode|profile)(?:=(.*))?$/.exec(arg);
    if (flag) {
      const word = flag[2] ?? args[0] ?? "";
      given[flag[1]] = word;
      if (flag[2] === undefined && args.length > 0 && !word.startsWith("--")) {
        args.shift();
        if (!accepts[flag[1]](word)) stray ??= word;
      }
    } else if (!arg.startsWith("--")) rawRoot ??= arg;
  }
  rawRoot ??= stray;
  if (rawRoot === "") {
    console.error("root '' is not a directory");
    process.exit(2);
  }
  const root = rawRoot !== undefined ? normalizeArgPath(rawRoot) : process.cwd();
  const ctx = loadPlugin(root);
  // --mode and --profile were ignored too, so this command could print Pass where check.mjs, given the same
  // flags, failed. It follows them for a plugin without a tier. For one that declares a tier nothing changes
  // before release B, and there they stay ignored.
  const options = declaresNoTier(ctx.library) ? given : {};
  if (options.profile !== undefined && !isProfileName(options.profile)) {
    console.error(`invalid --profile '${options.profile}'; expected one of ${profileNames().join(", ")}`);
    process.exit(2);
  }
  if (options.mode !== undefined && !MODES.has(options.mode)) {
    console.error(`invalid --mode '${options.mode}'; expected one of ${[...MODES].join(", ")}`);
    process.exit(2);
  }
  const findings = defaultResolved(root, ctx, options);
  const r = computeTierReport(root, ctx, findings);
  const { config } = resolveRunConfig(root, ctx.library, options);
  const live = findings.filter((f) => !f.suppressed);
  const errors = live.filter((f) => !isOperatorFinding(f) && f.effectiveSeverity === "error" && !isAboveDeclaredTier(f.reqId, ctx.library?.data?.tier)).length;
  const warns = live.filter((f) => !isOperatorFinding(f) && f.effectiveSeverity === "warn").length;
  const nothing = nothingToCheckFinding(ctx);
  const result = resultOf({ errors, couldNotRun: nothing !== null || live.some((f) => isOperatorFinding(f) && f.effectiveSeverity === "error") });
  // For a plugin without a tier this command answers the same question as check.mjs, so it exits the same way. With
  // a declared tier it has always been a report that exits 0, whatever it says, and that stays.
  if (declaresNoTier(ctx.library)) process.exitCode = { [RESULT.PASS]: 0, [RESULT.FAIL]: 1, [RESULT.COULD_NOT_RUN]: 2 }[result];
  const verdict = declaresNoTier(ctx.library) ? verdictLine({ result, warns, described: describeRules(config), library: ctx.library }) : undefined;
  if (process.argv.includes("--json")) console.log(JSON.stringify({ ...r, result, ...(verdict ? { verdict } : {}) }, null, 2));
  else if (nothing) console.log(`Could not run: ${nothing.message}`);
  else if (verdict) console.log(verdict);
  else console.log(`${humanLine(r)}\n${tierRetirementNotice(errorsTheTierHoldsBack(findings, config, ctx.library))}`);
}
