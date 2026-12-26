// what-it-is:   the evaluation-report renderer
// what-it-does: turns the one evaluate.mjs report object into Markdown or a self-contained HTML page, matching the designed IA
// why:          MD (PR review / agents), HTML (non-engineers), JSON, and terminal all derive from one object so they never diverge (E1)
// used-by:      scripts/evaluate.mjs (--format), the askit-evaluate skill
import { metaFor } from "./report-meta.mjs";
import { renderResultHtml, renderResultMarkdown } from "./result-render.mjs";
import { commandFolder, commandOf, resultWord } from "./run-result.mjs";
import { mdCodeSpan } from "./md-escape.mjs";
import { effSev, escapeHtml, escapeMd, inert, inertTable, folderOf, mdTable, healthBandText, healthMeasurementText, componentInventory, STYLE, SCRIPT, htmlSection, htmlReleaseReadiness, htmlAdvisoryBand } from "./report-shared.mjs";
import { TIER_NAME, TIER_SUB, TIER_ORDER } from "./tier.mjs";

// --- tier display vocabulary (universal/convergent/advanced -> Bronze/Silver/Gold) ---
// TIER_NAME, TIER_SUB, and TIER_ORDER come from tier.mjs (the canonical tier-mapping module) rather
// than being restated here, so this renderer and check-readme-version.mjs's README-tier guard read
// the same vocabulary and cannot drift against each other. TIER_CLASS is CSS-only and stays local.
const TIER_CLASS = { universal: "bronze", convergent: "silver", advanced: "gold" };


const wasNotRun = (reqId, report) => report.checks?.some((c) => c.reqId === reqId && c.outcome === "not-run") === true;
const NOT_RUN = "Not run: this configuration switches the rule off.";
/** The rules that ran and found nothing to validate. A switched-off rule is N/A too, and is not one of them. */
const vacuousPasses = (m) => m.rows.filter((r) => r.status === "N/A" && r.evidence !== NOT_RUN).map((r) => r.reqId);

/** The single status decision, shared by MD and HTML so they never disagree. */
function statusFor(reqId, report, conditional) {
  const live = (report.byRule?.[reqId] ?? []).filter((f) => !f.suppressed && effSev(f) !== "off");
  if (live.some((f) => effSev(f) === "error")) return "FAIL";
  if (live.some((f) => effSev(f) === "warn")) return "WARN";
  // A rule that did not run is not a pass. This report has four statuses and is retired with the tiers, so
  // it borrows the nearest one, and the row says why.
  return conditional?.has(reqId) || wasNotRun(reqId, report) ? "N/A" : "PASS";
}


// Every report this toolkit writes now has a `verdict` (ADR 0067), and lib/result-render.mjs draws it. What is
// left for the renderer below is a report file that an older version wrote about a plugin with a tier.
const hasNoLevels = (report) => report?.verdict !== undefined;

// Build one view-model from the report object + opts, so both renderers project the same numbers.
function deriveModel(report, opts = {}) {
  const conditional = opts.conditional ?? new Set();
  const spine = opts.spine ?? [];
  const lib = opts.library ?? null;
  const isPlugin = report.scope === "plugin" && report.tier !== undefined;

  const rows = spine.map(({ reqId, id, tier }) => {
    const status = statusFor(reqId, report, conditional);
    const live = (report.byRule?.[reqId] ?? []).filter((f) => !f.suppressed && effSev(f) !== "off");
    const lead = live.find((f) => effSev(f) === "error") ?? live.find((f) => effSev(f) === "warn") ?? live[0] ?? null;
    const module = "checks/" + (lead?.check ?? id) + ".mjs";
    let evidence;
    if (status === "PASS") evidence = "Requirement satisfied; no finding raised.";
    else if (status === "N/A") evidence = wasNotRun(reqId, report) ? NOT_RUN : "Nothing to validate for this subject (vacuous pass).";
    else evidence = lead?.message ?? "Finding raised.";
    // migrationNotice (round-3 finding, "designed reports discard the migration-cap explanation"):
    // resolveFindings attaches it when a finding's severity was pulled back down to a warn-first
    // migration ceiling (ADR 0041), so a consumer whose askit.config.json override was overruled is
    // told why instead of seeing a plain, unexplained warning. check.mjs and evaluate.mjs already
    // surface it in text output; carrying it onto the row here is what lets both renderers do the same.
    //
    // round-3 copied ONLY the lead finding's migrationNotice. A requirement can carry more than one
    // live finding at once - e.g. S4 (chain contracts) raising an array-shaped orphan ERROR (never
    // capped, so its migrationNotice is null) alongside a string-shaped WARN that IS capped (its
    // migrationNotice is set). The lead-picking above prefers the error, so the warn's notice was
    // silently dropped whenever it was not the lead (round-4 adversarial review, Finding 2). Collect
    // every unique, non-empty migrationNotice across the LIVE findings instead of only the lead's.
    const migrationNotices = [...new Set(live.map((f) => f.migrationNotice).filter(Boolean))];
    // clampNotice (backlog E28, "the published-verdict clamp explanation never reached the shareable
    // report"): resolveFindings (scripts/lib/resolve-config.mjs) attaches clampNotice when
    // published-verdict mode lifts a suppressed/off finding on an objective or vendor-cited check back
    // up to "warn" - a published verdict cannot let a consumer's own config silently disable a check the
    // reader is trusting the report to surface. check.mjs's terminal format() already surfaces it; the
    // designed reports (Markdown/HTML) never did, confirmed by a zero-match grep for clampNotice here.
    // Mirrors migrationNotices exactly and for the same reason: collect every unique, non-empty
    // clampNotice across the LIVE findings for the requirement, not only the lead's, so a notice
    // attached to a non-lead finding is not silently dropped (the same lead-only bug already fixed once
    // for migrationNotice above must not be reintroduced here). clampNotice and migrationNotice are
    // different mechanisms - a published-verdict trust clamp vs. a warn-first migration ceiling - so
    // both renderers label them distinctly rather than merging them into one generic note.
    const clampNotices = [...new Set(live.map((f) => f.clampNotice).filter(Boolean))];
    // trustNotice (ADR 0044): a THIRD mechanism, and the one that can now turn a passing published
    // verdict into a failing one. Collected the same way and labelled distinctly, because a trust
    // action (the subject's own setting overruled) is not a clamp and is not a migration ceiling.
    const trustNotices = [...new Set(live.map((f) => f.trustNotice).filter(Boolean))];
    // provenance (E9/E23): resolveFindings already stamps every resolved finding with `provenance`
    // ("objective" | "vendor-cited" | "house") - it was on the data all along, just never surfaced in
    // the designed reports. Projected from the SAME lead finding `evidence`/`file`/`migrationNotices`
    // already read above, so a PASS/N/A row (no live finding) carries `provenance: null`: there is
    // nothing on a finding that does not exist to serialize a provenance from.
    return { reqId, id, tier, tierName: TIER_NAME[tier] ?? tier, status, evidence, module, file: lead?.file ?? null, provenance: lead?.provenance ?? null, why: metaFor(reqId).why, migrationNotices, clampNotices, trustNotices };
  });

  const tiers = TIER_ORDER.map((tier) => {
    const tierRows = rows.filter((r) => r.tier === tier);
    const count = (s) => tierRows.filter((r) => r.status === s).length;
    const fail = count("FAIL");
    return {
      tier, name: TIER_NAME[tier], sub: TIER_SUB[tier], cls: TIER_CLASS[tier],
      rows: tierRows, total: tierRows.length, pass: count("PASS"), warn: count("WARN"), fail, na: count("N/A"),
      satisfied: tierRows.length - fail,
    };
  }).filter((t) => t.total > 0);

  const counts = {
    total: rows.length,
    pass: rows.filter((r) => r.status === "PASS").length,
    warn: rows.filter((r) => r.status === "WARN").length,
    fail: rows.filter((r) => r.status === "FAIL").length,
    na: rows.filter((r) => r.status === "N/A").length,
  };
  counts.passedHeadline = counts.total - counts.fail; // non-failing checks (warn and N/A count as not-blocking)

  // The climb: the immediate next tier's blockers (tier-report only fills the next tier).
  const nextTier = Object.keys(report.blocked ?? {})[0] ?? null;
  const blockers = (report.blocked?.[nextTier] ?? []).map((s) => {
    const idx = s.indexOf(": ");
    const reqId = idx > 0 ? s.slice(0, idx) : s;
    const message = idx > 0 ? s.slice(idx + 2) : "";
    return { reqId, message, effort: metaFor(reqId).effort };
  });

  // Improvement cards: one per non-PASS finding row (FAIL then WARN), with the fix prompt component-substituted.
  const improvements = rows
    .filter((r) => r.status === "FAIL" || r.status === "WARN")
    .sort((a, b) => (a.status === b.status ? 0 : a.status === "FAIL" ? -1 : 1))
    .map((r) => {
      const m = metaFor(r.reqId);
      const fixPrompt = r.file ? m.fixPrompt.replace(/<component>/g, r.file) : m.fixPrompt;
      return { reqId: r.reqId, id: r.id, status: r.status, message: r.evidence, file: r.file, fixPrompt, effort: m.effort, priority: r.status === "FAIL" ? "High" : "Medium" };
    });

  return {
    scope: report.scope, isPlugin,
    subject: lib?.name ?? folderOf(report),
    version: lib?.version ?? null,
    // NEVER fall back to report.tier here. That is the EARNED tier, and using it as the DECLARED tier
    // made a subject with no library.json render "declares the Gold (Advanced) tier and earns Gold",
    // plus a verdict card that always read "matches its declared tier" because earned trivially equalled
    // itself. A false PASS on the artifact third parties are shown, while the terminal gate said the
    // honest thing. Reading 19, corpus batch 3. tier-report.mjs humanLine() has had this guard all along;
    // it was never mirrored here. Null means undeclared, and every render site must say so.
    declaredTier: lib?.tier ?? null,
    agentTargets: lib?.["agent-targets"] ?? null,
    prefix: lib?.prefix ?? null,
    standard: lib?.standard ?? null,
    components: lib?.components ?? null,
    // ADR 0063 sec 5: the report object's own `components[]` (one entry per skill/subagent/command on
    // disk, with size, instruction-budget use and emission targets), kept separate from `components`
    // above (library.json's declared inventory) and merged only inside componentInventory().
    componentDetails: Array.isArray(report.components) ? report.components : [],
    tierEarned: isPlugin ? report.tier : null,
    tierEarnedName: isPlugin ? (report.verdict !== undefined ? "no level (it declares none)" : TIER_NAME[report.tier] ?? report.tier) : null,
    satisfies: report.satisfies ?? [],
    profile: report.profile ?? null,
    mode: report.mode ?? null,
    date: opts.date ?? "",
    exitCode: opts.exitCode ?? 0,
    reportType: report.reportType ?? opts.reportType ?? "conformance",
    migration: report.migration ?? null,
    release: report.release ?? null,
    // Normalize the advisory blocks (they come from a non-deterministic LLM layer): guarantee the arrays and
    // summary the renderer dereferences exist, so a structurally incomplete advisory degrades gracefully
    // instead of crashing the render (and the process exit code) before process.exit.
    review: report.review ? { model: report.review.model ?? "", effort: report.review.effort ?? "", date: report.review.date ?? "", findings: Array.isArray(report.review.findings) ? report.review.findings : [] } : null,
    behavioral: report.behavioral ? { model: report.behavioral.model ?? "", effort: report.behavioral.effort ?? "", date: report.behavioral.date ?? "", cases: Array.isArray(report.behavioral.cases) ? report.behavioral.cases : [], summary: report.behavioral.summary ?? { fired: 0, missed: 0, behaviorPass: 0, behaviorFail: 0 } } : null,
    rows, tiers, counts, blockers, improvements,
    nextTier, nextTierName: nextTier ? TIER_NAME[nextTier] : null,
    insights: Array.isArray(report.insights) ? report.insights : null,
    summary: report.summary ?? { errors: counts.fail, warns: counts.warn },
    // ADR 0063 sec 1: the deterministic ADV1-ADV4 layer, carried straight from the report object -
    // never derived from `rows`/`findings` above, because advisory findings are never inside either.
    // Defaults to "off"/null (the same "nothing claimed to have run" default baseReport() in
    // evaluate.mjs uses) for a report object that predates this field, e.g. a hand-built --advisory
    // review/behavioral fixture in an older test.
    advisoryLayer: report.advisoryLayer ?? "off",
    advisoryFindings: Array.isArray(report.advisoryFindings) ? report.advisoryFindings : null,
    // ADR 0063 sec 3: the health number, carried straight from the report object - never derived from
    // `rows`/`findings`, for the same reason advisoryFindings above is not. `null` when the advisory
    // layer is off, or for a report object built before this field existed (the same back-compat
    // default advisoryFindings uses).
    health: report.health ?? null,
  };
}

