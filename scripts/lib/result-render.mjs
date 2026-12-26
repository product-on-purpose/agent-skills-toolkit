// what-it-is:   the evaluation-report renderer (ADR 0067)
// what-it-does: turns the one evaluate.mjs report object into Markdown or a self-contained HTML page that states
//               a result, the core and house rules behind it, and every rule that did not run
// why:          the older renderer is built around a ladder of levels, and it now draws only a report file that an
//               older version wrote. Every report this toolkit writes comes here
// used-by:      scripts/lib/report-render.mjs (renderMarkdown and renderHtml dispatch here on `verdict`)
import { mdCodeSpan } from "./md-escape.mjs";
import { metaFor } from "./report-meta.mjs";
import { provenanceByReq } from "./registry.mjs";
import { checkCommand, claimsEdition, NO_EDITION_CLAIMED, RESULT, RESULT_SCOPE_SENTENCE, resultWord, RULES_URL, SHORT_PROFILE_NAMES, withCheckCommand } from "./run-result.mjs";
import { TIER_NAME } from "./tier.mjs";
import {
  basename, componentInventory, effSev, escapeHtml, escapeMd, healthBandText, healthMeasurementText,
  htmlAdvisoryBand, htmlReleaseReadiness, htmlSection, mdTable, SCRIPT, STYLE,
} from "./report-shared.mjs";

