// what-it-is:   the marketplace scope orchestrator (ADR 0039), the third branch of evaluate()
// what-it-does: checks every locally-resolvable member of a .claude-plugin/marketplace.json catalogue with
//               the core rules and the house rules IT CHOSE, at ITS OWN Standard pin, runs the cross-member analyses, and
//               aggregates the result as self-consistency worst-member into one collection report object
// why:          a catalogue is graded by hand today, one member at a time, so a collection can read
//               healthy while it is undeliverable. The verdict here is a pure function of per-member
//               verdicts the gate already computes plus deterministic comparisons over data the resolve
//               step already loaded - no new per-member semantics, no model, no network
// used-by:      scripts/evaluate.mjs (the marketplace branch); scripts/lib/report-render.mjs renders it
import path from "node:path";
import { existsSync, statSync } from "node:fs";
import { loadPlugin } from "../load-plugin.mjs";
import { listCommandFiles } from "../fs-utils.mjs";
import { runGate, formatAdvisorySection } from "../../check.mjs";
// W6 finding 5 (pre-merge adversarial review): ADR 0063 sec 1 says each catalogue member's
// "advisory findings and health sit in that member's entry" - gradeMember() carried advisoryFindings
// already but never health. Reuses the SAME computeHealth() every other scope calls, fed from this
// member's own runGate() result (gate.advisoryFindings / gate.adv4Measurement), never recomputed.
import { computeHealth } from "../health-score.mjs";
import { catalogueText, collectionResultOf, exitCodeOf, noKnownResult, repeatCommand, REPORT_SCHEMA_VERSION, RESULT, resultWord, rulesSentence, stoppedMembersNote } from "../run-result.mjs";
import { shippedStandardEdition } from "../shipped-standard.mjs";
import { finding, isOperatorFinding, SEVERITY } from "../findings.mjs";
import { readMarketplaceManifest, looksLikeMarketplaceOfSkills, MANIFEST_REL } from "./manifest.mjs";
import { resolveMembers, loadMemberMap, MEMBER_MAP_FILENAME } from "./resolve.mjs";
import {
  MARKETPLACE_CHECKS,
  duplicateCatalogueNames,
  renameCollisions,
  versionAgreement,
  skillCollisions,
  commandCollisions,
  agentRestrictedFields,
  triggerSurfaceOverlap,
  commandSkillDivergence,
  contentLineage,
} from "./analyze.mjs";

const isDir = (p) => existsSync(p) && statSync(p).isDirectory();

/**
 * Every surface that makes a directory a PLUGIN rather than a catalogue: the askit manifest, either
 * native plugin manifest, or any component directory a plugin can ship. Round 2 of the adversarial
 * review found the first version of this list far too short - it checked only `library.json`, `skills/`,
 * `agents/` and `commands/`, so a plugin carrying `AGENTS.md`, a native `plugin.json` and only hook or
 * MCP components would still have been re-scoped to a catalogue and skipped its own plugin checks.
 *
 * `AGENTS.md` is deliberately NOT on this list, and it is the one judgement call here. A catalogue
 * legitimately carries agent guidance for the people maintaining it, and the family marketplace this
 * scope was built for carries `AGENTS.md` and a `marketplace.json` and **nothing else** (verified on
 * disk). Including it would make the scope undetectable on its own motivating case. The residual, stated
 * plainly: a directory whose only plugin marker is `AGENTS.md`, with a marketplace-of-plugins manifest
 * and no manifest and no components of any kind, is read as a catalogue. That shape is a catalogue by
 * any reading of Standard sec 12.
 */
// Exported so the test IMPORTS it rather than keeping its own copy. It kept a copy, the copy said
// "workflows" where the Standard says `_workflows/`, and both were wrong in the same way - so the
// test could not catch the routing bypass it was written to catch. A list written down twice is a
// list that will disagree with itself, which this repository already learned about check messages
// and number parsing.
export const PLUGIN_SURFACES = Object.freeze({
  files: ["library.json", ".claude-plugin/plugin.json", ".codex-plugin/plugin.json", ".mcp.json"],
  dirs: ["skills", "agents", "commands", "hooks", "_workflows", "output-styles", "themes", "monitors"],
});