// ============================ MARKDOWN ============================


function renderMarkdown(report, opts = {}) {
  // The per-report-type dispatch. A collection report has no spine rows and no tier of its own, so it
  // gets its own model and its own renderer (see the MARKETPLACE section at the bottom of this file)
  // rather than being forced through the plugin model. Dispatching here rather than inside deriveModel
  // is what leaves the plugin path byte-identical and the golden snapshots untouched.
  if (report?.scope === "marketplace") return renderCollectionMarkdown(report, opts);
  if (hasNoLevels(report)) return renderResultMarkdown(report, opts);
  const m = deriveModel(report, opts);
  const out = [];
  const gradeLine = m.isPlugin ? `earns ${m.tierEarnedName}` : "is a single component (graded by rule, no tier)";

  out.push(`# ${m.subject} - Skill Library Evaluation`);
  out.push("");
  out.push(`> Whole-library tier-compliance evaluation of ${m.subject}${m.version ? " v" + m.version : ""} against the Advanced Skill Library Standard. Rendered from the one deterministic report object; the verdict is the gate's, not the renderer's.`);
  out.push("");
  out.push("**How to read this report.** Read top to bottom. Each section opens with a one-line summary, then the detail. The verdict is decided by one layer only: the deterministic conformance gate (section 04). Status markers: PASS, FAIL, WARN, N/A.");
  out.push("");

  // 01 Masthead
  out.push("## 01 Masthead / verdict");
  out.push("");
  if (m.reportType === "release" && m.release) {
    out.push(`**Summary: ${m.subject}${m.version ? " v" + m.version : ""} is a ${m.release.goNoGo.toUpperCase()} for release. Gate exit ${m.release.gateExit}, release notes ${m.release.notesPresent ? "present" : "missing"}, versions ${m.release.versionConsistency.ok ? "consistent" : "inconsistent"}.**`);
  } else if (m.reportType === "migration" && m.migration) {
    const tb = m.migration.stages.reduce((n, s) => n + s.blockers.length, 0);
    out.push(`**Summary: migration of ${m.subject} from ${TIER_NAME[m.migration.currentTier] ?? m.migration.currentTier} to ${TIER_NAME[m.migration.targetTier] ?? m.migration.targetTier}: ${m.migration.stages.length} stage(s), ${tb} blocker(s) to close.**`);
  } else if (m.isPlugin) {
    out.push(`**Summary: ${m.subject}${m.version ? " v" + m.version : ""} ${gradeLine}. ${m.counts.passedHeadline} of ${m.counts.total} checks pass, ${m.counts.fail} block${m.nextTierName ? " " + m.nextTierName : ""}, ${m.counts.warn} advisory warning${m.counts.warn === 1 ? "" : "s"}, gate exit code ${m.exitCode}.**`);
  } else {
    out.push(`**Summary: ${m.subject} ${gradeLine}. ${m.counts.fail} error${m.counts.fail === 1 ? "" : "s"}, ${m.counts.warn} warning${m.counts.warn === 1 ? "" : "s"}.**`);
  }
  out.push("");
  const mhRows = [
    ["Subject", m.subject],
    ["Version", m.version ?? "(unspecified)"],
    ["Report type", m.reportType === "migration" ? "Migration assessment (gap-by-tier)" : m.reportType === "release" ? "Release-readiness assessment" : m.reportType === "review" ? "Conformance plus review (advisory)" : m.reportType === "behavioral" ? "Conformance plus behavioral evidence (advisory)" : "Whole-library tier-compliance evaluation"],
    ["Evaluated", m.date],
    ["Standard", m.standard ? "v" + m.standard : "(unspecified)"],
    ["Spine", `${m.counts.total} checks`],
  ];
  if (m.isPlugin) {
    mhRows.push(["Declared tier", report.verdict !== undefined ? "not declared" : `${TIER_SUB[m.declaredTier] ?? m.declaredTier} (${TIER_NAME[m.declaredTier] ?? m.declaredTier})`]);
    mhRows.push(["Grade earned", `${m.tierEarnedName} (${TIER_SUB[m.tierEarned] ?? m.tierEarned})`]);
    if (m.nextTierName) mhRows.push(["Climb", `${m.counts.fail} blocker(s) remain to ${m.nextTierName}`]);
  }
  out.push(mdTable(["Field", "Value"], mhRows));
  out.push("");

  // Release readiness (release reports only): a prominent go / no-go right after the masthead.
  if (m.reportType === "release" && m.release) {
    out.push("## Release readiness");
    out.push("");
    out.push(`**Verdict: ${m.release.goNoGo.toUpperCase()} for release.**`);
    out.push("");
    out.push(mdTable(["Gate", "Result"], [
      ["Go / no-go", m.release.goNoGo.toUpperCase()],
      ["Gate exit code", `${m.release.gateExit}${m.release.gateExit === 0 ? " (clean)" : " (fails)"}`],
      ["Version consistency", `${m.release.versionConsistency.ok ? "OK" : "MISMATCH"}: ${m.release.versionConsistency.detail}`],
      ["Release notes", m.release.notesPresent ? "present" : "missing"],
      ["Notes summary", m.release.summary ?? "(none)"],
    ]));
    out.push("");
  }

  // Advisory layers (review / behavioral): a labeled block right after the masthead. The conformance grade
  // above is the gate's and is never changed by the advisory layer; this block is judgment/evidence only.
  if (m.reportType === "review" && m.review) {
    const rev = m.review;
    out.push("## Review (advisory)");
    out.push("");
    out.push(`**Advisory layer, generated by ${escapeMd(rev.model)} (effort ${escapeMd(rev.effort)}, ${escapeMd(rev.date)}). This is judgment over sampled inputs, not a gate result: it never moves the grade or the gate exit code.**`);
    out.push("");
    out.push(mdTable(["Area", "Severity", "Provenance", "Finding"], rev.findings.map((f) => [f.area, f.severity, f.provenance, f.message])));
    out.push("");
  } else if (m.reportType === "behavioral" && m.behavioral) {
    const bh = m.behavioral;
    out.push("## Behavioral evidence (advisory)");
    out.push("");
    out.push(`**Advisory layer, generated by ${escapeMd(bh.model)} (effort ${escapeMd(bh.effort)}, ${escapeMd(bh.date)}). This is evidence over sampled cases, not a gate result: it never fails CI or moves the grade.**`);
    out.push("");
    out.push(`Summary: ${escapeMd(bh.summary.fired)} fired, ${escapeMd(bh.summary.missed)} missed, ${escapeMd(bh.summary.behaviorPass)} behavior pass, ${escapeMd(bh.summary.behaviorFail)} behavior fail.`);
    out.push("");
    out.push(mdTable(["Kind", "Case", "Expected", "Observed", "Verdict"], bh.cases.map((c) => [c.kind, c.id, c.expected, c.observed, c.verdict])));
    out.push("");
  }

  // 02 Executive summary
  out.push("## 02 Executive summary");
  out.push("");
  out.push(`**Summary: a derived, plain-language read of the deterministic result. ${m.isPlugin ? m.subject + " " + gradeLine + "." : "Component-level findings only."}**`);
  out.push("");
  if (m.isPlugin) {
    const declLine = m.declaredTier
      ? `${m.subject} declares the ${TIER_NAME[m.declaredTier] ?? m.declaredTier} (${TIER_SUB[m.declaredTier] ?? m.declaredTier}) tier and ${gradeLine}`
      : `${m.subject} declares no askit tier, so it is not graded against the tier ladder; the objective checks are reported on their own terms`;
    out.push(`${declLine}. Of the ${m.counts.total} checks in the spine, ${m.counts.passedHeadline} do not fail (${m.counts.pass} pass, ${m.counts.warn} warn, ${m.counts.na} not applicable) and ${m.counts.fail} fail. The deterministic gate exits ${m.exitCode}.`);
    out.push("");
    if (m.blockers.length) {
      out.push(`${m.blockers.length} requirement(s) block ${m.nextTierName}: ${m.blockers.map((b) => b.reqId).join(", ")}. Section 06 orders the climb and section 07 gives a copy-paste fix prompt for each gap that drives the matching askit builder and re-runs the gate.`);
    } else {
      out.push(`No requirement blocks the declared tier; the library satisfies its claimed grade outright.`);
    }
    out.push("");
    if (m.counts.warn) {
      out.push(`${m.counts.warn} advisory warning(s) surfaced (${m.rows.filter((r) => r.status === "WARN").map((r) => r.reqId).join(", ")}); they do not gate but are worth folding in.`);
      out.push("");
    }
  } else {
    out.push(`${m.subject} is a single component, so it is graded by rule rather than by tier. ${m.counts.fail} error(s) and ${m.counts.warn} warning(s) were found across the component-level checks.`);
    out.push("");
  }

  // 03 What was evaluated
  out.push("## 03 What was evaluated");
  out.push("");
  out.push("**Summary: the subject identity, then the component inventory.**");
  out.push("");
  const idRows = [["Subject", m.subject], ["Version", m.version ?? "(unspecified)"]];
  if (m.isPlugin) idRows.push(["Declared tier", m.declaredTier ? `${TIER_SUB[m.declaredTier]} (${TIER_NAME[m.declaredTier]})` : "none declared"]);
  if (m.agentTargets) idRows.push(["Agent targets", m.agentTargets.join(", ")]);
  if (m.prefix) idRows.push(["Prefix", m.prefix]);
  if (m.profile) idRows.push(["Grading profile", m.profile]);
  out.push(mdTable(["Property", "Value"], idRows));
  out.push("");
  const inv = componentInventory(m.components, m.componentDetails);
  if (inv.length) {
    out.push(mdTable(
      ["Component", "Type", "Version", "Size", "Budget (lines/max)", "Emission targets"],
      inv.map((c) => [c.name, c.type, c.version ?? "", c.sizeBytes != null ? `${c.sizeBytes} B` : "", c.budget, c.emissionTargets]),
    ));
    out.push("");
  }

  // 04 Methodology
  out.push("## 04 Methodology and scope");
  out.push("");
  out.push("**Summary: three layers, kept separate so the verdict stays honest. Only the deterministic gate decides the tier.**");
  out.push("");
  out.push("Layer 1, deterministic conformance, decides the tier. The portable Node gate runs every check with a real exit code and no model in the loop; re-running it reproduces the result exactly. Layer 2 (behavioral) and Layer 3 (review) are advisory: they surface evidence and never move the grade.");
  out.push("");
  out.push(mdTable(["Marker", "Meaning"], [
    ["PASS", "The requirement is satisfied."],
    ["FAIL", "The requirement is not satisfied and blocks the tier that owns the check."],
    ["WARN", "Advisory finding; does not block the declared tier."],
    ["N/A", "Vacuous pass; the thing being checked does not exist in this subject."],
  ]));
  out.push("");
  const naRows = vacuousPasses(m);
  if (naRows.length) {
    out.push(`Vacuous passes here: ${naRows.join(", ")}. A vacuous pass means there was nothing to validate, not that a feature was exercised.`);
    out.push("");
  }
  // Advisory provenance stamp (review / behavioral only): mirrors the HTML methodology stamp so MD and HTML agree.
  const advStampMd = (m.reportType === "review" && m.review) ? m.review : (m.reportType === "behavioral" && m.behavioral) ? m.behavioral : null;
  if (advStampMd) {
    out.push(`Advisory provenance: this report carries an advisory ${m.reportType} layer generated by ${escapeMd(advStampMd.model)} (effort ${escapeMd(advStampMd.effort)}, ${escapeMd(advStampMd.date)}). The advisory layer is judgment over sampled inputs: it is clearly labeled, and it never changes the deterministic grade or the gate exit code.`);
    out.push("");
  }

  // 05 + 06 are tier-specific (plugin only)
  if (m.isPlugin) {
    out.push("## 05 Tier compliance - evidence ledger");
    out.push("");
    out.push(`**Summary: one row per requirement, all ${m.counts.total} itemized, grouped by tier. Every non-pass carries a why-it-matters note.**`);
    out.push("");
    for (const t of m.tiers) {
      out.push(`### ${t.name} / ${t.sub} (${t.total} checks) - ${t.satisfied} of ${t.total} satisfied`);
      out.push("");
      out.push(mdTable(["Req", "Status", "Provenance", "Evidence"], t.rows.map((r) => [`${r.reqId} ${r.id}`, r.status, r.provenance ?? "-", `${r.evidence} Module: ${r.module}.`])));
      out.push("");
      for (const r of t.rows.filter((x) => x.status !== "PASS" && x.status !== "N/A")) {
        for (const notice of r.migrationNotices) {
          out.push(`> Severity capped for ${r.reqId}: ${notice}`);
          out.push("");
        }
        // Same blockquote treatment as the migration-cap notice above, but a distinct label (E28):
        // a published-verdict clamp is a different mechanism (a consumer's own suppression or off-rule
        // overruled because a third party is reading this report), not a warn-first migration ceiling.
        // The DEPRECATED clamp line is suppressed whenever a trust notice already explains the same
        // action, so a human report never carries two descriptions of one event. clampNotice survives
        // in the DATA for external --json readers; it just stops being rendered twice over.
        if (r.trustNotices.length === 0) {
          for (const notice of r.clampNotices) {
            out.push(`> Published-verdict clamp for ${r.reqId}: ${escapeMd(notice)}`);
            out.push("");
          }
        }
        // escapeMd because a trust notice quotes the SUBJECT's own suppression reason, and this report
        // is published ABOUT that subject. The text is already flattened where the notice is built
        // (sanitizeSubjectText), so this is the second of two independent guards rather than the only one.
        for (const notice of r.trustNotices) {
          // A CODE SPAN, not an escape pass. The notice quotes the SUBJECT's own suppression reason into
          // a report published ABOUT that subject, and escaping metacharacters cannot make that safe: GFM
          // autolinks a bare URL that contains nothing to escape, and CommonMark decodes "&rlm;" back
          // into the bidi control the sanitizer removed. A span is inert for every construct at once.
          // Rendering it monospace is not a cosmetic accident - this IS a verbatim quotation of what the
          // subject wrote, and it should not read as our own prose.
          out.push(`> Published-verdict trust action for ${r.reqId}: ${mdCodeSpan(notice)}`);
          out.push("");
        }
        out.push(`> Why ${r.reqId} matters: ${r.why}`);
        out.push("");
      }
    }

    out.push("## 06 The climb / burndown");
    out.push("");
    if (m.reportType === "migration" && m.migration) {
      out.push(`**Summary: the staged ladder from ${TIER_NAME[m.migration.currentTier] ?? m.migration.currentTier} to ${TIER_NAME[m.migration.targetTier] ?? m.migration.targetTier}.**`);
      out.push("");
      for (const s of m.migration.stages) {
        out.push(`### To ${TIER_NAME[s.tier] ?? s.tier}`);
        out.push("");
        out.push(s.blockers.length ? mdTable(["Blocker", "Check", "Effort"], s.blockers.map((b) => [b.message, b.reqId, b.effort])) : "No blockers at this stage.");
        out.push("");
      }
    } else if (m.blockers.length) {
      out.push(`**Summary: ${m.blockers.length} requirement(s) stand between ${m.tierEarnedName} and ${m.nextTierName}.**`);
      out.push("");
      out.push(mdTable(["Order", "Blocker", "Check", "Effort"], m.blockers.map((b, i) => [String(i + 1), b.message, b.reqId, b.effort])));
      out.push("");
    } else {
      out.push("**Summary: no blockers; the declared tier is satisfied.**");
      out.push("");
    }
  }

  // 07 Improvement path
  out.push("## 07 Improvement path");
  out.push("");
  if (m.reportType === "migration" && m.migration) {
    out.push("**Summary: the staged plan, one copy-paste prompt per blocker, ordered by stage.**");
    out.push("");
    for (const s of m.migration.stages) {
      out.push(`### Stage: reach ${TIER_NAME[s.tier] ?? s.tier}`);
      out.push("");
      if (!s.blockers.length) {
        out.push("Nothing blocks this stage.");
        out.push("");
        continue;
      }
      for (const b of s.blockers) {
        out.push(`- **${b.reqId}** (${b.effort}): ${b.message}`);
        if (b.fixPrompt) {
          out.push("");
          out.push("```text");
          out.push(b.fixPrompt);
          out.push("```");
          out.push("");
        }
      }
    }
  } else {
    out.push("**Summary: one card per gap: the issue, the fix priority and effort, and a copy-paste prompt that drives the matching askit builder and re-runs the gate.**");
    out.push("");
    if (m.improvements.length) {
      for (const c of m.improvements) {
        out.push(`### ${c.reqId} - ${c.id} (${c.status === "FAIL" ? "blocker" : "advisory warning"})`);
        out.push("");
        out.push(`- Issue: ${c.message}`);
        out.push(`- Priority: ${c.priority}${c.status === "FAIL" ? " (blocks the tier)" : " (advisory)"}.`);
        if (c.effort) out.push(`- Effort: ${c.effort}.`);
        out.push("");
        if (c.fixPrompt) {
          out.push("```text");
          out.push(c.fixPrompt);
          out.push("```");
          out.push("");
        }
      }
    } else {
      out.push("No action required; nothing failed or warned.");
      out.push("");
    }
  }

  // 08 Insights
  out.push("## 08 Insights");
  out.push("");
  if (m.insights && m.insights.length) {
    out.push("**Summary: qualitative observations from the advisory review layer.**");
    out.push("");
    m.insights.forEach((s, i) => out.push(`${i + 1}. ${escapeMd(s)}`));
    out.push("");
  } else {
    out.push("**Summary: none. Insights are produced by the advisory review layer (askit-reviewer), which a deterministic conformance report does not run.**");
    out.push("");
    out.push("Run `askit-evaluate` in review mode to populate this section; a conformance report does not fabricate qualitative notes.");
    out.push("");
  }

  // 09 Evidence and sources
  out.push("## 09 Evidence and sources");
  out.push("");
  out.push("**Summary: every finding is grounded in a check module, a Standard clause, or a subject file.**");
  out.push("");
  const firedModules = [...new Set(m.rows.filter((r) => r.status === "FAIL" || r.status === "WARN").map((r) => r.module))];
  const srcRows = [["CHECK", "scripts/check.mjs - the portable deterministic gate (node scripts/check.mjs .); exit code drives the verdict."]];
  for (const mod of firedModules) srcRows.push(["MODULE", `${mod} - the check behind a non-pass row above.`]);
  if (m.standard) srcRows.push(["CLAUSE", `Advanced Skill Library Standard v${m.standard} - the ${m.counts.total}-check spine and the Bronze / Silver / Gold tier definitions this report grades against.`]);
  srcRows.push(["FILE", `library.json - declares the subject identity (name, version, tier, agent-targets, prefix).`]);
  out.push(mdTable(["Kind", "Source"], srcRows));
  out.push("");

  // 10 Report metadata
  out.push("## 10 Report metadata");
  out.push("");
  out.push("**Summary: provenance for this evaluation, plus the legend.**");
  out.push("");
  const metaRows = [
    ["Subject", `${m.subject}${m.version ? " v" + m.version : ""}`],
    ["Standard version", m.standard ? "v" + m.standard : "(unspecified)"],
    ["Spine", `${m.counts.total} checks`],
  ];
  if (m.isPlugin) {
    metaRows.push(["Declared tier", m.declaredTier ?? "none declared"]);
    metaRows.push(["Grade earned", `${m.tierEarnedName} (${TIER_SUB[m.tierEarned] ?? m.tierEarned})`]);
  }
  if (m.profile) metaRows.push(["Grading profile", m.profile]);
  if (m.mode) metaRows.push(["Verdict mode", m.mode]);
  metaRows.push(["Evaluator", "askit-evaluate (deterministic gate, renderer)"]);
  metaRows.push(["Gate exit code", String(m.exitCode)]);
  metaRows.push(["Evaluated", m.date]);
  metaRows.push(["Checks", `${m.counts.pass} PASS, ${m.counts.fail} FAIL, ${m.counts.warn} WARN, ${m.counts.na} N/A`]);
  out.push(mdTable(["Field", "Value"], metaRows));
  out.push("");

  // 11 Per-check glossary (F4): every spine check's WHY IT MATTERS in one line, from REPORT_META (zero model
  // tokens). Reference for the PASS/N/A rows the evidence ledger leaves unexplained; derived from m.rows
  // so it cannot diverge from the status matrix and adds no count.
  //
  // The column is "Why it matters", never "What it verifies". REPORT_META's own docblock calls these
  // strings a "why it matters" (report-meta.mjs), and read as a statement of what the check verifies
  // several are false: G2's says a consumer can "point to a green badge that says the standard held on
  // the latest commit", which self-hosting.mjs cannot observe, and G3's speaks of "a tested guarantee"
  // where library-regression.mjs verifies that an eval file declares the edge. The per-check "what it
  // checks" statements live in docs/reference/{universal,silver,gold}-checks.md.
  out.push("## 11 Per-check glossary");
  out.push("");
  out.push(`**Summary: why each of the ${m.counts.total} checks matters, in one line. A plain-language reference for every PASS / FAIL / WARN / N/A row above. For what each check actually verifies, see the Standard and the checks reference.**`);
  out.push("");
  out.push(mdTable(["Check", "Tier", "Why it matters"], m.rows.map((r) => [`${r.reqId} ${r.id}`, r.tierName, r.why])));
  out.push("");
  out.push("The conformance layer is deterministic and reproducible: re-run `node scripts/check.mjs .` to reproduce every row above. This report adds no judgment and does not change the verdict.");
  out.push("");

  // 12 Advisory (ADR 0063): a section of its own, AFTER the conformance findings (sec 11 above), and
  // rendered only when there is something to show - an empty or "off" advisory layer renders nothing,
  // mirroring formatAdvisorySection in scripts/check.mjs, so a report built before any ADV screen
  // shipped (every report today) is byte-identical to one rendered without this section at all.
  if (m.advisoryFindings && m.advisoryFindings.length) {
    out.push("## 12 Advisory (informational)");
    out.push("");
    out.push(`**Summary: ${m.advisoryFindings.length} deterministic advisory finding(s) (the ADV1-ADV4 layer). These are reported beside the conformance grade above and NEVER affect the tier, the error count, or the gate exit code.**`);
    out.push("");
    out.push(mdTable(
      ["ADV ID", "Provenance", "Finding", "File"],
      m.advisoryFindings.map((f) => [f.advisoryId ?? "", f.provenance ?? "", f.message ?? "", f.file ?? ""]),
    ));
    out.push("");
  }

  // 13 Health (ADR 0063 sec 3): a number beside the tier, computed only from measured, deterministic
  // signals, that a placeholder plugin cannot score well on (E61). Rendered only when the layer
  // computed one at all (health is null when advisoryLayer is "off" - the same guard section 12 uses).
  // No cross-category average (ADR 0063 sec 3): each row is its own category, never summed.
  if (m.health) {
    out.push("## 13 Health (informational)");
    out.push("");
    out.push(
      "**Summary: five categories computed from measured signals only, never from a model. " +
      "Orthogonal to the tier above: a Bronze plugin can outscore a Gold one, by design (ADR 0063). " +
      // W6 finding 6: calibration is a PER-CATEGORY state (see each row's own Band column), never one
      // value for all five - so this summary no longer names a single calibration word.
      "Each category calibrates on its own; a band is shown only once that category is calibrated.**"
    );
    out.push("");
    out.push(mdTable(
      ["Category", "State", "Components", "Measurement", "Band"],
      Object.entries(m.health.categories).map(([name, c]) => [
        name, c.state,
        c.componentCount != null ? String(c.componentCount) : "",
        healthMeasurementText(c),
        healthBandText(name, c),
      ]),
    ));
    out.push("");
  }

  return out.join("\n");
}