// For text that the plugin wrote, or a model that read the plugin. escapeMd stops raw HTML and extra table
// columns, but an image or a link is still live Markdown after it, and a viewer loads an image without asking.
// Every form of either needs a "]" with "(", "[" or ":" right behind it, so that is what gets escaped, and at the
// end of the text too, where our own words follow. Other brackets, such as a "[SAFE]" label, stay readable. A
// bare address may still become a link: it shows where it goes, and it loads nothing. escapeMd doubles the
// backslashes first, so the text cannot bring its own to undo this.
const inert = (s) => escapeMd(String(s ?? "").replace(/&/g, "&amp;")).replace(/\](?=[([:]|$)/g, "\\]");
const inertTable = (head, rows) => [mdTable(head, []), ...rows.map((cells) => `| ${cells.map(inert).join(" | ")} |`)].join("\n");

// One row per possible outcome of a rule, in the order a reader cares about. `css` names the badge and matrix
// styles the shared page already has. The outcomes themselves are the ones `checks[]` publishes.
const OUTCOMES = [
  { outcome: "fail", label: "FAIL", noun: "failed", css: "fail", meaning: "The rule found an error. This makes the result Fail." },
  { outcome: "warn", label: "WARN", noun: "warned", css: "warn", meaning: "The rule found something worth fixing. It does not change the result to Fail." },
  { outcome: "waived-by-pin", label: "HELD BACK", noun: "held back by the pinned edition", css: "warn", meaning: "The rule is newer or stricter than the Standard edition this plugin pins, so its finding only warns." },
  { outcome: "pass", label: "PASS", noun: "passed", css: "pass", meaning: "The rule ran and found nothing." },
  { outcome: "not-applicable", label: "N/A", noun: "not applicable", css: "na", meaning: "There is nothing here for the rule to check. This is not evidence that the feature works." },
  { outcome: "not-run", label: "NOT RUN", noun: "not run", css: "na", meaning: "The rule was not switched on, or it does not apply to this kind of target. It is never counted as passed." },
];
const byOutcome = new Map(OUTCOMES.map((o) => [o.outcome, o]));

const PLAN_HEAD = ["Level", "Rule", "Finding", "Effort"];
const PLAN_NOTE = "The failing rules, in the order of the old levels up to the one that was asked for. Levels are retired, so no rule needs a level. What to fix, below, has a prompt for each.";

const REPORT_TYPES = {
  migration: "Plan by level",
  release: "Release-readiness assessment",
  review: "Rule check plus review (advisory)",
  behavioral: "Rule check plus behavioral evidence (advisory)",
};

// A plugin without a library.json has no declared inventory, so its components come from disk alone.
function inventoryOf(lib, details) {
  if (lib?.components) return componentInventory(lib.components, details);
  const byKind = {};
  for (const d of details) (byKind[`${d.type}s`] ??= []).push({ name: d.name });
  return componentInventory(byKind, details);
}

/** Build one view-model from the report object and opts, so both formats project the same numbers. Pure. */
export function deriveResultModel(report, opts = {}) {
  const lib = opts.library ?? null;
  const provenance = provenanceByReq();
  const waived = [];
  const rows = (report.checks ?? []).map(({ reqId, id, outcome }) => {
    const findings = (report.byRule?.[reqId] ?? []).filter((f) => effSev(f) !== "off");
    const live = findings.filter((f) => !f.suppressed);
    // A rule that did not run has no waivers to report: its findings were never asked for.
    if (outcome !== "not-run") for (const f of findings) if (f.suppressed) waived.push({ reqId, message: f.message, file: f.file ?? null, reason: f.suppressionReason });
    const lead = live.find((f) => effSev(f) === "error") ?? live.find((f) => effSev(f) === "warn") ?? null;
    const notices = (key) => [...new Set(live.map((f) => f[key]).filter(Boolean))];
    const meta = metaFor(reqId, { noTier: true });
    return {
      ...byOutcome.get(outcome), reqId, id, house: provenance.get(reqId) === "house",
      message: lead?.message ?? null, file: lead?.file ?? null, count: live.length,
      module: `checks/${lead?.check ?? id}.mjs`,
      capNotices: notices("migrationNotice"), trustNotices: notices("trustNotice"),
      why: meta.why, effort: meta.effort,
      // A path is one line here whatever the file is called: the prompt goes inside a code fence, and a name with
      // line breaks in it could close that fence and write the rest of the report.
      fixPrompt: withCheckCommand(lead?.file ? meta.fixPrompt.replace(/<component>/g, () => lead.file.replace(/[\r\n\u2028\u2029]+/g, " ")) : meta.fixPrompt, report),
    };
  });

  const ran = (r) => r.outcome !== "not-run";
  const groups = [
    { title: "Core rules", rows: rows.filter((r) => !r.house && ran(r)) },
    { title: "House rules switched on", rows: rows.filter((r) => r.house && ran(r)) },
  ].filter((g) => g.rows.length > 0);

  // Every outcome that occurs, and only those. The counts add up to the number of rules by construction,
  // because each rule carries exactly one outcome.
  const counts = OUTCOMES.map((o) => ({ ...o, count: rows.filter((r) => r.outcome === o.outcome).length })).filter((o) => o.count > 0);
  const countOf = (outcome) => counts.find((c) => c.outcome === outcome)?.count ?? 0;

  const command = checkCommand(report);
  const order = ["fail", "warn", "waived-by-pin"];
  // Warnings about the plugin only, as in the verdict. `summary.warns` also counts the ones about askit.config.json.
  const warns = (report.findings ?? []).filter((f) => !f.operator && !f.suppressed && effSev(f) === "warn").length;
  return {
    isSkill: report.scope === "component",
    subject: lib?.name ?? basename(report.target),
    version: lib?.version ?? null,
    verdict: report.verdict,
    result: report.result,
    notice: report.tierRetirementNotice ?? null,
    command,
    // The plan of --report=migration, as table rows. A level whose rules all pass keeps its row, so the reader sees
    // that it was looked at.
    plan: report.migration ? report.migration.stages.flatMap(({ tier, blockers }) => blockers.length
      ? blockers.map((b) => [TIER_NAME[tier], b.reqId, b.message, b.effort ?? ""])
      : [[TIER_NAME[tier], "", "Nothing to fix.", ""]]) : null,
    word: resultWord(report.result, warns),
    edition: claimsEdition({ data: lib }) ? `v${lib.standard}` : null,
    agentTargets: Array.isArray(lib?.["agent-targets"]) ? lib["agent-targets"] : null,
    prefix: lib?.prefix ?? null,
    inventory: inventoryOf(lib, Array.isArray(report.components) ? report.components : []),
    profile: SHORT_PROFILE_NAMES[report.profile] ?? report.profile ?? null,
    mode: report.mode ?? null,
    date: opts.date ?? "",
    exitCode: opts.exitCode ?? 0,
    reportType: report.reportType ?? opts.reportType ?? "conformance",
    release: report.release ?? null,
    // The advisory blocks come from a model, so an incomplete one must degrade and not crash the render.
    review: report.review ? { model: report.review.model ?? "", effort: report.review.effort ?? "", date: report.review.date ?? "", findings: Array.isArray(report.review.findings) ? report.review.findings : [] } : null,
    behavioral: report.behavioral ? { model: report.behavioral.model ?? "", effort: report.behavioral.effort ?? "", date: report.behavioral.date ?? "", cases: Array.isArray(report.behavioral.cases) ? report.behavioral.cases : [], summary: report.behavioral.summary ?? { fired: 0, missed: 0, behaviorPass: 0, behaviorFail: 0 } } : null,
    insights: Array.isArray(report.insights) ? report.insights : [],
    // What is wrong with the run itself, as opposed to the plugin. For a folder that is neither a plugin nor
    // a skill there is no spine at all, and its one finding is the whole story.
    runProblems: (report.findings ?? []).filter((f) => (f.operator || report.scope === "unknown") && effSev(f) !== "off"),
    rows, groups, counts, countOf, waived,
    notRun: rows.filter((r) => !ran(r)),
    toFix: order.flatMap((o) => rows.filter((r) => r.outcome === o)),
    advisoryFindings: Array.isArray(report.advisoryFindings) ? report.advisoryFindings : [],
    health: report.health ?? null,
  };
}

const countsSentence = (m) => m.counts.length === 0 ? "No rule ran." : `Of ${m.rows.length} rules: ${m.counts.map((c) => `${c.count} ${c.noun}`).join(", ")}.`;
const listRules = (rows) => rows.map((r) => `${r.reqId} (${r.id})`).join(", ");

/** The rows of the "Report details" table, shared by both formats. */
function detailRows(m) {
  return [
    ["Subject", m.subject],
    ["Version", m.version ?? "not stated"],
    ["Report type", REPORT_TYPES[m.reportType] ?? "Rule check"],
    ["Result", m.word],
    ["Exit code", String(m.exitCode)],
    ["Standard", m.edition ? `edition ${m.edition}` : NO_EDITION_CLAIMED],
    ...(m.agentTargets ? [["Agent targets", m.agentTargets.join(", ")]] : []),
    ...(m.prefix ? [["Prefix", m.prefix]] : []),
    ...(m.profile ? [["Profile", m.profile]] : []),
    ...(m.mode ? [["Mode", m.mode]] : []),
    ["Evaluated", m.date],
    ["Evaluator", "askit-evaluate"],
  ];
}

function evidence(r) {
  if (r.outcome === "pass") return "No finding.";
  if (r.outcome === "not-applicable") return "Nothing here to check.";
  return `${r.message ?? "Finding raised."}${r.count > 1 ? ` (and ${r.count - 1} more)` : ""}`;
}

// ============================ MARKDOWN ============================

export function renderResultMarkdown(report, opts = {}) {
  const m = deriveResultModel(report, opts);
  const out = [];
  const add = (...lines) => { for (const l of lines) out.push(l, ""); };
  let n = 0; // numbered as they are written, because several sections appear only when they have content
  const section = (title, ...lines) => add(`## ${String(++n).padStart(2, "0")} ${title}`, ...lines);

  add(`# ${inert(m.subject)} - Rule Check`, `**${m.verdict}**`, `${RESULT_SCOPE_SENTENCE} [What each rule checks](${RULES_URL}).`);
  if (m.notice) add(m.notice);

  if (m.runProblems.length) {
    add("## Problems with this run", "These are about the command or the configuration, not about the content that was checked.");
    add(m.runProblems.map((f) => `- [${effSev(f)}] ${inert(f.message)}`).join("\n"));
  }

  if (m.reportType === "release" && m.release) {
    const rel = m.release;
    add("## Release readiness", `**Verdict: ${rel.goNoGo.toUpperCase()} for release.**`, inertTable(["Gate", "Result"], [
      ["Go / no-go", rel.goNoGo.toUpperCase()],
      ["Gate exit code", `${rel.gateExit}${rel.gateExit === 0 ? " (clean)" : " (fails)"}`],
      ["Version consistency", `${rel.versionConsistency.ok ? "OK" : "MISMATCH"}: ${rel.versionConsistency.detail}`],
      ["Release notes", rel.notesPresent ? "present" : "missing"],
      ["Notes summary", rel.summary ?? "not stated"],
    ]));
  }
  if (m.reportType === "review" && m.review) {
    const rev = m.review;
    add("## Review (advisory)",
      `**Advisory layer, generated by ${inert(rev.model)} (effort ${inert(rev.effort)}, ${inert(rev.date)}). This is judgment over sampled inputs. It never changes the result or the exit code.**`,
      inertTable(["Area", "Severity", "Provenance", "Finding"], rev.findings.map((f) => [f.area, f.severity, f.provenance, f.message])));
  } else if (m.reportType === "behavioral" && m.behavioral) {
    const bh = m.behavioral;
    add("## Behavioral evidence (advisory)",
      `**Advisory layer, generated by ${inert(bh.model)} (effort ${inert(bh.effort)}, ${inert(bh.date)}). This is evidence over sampled cases. It never changes the result or the exit code.**`,
      `Summary: ${inert(bh.summary.fired)} fired, ${inert(bh.summary.missed)} missed, ${inert(bh.summary.behaviorPass)} behavior pass, ${inert(bh.summary.behaviorFail)} behavior fail.`,
      inertTable(["Kind", "Case", "Expected", "Observed", "Verdict"], bh.cases.map((c) => [c.kind, c.id, c.expected, c.observed, c.verdict])));
  }

  section("Summary", countsSentence(m));
  if (m.toFix.length) add(inertTable(["Rule", "Outcome", "Finding"], m.toFix.map((r) => [`${r.reqId} ${r.id}`, r.label, evidence(r)])));
  if (m.plan) section("Plan by level", PLAN_NOTE, inertTable(PLAN_HEAD, m.plan));

  section("What was checked", inertTable(["Property", "Value"], detailRows(m)));
  if (m.inventory.length) {
    add(inertTable(["Component", "Type", "Version", "Size", "Budget (lines/max)", "Emission targets"],
      m.inventory.map((c) => [c.name, c.type, c.version ?? "", c.sizeBytes != null ? `${c.sizeBytes} B` : "", c.budget, c.emissionTargets])));
  }

  section("The rules");
  for (const g of m.groups) {
    add(`### ${g.title} (${g.rows.length})`, inertTable(["Rule", "Outcome", "Evidence"], g.rows.map((r) => [`${r.reqId} ${r.id}`, r.label, `${evidence(r)} Module: ${r.module}.`])));
    for (const r of g.rows) {
      for (const n of r.capNotices) add(`> Severity held back for ${r.reqId}: ${inert(n)}`);
      // A code span and not an escape pass: the notice quotes the subject's own words into a report about it.
      for (const n of r.trustNotices) add(`> Published-verdict trust action for ${r.reqId}: ${mdCodeSpan(n)}`);
    }
  }
  if (m.notRun.length) add(`### Rules not run (${m.notRun.length})`, `${listRules(m.notRun)}.`);
  if (m.waived.length) {
    add(`### Waived findings (${m.waived.length})`, "This plugin's own configuration waived these. They do not count as errors or warnings.",
      inertTable(["Rule", "Finding", "File", "Reason given"], m.waived.map((w) => [w.reqId, w.message, w.file ?? "", w.reason ?? "no reason given"])));
  }

  section("What to fix");
  if (!m.toFix.length) add("Nothing failed or warned.");
  for (const r of m.toFix) {
    add(`### ${r.reqId} - ${r.id} (${r.label})`, `- Finding: ${inert(evidence(r))}\n- Why it matters: ${r.why}${r.effort ? `\n- Effort: ${r.effort}.` : ""}`);
    if (r.fixPrompt) add("```text\n" + r.fixPrompt + "\n```");
  }

  if (m.insights.length) section("Insights (advisory)", m.insights.map((s, i) => `${i + 1}. ${inert(s)}`).join("\n"));

  section("How to read this report",
    "The rule check is deterministic: no model takes part, and `" + m.command + "` reproduces it. Core rules cover plain defects and documented runtime limits. House rules are conventions that a plugin or whoever runs the check switches on.",
    mdTable(["Outcome", "Meaning"], OUTCOMES.map((o) => [o.label, o.meaning])));

  if (m.rows.length) section("Why each rule matters", mdTable(["Rule", "Kind", "Why it matters"], m.rows.map((r) => [`${r.reqId} ${r.id}`, r.house ? "House" : "Core", r.why])));

  if (m.advisoryFindings.length) {
    section("Advisory (informational)", `**${m.advisoryFindings.length} deterministic advisory finding(s) (ADV1 to ADV4). They never change the result, the error count or the exit code.**`,
      inertTable(["ADV ID", "Provenance", "Finding", "File"], m.advisoryFindings.map((f) => [f.advisoryId ?? "", f.provenance ?? "", f.message ?? "", f.file ?? ""])));
  }
  if (m.health) {
    section("Health (informational)", "**Five categories computed from measured signals only, never from a model. They sit beside the result and never change it (ADR 0063). A band is shown only once its category is calibrated.**",
      mdTable(["Category", "State", "Components", "Measurement", "Band"], Object.entries(m.health.categories).map(([name, c]) => [name, c.state, c.componentCount != null ? String(c.componentCount) : "", healthMeasurementText(c), healthBandText(name, c)])));
  }
  return out.join("\n");
}

// ============================ HTML ============================

const badge = (r) => `<span class="badge b-${r.css}"><span class="dot ${r.css}"></span>${escapeHtml(r.label)}</span>`;
const card = (head, rows) => `<div class="tablecard"><table><thead><tr>${head.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr></thead><tbody>${rows.map((cells) => `<tr>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;

function matrix(m) {
  const cells = (rows) => rows.map((r) => `<a class="cell s-${r.css}" href="#row-${r.reqId}"><span class="cst"></span><span class="cid">${escapeHtml(r.reqId)}</span><span class="cnm">${escapeHtml(r.id)}</span></a>`).join("\n");
  const groups = [...m.groups, ...(m.notRun.length ? [{ title: "Rules not run", rows: m.notRun }] : [])]
    .map((g) => `<div class="mx-tier"><div class="th"><span class="tname">${escapeHtml(g.title)}</span><span class="tcount">${g.rows.length}</span></div><div class="mx-grid">${cells(g.rows)}</div></div>`).join("\n");
  const legend = m.counts.map((c) => `<span><i class="swatch sw-${c.css}"></i> ${escapeHtml(c.label)} ${c.count}</span>`).join("");
  return `<section class="matrixzone" id="matrix"><div class="wrap"><div class="barhead"><h2>All ${m.rows.length} rules</h2><span class="hint">${escapeHtml(countsSentence(m))}</span></div>
  <div class="mx-legend">${legend}</div>
  ${groups}</div></section>`;
}

function ruleRows(rows) {
  return rows.map((r) => {
    const cls = { fail: " is-fail", warn: " is-warn", na: " is-na" }[r.css] ?? "";
    const why = r.css === "fail" || r.css === "warn" ? `<div class="why${r.css === "warn" ? " warn" : ""}"><b>Why it matters</b>${escapeHtml(r.why)}</div>` : "";
    const notices = r.capNotices.map((n) => `<div class="why warn"><b>Severity held back</b>${escapeHtml(n)}</div>`).join("")
      + r.trustNotices.map((n) => `<div class="why warn"><b>Published-verdict trust action</b>${escapeHtml(n)}</div>`).join("");
    const file = r.file ? ` <span class="src">${escapeHtml(r.file)}</span>` : "";
    const text = r.outcome === "not-run" ? "This rule did not run." : evidence(r);
    return `<div class="lrow${cls}" id="row-${r.reqId}"><div class="lst"><span class="rid">${escapeHtml(r.reqId)}</span><span class="rname">${escapeHtml(r.id)}</span>${badge(r)}</div><div class="lbody"><p class="ev">${escapeHtml(text)}${file} <span class="src">${escapeHtml(r.module)}</span></p>${notices}${why}</div></div>`;
  }).join("\n");
}

export function renderResultHtml(report, opts = {}) {
  const m = deriveResultModel(report, opts);
  const tone = m.result === RESULT.PASS ? (m.word === "Pass" ? "pass" : "warn") : "fail";
  const seal = { pass: "#3a9a68,#1f6f47", warn: "#d3a034,#96690f", fail: "#c4574f,#8d2b25" }[tone];

  const chips = [
    `<span class="chip">Rule Check</span>`,
    `<span class="chip">${m.edition ? `Standard ${escapeHtml(m.edition)}` : escapeHtml(NO_EDITION_CLAIMED)}</span>`,
    m.date ? `<span class="chip">Evaluated ${escapeHtml(m.date)}</span>` : "",
    `<span class="chip ${m.exitCode === 0 ? "live" : ""}">Exit code ${escapeHtml(String(m.exitCode))}</span>`,
  ].filter(Boolean).join("\n");

  const kpis = `<div class="kpis">${m.counts.map((c) => `
    <div class="kpi${c.css === "na" ? "" : ` accent-${c.css}`}"><div class="k">${escapeHtml(c.label)}</div><div class="v">${c.count}<small>/${m.rows.length}</small></div><div class="n">rules ${escapeHtml(c.noun)}</div></div>`).join("")}
  </div>`;

  const masthead = `<header class="masthead" id="s01"><div class="wrap">
    <div class="mh-top">${chips}</div>
    <div class="mh-grid">
      <div class="mh-id"><h1>${escapeHtml(m.subject)}</h1><div class="vv">${m.version ? "version " + escapeHtml(m.version) : m.isSkill ? "a single skill" : "version not stated"}</div>
      <p class="desc">${escapeHtml(RESULT_SCOPE_SENTENCE)}</p>${m.notice ? `<p class="desc">${escapeHtml(m.notice)}</p>` : ""}${kpis}</div>
      <div class="verdictcard"><div class="lockup"><div class="seal" style="background:linear-gradient(160deg,${seal})"><div><div class="tier" style="font-size:15px">${escapeHtml(m.word)}</div></div></div>
      <div class="vtext"><div class="ve">Result</div><div class="vg">${escapeHtml(m.word)}</div><div class="vsub">${escapeHtml(m.verdict)}</div></div></div></div>
    </div></div></header>`;

  const sections = [];
  const section = (id, title, lead, body) => sections.push({ id, title, html: htmlSection(id, String(sections.length + 1).padStart(2, "0"), title, lead, body) });

  if (m.runProblems.length) {
    section("problems", "Problems with this run", "These are about the command or the configuration, not about the content that was checked.",
      `<ul class="refs">${m.runProblems.map((f) => `<li><span class="tag">${escapeHtml(effSev(f))}</span><span>${escapeHtml(f.message)}</span></li>`).join("")}</ul>`);
  }
  section("summary", "Summary", countsSentence(m), m.toFix.length
    ? card(["Rule", "Outcome", "Finding"], m.toFix.map((r) => [`<code>${escapeHtml(r.reqId)}</code> ${escapeHtml(r.id)}`, badge(r), escapeHtml(evidence(r))]))
    : `<p>${m.rows.length ? "Nothing failed or warned." : "No rule ran, so there is nothing to report about the content."}</p>`);
  if (m.plan) section("plan", "Plan by level", PLAN_NOTE, card(PLAN_HEAD, m.plan.map((row) => row.map((c) => escapeHtml(c)))));

  const inventory = m.inventory.length
    ? card(["Component", "Type", "Version", "Size", "Budget", "Emission targets"], m.inventory.map((c) => [`<span class="cn">${escapeHtml(c.name)}</span>`, escapeHtml(c.type), escapeHtml(c.version ?? ""), c.sizeBytes != null ? escapeHtml(`${c.sizeBytes} B`) : "", escapeHtml(c.budget), escapeHtml(c.emissionTargets)]))
    : "";
  section("checked", "What was checked", "The subject, how the check was configured, and its components.",
    `<div class="panel"><div class="meta-grid">${detailRows(m).map(([k, v]) => `<div><span class="mk">${escapeHtml(k)}</span><span class="mv">${escapeHtml(v)}</span></div>`).join("")}</div></div>${inventory}`);

  if (m.rows.length) {
    const groups = m.groups.map((g) => `<h3>${escapeHtml(g.title)} (${g.rows.length})</h3><div class="ledger">${ruleRows(g.rows)}</div>`).join("");
    const notRun = m.notRun.length ? `<h3>Rules not run (${m.notRun.length})</h3><div class="ledger">${ruleRows(m.notRun)}</div>` : "";
    const waived = m.waived.length
      ? `<h3>Waived findings (${m.waived.length})</h3><p>This plugin's own configuration waived these. They do not count as errors or warnings.</p>${card(["Rule", "Finding", "File", "Reason given"], m.waived.map((w) => [escapeHtml(w.reqId), escapeHtml(w.message), escapeHtml(w.file ?? ""), escapeHtml(w.reason ?? "no reason given")]))}`
      : "";
    section("rules", "The rules", "One row for each rule, with exactly one outcome.", groups + notRun + waived);
    section("fix", "What to fix", "One card for each rule that failed or warned, with a prompt to copy.", m.toFix.length
      ? m.toFix.map((r) => `<div class="imp"><div class="top"><span class="rtag warn">${escapeHtml(r.reqId)}</span><h4>${escapeHtml(r.id)}</h4><span class="pill ${r.outcome === "fail" ? "p-high" : "p-med"}">${escapeHtml(r.label)}</span>${r.effort ? `<span class="pill">${escapeHtml(r.effort)}</span>` : ""}</div><div class="ifgrid"><b>Finding:</b> ${escapeHtml(evidence(r))}</div>${r.fixPrompt ? `<div class="prompt"><span class="lbl">Copy-paste prompt</span><button class="copy" type="button">Copy</button><span class="ptext">${escapeHtml(r.fixPrompt)}</span></div>` : ""}</div>`).join("")
      : `<p>Nothing failed or warned.</p>`);
  }
  if (m.insights.length) {
    section("insights", "Insights (advisory)", "Observations from the advisory review layer. They never change the result.",
      m.insights.map((s, i) => `<div class="insight"><div class="ic">${String(i + 1).padStart(2, "0")}</div><div><p>${escapeHtml(s)}</p></div></div>`).join(""));
  }
  section("reading", "How to read this report", "The rule check is deterministic: no model takes part.",
    `<p>Core rules cover plain defects and documented runtime limits. House rules are conventions that a plugin or whoever runs the check switches on. Re-run <code>${escapeHtml(m.command)}</code> to reproduce every row, and see <a href="${RULES_URL}">what each rule checks</a>.</p>
    ${card(["Outcome", "Meaning"], OUTCOMES.map((o) => [badge(o), escapeHtml(o.meaning)]))}`);
  if (m.rows.length) {
    section("why", "Why each rule matters", "One line for each rule.",
      `<div class="glossary">${card(["Rule", "Kind", "Why it matters"], m.rows.map((r) => [`<code>${escapeHtml(r.reqId)}</code> ${escapeHtml(r.id)}`, r.house ? "House" : "Core", escapeHtml(r.why)]))}</div>`);
  }
  if (m.advisoryFindings.length) {
    section("advisories", "Advisory (informational)", `${m.advisoryFindings.length} deterministic advisory finding(s) (ADV1 to ADV4). They never change the result, the error count or the exit code.`,
      card(["ADV ID", "Provenance", "Finding", "File"], m.advisoryFindings.map((f) => [`<span class="cn">${escapeHtml(f.advisoryId ?? "")}</span>`, escapeHtml(f.provenance ?? ""), escapeHtml(f.message ?? ""), f.file ? `<span class="src">${escapeHtml(f.file)}</span>` : ""])));
  }
  if (m.health) {
    section("health", "Health (informational)", "Five categories computed from measured signals only (ADR 0063). They sit beside the result and never change it.",
      card(["Category", "State", "Components", "Measurement", "Band"], Object.entries(m.health.categories).map(([name, c]) => [`<span class="cn">${escapeHtml(name)}</span>`, escapeHtml(c.state), escapeHtml(String(c.componentCount ?? "")), escapeHtml(healthMeasurementText(c)), escapeHtml(healthBandText(name, c))])));
  }

  const toc = `<nav id="toc">
    <a href="#s01"><span class="ix">--</span><span>Result</span></a>${sections.map((s, i) => `
    <a href="#${s.id}"><span class="ix">${String(i + 1).padStart(2, "0")}</span><span>${escapeHtml(s.title)}</span></a>`).join("")}
  </nav>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(m.subject)}${m.version ? " " + escapeHtml(m.version) : ""} - Rule Check</title>
<style>${STYLE}</style>
</head>
<body>
<div class="toolbar"><button onclick="window.print()" title="Print or save as PDF">Print / Save PDF</button></div>
<div class="shell">
  <aside class="rail">
    <div class="mark"><div class="glyph">AS</div><div class="nm">agent-skills-toolkit<small>askit-evaluate</small></div></div>
    <div class="railhead">Report Sections</div>
    ${toc}
    <div class="railnote">The rule check is deterministic and reproducible. This page adds no judgment.</div>
  </aside>
  <main class="content">
    ${masthead}
    ${m.reportType === "release" && m.release ? htmlReleaseReadiness(m) : ""}${htmlAdvisoryBand(m, { word: "result" })}${m.rows.length ? matrix(m) : ""}
    <div class="wrap">
      ${sections.map((s) => s.html).join("\n      ")}
    </div>
  </main>
</div>
<script>${SCRIPT}</script>
</body>
</html>
`;
}