function shipsOwnComponents(target) {
  return (
    PLUGIN_SURFACES.files.some((f) => existsSync(path.join(target, ...f.split("/")))) ||
    PLUGIN_SURFACES.dirs.some((d) => isDir(path.join(target, d)))
  );
}

/**
 * True iff `target` is the marketplace-OF-PLUGINS shape this scope grades. Three conditions, and the
 * third exists because a real family member broke the first two.
 *
 * 1. It carries a parseable catalogue with a `plugins` array.
 * 2. NO entry's source resolves under `skills/`. This is what keeps this scope and `U13` disjoint:
 *    `resolveRegistrationSource` claims a marketplace.json exactly when at least one source resolves
 *    under `skills/`, and this declines in exactly that case. One rule, expressed once (see
 *    looksLikeMarketplaceOfSkills), so the two can never both claim one manifest.
 * 3. **The target does not ship components of its own.** Standard sec 12 states the separation rule -
 *    a marketplace catalogues plugins and is not itself a plugin - and names the embedded marketplace
 *    as an anti-pattern. `pm-skills` is a live instance: it ships `skills/`, `agents/` and `commands/`
 *    AND carries a `.claude-plugin/marketplace.json` whose single entry is a url pointing back at
 *    itself. Without this condition, `evaluate()` would route that plugin to marketplace scope and
 *    grade it as a one-member catalogue of itself, silently MOVING an existing plugin's verdict - the
 *    one thing this release's governing invariant forbids. A plugin committing the anti-pattern keeps
 *    plugin scope, which is correct: the plugin gate is what should tell it so.
 *
 * A malformed or absent manifest is not this scope's target either - a directory with unreadable JSON
 * is graded as whatever it otherwise is.
 *
 * "AND THE JSON PROBLEM SURFACES THERE" WAS NOT TRUE WHEN IT WAS WRITTEN, and this comment closed with
 * exactly that claim. `U13` swallows a parse error by design too (R-REG-5), so a present-but-unparseable
 * manifest produced a finding from NOBODY. `U17` (catalogue-manifest-shape) is what finally makes the
 * sentence true. Note also the MIXED case: `looksLikeMarketplaceOfSkills` returns true if ANY entry
 * resolves under `skills/`, so a manifest mixing kinds routes here as false and is claimed entirely by
 * `U13` - its plugin entries are never collection-graded. Also `U17`'s finding. Neither this function nor
 * `resolveRegistrationSource` changes: the disjointness rule is correct, and `U17` reports the cases the
 * partition does not cover rather than extending it to cover them (ADR 0052).
 */
export function detectMarketplaceScope(target) {
  const m = readMarketplaceManifest(target);
  if (!m.present || m.data == null) return false;
  if (!Array.isArray(m.data.plugins)) return false;
  if (looksLikeMarketplaceOfSkills(m.data)) return false;
  return !shipsOwnComponents(target);
}

/** The default place to look for member checkouts: the directory the catalogue itself sits in. */
export function defaultSearchRoots(root) {
  return [path.dirname(path.resolve(root))];
}

const mkFinding = (check, severity, message, file) => finding(check, severity, message, { file: file ?? null, reqId: null });

/**
 * Grade one resolved member exactly as it would be graded alone: `runGate` reads that member's own
 * `library.json` `standard` pin, and `loadConfig` runs rooted at that member's own directory,
 * which is ADR 0034's invariant ("a flag that is validated must be honored in every scope") extended to
 * a third scope. Nothing here re-decides anything the gate already decided.
 *
 * A member whose grading THROWS is reported as a member-level error rather than taking the whole run
 * down: one unreadable member must not cost the operator the other five verdicts.
 */