// ============================ HTML ============================



const statusClass = (s) => "s-" + (s === "N/A" ? "na" : s.toLowerCase());
const badgeClass = (s) => "b-" + (s === "N/A" ? "na" : s.toLowerCase());
const badgeLabel = (s) => (s === "N/A" ? "N/A" : s.charAt(0) + s.slice(1).toLowerCase());

function htmlMatrix(m) {
  const tiers = m.tiers.map((t) => {
    const cells = t.rows.map((r) =>
      `<a class="cell ${statusClass(r.status)}" href="#row-${r.reqId}"><span class="cst"></span><span class="cid">${escapeHtml(r.reqId)}</span><span class="cnm">${escapeHtml(r.id)}</span></a>`
    ).join("\n");
    const counts = [`${t.total} checks`, `${t.pass} pass`, t.warn ? `${t.warn} warn` : null, t.fail ? `${t.fail} fail` : null, t.na ? `${t.na} n/a` : null].filter(Boolean).join(" / ");
    return `<div class="mx-tier"><div class="th"><span class="badge-tier ${t.cls}">${t.name}</span><span class="tname">${t.sub}</span><span class="tcount">${counts}</span></div><div class="mx-grid">${cells}</div></div>`;
  }).join("\n");
  return `<section class="matrixzone" id="matrix"><div class="wrap"><div class="barhead"><h2>${m.counts.total}-check status matrix</h2><span class="hint">Whole-library state at a glance. The itemized evidence ledger follows in section 05.</span></div>
  <div class="mx-legend"><span><i class="swatch sw-pass"></i> Pass</span><span><i class="swatch sw-fail"></i> Fail (blocks its tier)</span><span><i class="swatch sw-warn"></i> Warn (advisory)</span><span><i class="swatch sw-na"></i> N/A (vacuous pass)</span></div>
  ${tiers}</div></section>`;
}

