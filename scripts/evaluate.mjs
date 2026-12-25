// what-it-is:   the structured evaluator behind askit-evaluate
// what-it-does: produces the one report object (terminal, --json) over a plugin's conformance, used by the askit-evaluate skill
// why:          a single report object keeps the terminal, JSON, and future MD/HTML renderers from diverging
// used-by:      run by the askit-evaluate skill and askit-build-docs improve mode
import path from "node:path";
import { existsSync, statSync, writeFileSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { loadPlugin, loadSkill, looksLikePlugin } from "./lib/load-plugin.mjs";
import { detectMarketplaceScope, evaluateMarketplace, formatMarketplaceReport, marketplaceExitCode } from "./lib/marketplace/evaluate-marketplace.mjs";
import { runAllChecks, provenanceByReq, CHECKS } from "./lib/registry.mjs";
import { SINCE_BY_REQ } from "./lib/standard-gate.mjs";
import { declaresNoTier, resolveRunConfig } from "./lib/config.mjs";
import { isProfileName, profileNames } from "./lib/profiles.mjs";
import { describeRules, errorsTheTierHoldsBack, nothingToCheckFinding, resultOf, RESULT, tierRetirementNotice, verdictLine } from "./lib/run-result.mjs";
import { resolveFindings } from "./lib/resolve-config.mjs";
import { computeTierReport } from "./tier-report.mjs";
import { tierForReq } from "./lib/tier.mjs";
import { checkAgentskills } from "./checks/agentskills.mjs";
import { MAX_LINES as INSTRUCTION_BUDGET_MAX_LINES } from "./checks/instruction-budget.mjs";
import { finding, SEVERITY, isOperatorFinding } from "./lib/findings.mjs";
import { readJsonSafe, SKIP_DIRS, normalizeArgPath } from "./lib/fs-utils.mjs";
import { gateExitFromFindings, newerStandardNotice, computeAdvisoryLayer, formatAdvisorySection } from "./check.mjs";
import { shippedStandardEdition } from "./lib/shipped-standard.mjs";
import { computeHealth } from "./lib/health-score.mjs";

// ADR 0063 sec 5: "run" carries every VOLATILE field (time, toolkit version, Node version, duration,
// invocation) so two runs over an unchanged tree differ only inside this one key. toolkitVersion() is
// resolved the same defensive way scripts/lib/sarif-render.mjs's own toolVersion() reads this
// repository's package.json: relative to import.meta.url, degrading to "0.0.0" rather than throwing,
// because a version string is informational and must never be the reason a run crashes.
function toolkitVersion() {
  try {
    const pkgPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../package.json");
    const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
    return typeof pkg.version === "string" && pkg.version ? pkg.version : "0.0.0";
  } catch {
    return "0.0.0";
  }
}

function buildRunMeta(startedAtMs, target, opts) {
  return {
    startedAt: new Date(startedAtMs).toISOString(),
    durationMs: Date.now() - startedAtMs,
    toolkitVersion: toolkitVersion(),
    nodeVersion: process.version,
    invocation: { target, profile: opts.profile ?? null, mode: opts.mode ?? null, noAdvisory: !!opts.noAdvisory },
  };
}

// ADR 0063 sec 5: "checks[]... one entry per spine check, with an outcome from the enum pass, fail,
// warn, not-applicable, not-run, waived-by-pin". `ranReqIds` is the set of reqIds THIS SCOPE actually
// executed - plugin scope runs the whole spine (CHECKS), component scope runs only checkAgentskills'
// five (U3, U4, U5, U6, U7) - so a reqId outside that set reports "not-run" rather than a misleading
// "pass" for a check that never looked at this subject at all.
//
// `switchedOff` is the set of reqIds the configuration turned off. The check module still executes, because
// severity is resolved afterwards, but its answer was thrown away, so "pass" was a claim about a rule nobody
// asked for: a run of 13 rules reported 35 passes. It is "not-run" for every plugin, whether or not it
// declares a tier (ADR 0067; the release note calls this a correction).
function buildChecksArray(resolved, conditional, ranReqIds, switchedOff) {
  const byReq = {};
  for (const f of resolved) {
    if (isOperatorFinding(f) || f.reqId == null) continue;
    (byReq[f.reqId] ??= []).push(f);
  }
  return CHECKS.map((m) => {
    const reqId = m.meta.reqId;
    if (!ranReqIds.has(reqId) || switchedOff.has(reqId)) return { reqId, id: m.meta.id, tier: m.meta.tier, outcome: "not-run" };
    const live = (byReq[reqId] ?? []).filter((f) => !f.suppressed);
    let outcome;
    if (live.length === 0) {
      outcome = conditional.has(reqId) ? "not-applicable" : "pass";
    } else {
      const sevs = live.map((f) => f.effectiveSeverity ?? f.severity);
      const anyWaived = live.some((f) => f.ceiling != null);
      if (anyWaived && sevs.every((s) => s !== "error")) outcome = "waived-by-pin";
      else if (sevs.some((s) => s === "error")) outcome = "fail";
      else if (sevs.some((s) => s === "warn")) outcome = "warn";
      else outcome = "pass";
    }
    return { reqId, id: m.meta.id, tier: m.meta.tier, outcome };
  });
}

// Component scope runs only checkAgentskills (scripts/checks/agentskills.mjs), which composes exactly
// U3 (frontmatter-valid), U4 (name-matches-dir), U5 (description-score), U6 (reference-links) and U7
// (instruction-budget). Every other reqId is "not-run" for a component-scope checks[] entry.
const COMPONENT_SCOPE_REQ_IDS = new Set(["U3", "U4", "U5", "U6", "U7"]);
const PLUGIN_SCOPE_REQ_IDS = new Set(CHECKS.map((m) => m.meta.reqId));

// UTF-8 bytes with every CRLF counted as LF. Raw bytes on disk depend on the checkout: a Windows
// clone with core.autocrlf reported a larger size than CI's LF clone of the same file, so the report
// differed by platform (Standard sec 4.4 requires identical results). The line count below already
// splits on \r?\n for the same reason.
const lfByteLength = (raw) => Buffer.byteLength((raw ?? "").replace(/\r\n/g, "\n"), "utf8");

// ADR 0063 sec 5: "components[]... each component's description text, size, instruction-budget use
// and emission targets". One entry per skill, subagent and command the plugin declares on disk.
function buildComponentsArray(ctx) {
  const targets = ctx.library?.data?.["agent-targets"] ?? null;
  const out = [];
  for (const s of ctx.skills ?? []) {
    const lines = (s.body || "").replace(/\r?\n$/, "").split(/\r?\n/).length;
    out.push({
      name: s.name, type: "skill", description: s.frontmatter?.description ?? null,
      sizeBytes: lfByteLength(s.raw),
      instructionBudget: { lines, max: INSTRUCTION_BUDGET_MAX_LINES, overBudget: lines > INSTRUCTION_BUDGET_MAX_LINES },
      emissionTargets: targets,
    });
  }
  for (const a of ctx.agentDocs ?? ctx.subagents ?? []) {
    out.push({
      name: a.name, type: "subagent", description: a.frontmatter?.description ?? null,
      sizeBytes: lfByteLength(a.raw), instructionBudget: null, emissionTargets: targets,
    });
  }
  for (const c of ctx.commands ?? []) {
    out.push({
      name: c.name, type: "command", description: c.frontmatter?.description ?? null,
      sizeBytes: lfByteLength(c.raw), instructionBudget: null, emissionTargets: targets,
    });
  }
  return out;
}

// ADR 0063 sec 5: "blockedFindings[]... the burndown as finding objects, alongside the existing
// `blocked` strings". computeTierReport() stays unchanged in behaviour (ADR 0063's own Implementation
// sites say so); this recomputes the SAME next-tier-blockers set independently, straight from the
// already-resolved findings, rather than widening that module's return shape.
function buildBlockedFindings(resolved, blocked) {
  const nextTier = Object.keys(blocked ?? {})[0];
  if (!nextTier) return [];
  return resolved.filter(
    (f) => !isOperatorFinding(f) && !f.suppressed && (f.effectiveSeverity ?? f.severity) === "error" && tierForReq(f.reqId) === nextTier
  );
}

function groupByRule(findings) {
  const byRule = {};
  for (const f of findings) {
    const key = f.reqId ?? f.check;
    (byRule[key] ??= []).push(f);
  }
  return byRule;
}

const effSev = (f) => f.effectiveSeverity ?? f.severity; // resolved findings carry effectiveSeverity; unknown-scope findings fall back

// ADR 0063 sec 1: `advisoryLayer`/`advisoryFindings` default to "the layer did not run" (off/null)
// rather than "on/empty", because baseReport() is also used for the "unknown" scope (not a plugin or a
// skill), where there is no ctx to run a module against at all - "ran and found nothing" would be a
// claim this function never made true. evaluate() and evaluateComponent() below compute the REAL
// advisory result via computeAdvisoryLayer() and pass it in explicitly for plugin and component scope.
function baseReport(scope, target, findings, advisory = { advisoryLayer: "off", advisoryFindings: null, health: null }, meta = {}) {
  return {
    schemaVersion: 1,
    scope,
    target,
    findings,
    byRule: groupByRule(findings),
    summary: {
      errors: findings.filter((f) => effSev(f) === "error" && !f.suppressed).length,
      warns: findings.filter((f) => effSev(f) === "warn" && !f.suppressed).length,
    },
    // Namespaced and never merged into `findings`/`byRule` above - the identical partition runGate()
    // keeps in scripts/check.mjs, for the identical reason (ADR 0063 sec 1: `reqId: null` does not
    // protect a verdict path on its own; only the separate array does).
    advisoryLayer: advisory.advisoryLayer,
    advisoryFindings: advisory.advisoryFindings,
    // ADR 0063 sec 3: `null` exactly when advisoryLayer is "off" (computeHealth already returns null
    // in that case; `?? null` here only covers the "unknown" scope, which calls baseReport with no
    // advisory argument at all).
    health: advisory.health ?? null,
    // ADR 0063 sec 5. Absent fields default to empty rather than undefined, so a report built before
    // this change (a hand-built test fixture) still matches the schema's required shape.
    run: meta.run ?? null,
    checks: meta.checks ?? [],
    components: meta.components ?? [],
    blockedFindings: meta.blockedFindings ?? [],
  };
}

// F3: split the resolved findings into portable "real issues" (objective + vendor-cited errors that
// survive config) vs askit "profile conformance" (house errors + profile/override downgrades), plus the
// suppressed count and the published-verdict clamp count. A clamped finding (an objective/vendor check a
// subject tried to disable, surfaced at warn) is its OWN disposition, never folded into profile conformance.
export function dispositions(resolved) {
  // An ORDERED, EXHAUSTIVE partition with exact predicates: FIRST MATCH WINS, and the five buckets sum
  // to the finding count.
  //
  // They did not before. A live non-house error reduced by config was counted in BOTH realIssues and
  // profileConformance, and a warn reduced from error was in both warns and profileConformance - so
  // "the buckets sum" was never true of the old code either, which is what everyone assumed they could
  // do. Under first-match each finding lands in exactly one bucket, so profileConformance and warns both
  // SHRINK. That is the cost of a partition consumers can actually sum, and it is a public meaning
  // change recorded in ADR 0044 rather than slipped in.
  //
  // `warns` is the RESIDUAL rather than "every live warning", which is what makes the partition
  // satisfiable at all: a grader-profile-reduced U4 warn belongs to profileConformance and would
  // otherwise also be a live warning, making the two buckets provably non-exclusive.
  const counts = { realIssues: 0, profileConformance: 0, suppressed: 0, clamped: 0, warns: 0 };
  const byProvenance = {};
  // ORTHOGONAL to the partition and deliberately excluded from its sum: ONE finding can both have its
  // severity raised and its suppression cleared, so these cannot be buckets. They exist because
  // narrowing the clampNotice mirror costs an AGGREGATE signal - automation watching
  // `dispositions.clamped` to detect an ATTEMPTED disabling would now silently read zero, and a
  // per-finding trustNotice does not replace a counter.
  const trustActions = { raised: 0, suppressionsCleared: 0 };

  for (const f of resolved) {
    if (f.trust?.raised) trustActions.raised++;
    if (f.trust?.suppressionCleared) trustActions.suppressionsCleared++;

    if (f.suppressed) { counts.suppressed++; continue; }
    byProvenance[f.provenance] = (byProvenance[f.provenance] ?? 0) + 1;
    if (f.clampNotice != null) { counts.clamped++; continue; }
    if (f.effectiveSeverity === "error" && f.provenance !== "house") { counts.realIssues++; continue; }
    // An unreduced house error stays here, exactly as today. `configReduced` rather than
    // `downgradedFrom != null`: the latter also catches a ceiling-lowered finding, filing pin-driven
    // Standard debt under "profile conformance" - which it is not, and which standardDebtLine and the
    // `ceiling` field already report. It also catches a subject INCREASE, which is not conformance at all.
    if ((f.effectiveSeverity === "error" && f.provenance === "house") || f.configReduced) { counts.profileConformance++; continue; }
    counts.warns++;
  }
  return { ...counts, byProvenance, trustActions };
}

function evaluateComponent(target, opts = {}) {
  const startedAt = Date.now();
  const skill = loadSkill(target);
  // The skill directory is the one root for BOTH the finding paths and the config, mirroring plugin
  // scope (root = the thing you graded). Rooting findings at the parent while loading config from the
  // skill dir would break file-scoped suppressions: a "SKILL.md" glob can never match "<dir>/SKILL.md".
  const ctx = { root: target, skills: [skill] };
  // ADR 0034: component scope runs the same config resolution as plugin scope, so --profile / --mode
  // are honored instead of silently dropped (a third-party single skill graded under plain-plugin
  // must not be held to the house checks). Same precedence: file config, then CLI overrides.
  // A skill folder has no library.json, so it declares no tier and defaults to the core rules (ADR 0067).
  const { config: cfg, findings: configFindings } = resolveRunConfig(target, undefined, { mode: opts.mode, profile: opts.profile });
  // Component scope has no library.json and therefore no pin: `pinned` stays undefined, so every version
  // constraint is inert and a single skill grades at full strength, exactly as it does today.
  const resolved = resolveFindings([...configFindings, ...checkAgentskills(ctx)], cfg, provenanceByReq(), { sinceByReq: SINCE_BY_REQ });
  // ADR 0063: component scope runs the advisory layer too, honoring --no-advisory and the resolved
  // profile's off-set exactly as plugin scope does (computeAdvisoryLayer is the one shared
  // implementation - see its docblock in scripts/check.mjs).
  const advisory = computeAdvisoryLayer(ctx, { noAdvisory: opts.noAdvisory, profile: cfg.profile.value, advisoryModules: opts.advisoryModules });
  // ADR 0063 sec 3: component scope has no library.json and therefore no pin, so `pinned` is left
  // undefined - currencyCategory() reads that as the documented "unpinned" not-applicable case, the
  // same fail-closed reading evaluate()'s plugin branch gives a plugin with no `standard` field.
  const health = computeHealth(ctx, { advisoryLayer: advisory.advisoryLayer, profile: cfg.profile.value, pinned: undefined, shipped: shippedStandardEdition(), resolved, advisoryFindings: advisory.advisoryFindings, adv4Measurement: advisory.adv4Measurement });
  const conditional = buildConditional(target);
  const described = describeRules(cfg, [...COMPONENT_SCOPE_REQ_IDS]);
  const meta = {
    run: buildRunMeta(startedAt, target, { profile: cfg.profile.value, mode: cfg.mode.value, noAdvisory: opts.noAdvisory }),
    checks: buildChecksArray(resolved, conditional, COMPONENT_SCOPE_REQ_IDS, described.notRun),
    components: buildComponentsArray(ctx),
    blockedFindings: [], // component scope has no tier ladder, so there is no "next tier" burndown to carry
  };
  return {
    ...baseReport("component", target, resolved, { ...advisory, health }, meta),
    profile: cfg.profile.value, mode: cfg.mode.value,
    ...outcomeFields(resolved, { config: cfg, described, library: undefined, scope: "component" }),
  };
}

/**
 * The fields that state the result (ADR 0067). `result` is on every report. A target that declares no tier
 * also gets `verdict`, the sentence every human surface prints for it. A plugin that still declares one gets
 * the retirement notice, and nothing else about its report changes.
 *
 * Errors are counted under the declared-tier ceiling, exactly as the exit code is, so `result` and the exit
 * code cannot disagree about one report.
 */
function outcomeFields(resolved, { config, described, library, scope = "plugin" }) {
  const forGate = resolved.filter((f) => !isOperatorFinding(f) && !f.suppressed).map((f) => ({ ...f, severity: effSev(f) }));
  const { errorCount } = gateExitFromFindings(forGate, library?.data?.tier);
  const couldNotRun = resolved.some((f) => isOperatorFinding(f) && effSev(f) === "error" && !f.suppressed);
  const result = resultOf({ errors: errorCount, couldNotRun });
  if (!declaresNoTier(library)) return { result, tierRetirementNotice: tierRetirementNotice(errorsTheTierHoldsBack(resolved, config, library)) };
  const warns = forGate.filter((f) => f.severity === "warn").length;
  return { result, verdict: verdictLine({ result, warns, described, library, scope }) };
}

export function evaluate(target, opts = {}) {
  const hasLibrary = existsSync(path.join(target, "library.json"));
  const hasSkillMd = existsSync(path.join(target, "SKILL.md"));

  if (hasSkillMd && !hasLibrary) {
    return evaluateComponent(target, opts);
  }
  // ADR 0039: the third scope. Ordered BEFORE the plugin branch because a catalogue root can also
  // carry AGENTS.md or a skills/ directory of its own, which would otherwise make looksLikePlugin
  // claim it first. detectMarketplaceScope() declines anything U13 owns (the marketplace-of-skills
  // shape) and anything that is not a catalogue at all, so a plugin's scope never moves: the toolkit
  // and every fixture carry no marketplace.json, and a plugin that gains one keeps plugin scope
  // unless its entries catalogue other plugins.
  if (detectMarketplaceScope(target)) {
    return evaluateMarketplace(target, opts);
  }
  if (looksLikePlugin(target)) {
    const startedAt = Date.now();
    const ctx = loadPlugin(target);
    // F1 (ADR 0027), now ADR 0044: the pin is honoured by a ceiling applied last inside resolveFindings,
    // so a consumer's own `rules` override can no longer beat it (E26).
    const raw = runAllChecks(ctx);
    // F3: resolve config (profile + per-rule override + suppressions + published-verdict clamp), so the
    // report object, summary, dispositions split, and --json all reflect the consumer's grading config.
    // CLI --mode / --profile override the file (so a third-party plugin can be graded under a chosen
    // profile without writing askit.config.json into its tree); an explicit per-rule override still wins.
    const { config: cfg, findings: configFindings } = resolveRunConfig(target, ctx.library, { mode: opts.mode, profile: opts.profile });
    const nothing = nothingToCheckFinding(ctx);
    const described = describeRules(cfg);
    const resolved = resolveFindings([...configFindings, ...(nothing ? [nothing] : []), ...raw], cfg, provenanceByReq(), { pinned: ctx.library?.data?.standard, sinceByReq: SINCE_BY_REQ });
    const t = computeTierReport(target, ctx, resolved);
    // ADR 0063: the same shared advisory computation runGate() uses (scripts/check.mjs), so
    // --no-advisory and a profile's house-provenance off-set behave IDENTICALLY whether a plugin is
    // graded through check.mjs or through evaluate.mjs.
    const advisory = computeAdvisoryLayer(ctx, { noAdvisory: opts.noAdvisory, profile: cfg.profile.value, advisoryModules: opts.advisoryModules });
    // ADR 0063 sec 3: the health number, computed beside (never through) the advisory layer above. The
    // DECLARED pin (library.json's own standard field), not the ceiling-only `pinned` resolveFindings
    // was given - currencyCategory reads the declared value itself and classifies it (unpinned,
    // unparseable, baseline sentinel, ahead, or behind) exactly as ADR 0063 sec 3's table specifies.
    const health = computeHealth(ctx, { advisoryLayer: advisory.advisoryLayer, profile: cfg.profile.value, pinned: ctx.library?.data?.standard, shipped: shippedStandardEdition(), resolved, advisoryFindings: advisory.advisoryFindings, adv4Measurement: advisory.adv4Measurement });
    const conditional = buildConditional(target);
    const meta = {
      run: buildRunMeta(startedAt, target, { profile: cfg.profile.value, mode: cfg.mode.value, noAdvisory: opts.noAdvisory }),
      checks: buildChecksArray(resolved, conditional, PLUGIN_SCOPE_REQ_IDS, described.notRun),
      components: buildComponentsArray(ctx),
      blockedFindings: buildBlockedFindings(resolved, t.blocked),
    };
    return {
      ...baseReport("plugin", target, resolved, { ...advisory, health }, meta),
      tier: t.tier, satisfies: t.satisfies, blocked: t.blocked,
      profile: cfg.profile.value, mode: cfg.mode.value,
      dispositions: dispositions(resolved),
      // E77: the same presentation-only notice check.mjs's buildJsonReport carries, read directly from
      // the DECLARED pin (never the ceiling-only `pinned` resolveFindings used above) against this
      // toolkit's own shipped STANDARD.md edition. null when it does not apply - see newerStandardNotice.
      standardEditionNotice: newerStandardNotice(ctx.library?.data?.standard, shippedStandardEdition()) || null,
      ...outcomeFields(resolved, { config: cfg, described, library: ctx.library }),
    };
  }
  const f = finding("scope-detection", SEVERITY.ERROR, "not a plugin or skill: expected a library.json (plugin) or a SKILL.md (component) at " + target);
  // W6 finding 12: `health` stays null (this scope is never gradable, so there is nothing to
  // compute advisory findings or health FROM), but `run.invocation` is filled in anyway, because an
  // unknown-scope report with `run: null` gives a reader no way to tell "advisory off by request"
  // (--no-advisory) from "advisory off because the target could not be graded at all" - both read
  // as off either way (baseReport()'s own fail-closed default), but only one of them was CHOSEN.
  return {
    ...baseReport("unknown", target, [f], undefined, {
      run: { invocation: { target, profile: opts.profile ?? null, mode: opts.mode ?? null, noAdvisory: !!opts.noAdvisory } },
    }),
    // Nothing was checked, so this is not a failure of a plugin (ADR 0067 section 3).
    result: RESULT.COULD_NOT_RUN,
    verdict: verdictLine({ result: RESULT.COULD_NOT_RUN }),
  };
}

export function formatReport(r) {
  // A report with a `verdict` is about a target that declares no tier, and names none (ADR 0067).
  const noTier = r.verdict !== undefined;
  const lines = [];
  lines.push(`Evaluating (${r.scope}): ${r.target}`);
  for (const f of r.findings) {
    if (f.suppressed || effSev(f) === "off") continue; // disabled/waived findings are summarized in the split, not listed here
    // F-011: an operator finding is about askit.config.json, the grader's rubric file. It is labelled
    // here for the same reason check.mjs gives it its own block: printed as `[error] config: ...` in the
    // same stream as U1 and G4, it reads as a conformance defect of the plugin, which it is not.
    if (isOperatorFinding(f)) {
      const about = f.check === "target" ? "the command, not the plugin" : `your grader configuration, not the plugin${noTier ? "" : "; it does not affect the tier"}`;
      lines.push(`  [operator/${effSev(f)}] ${f.message} (${about})${f.file ? "  -> " + f.file : ""}`);
      continue;
    }
    lines.push(`  [${effSev(f)}] ${f.reqId ?? f.check}: ${f.message}${f.clampNotice && !f.trustNotice ? " [clamped to warn: published-verdict]" : ""}${f.trustNotice ? ` [${f.trustNotice}]` : ""}${f.migrationNotice ? ` [${f.migrationNotice}]` : ""}${f.file ? "  -> " + f.file : ""}`);
  }
  if (noTier) lines.push(r.verdict);
  else if (r.tier !== undefined) lines.push(`Tier: ${r.tier}`);
  lines.push(`${r.summary.errors} error(s), ${r.summary.warns} warning(s).`);
  if (r.tierRetirementNotice) lines.push(r.tierRetirementNotice);
  // ADR 0063 sec 1: the same "section of its own, after the conformance findings" check.mjs's text
  // output already gives the advisory layer (formatAdvisorySection, scripts/check.mjs) - reused here
  // rather than re-implemented, so the two CLIs render one advisory finding identically. "" (nothing
  // printed) when the layer is off (advisoryFindings null) or on with nothing found (empty array).
  const advisorySection = formatAdvisorySection(r.advisoryFindings, { noTier });
  if (advisorySection) lines.push(advisorySection);
  if (r.dispositions) {
    const d = r.dispositions;
    if (noTier) {
      // The two kinds of rule, counted from the rules that ran. The older line below folds the findings of
      // switched-off rules into "profile conformance", which here would report rules nobody asked for.
      const errorsOf = (house) => r.findings.filter((f) => !isOperatorFinding(f) && !f.suppressed && effSev(f) === "error" && (f.provenance === "house") === house).length;
      lines.push(`Errors from core rules: ${errorsOf(false)}. Errors from house rules: ${errorsOf(true)}. Waived findings: ${d.suppressed}.`);
    } else {
      lines.push(`Real issues (objective + vendor-cited errors): ${d.realIssues}`);
      lines.push(`Profile conformance (house conventions, profile downgrades): ${d.profileConformance}   suppressed: ${d.suppressed}`);
    }
    // Only the findings the DEPRECATED mechanism is the sole explanation for. A finding carrying both
    // clampNotice and trustNotice is ONE event, and printing "Clamped: 1" beside "Trust actions: 1
    // severity restored" describes it twice and makes the retired mechanism look current.
    // `dispositions.clamped` is unchanged in the machine data, where compatibility requires it.
    const clampedOnly = r.findings.filter((x) => x.clampNotice != null && !x.trustNotice && !x.suppressed).length;
    if (clampedOnly > 0) lines.push(`Clamped (objective/vendor checks this config tried to disable, surfaced at warn): ${clampedOnly}`);
    // The aggregate a per-finding notice cannot replace. Without it, a published verdict that failed
    // BECAUSE the subject's own configuration was overruled looks identical to one that failed on an
    // ordinary finding, and automation watching for an attempted disabling reads nothing at all.
    if (d.trustActions.raised > 0 || d.trustActions.suppressionsCleared > 0) {
      lines.push(
        `Trust actions (published-verdict: the subject's own settings overruled): ` +
        `${d.trustActions.raised} severity restored, ${d.trustActions.suppressionsCleared} suppression(s) cleared`
      );
    }
  }
  return lines.join("\n");
}

// Returns true when any .md/.mdx file under target (excluding SKIP_DIRS) contains a ```mermaid fence.
// Used by buildConditional to decide whether U12 should show N/A (no diagrams = check is vacuously
// not applicable) vs PASS/FAIL (diagrams exist, so the check ran).
function targetHasMermaidBlocks(target) {
  if (!existsSync(target) || !statSync(target).isDirectory()) return false;
  const MERMAID_FENCE = /```mermaid/;
  function scan(dir) {
    let entries;
    try { entries = readdirSync(dir); } catch { return false; }
    for (const name of entries) {
      if (SKIP_DIRS.has(name)) continue;
      const full = path.join(dir, name);
      let st;
      try { st = statSync(full); } catch { continue; }
      if (st.isDirectory()) {
        if (scan(full)) return true;
      } else if (/\.(md|mdx)$/.test(name)) {
        try {
          if (MERMAID_FENCE.test(readFileSync(full, "utf8"))) return true;
        } catch { /* unreadable file - skip */ }
      }
    }
    return false;
  }
  return scan(target);
}

// Returns true when the target has an enumerating manifest: either library.json carries
// components.skills as an array (rung 1), or .claude-plugin/marketplace.json has plugins[]
// with at least one source under skills/ (rung 2). Mirrors the resolveRegistrationSource
// logic in checks/skill-registration.mjs so the conditional flag stays in sync with the check.
function targetHasEnumeratingManifest(target) {
  const lib = readJsonSafe(path.join(target, "library.json")).data;
  if (Array.isArray(lib?.components?.skills)) return true;
  try {
    const mp = JSON.parse(readFileSync(path.join(target, ".claude-plugin", "marketplace.json"), "utf8"));
    if (Array.isArray(mp?.plugins)) {
      return mp.plugins.some((p) => {
        const s = p?.source;
        if (typeof s !== "string") return false;
        const parts = s.replace(/^\.\//, "").split(/[\\/]/);
        const i = parts.indexOf("skills");
        return i >= 0 && Boolean(parts[i + 1]);
      });
    }
  } catch { /* no marketplace.json or parse error */ }
  return false;
}

// Returns true when library.json declares at least one component entry in any of its component lists.
// That is STRICTER than G6's own early return, which is `if (!lib || typeof lib.components !== "object"
// || lib.components === null) return []` (checks/deprecation.mjs:21) - object-ness, never entry count.
// Measured 2026-09-18: a library.json carrying `"components": {}` makes this return false, so the report
// says N/A, while deprecation.mjs does NOT early-return - it iterates an empty map and returns [].
// Deliberately NOT "a deprecated entry exists": G6 validates the `status` of EVERY entry, so an
// all-active plugin has had its statuses read and passed.
function targetHasComponentEntries(target) {
  const components = readJsonSafe(path.join(target, "library.json")).data?.components;
  if (!components || typeof components !== "object" || Array.isArray(components)) return false;
  return Object.values(components).some((list) => Array.isArray(list) && list.length > 0);
}

// Builds the set of reqIds that render N/A (not PASS) when no findings are present.
//
// N/A means the check had nothing of its own to examine. Every entry is derived from the subject on
// disk and APPROXIMATES the check's not-applicable case; it is NOT the module's early-return expression,
// and the two can diverge. Measured 2026-09-18: `"components": {}` puts G6 in this set while
// deprecation.mjs does not early-return, and a `.mcp.json` holding `{"mcpServers": {}}` keeps U11 OUT of
// it while mcp-valid.mjs returns early on `servers.length === 0`. Each line below says what is tested
// here, which is the only thing the report can claim.
//
// This replaces a FIXED base set of G1, G6 and U11 "whose artifacts are always optional", which was
// F-007 of the 2026-09-04 audit: those three were N/A on every subject, including one that has the
// artifact. This repository ships hooks/hooks.json and declares 35 components, and its own report
// read `G1 hook-documentation | N/A | Nothing to validate for this subject (vacuous pass).` for a
// hook G1 had examined and passed - while docs/explanation/validation-and-improvement.md said the
// Gold checks "grade real artifacts (a real hook, ...), not empty placeholders". Both could not be
// true. Reproduced and guarded in tests/unit/evaluate-conditional.test.mjs.
export function buildConditional(target) {
  // No subject: no precondition can be evaluated, so nothing may be reported as examined.
  if (!target) return new Set(["U11", "U12", "U13", "G1", "G6"]);
  const conditional = new Set();
  // U11 (mcp-valid): no .mcp.json on disk - the module's own docblock says "Conditional: no .mcp.json
  // => not applicable". A PRESENT .mcp.json declaring no servers stays out of this set even though
  // mcp-valid.mjs returns early on it; see the divergence noted above.
  if (!existsSync(path.join(target, ".mcp.json"))) conditional.add("U11");
  // U12 (mermaid-valid): no fenced mermaid block anywhere, so there is no diagram to parse.
  if (!targetHasMermaidBlocks(target)) conditional.add("U12");
  // U13 (skill-registration): no enumerating manifest, so there is nothing to reconcile against disk.
  if (!targetHasEnumeratingManifest(target)) conditional.add("U13");
  // U18 (command-size-cap): it measures a Codex limit, and it returns early unless library.json names codex in
  // agent-targets. Only for a target without a tier, whose report is new in ADR 0067: without this, a plugin
  // that has no library.json would read "PASS" for a limit nobody measured. Release B drops the condition.
  const library = readJsonSafe(path.join(target, "library.json"));
  const targets = library.data?.["agent-targets"];
  if (declaresNoTier(library) && !(Array.isArray(targets) && targets.includes("codex"))) conditional.add("U18");
  // G1 (hook-documentation): `if (!isFile(hooksPath)) return []` - checks/hook-documentation.mjs.
  if (!existsSync(path.join(target, "hooks", "hooks.json"))) conditional.add("G1");
  // G6 (deprecation): library.json declares no component entry, so there is no entry to read a `status` from.
  if (!targetHasComponentEntries(target)) conditional.add("G6");
  return conditional;
}

// The options bag the pure renderer needs that is not on the bare report object: the subject identity,
// the live spine (so the ledger lists every requirement and the count is never hard-coded), the
// vacuous-pass set, the injected date, and the gate exit code. Built by the CLI so the renderer stays pure.
function optsFromTarget(target, exitCode, reportType = "conformance") {
  return {
    library: readJsonSafe(path.join(target, "library.json")).data ?? null,
    spine: CHECKS.map((m) => ({ reqId: m.meta.reqId, id: m.meta.id, tier: m.meta.tier })),
    conditional: buildConditional(target),
    date: new Date().toISOString().slice(0, 10),
    exitCode,
    reportType,
  };
}

// Merge an advisory block (review / behavioral) onto the deterministic conformance object, allowlisting ONLY
// the advisory's own namespaced keys. The advisory comes from a non-deterministic LLM layer and is untrusted:
// spreading the whole object would let a stray top-level tier/findings/byRule key overwrite the gate verdict.
// This mirrors the migrate/release decorators (base first, then one namespaced key) so the advisory can never
// move the deterministic grade, the ledger, or the gate exit code.
export function applyAdvisory(base, report, adv = {}) {
  if (report === "review") return { ...base, reportType: "review", review: adv.review, insights: adv.insights };
  if (report === "behavioral") return { ...base, reportType: "behavioral", behavioral: adv.behavioral };
  return base;
}

// Run the CLI as an async function (not a top-level await), so evaluate.mjs finishes evaluating before the
// lazily-imported migrate-report / release-report modules import it back (avoids a cyclic top-level-await deadlock).
// ADR 0063 sec 1 / sec 6: evaluate.mjs had no --help at all before this, so `agent-skills-toolkit
// evaluate --help` (the bin dispatches "evaluate"'s own flags straight through, bin/agent-skills-
// toolkit.mjs) silently fell through runCli()'s own argv parsing: "--help" matches no known flag, so
// `rawTarget` stayed undefined and the CLI graded `process.cwd()` instead of printing anything - the
// gap this text exists to close. The sentence distinguishing --no-advisory from --advisory <file.json>
// is required by ADR 0063's Implementation sites ("the CLI... help says that --no-advisory and
// --advisory <file.json> are unrelated"): the two flags share a word and nothing else - one is this
// file's OWN switch for the deterministic ADV1-ADV4 layer, the other supplies an LLM's review/behavioral
// block, and both can appear on one command line.
function helpText() {
  return `scripts/evaluate.mjs - the structured evaluator behind askit-evaluate

Usage:
  node scripts/evaluate.mjs [path] [flags]

[path] defaults to the current directory.

Flags:
  --mode <local|published-verdict>   verdict mode (ADR 0044); default local
  --profile <name>                   which rules run: core (13 rules) or house (all 35); also askit-library, plain-plugin, house-style
  --report <conformance|migration|release|review|behavioral>   which report object to build; default conformance
  --target-tier <universal|convergent|advanced>   for --report=migration; default advanced
  --format <text|json|md|html>       output format (--json is an alias for --format=json); default text
  --out <file>                       write the rendered output to a file instead of stdout
  --members <dir>                    (repeatable) a local checkout root to search for marketplace members
  --no-advisory                      turn off the ADR 0063 deterministic ADV1-ADV4 advisory layer
  --advisory <file.json>             supply the LLM-produced review/behavioral block for --report=review|behavioral
  --help, -h                         show this help

--no-advisory and --advisory <file.json> are UNRELATED flags that happen to share a word. --no-advisory
turns off this file's own deterministic advisory layer (ADV1-ADV4, computed by this process, never a
model); --advisory <file.json> supplies a SEPARATE, model-produced review or behavioral block for
--report=review or --report=behavioral. Both may appear on the same command line at once.`;
}

// Run the CLI as an async function (not a top-level await), so evaluate.mjs finishes evaluating before the
// lazily-imported migrate-report / release-report modules import it back (avoids a cyclic top-level-await deadlock).
async function runCli() {
  const argv = process.argv.slice(2);
  if (argv.includes("--help") || argv.includes("-h")) {
    console.log(helpText());
    return;
  }
  const valueFlags = new Set(["--mode", "--out", "--format", "--report", "--target-tier", "--advisory", "--profile", "--members"]); // flags that consume the following arg
  // An ignored flag could have been the one that chooses the rules, so an unknown one is refused, as in check.mjs.
  const unknown = argv.filter((a) => a.startsWith("--") && a !== "--json" && a !== "--no-advisory" && !valueFlags.has(a.split("=")[0]));
  if (unknown.length) {
    for (const a of unknown) console.error(`unknown flag '${a}'`);
    process.exit(2);
  }
  const getFlag = (name) => {
    const eq = argv.find((a) => a.startsWith(name + "="));
    if (eq) return eq.slice(name.length + 1);
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  // Path-valued argv sites (positional target, --out, --advisory) are normalized through normalizeArgPath
  // so a Windows backslash path is not silently misread (the historical defect: docs/how-to/troubleshoot-the-gate.md).
  // Only the argv-sourced value is normalized; the process.cwd() default is left as the OS gave it.
  const normArg = (v) => (v === undefined ? v : normalizeArgPath(v));
  const rawTarget = argv.find((a, i) => !a.startsWith("--") && !(i > 0 && valueFlags.has(argv[i - 1])));
  const target = normArg(rawTarget) ?? process.cwd();
  // These two choose the rules, so one at the end of the command, without a value, is refused and not ignored.
  const chosen = (name) => (argv.at(-1) === name ? "" : getFlag(name));
  const mode = chosen("--mode");
  const out = normArg(getFlag("--out"));
  const report = getFlag("--report") ?? "conformance";
  const targetTier = getFlag("--target-tier");
  const advisory = normArg(getFlag("--advisory"));
  const profile = chosen("--profile");
  // ADR 0063 sec 1: this file's OWN flag for the deterministic ADV1-ADV4 layer - see helpText() above
  // for why it is unrelated to --advisory <file.json>.
  const noAdvisory = argv.includes("--no-advisory");
  // --members: where to look for the local checkouts of a marketplace's members. Repeatable, and
  // normalized like every other path-valued argv site. Ignored outside marketplace scope, deliberately
  // rather than rejected: a wrapper script that always passes it should not fail on a plugin target.
  const memberRootArgs = argv.flatMap((a, i) => (a === "--members" && argv[i + 1] ? [argv[i + 1]] : a.startsWith("--members=") ? [a.slice("--members=".length)] : []));
  const searchRoots = memberRootArgs.map((v) => normalizeArgPath(v));
  const format = getFlag("--format") ?? (argv.includes("--json") ? "json" : "text"); // --json stays an alias
  if (mode !== undefined && mode !== "local" && mode !== "published-verdict") {
    console.error(`invalid --mode '${mode}'; expected 'local' or 'published-verdict'`);
    process.exit(2);
  }
  if (!["text", "json", "md", "html"].includes(format)) {
    console.error(`invalid --format '${format}'; expected 'text', 'json', 'md', or 'html'`);
    process.exit(2);
  }
  if (!["conformance", "migration", "release", "review", "behavioral"].includes(report)) {
    console.error(`invalid --report '${report}'; expected 'conformance', 'migration', 'release', 'review', or 'behavioral'`);
    process.exit(2);
  }
  if (targetTier !== undefined && !["universal", "convergent", "advanced"].includes(targetTier)) {
    console.error(`invalid --target-tier '${targetTier}'; expected 'universal', 'convergent', or 'advanced'`);
    process.exit(2);
  }
  if (profile !== undefined && !isProfileName(profile)) {
    console.error(`invalid --profile '${profile}'; expected one of ${profileNames().join(", ")}`);
    process.exit(2);
  }
  // Build the chosen report object. migration/release decorate the conformance object deterministically; load
  // them lazily. review/behavioral merge an advisory block produced by an LLM layer (askit-reviewer /
  // askit-quality-grader) supplied via --advisory <file.json>; the renderer projects whatever it is given and
  // never lets the advisory move the gate verdict.
  // A marketplace target only has a conformance (collection) report. The migration and release reports
  // decorate a PLUGIN's conformance object with a plugin's own tier ladder and release-readiness state,
  // and the advisory reports project an LLM block onto one plugin; none of those have a defined meaning
  // over a catalogue. Refusing here with a clear message beats letting migrateReport() grade the
  // catalogue root as an empty plugin and print a confident, meaningless answer.
  if (report !== "conformance" && detectMarketplaceScope(target)) {
    console.error(`--report=${report} is not defined for a marketplace target; a catalogue has only the collection (conformance) report. Point --report=${report} at a member plugin instead.`);
    process.exit(2);
  }
  if (report === "migration" && targetTier === undefined && declaresNoTier(readJsonSafe(path.join(target, "library.json")))) {
    console.error("--report=migration plans the climb between tiers, and this target declares none. To see which house rules it would have to fix, run the check with --profile house. To plan for one of the old levels anyway, pass --target-tier.");
    process.exit(2);
  }
  let r;
  if (report === "migration") r = (await import("./lib/migrate-report.mjs")).migrateReport(target, { mode, targetTier, profile, noAdvisory });
  else if (report === "release") r = (await import("./lib/release-report.mjs")).releaseReport(target, { mode, profile, noAdvisory });
  else if (report === "review" || report === "behavioral") {
    if (!advisory) {
      console.error(`--report=${report} requires --advisory <file.json> carrying the advisory ${report} block (it comes from an LLM layer, not the deterministic gate)`);
      process.exit(2);
    }
    r = applyAdvisory(evaluate(target, { mode, profile, searchRoots, noAdvisory }), report, JSON.parse(readFileSync(advisory, "utf8")));
  } else r = evaluate(target, { mode, profile, searchRoots, noAdvisory });
  // Honor the same declared-tier ceiling as check.mjs, gating on the RESOLVED effective severity so the
  // two CLIs agree on pass/fail. Plugin scope reads the declared tier; component/unknown have no ceiling.
  // Computed before rendering so a designed report carries the same exit code the process returns.
  //
  // Marketplace scope is the one exception, and it is not a special case bolted on: a collection has no
  // declared tier of its own to be a ceiling, and its verdict is defined by ADR 0039 as
  // self-consistency worst-member over member verdicts the gate already computed. Running the
  // tier-ceiling filter over collection findings would ask "what tier is a catalogue", a question the
  // Standard deliberately does not answer.
  const declared = r.scope === "plugin" ? readJsonSafe(path.join(target, "library.json")).data?.tier : undefined;
  let exitCode;
  if (r.scope === "marketplace") {
    exitCode = marketplaceExitCode(r);
  } else {
    const forGate = r.findings.filter((f) => !f.suppressed).map((f) => ({ ...f, severity: effSev(f) }));
    ({ exitCode } = gateExitFromFindings(forGate, declared));
    // F-011, and the SAME rule check.mjs applies, because two CLIs disagreeing about one directory is
    // the defect. An operator finding carries a null reqId, which tierForReq buckets as `universal`, so
    // a trailing comma in askit.config.json gated above as though it were a Universal conformance
    // failure. Once computeTierReport stopped counting it toward the tier, that produced the
    // contradiction outright: `Tier: universal` printed beside exit 1, with no universal conformance
    // error in the list to justify it (measured on a clone of golden/minimal-skill).
    //
    // The correction is this ONE line and deliberately not also a filter on `forGate` above. A filter
    // there would be unreachable: it can only ever remove an error-severity operator finding, and
    // whenever one of those exists this line overrides the result anyway, so no input reaches the gate
    // differently because of it. An unreachable guard is a false claim about what is protecting you -
    // it cannot be shown failing, so it is not written.
    //
    // Exit 2, not 0: excluding the finding from the GRADE must not make a broken rubric read green,
    // which would be a clean verdict computed against a rubric nobody selected.
    if (r.findings.some((f) => isOperatorFinding(f) && effSev(f) === "error" && !f.suppressed)) exitCode = 2;
    // A target that is neither a plugin nor a skill was never checked, so it is a wrong command and not a
    // failing plugin (ADR 0067 section 3). It exited 1 before.
    if (r.result === RESULT.COULD_NOT_RUN) exitCode = 2;
  }

  let output;
  if (format === "json") {
    output = JSON.stringify(r, null, 2);
  } else if (format === "md" || format === "html") {
    // Load the renderer only when a designed format is requested, keeping the hot json/terminal path light.
    const { renderMarkdown, renderHtml } = await import("./lib/report-render.mjs");
    const opts = optsFromTarget(target, exitCode, r.scope === "marketplace" ? "marketplace" : report);
    output = format === "md" ? renderMarkdown(r, opts) : renderHtml(r, opts);
  } else {
    output = r.scope === "marketplace" ? formatMarketplaceReport(r) : formatReport(r);
  }

  if (out) {
    writeFileSync(out, output);
    console.error(`Wrote ${out}`); // confirmation to stderr so --out plus stdout redirection stays clean
  } else {
    console.log(output);
  }
  // Rendering a report is orthogonal to the gate verdict: the exit code always reflects the gate, never the format.
  // Set as process.exitCode rather than process.exit(): a pipe is written asynchronously on POSIX, and exiting
  // right after console.log(output) cut a large report at one pipe buffer (65536 bytes) whenever stdout was
  // piped. runCli() is the last thing this module does, so the process ends on its own once stdout has
  // drained (tests/unit/cli-stdout-drain.test.mjs covers the same defect for both CLIs).
  process.exitCode = exitCode;
}

if (process.argv[1]?.endsWith("evaluate.mjs")) runCli();