function gradeMember(resolution, opts) {
  try {
    const ctx = loadPlugin(resolution.dir);
    // ADR 0063 sec 1 ("Marketplace scope"): each member is graded through the SAME runGate() every
    // other scope uses, so --no-advisory and advisoryModules (the partition test's injection seam)
    // reach a member's grade exactly as they reach a plugin graded alone - no second implementation.
    const gate = runGate(resolution.dir, ctx, { mode: opts.mode, profile: opts.profile, noAdvisory: opts.noAdvisory, advisoryModules: opts.advisoryModules });
    const live = gate.findings.filter((f) => !f.suppressed);
    // They quote the member's file: keep each on one line.
    const operatorMessages = (severity) => live.filter((f) => isOperatorFinding(f) && f.effectiveSeverity === severity).map((f) => f.message.replace(/[\s\p{Cc}]+/gu, " "));
    // W6 finding 5: the DECLARED pin (library.json's own standard field), exactly as evaluate.mjs's
    // plugin branch reads it for the same category - never the ceiling-only `pinned` resolveFindings
    // was given, which currencyCategory() does not take as an input at all.
    const health = computeHealth(ctx, {
      // The profile this member was graded under, never the caller's raw option: the default is the core rules,
      // and health has to know that the house signals were off (ADR 0067).
      advisoryLayer: gate.advisoryLayer, profile: gate.config.profile, pinned: ctx.library?.data?.standard,
      shipped: shippedStandardEdition(), resolved: gate.findings,
      advisoryFindings: gate.advisoryFindings, adv4Measurement: gate.adv4Measurement,
    });
    return {
      library: ctx.library?.data ?? null,
      // ADR 0063 sec 1: "each member's advisory findings [and health]... sit in that member's entry
      // in the collection report's members[]". Namespaced exactly as every other scope's report
      // carries them - never merged into `errors`/`warns`/`failsOwnClaim` above, which all read
      // gate.findings only.
      advisoryLayer: gate.advisoryLayer,
      advisoryFindings: gate.advisoryFindings,
      health,
      ...(gate.tierRetirementNotice ? { tierRetirementNotice: gate.tierRetirementNotice } : {}),
      result: gate.result,
      rules: rulesSentence(gate.described),
      // Without the reason, a reader of the collection report learns that a member stopped and not what to correct.
      ...(gate.result === RESULT.COULD_NOT_RUN
        ? { couldNotRunBecause: operatorMessages("error").join("; ") }
        : {}),
      // A setting that was ignored leaves the result as it is, so nothing else in this report would name it.
      ...(operatorMessages("warn").length > 0 ? { settingWarnings: operatorMessages("warn") } : {}),
      standardPin: ctx.library?.data?.standard ?? null,
      errors: gate.errorCount,
      warns: gate.warnCount,
      // Standard debt: findings held below their resolved severity by this member's pin - an introduction
      // (the check postdates the pin) or a tightening that has not reached it yet, which are one ceiling
      // since Standard 0.13 and so are counted together. ADR 0039
      // requires it per member, because it is what makes a pass that rests on an old pin visible rather than
      // flattering - the collection-level analogue of the trust calibration ADR 0036 shipped.
      standardDebt: live.filter((f) => f.ceiling != null).length,
      exitCode: gate.exitCode,
      // A member FAILS ITS OWN CLAIM iff its own gate would fail. That is the whole of question 2's
      // aggregation rule: no collection-level tier expectation is invented for anyone (which is the
      // uniform-worst-member option ADR 0038 forbids), and nothing is thresholded.
      failsOwnClaim: gate.exitCode !== 0,
      skills: ctx.skills,
      // BOTH agent lists, named for what they are, mirroring the loader's own vocabulary.
      // `subagents` is what the member REGISTERS; `agentDocs` is what a runtime LOADS, which
      // additionally includes README.md and underscore-prefixed files.
      //
      // This member carried only `subagents`, and that single word is why ADR 0045's guarantee -
      // "a plugin's verdict must not depend on whether it was graded on its own or as a catalogue
      // member" - was false as shipped in v1.13.0. That ADR shared the vendor FIELD LIST between the
      // two scopes; it did not share the AGENT LIST. When `U14` moved to `ctx.agentDocs` the member
      // build stayed on `ctx.subagents`, so the same bytes got two different answers. Any analysis
      // asking what a member SHIPS TO A RUNTIME must read `agentDocs`.
      subagents: ctx.subagents,
      agentDocs: ctx.agentDocs,
      skillNames: ctx.skills.map((s) => path.basename(s.dir)),
      commandNames: listCommandFiles(resolution.dir).map((f) => path.basename(f, ".md")),
      gradingError: null,
    };
  } catch (e) {
    return {
      // No result at all, and not "could not run": that one is the member's own fault, with a reason to correct.
      library: null, result: null, standardPin: null,
      errors: 0, warns: 0, standardDebt: 0, exitCode: 0, failsOwnClaim: false,
      skills: [], subagents: [], agentDocs: [], skillNames: [], commandNames: [],
      gradingError: e?.message ?? String(e),
      // Nothing graded here, so nothing ran: null/null/null matches the "member never resolved"
      // shape below, never "on" with an empty array (which would read as "ran and found nothing").
      advisoryLayer: null, advisoryFindings: null, health: null,
    };
  }
}