function htmlLedger(m) {
  return m.tiers.map((t) => {
    const bar = `<div class="tierbar ${t.cls}"><span class="ts">${t.name}</span><span class="tv">${t.fail ? `${t.satisfied} satisfied, ${t.fail} block the tier` : "Tier satisfied"}.</span><span class="tfrac">${t.satisfied} / ${t.total}</span></div>`;
    const rows = t.rows.map((r) => {
      const cls = r.status === "FAIL" ? " is-fail" : r.status === "WARN" ? " is-warn" : r.status === "N/A" ? " is-na" : "";
      const why = (r.status === "FAIL" || r.status === "WARN")
        ? `<div class="why${r.status === "WARN" ? " warn" : ""}"><b>Why it matters</b>${escapeHtml(r.why)}</div>` : "";
      // Same "why is this severity not what you expected" category as `why` above; reuses the same
      // .why box styling (warn variant) with its own label, so it reads as a sibling note, not a
      // second unrelated callout. One div per unique notice (a requirement can carry more than one
      // live finding, each with its own migration cap; round-4 adversarial review, Finding 2).
      const migration = r.migrationNotices.map((n) => `<div class="why warn"><b>Severity capped</b>${escapeHtml(n)}</div>`).join("");
      // Same "why is this severity not what you expected" category and .why-box styling as `migration`
      // above, but a distinct label (E28): a published-verdict clamp overruled a consumer's own
      // suppression or off-rule because a third party is reading this report, which is a different
      // mechanism from a warn-first migration ceiling, and conflating the two would be worse than
      // omitting one.
      const clamp = (r.trustNotices.length === 0
        ? r.clampNotices.map((n) => `<div class="why warn"><b>Published-verdict clamp</b>${escapeHtml(n)}</div>`).join("")
        : "")
        + r.trustNotices.map((n) => `<div class="why warn"><b>Published-verdict trust action</b>${escapeHtml(n)}</div>`).join("");
      const fileBit = r.file ? ` <span class="src">${escapeHtml(r.file)}</span>` : "";
      // provenance (E9/E23): a compact pill next to the status badge, reusing the .pill class already
      // defined for improvement-card effort tags (no new CSS). Null (a PASS/N/A row with no live
      // finding) renders nothing rather than a misleading placeholder.
      const provBit = r.provenance ? `<span class="pill">${escapeHtml(r.provenance)}</span>` : "";
      return `<div class="lrow${cls}" id="row-${r.reqId}"><div class="lst"><span class="rid">${escapeHtml(r.reqId)}</span><span class="rname">${escapeHtml(r.id)}</span><span class="badge ${badgeClass(r.status)}"><span class="dot ${r.status === "N/A" ? "na" : r.status.toLowerCase()}"></span>${badgeLabel(r.status)}</span>${provBit}</div><div class="lbody"><p class="ev">${escapeHtml(r.evidence)}${fileBit} <span class="src">${escapeHtml(r.module)}</span></p>${migration}${clamp}${why}</div></div>`;
    }).join("\n");
    return `${bar}<div class="ledger">${rows}</div>`;
  }).join("\n");
}


// Per-check glossary body (F4 / section 11): every spine check and its one-line why, from REPORT_META
// (carried on each m.rows entry as `why`). The `.glossary` class lets the sub-600px media query wrap the
// table instead of scrolling it. Derived from m.rows, so it never diverges from the status matrix.
function htmlGlossary(m) {
  const rows = m.rows
    .map((r) => `<tr><td><code>${escapeHtml(r.reqId)}</code> ${escapeHtml(r.id)}</td><td>${escapeHtml(r.tierName)}</td><td>${escapeHtml(r.why)}</td></tr>`)
    .join("");
  return `<div class="tablecard glossary"><table><thead><tr><th style="width:200px">Check</th><th style="width:84px">Tier</th><th>Why it matters</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

// Section 12 body (ADR 0063): its own remediation table, deliberately NOT rows in REPORT_META (which
// is keyed by spine reqId and guarded by a coverage test asserting every CHECKS entry has one - an ADV
// id is not a reqId and must never be made to look like one there). Returns "" when there is nothing
// to show, mirroring the Markdown twin, so a report with the layer off or empty renders no section at
// all and every existing golden snapshot (built before any ADV screen shipped) stays byte-identical.
function htmlAdvisorySection(m) {
  if (!m.advisoryFindings || !m.advisoryFindings.length) return "";
  const rows = m.advisoryFindings.map((f) => `<tr><td><span class="cn">${escapeHtml(f.advisoryId ?? "")}</span></td><td>${escapeHtml(f.provenance ?? "")}</td><td>${escapeHtml(f.message ?? "")}</td><td>${f.file ? `<span class="src">${escapeHtml(f.file)}</span>` : ""}</td></tr>`).join("");
  const body = `<div class="tablecard"><table><thead><tr><th style="width:90px">ADV ID</th><th style="width:120px">Provenance</th><th>Finding</th><th>File</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  return htmlSection("s12", "12", "Advisory (informational)", `${m.advisoryFindings.length} deterministic advisory finding(s) (the ADV1-ADV4 layer), reported beside the grade above. They never affect the tier, the error count, or the gate exit code.`, body);
}

// Section 13 body (ADR 0063 sec 3): the five health categories, orthogonal to the tier above and
// computed from measured signals only - never a model, never a cross-category average. Returns ""
// when health is null (the layer is off), mirroring htmlAdvisorySection so a report built before this
// field existed, or rendered with --no-advisory, stays byte-identical to one rendered without section 13.
function htmlHealthSection(m) {
  if (!m.health) return "";
  const rows = Object.entries(m.health.categories).map(([name, c]) => {
    return `<tr><td><span class="cn">${escapeHtml(name)}</span></td><td>${escapeHtml(c.state)}</td><td>${c.componentCount ?? ""}</td><td>${escapeHtml(healthMeasurementText(c))}</td><td>${escapeHtml(healthBandText(name, c))}</td></tr>`;
  }).join("");
  const body = `<div class="tablecard"><table><thead><tr><th>Category</th><th style="width:120px">State</th><th style="width:100px">Components</th><th>Measurement</th><th style="width:110px">Band</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  return htmlSection("s13", "13", "Health (informational)", `Five categories computed from measured signals only (ADR 0063). Orthogonal to the tier above - a Bronze plugin can outscore a Gold one, by design. Each category calibrates on its own; see the Band column.`, body);
}



// Migration ladder (section 06 body for migration reports): each stage and its blockers.
function htmlMigrationLadderBody(m) {
  return m.migration.stages.map((s) => {
    const tn = TIER_NAME[s.tier] ?? s.tier;
    const body = s.blockers.length
      ? `<div class="ledger">${s.blockers.map((b) => `<div class="lrow is-fail"><div class="lst"><span class="rid">${escapeHtml(b.reqId)}</span><span class="badge b-fail"><span class="dot fail"></span>${escapeHtml(b.effort || "")}</span></div><div class="lbody"><p class="ev">${escapeHtml(b.message)}</p></div></div>`).join("")}</div>`
      : `<p>No blockers at this stage.</p>`;
    return `<h3>To ${escapeHtml(tn)}</h3>${body}`;
  }).join("");
}

// Migration plan (section 07 body for migration reports): a copy-paste card per blocker, grouped by stage.
function htmlMigrationPlanBody(m) {
  return m.migration.stages.map((s) => {
    const tn = TIER_NAME[s.tier] ?? s.tier;
    const cards = s.blockers.length
      ? s.blockers.map((b) => `<div class="imp"><div class="top"><span class="rtag gold">${escapeHtml(b.reqId)}</span><h4>Reach ${escapeHtml(tn)}</h4>${b.effort ? `<span class="pill">${escapeHtml(b.effort)}</span>` : ""}</div><div class="ifgrid"><b>Issue:</b> ${escapeHtml(b.message)}</div>${b.fixPrompt ? `<div class="prompt"><span class="lbl">Copy-paste prompt</span><button class="copy" type="button">Copy</button><span class="ptext">${escapeHtml(b.fixPrompt)}</span></div>` : ""}</div>`).join("")
      : `<p>Nothing blocks this stage.</p>`;
    return `<h3>Stage: reach ${escapeHtml(tn)}</h3>${cards}`;
  }).join("");
}

function renderHtml(report, opts = {}) {
  if (report?.scope === "marketplace") return renderCollectionHtml(report, opts); // see renderMarkdown's note
  if (hasNoLevels(report)) return renderResultHtml(report, opts);
  const m = deriveModel(report, opts);
  const sealCls = m.isPlugin ? (TIER_CLASS[m.tierEarned] ?? "") : "";
  const chips = [
    `<span class="chip">Skill Library Evaluation</span>`,
    m.standard ? `<span class="chip">Standard v${escapeHtml(m.standard)}</span>` : "",
    m.date ? `<span class="chip">Evaluated ${escapeHtml(m.date)}</span>` : "",
    `<span class="chip ${m.exitCode === 0 ? "live" : ""}">Gate exit ${escapeHtml(String(m.exitCode))}</span>`,
  ].filter(Boolean).join("\n");

  const kpis = m.isPlugin ? `<div class="kpis">
    <div class="kpi accent-pass"><div class="k">Checks passed</div><div class="v">${m.counts.passedHeadline}<small>/${m.counts.total}</small></div><div class="n">non-failing checks</div></div>
    <div class="kpi"><div class="k">Tier earned</div><div class="v">${escapeHtml(m.tierEarnedName)}</div><div class="n">${escapeHtml(TIER_SUB[m.tierEarned] ?? "")}</div></div>
    <div class="kpi accent-fail"><div class="k">Blockers</div><div class="v">${m.counts.fail}</div><div class="n">${m.blockers.map((b) => escapeHtml(b.reqId)).join(", ") || "none"}</div></div>
    <div class="kpi accent-warn"><div class="k">Advisory warnings</div><div class="v">${m.counts.warn}</div><div class="n">${m.rows.filter((r) => r.status === "WARN").map((r) => escapeHtml(r.reqId)).join(", ") || "none"}</div></div>
    <div class="kpi ${m.exitCode === 0 ? "accent-pass" : "accent-fail"}"><div class="k">Gate exit code</div><div class="v">${m.exitCode}</div><div class="n">${m.exitCode === 0 ? "declared tier satisfied" : "gate fails"}</div></div>
  </div>` : "";

  const meters = m.isPlugin ? `<div class="meters">${m.tiers.map((t) => `<div class="meter"><div class="mtop"><span class="mname"><span class="dotc ${t.cls}"></span>${t.name}</span><span class="mfrac">${t.satisfied} / ${t.total}</span></div><div class="track"><div class="fill ${t.cls}" style="width:${Math.round((t.satisfied / t.total) * 100)}%"></div></div></div>`).join("")}</div>` : "";

  const climb = m.isPlugin
    ? `<div class="climb">${m.blockers.length ? `<b>Climb to ${escapeHtml(m.nextTierName)}:</b> ${m.blockers.length} requirement(s) remain - ${m.blockers.map((b) => `<b>${escapeHtml(b.reqId)}</b>`).join(", ")}. See the burndown in section 06.` : `<b>No blockers:</b> the declared tier is fully satisfied.`}</div>`
    : "";

  const verdict = m.isPlugin ? `<div class="verdictcard">
    <div class="lockup"><div class="seal ${sealCls}"><div><div class="tier">${escapeHtml(m.tierEarnedName)}</div><div class="tlbl">${escapeHtml(TIER_SUB[m.tierEarned] ?? "")}</div></div></div>
    <div class="vtext"><div class="ve">Verdict</div><div class="vg">Earns ${escapeHtml(m.tierEarnedName)}</div><div class="vsub">${m.declaredTier ? `Declared ${escapeHtml(TIER_SUB[m.declaredTier] ?? m.declaredTier)}; ${m.tierEarned === m.declaredTier ? "matches its declared tier" : "graded against its declared tier"}` : "No askit tier declared; not graded against the tier ladder"}.</div></div></div>
    ${climb}${meters}</div>` : `<div class="verdictcard"><div class="lockup"><div class="seal"><div><div class="tier" style="font-size:13px">Component</div></div></div><div class="vtext"><div class="ve">Scope</div><div class="vg">Single component</div><div class="vsub">Graded by rule; a lone component has no tier.</div></div></div></div>`;

  const masthead = `<header class="masthead" id="s01"><div class="wrap">
    <div class="mh-top">${chips}</div>
    <div class="mh-grid">
      <div class="mh-id"><h1>${escapeHtml(m.subject)}</h1><div class="vv">${m.version ? "version " + escapeHtml(m.version) : "version unspecified"}${m.isPlugin ? " &nbsp;/&nbsp; declared tier: " + escapeHtml(m.declaredTier ?? "none declared") : ""}</div>
      <p class="desc">Whole-library tier-compliance evaluation against the Advanced Skill Library Standard. Rendered from the one deterministic report object; the verdict is the gate's.</p>${kpis}</div>
      ${verdict}
    </div></div></header>`;

  // 02 exec
  // Mirror the Markdown declLine guard (line ~234): NEVER fall back to a tier name when declaredTier is
  // null. That was the ADR 0038 defect - the verdict card was fixed there; this exec body was not.
  const htmlDeclLine = m.declaredTier
    ? `${escapeHtml(m.subject)} declares the <b>${escapeHtml(TIER_NAME[m.declaredTier] ?? m.declaredTier)} (${escapeHtml(TIER_SUB[m.declaredTier] ?? m.declaredTier)})</b> tier and earns <b>${escapeHtml(m.tierEarnedName)}</b>`
    : `${escapeHtml(m.subject)} declares no askit tier, so it is not graded against the tier ladder; the objective checks are reported on their own terms`;
  const execBody = m.isPlugin
    ? `<div class="aside"><h4>How to read this report</h4><p>The colored matrix above is the whole verdict in one glance: every check is a chip, color-coded pass / fail / warn / not-applicable, grouped by tier. The tier is decided by a deterministic gate with a real exit code, not by opinion. Everything below expands that picture.</p></div>
      <p>${htmlDeclLine}. Of the ${m.counts.total} checks in the spine, ${m.counts.passedHeadline} do not fail (${m.counts.pass} pass, ${m.counts.warn} warn, ${m.counts.na} not applicable) and ${m.counts.fail} fail. The deterministic gate exits ${m.exitCode}.</p>
      <p>${m.blockers.length ? `${m.blockers.length} requirement(s) block ${escapeHtml(m.nextTierName)}: ${m.blockers.map((b) => escapeHtml(b.reqId)).join(", ")}. Section 06 orders the climb; section 07 gives a copy-paste fix for each.` : "No requirement blocks the declared tier; the library satisfies its claimed grade outright."}</p>
      ${m.counts.warn ? `<p>${m.counts.warn} advisory warning(s) surfaced (${m.rows.filter((r) => r.status === "WARN").map((r) => escapeHtml(r.reqId)).join(", ")}); they do not gate but are worth folding in.</p>` : ""}`
    : `<p>${escapeHtml(m.subject)} is a single component, graded by rule rather than by tier. ${m.counts.fail} error(s) and ${m.counts.warn} warning(s) were found across the component-level checks.</p>`;

  // 03 what was evaluated
  const idCells = [["Subject", m.subject], ["Version", m.version ?? "(unspecified)"]];
  if (m.isPlugin) idCells.push(["Declared tier", m.declaredTier ? `${TIER_SUB[m.declaredTier] ?? m.declaredTier} (${TIER_NAME[m.declaredTier] ?? m.declaredTier})` : "none declared"]);
  if (m.agentTargets) idCells.push(["Agent targets", m.agentTargets.join(", ")]);
  if (m.prefix) idCells.push(["Prefix", m.prefix]);
  if (m.profile) idCells.push(["Grading profile", m.profile]);
  const idstrip = `<div class="idstrip">${idCells.map(([k, v]) => `<div class="ic"><div class="ick">${escapeHtml(k)}</div><div class="icv">${escapeHtml(v)}</div></div>`).join("")}</div>`;
  const inv = componentInventory(m.components, m.componentDetails);
  const invTable = inv.length
    ? `<div class="tablecard"><table><thead><tr><th>Component</th><th style="width:100px">Type</th><th style="width:90px">Version</th><th style="width:90px">Size</th><th style="width:120px">Budget</th><th>Emission targets</th></tr></thead><tbody>${inv.map((c) => `<tr><td><span class="cn">${escapeHtml(c.name)}</span></td><td>${escapeHtml(c.type)}</td><td>${escapeHtml(c.version ?? "")}</td><td>${c.sizeBytes != null ? escapeHtml(`${c.sizeBytes} B`) : ""}</td><td>${escapeHtml(c.budget)}</td><td>${escapeHtml(c.emissionTargets)}</td></tr>`).join("")}</tbody></table></div>`
    : `<p>No component inventory was provided on the report object.</p>`;

  // 04 methodology
  const adv = (m.reportType === "review" && m.review) ? m.review : (m.reportType === "behavioral" && m.behavioral) ? m.behavioral : null;
  const methodStamp = adv
    ? `<div class="aside" style="margin-top:14px"><h4>Advisory provenance</h4><p>This report carries an advisory ${escapeHtml(m.reportType)} layer generated by <b>${escapeHtml(adv.model)}</b> (effort ${escapeHtml(adv.effort)}, ${escapeHtml(adv.date)}). The advisory layer is judgment over sampled inputs: it is clearly labeled, and it never changes the deterministic grade or the gate exit code.</p></div>`
    : "";
  const methodBody = `<div class="guarantees">
    <div class="gtile bronze"><div class="gt">Layer 1 - Conformance</div><p><b>Decides the tier.</b> The portable Node gate runs every check with a real exit code, no model in the loop. Re-run <code>node scripts/check.mjs .</code> to reproduce it.</p></div>
    <div class="gtile silver"><div class="gt">Layer 2 - Behavioral</div><p><b>Advisory only.</b> A skill is run against its eval set; results are evidence and never decide a gate result.</p></div>
    <div class="gtile gold"><div class="gt">Layer 3 - Review</div><p><b>Advisory only.</b> A qualitative pass over scoping and design; it informs the insights, it does not move the badge.</p></div></div>
    <h3>Status legend</h3>
    <div class="legend"><span><span class="badge b-pass"><span class="dot pass"></span>Pass</span> requirement met</span><span><span class="badge b-fail"><span class="dot fail"></span>Fail</span> blocks the tier</span><span><span class="badge b-warn"><span class="dot warn"></span>Warn</span> advisory</span><span><span class="badge b-na"><span class="dot na"></span>N/A</span> vacuous pass</span></div>
    <div class="aside" style="margin-top:18px"><h4>Confidence and limitations</h4><p>Conformance findings are exact and reproducible: the same gate on the same commit yields the same result. ${vacuousPasses(m).length ? `Vacuous passes (${vacuousPasses(m).map(escapeHtml).join(", ")}) mean there was nothing to validate, not that a feature was exercised.` : ""}</p></div>${methodStamp}`;

  // 05 ledger + 06 climb (plugin only)
  const ledgerSection = m.isPlugin
    ? htmlSection("s05", "05", "Tier compliance - evidence ledger", `One row per requirement, all ${m.counts.total} itemized and grouped by tier. Every non-pass carries a why-it-matters note.`, htmlLedger(m))
    : htmlSection("s05", "05", "Tier compliance", "A single component is graded by rule, not by tier; the per-tier ledger does not apply.", `<p>Component-level findings appear in the improvement path below.</p>`);

  const climbBody = m.isPlugin && m.blockers.length
    ? `<div class="worklist">${m.blockers.map((b) => `<div class="wlitem"><div class="ord"></div><div class="wmeta"><h4><span class="wid">${escapeHtml(b.reqId)}</span>${escapeHtml(metaFor(b.reqId).why ? b.message.split(";")[0] : b.message)}</h4><div class="wd">${escapeHtml(b.message)}</div></div><div class="eff"><small>Effort</small>${escapeHtml(b.effort || "")}</div></div>`).join("")}</div><p style="margin-top:14px;font-size:13.5px;color:var(--ink-soft)">After these, re-run <code>node scripts/check.mjs .</code>; the ${escapeHtml(m.nextTierName ?? "next")} tier should clear.</p>`
    : `<p>No blockers: the declared tier is satisfied. There is nothing to climb.</p>`;
  const climbSection = (m.reportType === "migration" && m.migration)
    ? htmlSection("s06", "06", "The climb / burndown", `The staged ladder from ${TIER_NAME[m.migration.currentTier] ?? m.migration.currentTier} to ${TIER_NAME[m.migration.targetTier] ?? m.migration.targetTier}.`, htmlMigrationLadderBody(m))
    : m.isPlugin
    ? htmlSection("s06", "06", "The climb / burndown", m.blockers.length ? `Exactly what blocks ${m.nextTierName}, ordered as a worklist.` : "No blockers; the declared tier is satisfied.", climbBody)
    : htmlSection("s06", "06", "The climb / burndown", "Not applicable to a single component.", `<p>A component carries no tier, so there is no climb.</p>`);

  // 07 improvement
  const impLead = (m.reportType === "migration" && m.migration)
    ? "The staged plan, one copy-paste prompt per blocker, ordered by stage."
    : "One card per gap: the issue, priority and effort, and a copy-paste prompt that drives the matching askit builder and re-runs the gate.";
  const impBody = (m.reportType === "migration" && m.migration)
    ? htmlMigrationPlanBody(m)
    : m.improvements.length
    ? m.improvements.map((c) => `<div class="imp"><div class="top"><span class="rtag ${c.status === "FAIL" ? "gold" : "warn"}">${escapeHtml(c.reqId)}</span><h4>${escapeHtml(c.id)}</h4><span class="pill ${c.status === "FAIL" ? "p-high" : "p-med"}">Priority ${c.priority.toLowerCase()}</span>${c.effort ? `<span class="pill">${escapeHtml(c.effort)}</span>` : ""}</div><div class="ifgrid"><b>Issue:</b> ${escapeHtml(c.message)}</div>${c.fixPrompt ? `<div class="prompt"><span class="lbl">Copy-paste prompt</span><button class="copy" type="button">Copy</button><span class="ptext">${escapeHtml(c.fixPrompt)}</span></div>` : ""}</div>`).join("")
    : `<p>No action required; nothing failed or warned.</p>`;

  // 08 insights
  const insBody = m.insights && m.insights.length
    ? m.insights.map((s, i) => `<div class="insight"><div class="ic">${String(i + 1).padStart(2, "0")}</div><div><p>${escapeHtml(s)}</p></div></div>`).join("")
    : `<div class="aside"><h4>No insights in a conformance report</h4><p>Insights are produced by the advisory review layer (askit-reviewer), which a deterministic conformance report does not run. Run review mode to populate this section; a conformance report does not fabricate qualitative notes.</p></div>`;
  const insLead = m.insights && m.insights.length ? "Qualitative observations from the advisory review layer." : "None for a deterministic conformance report.";

  // 09 sources
  const firedModules = [...new Set(m.rows.filter((r) => r.status === "FAIL" || r.status === "WARN").map((r) => r.module))];
  const refItems = [`<li><span class="tag">CHECK</span><span><span class="ck">scripts/check.mjs</span> - the portable deterministic gate (<code>node scripts/check.mjs .</code>); its exit code drives the verdict.</span></li>`];
  for (const mod of firedModules) refItems.push(`<li><span class="tag">MODULE</span><span><span class="ck">${escapeHtml(mod)}</span> - the check behind a non-pass row above.</span></li>`);
  if (m.standard) refItems.push(`<li><span class="tag">CLAUSE</span><span><span class="ck">Standard v${escapeHtml(m.standard)}</span> - the ${m.counts.total}-check spine and the Bronze / Silver / Gold tier definitions.</span></li>`);
  refItems.push(`<li><span class="tag">FILE</span><span><span class="ck">library.json</span> - the subject identity (name, version, tier, agent-targets, prefix).</span></li>`);

  // 10 metadata
  const metaItems = [
    ["Subject", `${m.subject}${m.version ? " v" + m.version : ""}`],
    ["Standard version", m.standard ? "v" + m.standard : "(unspecified)"],
    ["Spine", `${m.counts.total} checks`],
  ];
  if (m.isPlugin) { metaItems.push(["Declared tier", m.declaredTier ?? "none declared"]); metaItems.push(["Grade earned", `${m.tierEarnedName} (${TIER_SUB[m.tierEarned] ?? m.tierEarned})`]); }
  if (m.profile) metaItems.push(["Grading profile", m.profile]);
  if (m.mode) metaItems.push(["Verdict mode", m.mode]);
  metaItems.push(["Evaluator", "askit-evaluate (renderer)"]);
  metaItems.push(["Gate exit code", String(m.exitCode)]);
  metaItems.push(["Evaluated", m.date]);
  metaItems.push(["Checks", `${m.counts.pass} PASS / ${m.counts.fail} FAIL / ${m.counts.warn} WARN / ${m.counts.na} N/A`]);
  const metaBody = `<div class="panel"><div class="meta-grid">${metaItems.map(([k, v]) => `<div><span class="mk">${escapeHtml(k)}</span><span class="mv">${escapeHtml(v)}</span></div>`).join("")}</div></div>
    <h3>Status legend</h3><div class="legend"><span><span class="badge b-pass"><span class="dot pass"></span>Pass</span> requirement met</span><span><span class="badge b-fail"><span class="dot fail"></span>Fail</span> blocks the tier</span><span><span class="badge b-warn"><span class="dot warn"></span>Warn</span> advisory</span><span><span class="badge b-na"><span class="dot na"></span>N/A</span> vacuous pass</span></div>
    <p class="footnote">Generated by the askit-evaluate report renderer. The conformance layer is deterministic and reproducible; re-run <code>node scripts/check.mjs .</code> to reproduce every finding. This report adds no judgment and does not change the verdict.</p>`;

  const toc = `<nav id="toc">
    <a href="#s01"><span class="ix">01</span><span>Verdict</span></a>
    <a href="#matrix"><span class="ix">--</span><span>Status matrix</span></a>
    <a href="#s02"><span class="ix">02</span><span>Executive summary</span></a>
    <a href="#s03"><span class="ix">03</span><span>What was evaluated</span></a>
    <a href="#s04"><span class="ix">04</span><span>Methodology and scope</span></a>
    <a href="#s05"><span class="ix">05</span><span>Tier compliance ledger</span></a>
    <a href="#s06"><span class="ix">06</span><span>The climb / burndown</span></a>
    <a href="#s07"><span class="ix">07</span><span>Improvement path</span></a>
    <a href="#s08"><span class="ix">08</span><span>Insights</span></a>
    <a href="#s09"><span class="ix">09</span><span>Evidence and sources</span></a>
    <a href="#s10"><span class="ix">10</span><span>Report metadata</span></a>
    <a href="#s11"><span class="ix">11</span><span>Per-check glossary</span></a>${(m.advisoryFindings && m.advisoryFindings.length) ? `\n    <a href="#s12"><span class="ix">12</span><span>Advisory</span></a>` : ""}${m.health ? `\n    <a href="#s13"><span class="ix">13</span><span>Health</span></a>` : ""}
  </nav>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(m.subject)}${m.version ? " " + escapeHtml(m.version) : ""} - Skill Library Evaluation</title>