/**
 * Evaluate a marketplace catalogue. Synchronous and pure of network, matching the gate's standing
 * contract; the only I/O is reading files that are already on this disk.
 *
 * @param {string} target the catalogue root (the directory holding .claude-plugin/marketplace.json)
 * @param {{mode?: string, profile?: string, searchRoots?: string[]}} opts
 * @returns {object} the collection report object
 */
export function evaluateMarketplace(target, opts = {}) {
  const root = path.resolve(target);
  const manifest = readMarketplaceManifest(root);
  const { map, problems: mapProblems } = loadMemberMap(root);
  const searchRoots = opts.searchRoots?.length ? opts.searchRoots.map((d) => path.resolve(d)) : defaultSearchRoots(root);

  const findings = [];
  for (const p of [...manifest.problems, ...mapProblems]) {
    findings.push(mkFinding(MARKETPLACE_CHECKS.MANIFEST, p.severity === "error" ? SEVERITY.ERROR : SEVERITY.WARN, p.message, MANIFEST_REL));
  }

  const resolutions = resolveMembers(manifest.entries, { root, searchRoots, map });
  const members = resolutions.map((r) => {
    const base = {
      name: r.entry.name,
      index: r.entry.index,
      status: r.status,
      dir: r.dir,
      relDir: r.dir ? path.relative(root, r.dir).split(path.sep).join("/") : null,
      reason: r.reason,
      sourceKind: r.entry.source.kind,
      // The pin columns are UNCONDITIONAL, present even when they agree. A report that shows them only
      // on disagreement teaches a reader to assume agreement from silence, which is the failure ADR 0038
      // corrected at plugin scale (ADR 0039, question 1).
      pinSha: r.entry.pinSha,
      entryVersion: r.entry.declaredVersion,
      gradedSha: r.gradedSha,
      renames: r.entry.renames,
      // true = the checkout's git remote matches the source this entry declares; false = matched by
      // directory name only, identity unverifiable; null = an explicit path or mapping, where the
      // operator asserted identity and this code does not second-guess it.
      identityConfirmed: r.identityConfirmed ?? null,
      entry: r.entry,
    };
    if (r.status !== "resolved") {
      // W6 finding 5: health follows advisoryLayer/advisoryFindings here too - nothing graded, so
      // nothing to compute health FROM, same as gradeMember()'s own catch branch below.
      return { ...base, library: null, result: null, standardPin: null, errors: 0, warns: 0, standardDebt: 0, exitCode: 0, failsOwnClaim: false, skills: [], subagents: [], agentDocs: [], skillNames: [], commandNames: [], gradingError: null, diverged: false, advisoryLayer: null, advisoryFindings: null, health: null };
    }
    const graded = { ...base, ...gradeMember(r, opts) };
    return { ...graded, diverged: Boolean(graded.pinSha && graded.gradedSha && graded.pinSha !== graded.gradedSha) };
  });

  for (const m of members) {
    if (m.status === "unresolvable") {
      // Question 2, ratified: an entry the run cannot resolve is UNDELIVERABLE, and warning would let a
      // catalogue with a dead entry exit zero while every member that did resolve passes.
      findings.push(mkFinding(
        MARKETPLACE_CHECKS.RESOLVABILITY, SEVERITY.ERROR,
        `catalogue entry ${m.name ? `"${m.name}"` : `plugins[${m.index}]`} does not resolve to a member: ${m.reason}`,
        MANIFEST_REL,
      ));
    }
    if (m.gradingError) {
      findings.push(mkFinding(
        MARKETPLACE_CHECKS.RESOLVABILITY, SEVERITY.ERROR,
        `member "${m.name}" resolved to ${m.relDir} but could not be graded: ${m.gradingError}`,
        MANIFEST_REL,
      ));
    }
    // A member found by NAME whose identity could not be checked against its declared source is graded,
    // but never silently: a pass resting on "we assume this directory is the right one" is the
    // false pass the identity check exists to prevent, and a warning is how it stays visible without
    // refusing to grade legitimate non-git checkouts (a vendored copy, an extracted tarball).
    if (m.status === "resolved" && m.identityConfirmed === false) {
      findings.push(mkFinding(
        MARKETPLACE_CHECKS.RESOLVABILITY, SEVERITY.WARN,
        `member "${m.name}" was matched by directory name at ${m.relDir}, but its identity could not be confirmed against the source this entry declares (no readable git remote at or above it). It is graded, and the grade is only as trustworthy as that assumption - map it explicitly in ${MEMBER_MAP_FILENAME} to remove the doubt.`,
        MANIFEST_REL,
      ));
    }
  }

  findings.push(
    ...duplicateCatalogueNames(manifest.entries),
    ...renameCollisions(manifest.entries),
    ...versionAgreement(members),
    ...skillCollisions(members),
    ...commandCollisions(members),
    ...agentRestrictedFields(members),
  );

  const graded = members.filter((m) => m.status === "resolved" && !m.gradingError);
  const notGraded = members.filter((m) => m.status === "not-graded");
  const unresolvable = members.filter((m) => m.status === "unresolvable");
  const failingMembers = graded.filter((m) => m.failsOwnClaim);
  // Found, and then stopped by its own configuration. It fails the collection like any other member that does not pass,
  // and only the sentence of the verdict tells the two apart: no rule was applied to it, so it was not checked.
  const stopped = graded.filter((m) => m.result === RESULT.COULD_NOT_RUN).length;
  const collectionErrors = findings.filter((f) => f.severity === SEVERITY.ERROR).length;
  const collectionWarns = findings.filter((f) => f.severity === SEVERITY.WARN).length;

  // Self-consistency worst-member: a failure if any collection-level error exists OR any graded member fails
  // its OWN claim. Deliberately not a threshold and deliberately not a uniform tier demand.
  //
  // THIRD state, added after pre-release adversarial review: a catalogue with entries but ZERO graded
  // members could not be checked, and that is never a pass. ADR 0039 settled that a member absent from this machine does not
  // fail the collection - a maintainer with three of five cloned has a working catalogue and an incomplete workstation.
  // That reasoning is about PARTIAL coverage and does not extend to none: a catalogue whose every entry
  // points at a repository that no longer exists would otherwise pass at coverage 0 of N, which
  // is a pass asserted from no evidence at all. This is not a reversal of question 2 (an absent member
  // still does not fail it); it is the observation that a verdict computed over an empty set is not a
  // verdict. Recorded here as a derived decision, in the same spirit as ADR 0039's own derived split
  // between an unresolvable entry and an absent member.
  // Precedence: a failure outranks "could not run", the other way round than for one plugin. Here "could not
  // run" means the absence of evidence, and a collection error
  // (a broken entry, a malformed manifest, a name collision) IS evidence - a catalogue with a dead entry
  // and no local checkouts is definitely broken, not merely unmeasured, and saying "could not run" there would
  // withhold a diagnosis the run actually made.
  const noEvidence = manifest.entries.length > 0 && graded.length === 0;
  const result = collectionErrors > 0 || failingMembers.length > 0 ? RESULT.FAIL : noEvidence ? RESULT.COULD_NOT_RUN : RESULT.PASS;

  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    scope: "marketplace",
    target: root,
    // Where the members were looked for is shown further down in the report, so the command names no folder.
    run: { command: repeatCommand("marketplace", opts) + " --members <dir>".repeat(opts.searchRoots?.length ?? 0), folder: path.basename(path.resolve(root)) },
    catalogue: {
      name: manifest.data?.name ?? null,
      version: manifest.data?.metadata?.version ?? null,
      owner: manifest.data?.owner?.name ?? null,
      entryCount: manifest.entries.length,
    },
    result,
    // The exit code follows the result (ADR 0039, question 2), like in every other scope. Only a pass exits 0: a catalogue
    // with entries and no member that could be checked exits 2, because a run that saw no evidence has not established
    // anything. The cost is an operator who is told to clone something or to supply a mapping, against a dead catalogue
    // that exits 0 in someone's CI. It exited 1 before report format 2.
    exitCode: exitCodeOf(result),
    verdict: collectionVerdict({ result, checked: graded.length - stopped, total: manifest.entries.length, failing: failingMembers.length - stopped, stopped, errors: collectionErrors, warns: collectionWarns }),
    // Coverage is UNCONDITIONAL on the verdict line for the same reason the pin columns are: a report
    // that mentions coverage only when it is partial teaches a reader to assume completeness from
    // silence (ADR 0039, question 2's derived decision).
    coverage: {
      graded: graded.length,
      total: manifest.entries.length,
      notGraded: notGraded.length,
      unresolvable: unresolvable.length,
    },
    members,
    findings,
    summary: {
      errors: collectionErrors,
      warns: collectionWarns,
      failingMembers: failingMembers.map((m) => m.name),
    },
    searchRoots,
    profile: opts.profile,
    mode: opts.mode,
    // Namespaced, and never merged into `findings`: an advisory can never move the collection verdict
    // or the exit code (ADR 0039).
    advisory: {
      triggerSurface: triggerSurfaceOverlap(members),
      commandSkillDivergence: commandSkillDivergence(members),
      contentLineage: contentLineage(members),
    },
  };
}