<style>${STYLE}</style>
</head>
<body>
<div class="toolbar"><button onclick="window.print()" title="Print or save as PDF">Print / Save PDF</button></div>
<div class="shell">
  <aside class="rail">
    <div class="mark"><div class="glyph">AS</div><div class="nm">agent-skills-toolkit<small>askit-evaluate</small></div></div>
    <div class="railhead">Report Sections</div>
    ${toc}
    <div class="railnote">Conformance is deterministic and reproducible; re-run the gate to confirm. This renderer adds no judgment.</div>
  </aside>
  <main class="content">
    ${masthead}
    ${m.reportType === "release" && m.release ? htmlReleaseReadiness(m) : ""}${htmlAdvisoryBand(m)}${htmlMatrix(m)}
    <div class="wrap">
      ${htmlSection("s02", "02", "Executive summary", "A derived, plain-language read of the deterministic result.", execBody)}
      ${htmlSection("s03", "03", "What was evaluated", "The subject identity, then the component inventory.", idstrip + invTable)}
      ${htmlSection("s04", "04", "Methodology and scope", "Three layers, kept separate so the verdict stays honest. Only the deterministic gate decides the tier.", methodBody)}
      ${ledgerSection}
      ${climbSection}
      ${htmlSection("s07", "07", "Improvement path", impLead, impBody)}
      ${htmlSection("s08", "08", "Insights", insLead, insBody)}
      ${htmlSection("s09", "09", "Evidence and sources", "Citations grounding the findings: the check module, Standard clause, or subject file.", `<ul class="refs">${refItems.join("")}</ul>`)}
      ${htmlSection("s10", "10", "Report metadata", "Provenance for this evaluation, plus the legend.", metaBody)}
      ${htmlSection("s11", "11", "Per-check glossary", `Why each of the ${m.counts.total} checks matters, in one line - a plain-language reference for every row above. For what each check actually verifies, see the Standard and the checks reference.`, htmlGlossary(m))}${htmlAdvisorySection(m) ? `\n      ${htmlAdvisorySection(m)}` : ""}${htmlHealthSection(m) ? `\n      ${htmlHealthSection(m)}` : ""}
    </div>
  </main>
</div>
<script>${SCRIPT}</script>
</body>
</html>
`;
}

// ============================ MARKETPLACE (the collection report, ADR 0039) ============================
//
// The sixth report type, and the one whose SUBJECT is not a plugin. It is factored as its own model and
// its own two renderers rather than threaded through deriveModel, because the two share almost no
// vocabulary: a collection has no spine rows, no tier ladder of its own, and no climb, and forcing it
// through the plugin model would either invent those or fill them with nulls the plugin renderers then
// have to guard. It DOES share the style block, the escaping, and the page shell, which is what keeps
// the two looking like one product. This factoring is also why the five existing golden snapshots are
// untouched by this release: the plugin path is not modified, only dispatched around.

/** The one view-model both collection renderers project. Pure. */
function deriveCollectionModel(report, opts = {}) {
  const members = (report.members ?? []).map((m) => ({
    ...m,
    label: m.name ?? `plugins[${m.index}]`,
    // A member without a tier has no level to declare or to earn, so its cells carry its result instead.
    declaredName: m.noTier ? "no tier" : m.declaredTier ? (TIER_SUB[m.declaredTier] ?? m.declaredTier) : "none declared",
    earnedName: m.gradingError ? `No result: ${m.gradingError}` : m.couldNotRunBecause ? `Could not run: ${m.couldNotRunBecause}` : m.noTier ? resultWord(m.result, m.warns) : m.earnedTier ? (TIER_SUB[m.earnedTier] ?? m.earnedTier) : "-",
    statusLabel: m.gradingError ? "NOT CHECKED" : m.status === "resolved" ? (m.failsOwnClaim ? "FAILS" : "OK") : m.status === "not-graded" ? "NOT GRADED" : "UNRESOLVABLE",
    // A member whose check threw has no counts. Three zeros would read as a clean member.
    counts: m.status === "resolved" && !m.gradingError ? [m.errors, m.warns, m.standardDebt].map(String) : ["-", "-", "-"],
  }));
  return {
    // No member has a tier any more (ADR 0067), so the tier columns and the sentences about levels never print.
    anyTier: false,
    scope: "marketplace",
    command: commandOf(report),
    commandFolder: commandFolder(report),
    subject: report.catalogue?.name ?? folderOf(report),
    version: report.catalogue?.version ?? null,
    owner: report.catalogue?.owner ?? null,
    target: report.target,
    verdict: report.verdict,
    coverage: report.coverage ?? { graded: 0, total: 0, notGraded: 0, unresolvable: 0 },
    members,
    findings: report.findings ?? [],
    summary: report.summary ?? { errors: 0, warns: 0, failingMembers: [], tierDistribution: {} },
    advisory: report.advisory ?? { triggerSurface: [], commandSkillDivergence: [], contentLineage: [] },
    searchRoots: report.searchRoots ?? [],
    profile: report.profile ?? null,
    mode: report.mode ?? null,
    date: opts.date ?? "",
    exitCode: opts.exitCode ?? (report.verdict === "red" ? 1 : 0),
    reportType: "marketplace",
  };
}

const shortSha = (s) => (typeof s === "string" && s.length >= 7 ? s.slice(0, 7) : "-");

/**
 * The disclosure sentence, printed on every collection report in every format, never conditionally.
 * A run answers "what would the next re-pin grade", not "what do installers get", and a reader who
 * skims the pin columns can still over-read a green unless the limit is stated in words.
 */
const COLLECTION_LIMIT_NOTE =
  "This run graded the LOCAL CHECKOUT of each member it could resolve, not the tree at the registry pin. " +
  "Remote fetch-at-sha is deferred (ADR 0039, question 1). The pin, entry version and graded sha below are " +
  "shown for every member, including the ones where they agree, so agreement is never inferred from silence.";

function renderCollectionMarkdown(report, opts = {}) {
  const m = deriveCollectionModel(report, opts);
  const out = [];
  out.push(`# ${inert(m.subject)} - Collection Evaluation`);
  out.push("");
  out.push(`> Marketplace-scope evaluation of the ${m.coverage.total}-member catalogue${m.version ? ` (catalogue v${inert(m.version)})` : ""}. ${m.anyTier ? "Each member is graded at ITS OWN declared tier and ITS OWN Standard pin; the collection is red if any member fails its own claim, or if the catalogue itself is broken." : "Each member is checked with the core rules and the house rules IT CHOSE, at ITS OWN Standard pin; the collection is red if any member fails, or if the catalogue itself is broken."}`);
  out.push("");

  out.push("## 01 Verdict");
  out.push("");
  out.push(`**Collection verdict: ${m.verdict.toUpperCase()}. Graded ${m.coverage.graded} of ${m.coverage.total} member(s)${m.coverage.notGraded ? `, ${m.coverage.notGraded} not graded` : ""}${m.coverage.unresolvable ? `, ${m.coverage.unresolvable} unresolvable` : ""}. ${m.summary.errors} collection error(s), ${m.summary.warns} collection warning(s). Exit code ${m.exitCode}.**`);
  out.push("");
  if (m.verdict === "unknown") {
    out.push("> **UNKNOWN is not a pass.** This catalogue lists members but none of them could be graded, so this run has no evidence to pass or fail on. Clone the members, pass `--members <dir>`, or map them explicitly in `askit.marketplace.json` at the catalogue root. If every entry is genuinely unreachable, the catalogue is undeliverable and that is the finding.");
    out.push("");
  }
  if (m.summary.failingMembers?.length) {
    out.push(m.anyTier
      ? `Members failing their own declared claim: **${m.summary.failingMembers.map((n) => inert(n)).join(", ")}**. A member fails its own claim when its own gate would fail; no collection-level tier expectation is invented for anybody.`
      : `Members that fail: **${m.summary.failingMembers.map((n) => inert(n)).join(", ")}**. A graded member is listed here exactly when its own check, run with the same options, would not pass.${m.mode === "published-verdict" ? " In the published-verdict mode, a member's own waivers of core rules do not count." : ""}`);
    out.push("");
  }
  out.push(`> ${COLLECTION_LIMIT_NOTE}`);
  out.push("");

  out.push("## 02 Member ledger");
  out.push("");
  out.push(inertTable(
    ["Member", "Status", ...(m.anyTier ? ["Declares", "Earns"] : ["Result"]), "Errors", "Warns", "Standard debt", "Entry version", "Pin", "Graded sha", "Divergence"],
    m.members.map((x) => [
      x.label, x.statusLabel,
      ...(m.anyTier ? [x.status === "resolved" ? x.declaredName : "-"] : []),
      x.status === "resolved" ? x.earnedName : "-",
      ...x.counts,
      x.entryVersion ?? "-",
      shortSha(x.pinSha), shortSha(x.gradedSha),
      x.status !== "resolved" ? "-" : x.diverged ? "DIVERGED" : x.pinSha && x.gradedSha ? "in sync" : "not comparable",
    ])
  ));
  out.push("");
  out.push("**Standard debt** counts the findings held below their severity by that member's own Standard pin - either because the check did not exist at that pin, or because a tightening has not reached it yet. It is what makes green-by-an-old-pin visible rather than flattering.");
  out.push("");
  const retired = m.members.filter((x) => x.tierRetirementNotice);
  if (retired.length) {
    out.push("### Members that still have a `tier`");
    out.push("");
    for (const x of retired) out.push(`- **${inert(x.label)}**: ${x.tierRetirementNotice}`);
    out.push("");
  }
  const warned = m.members.filter((x) => x.settingWarnings);
  if (warned.length) {
    out.push("### Warnings about a member's `askit.config.json`");
    out.push("");
    out.push("They are about the configuration and not about the plugin, and the result above does not count them.");
    out.push("");
    for (const x of warned) for (const w of x.settingWarnings) out.push(`- **${inert(x.label)}**: ${inert(w)}`);
    out.push("");
  }
  const notResolved = m.members.filter((x) => x.status !== "resolved");
  if (notResolved.length) {
    out.push("### Members not graded, and why");
    out.push("");
    out.push("An **unresolvable** entry is a defect in the catalogue and reds the collection: an installer following it receives nothing. A member **not graded** is a gap in this machine, not in the artifact, and never reds.");
    out.push("");
    for (const x of notResolved) out.push(`- **${inert(x.label)}** (${x.statusLabel}, source kind ${inert(x.sourceKind ?? "unrecognized")}): ${inert(x.reason ?? "")}`);
    out.push("");
  }

  out.push("## 03 Collection findings");
  out.push("");
  if (m.findings.length === 0) {
    out.push("No cross-member findings. The catalogue parses, every entry resolves or is honestly reported, no two members collide on a component name, and every entry version agrees with its member's own manifest.");
  } else {
    out.push("These are the defects that exist only BETWEEN members. No member's own gate reports any of them.");
    out.push("");
    out.push(inertTable(["Severity", "Class", "Finding"], m.findings.map((f) => [f.severity, f.check, f.message])));
  }
  out.push("");

  out.push("## 04 Advisory (never affects the verdict)");
  out.push("");
  out.push("Deterministic, but not conformance facts. Nothing in this section can move the collection verdict or the exit code.");
  out.push("");
  out.push(`- **Cross-member trigger-surface overlap:** ${m.advisory.triggerSurface.length ? m.advisory.triggerSurface.map((r) => `${inert(r.a)} / ${inert(r.b)} (${r.similarity})`).join("; ") : "none above threshold"}`);
  out.push(`- **Command-versus-skill divergence:** ${m.advisory.commandSkillDivergence.length ? m.advisory.commandSkillDivergence.map((r) => `${inert(r.member)}: ${inert(r.name)}`).join("; ") : "none"}`);
  out.push(`- **Content lineage between members:** ${m.advisory.contentLineage.length ? m.advisory.contentLineage.map((r) => inert(r.copies.join(" = "))).join("; ") : "none"}`);
  out.push("");

  out.push("## 05 Report metadata");
  out.push("");
  out.push(inertTable(["Field", "Value"], [
    ["Catalogue", m.subject],
    ["Catalogue version", m.version ?? "(unspecified)"],
    ["Owner", m.owner ?? "(unspecified)"],
    ["Root", m.target],
    ["Member search roots", m.searchRoots.join(", ") || "(none)"],
    ...(m.anyTier ? [["Tier distribution (graded members)", Object.entries(m.summary.tierDistribution ?? {}).map(([k, v]) => `${TIER_SUB[k] ?? k}: ${v}`).join(", ") || "(none graded)"]] : []),
    ["Grading profile", m.profile ?? "(default)"],
    ["Verdict mode", m.mode ?? "(default)"],
    ["Aggregation rule", "self-consistency worst-member (ADR 0039)"],
    ["Evaluated", m.date],
    ["Exit code", String(m.exitCode)],
  ]));
  out.push("");
  out.push(`To repeat the run on the same checkouts, run \`${m.command}\` in ${m.commandFolder}.`);
  out.push("");
  return out.join("\n");
}