/**
 * The result of a catalogue as one sentence, like the verdict of every other scope. How many members were checked is
 * always in it, for the reason the coverage is (see above). A collection error or warning can be about a member, so the
 * sentence does not say where the problem is, and uses the words of the text and Markdown reports.
 */
function collectionVerdict({ result, checked, total, failing, stopped, errors, warns }) {
  const members = `${total} member${total === 1 ? "" : "s"}`;
  if (result === RESULT.COULD_NOT_RUN) return `Could not run: this catalogue lists ${members}, and none of them could be checked.`;
  const found = [
    failing > 0 ? `${failing} of them ${failing === 1 ? "does" : "do"} not pass` : "",
    stopped > 0 ? `${stopped} member${stopped === 1 ? "" : "s"} could not run` : "",
    errors > 0 ? `${errors} collection error${errors === 1 ? "" : "s"}` : "",
    warns > 0 ? `${warns} collection warning${warns === 1 ? "" : "s"}` : "",
  ].filter(Boolean);
  return `${resultWord(result, warns)}: ${checked} of ${members} checked${found.map((f) => `, ${f}`).join("")}.`;
}

/**
 * Terminal rendering. The designed Markdown/HTML forms live in scripts/lib/report-render.mjs. Like those, it also takes a
 * saved report of format 1, so the result comes from collectionResultOf() and never straight from the report.
 */