function renderCollectionHtml(report, opts = {}) {
  const m = deriveCollectionModel(report, opts);
  // Anything that is not an outright green is styled as a non-pass. "unknown" (no member could be
  // graded) must never render in the same visual register as a pass; a reader scanning colour is
  // exactly who the zero-coverage green would have misled.
  const red = m.verdict !== "green";
  const chips = [
    `<span class="chip">Collection Evaluation</span>`,
    m.version ? `<span class="chip">Catalogue v${escapeHtml(m.version)}</span>` : "",
    m.date ? `<span class="chip">Evaluated ${escapeHtml(m.date)}</span>` : "",
    `<span class="chip ${red ? "" : "live"}">Exit ${escapeHtml(String(m.exitCode))}</span>`,
  ].filter(Boolean).join("\n");

  const kpis = `<div class="kpis">
    <div class="kpi ${red ? "accent-fail" : "accent-pass"}"><div class="k">Collection verdict</div><div class="v">${escapeHtml(m.verdict.toUpperCase())}</div><div class="n">${m.verdict === "unknown" ? "no member could be graded" : "self-consistency worst-member"}</div></div>
    <div class="kpi"><div class="k">Coverage</div><div class="v">${m.coverage.graded}<small>/${m.coverage.total}</small></div><div class="n">members graded</div></div>
    <div class="kpi accent-fail"><div class="k">Members that fail</div><div class="v">${m.summary.failingMembers?.length ?? 0}</div><div class="n">${(m.summary.failingMembers ?? []).map((n) => escapeHtml(n)).join(", ") || "none"}</div></div>
    <div class="kpi accent-warn"><div class="k">Collection findings</div><div class="v">${m.summary.errors + m.summary.warns}</div><div class="n">${m.summary.errors} error, ${m.summary.warns} warn</div></div>
    <div class="kpi"><div class="k">Unresolvable entries</div><div class="v">${m.coverage.unresolvable}</div><div class="n">broken catalogue entries</div></div>
  </div>`;

  const verdictCard = `<div class="verdictcard">
    <div class="lockup"><div class="seal ${red ? "" : "gold"}"><div><div class="tier" style="font-size:15px">${escapeHtml(m.verdict.toUpperCase())}</div><div class="tlbl">collection</div></div></div>
    <div class="vtext"><div class="ve">Verdict</div><div class="vg">${m.verdict === "unknown" ? "No member could be graded, so this run has no evidence to pass or fail on. This is not a green." : m.verdict === "red" ? "At least one member fails, or the catalogue is broken" : "Every graded member passes"}</div>
    <div class="vsub">Graded ${m.coverage.graded} of ${m.coverage.total} member(s)${m.coverage.notGraded ? `; ${m.coverage.notGraded} not graded (absent locally or remote-only source)` : ""}${m.coverage.unresolvable ? `; ${m.coverage.unresolvable} unresolvable entr${m.coverage.unresolvable === 1 ? "y" : "ies"}` : ""}.</div></div></div></div>`;

  const masthead = `<header class="masthead" id="s01"><div class="wrap">
    <div class="mh-top">${chips}</div>
    <div class="mh-grid">
      <div class="mh-id"><h1>${escapeHtml(m.subject)}</h1><div class="vv">${m.version ? "catalogue version " + escapeHtml(m.version) : "catalogue version unspecified"}${m.owner ? " &nbsp;/&nbsp; " + escapeHtml(m.owner) : ""}</div>
      <p class="desc">${m.anyTier ? "Marketplace-scope evaluation. Every member is graded at its own declared tier and its own Standard pin; the collection is red if any member fails its own claim, or if the catalogue itself is undeliverable." : "Marketplace-scope evaluation. Every member is checked with the core rules and the house rules it chose, at its own Standard pin; the collection is red if any member fails, or if the catalogue itself is undeliverable."}</p>${kpis}</div>
      ${verdictCard}
    </div></div></header>`;

  const ledger = `<div class="tablecard"><table>
    <thead><tr><th>Member</th><th>Status</th>${m.anyTier ? "<th>Declares</th><th>Earns</th>" : "<th>Result</th>"}<th>Err</th><th>Warn</th><th>Debt</th><th>Entry ver</th><th>Pin</th><th>Graded</th><th>Divergence</th></tr></thead>
    <tbody>${m.members.map((x) => `<tr>
      <td><span class="cn">${escapeHtml(x.label)}</span></td>
      <td><span class="badge ${x.statusLabel === "OK" ? "b-pass" : x.statusLabel === "NOT GRADED" ? "b-na" : "b-fail"}">${escapeHtml(x.statusLabel)}</span></td>${m.anyTier ? `
      <td>${escapeHtml(x.status === "resolved" ? x.declaredName : "-")}</td>` : ""}
      <td>${escapeHtml(x.status === "resolved" ? x.earnedName : "-")}</td>
      ${x.counts.map((c) => `<td>${escapeHtml(c)}</td>`).join("\n      ")}
      <td>${escapeHtml(x.entryVersion ?? "-")}</td>
      <td><code>${escapeHtml(shortSha(x.pinSha))}</code></td>
      <td><code>${escapeHtml(shortSha(x.gradedSha))}</code></td>
      <td>${escapeHtml(x.status !== "resolved" ? "-" : x.diverged ? "DIVERGED" : x.pinSha && x.gradedSha ? "in sync" : "not comparable")}</td>
    </tr>`).join("")}</tbody></table></div>
    <div class="aside" style="margin-top:14px"><h4>What the columns mean</h4><p><b>Standard debt</b> counts findings held below their severity by that member's own Standard pin, whether the check postdates the pin or a tightening has not reached it yet: green-by-an-old-pin, made visible. <b>Pin</b> is what the catalogue advertises; <b>Graded</b> is the checkout this run actually read. They are shown for every member, including the ones where they agree.</p></div>`;

  const retired = m.members.filter((x) => x.tierRetirementNotice);
  const retiredBody = retired.length
    ? `<div class="aside" style="margin-top:14px"><h4>Members that still have a <code>tier</code></h4><ul class="refs">${retired.map((x) => `<li><span class="tag">TIER</span><span><span class="ck">${escapeHtml(x.label)}</span> - ${escapeHtml(x.tierRetirementNotice)}</span></li>`).join("")}</ul></div>`
    : "";
  const warned = m.members.filter((x) => x.settingWarnings);
  const warnedBody = warned.length
    ? `<div class="aside" style="margin-top:14px"><h4>Warnings about a member's <code>askit.config.json</code></h4><p>They are about the configuration and not about the plugin, and the result above does not count them.</p><ul class="refs">${warned.flatMap((x) => x.settingWarnings.map((w) => `<li><span class="tag">SETTING</span><span><span class="ck">${escapeHtml(x.label)}</span> - ${escapeHtml(w)}</span></li>`)).join("")}</ul></div>`
    : "";
  const notResolved = m.members.filter((x) => x.status !== "resolved");
  const notResolvedBody = notResolved.length
    ? `<div class="aside"><h4>Two failures wear the word "unresolved", and only one is a red</h4><p>An <b>unresolvable</b> entry is a defect in the catalogue: an installer following it receives nothing, so it reds the collection. A member <b>not graded</b> is a gap in this machine rather than in the artifact, and never reds.</p></div>
       <ul class="refs">${notResolved.map((x) => `<li><span class="tag">${escapeHtml(x.statusLabel)}</span><span><span class="ck">${escapeHtml(x.label)}</span> - ${escapeHtml(x.reason ?? "")}</span></li>`).join("")}</ul>`
    : `<p>Every catalogue entry resolved to a member on this machine.</p>`;

  const findingsBody = m.findings.length
    ? `<div class="tablecard"><table><thead><tr><th style="width:90px">Severity</th><th style="width:260px">Class</th><th>Finding</th></tr></thead><tbody>${m.findings.map((f) => `<tr><td><span class="badge ${f.severity === "error" ? "b-fail" : "b-warn"}">${escapeHtml(f.severity)}</span></td><td><span class="ck">${escapeHtml(f.check)}</span></td><td>${escapeHtml(f.message)}</td></tr>`).join("")}</tbody></table></div>`
    : `<p>No cross-member findings. The catalogue parses, every entry resolves or is honestly reported, no two members collide on a component name, and every entry version agrees with its member's own manifest.</p>`;

  const advisoryBody = `<div class="aside"><h4>Advisory, and structurally unable to change the verdict</h4><p>These analyses are deterministic - they are string comparisons, not judgments - but they are not conformance facts, so they are namespaced away from the findings the verdict reads.</p></div>
    <ul class="refs">
      <li><span class="tag">TRIGGER</span><span>Cross-member trigger-surface overlap: ${m.advisory.triggerSurface.length ? m.advisory.triggerSurface.map((r) => `<span class="ck">${escapeHtml(r.a)}</span> / <span class="ck">${escapeHtml(r.b)}</span> (${escapeHtml(String(r.similarity))})`).join("; ") : "none above threshold"}</span></li>
      <li><span class="tag">SHAPE</span><span>Command-versus-skill divergence: ${m.advisory.commandSkillDivergence.length ? m.advisory.commandSkillDivergence.map((r) => `<span class="ck">${escapeHtml(r.member)}: ${escapeHtml(r.name)}</span>`).join("; ") : "none"}</span></li>
      <li><span class="tag">LINEAGE</span><span>Content lineage between members: ${m.advisory.contentLineage.length ? m.advisory.contentLineage.map((r) => `<span class="ck">${escapeHtml(r.copies.join(" = "))}</span>`).join("; ") : "none"}</span></li>
    </ul>`;

  const metaItems = [
    ["Catalogue", `${m.subject}${m.version ? " v" + m.version : ""}`],
    ["Root", m.target],
    ["Member search roots", m.searchRoots.join(", ") || "(none)"],
    ...(m.anyTier ? [["Tier distribution", Object.entries(m.summary.tierDistribution ?? {}).map(([k, v]) => `${TIER_SUB[k] ?? k}: ${v}`).join(", ") || "(none graded)"]] : []),
    ["Aggregation rule", "self-consistency worst-member (ADR 0039)"],
    ["Grading profile", m.profile ?? "(default)"],
    ["Verdict mode", m.mode ?? "(default)"],
    ["Evaluated", m.date],
    ["Exit code", String(m.exitCode)],
  ];
  const metaBody = `<div class="panel"><div class="meta-grid">${metaItems.map(([k, v]) => `<div><span class="mk">${escapeHtml(k)}</span><span class="mv">${escapeHtml(v)}</span></div>`).join("")}</div></div>
    <p class="footnote">Generated by the askit-evaluate collection renderer. To repeat the run on the same checkouts, run <code>${escapeHtml(m.command)}</code> in ${m.commandFolder}. This renderer adds no judgment and does not change the verdict.</p>`;

  const toc = `<nav id="toc">
    <a href="#s01"><span class="ix">01</span><span>Verdict</span></a>
    <a href="#s02"><span class="ix">02</span><span>Member ledger</span></a>
    <a href="#s03"><span class="ix">03</span><span>Not graded, and why</span></a>
    <a href="#s04"><span class="ix">04</span><span>Collection findings</span></a>
    <a href="#s05"><span class="ix">05</span><span>Advisory</span></a>
    <a href="#s06"><span class="ix">06</span><span>Report metadata</span></a>
  </nav>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(m.subject)} - Collection Evaluation</title>
<style>${STYLE}</style>
</head>
<body>
<div class="toolbar"><button onclick="window.print()" title="Print or save as PDF">Print / Save PDF</button></div>
<div class="shell">
  <aside class="rail">
    <div class="mark"><div class="glyph">AS</div><div class="nm">agent-skills-toolkit<small>marketplace scope</small></div></div>
    <div class="railhead">Report Sections</div>
    ${toc}
    <div class="railnote">A collection verdict aggregates per-member verdicts the gate already computed. It grades local checkouts, not the registry pins.</div>
  </aside>
  <main class="content">
    ${masthead}
    <div class="wrap">
      ${htmlSection("s01b", "--", "What this run actually graded", "Stated in words, not left to the pin columns alone.", `<div class="aside"><h4>Scope of this verdict</h4><p>${escapeHtml(COLLECTION_LIMIT_NOTE)}</p></div>`)}
      ${htmlSection("s02", "02", "Member ledger", "One row per catalogue entry, with the pin columns shown unconditionally.", ledger + warnedBody + retiredBody)}
      ${htmlSection("s03", "03", "Not graded, and why", "The difference between a broken artifact and an incomplete workstation.", notResolvedBody)}
      ${htmlSection("s04", "04", "Collection findings", "Defects that exist only between members; no member's own gate reports these.", findingsBody)}
      ${htmlSection("s05", "05", "Advisory", "Deterministic, and structurally unable to move the verdict.", advisoryBody)}
      ${htmlSection("s06", "06", "Report metadata", "Provenance for this evaluation.", metaBody)}
    </div>
  </main>
</div>
<script>${SCRIPT}</script>
</body>
</html>
`;
}

export { renderMarkdown, renderHtml, deriveModel, deriveCollectionModel, renderCollectionMarkdown, renderCollectionHtml };