export function formatMarketplaceReport(r) {
  const lines = [];
  const result = collectionResultOf(r);
  const { name, version } = catalogueText(r);
  lines.push(`Evaluating (marketplace): ${r.target}`);
  lines.push(`Catalogue: ${name ?? "(unnamed)"}${version ? ` v${version}` : ""}, ${r.catalogue.entryCount} entr${r.catalogue.entryCount === 1 ? "y" : "ies"}`);
  lines.push("");
  for (const m of r.members) {
    const label = m.name ?? `plugins[${m.index}]`;
    if (m.status !== "resolved") {
      lines.push(`  [${m.status}] ${label} (${m.sourceKind ?? "unknown source"}): ${m.reason}`);
      continue;
    }
    // A member whose check threw has no result, and the collection findings below say why. In a report that an older version
    // wrote, a member can lack one too.
    const claim = m.gradingError ? "no result" : !m.result ? "no result in this report" : m.couldNotRunBecause ? `Could not run: ${m.couldNotRunBecause.replace(/\.$/, "")}` : `${resultWord(m.result, m.warns)}${m.rules ? `: ${m.rules.replace(/\.$/, "")}` : ""}`;
    lines.push(
      `  [${m.gradingError ? "not checked" : m.failsOwnClaim ? "FAILS" : "ok"}] ${label}: ${claim}${m.gradingError ? "" : `; ${m.errors} error(s), ${m.warns} warning(s), Standard debt ${m.standardDebt}`}` +
      ` | pin ${short(m.pinSha)} entry ${m.entryVersion ?? "-"} graded ${short(m.gradedSha)}${m.diverged ? " DIVERGED" : ""}`
    );
    // ADR 0063: the member's own advisory findings, the same "section of its own" check.mjs and
    // evaluate.mjs give a single plugin, rendered per member so a catalogue's text output does not lose
    // the layer just because it is grading several plugins at once. "" (nothing printed) when the
    // member's own gate never ran (an unresolved/errored member: advisoryFindings is null) or ran and
    // found nothing.
    const memberAdvisory = formatAdvisorySection(m.advisoryFindings);
    if (memberAdvisory) lines.push(memberAdvisory);
    for (const w of m.settingWarnings ?? []) lines.push(`    [warn] its askit.config.json: ${w}`);
    if (m.tierRetirementNotice) lines.push(`    ${m.tierRetirementNotice}`);
  }
  if (r.findings.length) {
    lines.push("");
    lines.push("  Collection findings (cross-member; no member's own gate reports these):");
    for (const f of r.findings) lines.push(`    [${f.severity}] ${f.check}: ${f.message}`);
  }
  lines.push("");
  if (result === RESULT.COULD_NOT_RUN && noKnownResult(r)) {
    lines.push(`${noKnownResult(r)} This is not a pass.`);
  } else if (result === RESULT.COULD_NOT_RUN) {
    lines.push("Collection verdict: Could not run - this catalogue lists members but NONE of them could be graded, so there is no");
    lines.push("evidence to pass or fail on. This is not a pass. Clone the members, pass --members <dir>, or map them in");
    lines.push(`${MEMBER_MAP_FILENAME} at the catalogue root. If every entry is genuinely unreachable, the catalogue is undeliverable.`);
  }
  lines.push(`Collection verdict: ${resultWord(result, r.summary.warns)} - graded ${r.coverage.graded} of ${r.coverage.total} member(s)${stoppedMembersNote(r.members)}` +
    `${r.coverage.notGraded ? `, ${r.coverage.notGraded} not graded (absent locally or remote-only source)` : ""}` +
    `${r.coverage.unresolvable ? `, ${r.coverage.unresolvable} unresolvable entr${r.coverage.unresolvable === 1 ? "y" : "ies"}` : ""}.`);
  lines.push(`${r.summary.errors} collection error(s), ${r.summary.warns} collection warning(s).`);
  if (r.summary.failingMembers.length) {
    lines.push(`Members that fail: ${r.summary.failingMembers.join(", ")}`);
  }
  return lines.join("\n");
}

const short = (sha) => (typeof sha === "string" && sha.length >= 7 ? sha.slice(0, 7) : "-");
