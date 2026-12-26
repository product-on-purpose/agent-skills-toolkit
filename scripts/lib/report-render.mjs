// what-it-is:   the entry point of the evaluation-report renderers, and the marketplace report
// what-it-does: sends a report object to the renderer for its scope, and turns the one about a marketplace into Markdown
//               or a self-contained HTML page
// why:          MD (PR review / agents), HTML (non-engineers), JSON, and terminal all derive from one object so they never diverge (E1)
// used-by:      scripts/evaluate.mjs (--format), the askit-evaluate skill
import { renderResultHtml, renderResultMarkdown } from "./result-render.mjs";
import { commandFolder, commandOf, exitCodeOf, RESULT, resultWord } from "./run-result.mjs";
import { escapeHtml, folderOf, htmlSeal, htmlSection, inert, mdTable, SCRIPT, STYLE, toneOf } from "./report-shared.mjs";

const isCollection = (report) => report?.scope === "marketplace";

export const renderMarkdown = (report, opts = {}) => (isCollection(report) ? renderCollectionMarkdown : renderResultMarkdown)(report, opts);
export const renderHtml = (report, opts = {}) => (isCollection(report) ? renderCollectionHtml : renderResultHtml)(report, opts);

// ============================ MARKETPLACE (the collection report, ADR 0039) ============================
//
// The one report whose SUBJECT is not a plugin. It has its own model and its own two renderers, because a collection has no
// rules and no fixes of its own: its rows are members. It shares the page style, the escaping and the page shell with
// result-render.mjs, which is what keeps the two looking like one product.

/**
 * The result of a collection report. A saved report of format 1 stated it as a colour, in the field that now holds the
 * sentence. A report with neither has no result, and must not read as a pass.
 */
const collectionResult = (report) =>
  report.result ?? { green: RESULT.PASS, red: RESULT.FAIL }[report.verdict] ?? RESULT.COULD_NOT_RUN;

/** The one view-model both collection renderers project. Pure. */
export function deriveCollectionModel(report, opts = {}) {
  const result = collectionResult(report);
  const summary = report.summary ?? { errors: 0, warns: 0, failingMembers: [] };
  const members = (report.members ?? []).map((m) => ({
    ...m,
    label: m.name ?? `plugins[${m.index}]`,
    // A member that was not checked has no result, and resultWord() would call that a pass.
    resultCell: m.gradingError ? `No result: ${m.gradingError}` : m.couldNotRunBecause ? `Could not run: ${m.couldNotRunBecause}` : m.result ? resultWord(m.result, m.warns) : "-",
    statusLabel: m.gradingError ? "NOT CHECKED" : m.status === "resolved" ? (m.failsOwnClaim ? "FAILS" : "OK") : m.status === "not-graded" ? "NOT GRADED" : "UNRESOLVABLE",
    // A member whose check threw has no counts. Three zeros would read as a clean member.
    counts: m.status === "resolved" && !m.gradingError ? [m.errors, m.warns, m.standardDebt].map(String) : ["-", "-", "-"],
  }));
  return {
    scope: "marketplace",
    command: commandOf(report),
    commandFolder: commandFolder(report),
    subject: report.catalogue?.name ?? folderOf(report),
    version: report.catalogue?.version ?? null,
    owner: report.catalogue?.owner ?? null,
    target: report.target,
    result,
    word: resultWord(result, summary.warns),
    coverage: report.coverage ?? { graded: 0, total: 0, notGraded: 0, unresolvable: 0 },
    members,
    findings: report.findings ?? [],
    summary,
    advisory: report.advisory ?? { triggerSurface: [], commandSkillDivergence: [], contentLineage: [] },
    searchRoots: report.searchRoots ?? [],
    profile: report.profile ?? null,
    mode: report.mode ?? null,
    date: opts.date ?? "",
    exitCode: opts.exitCode ?? report.exitCode ?? exitCodeOf(result),
    reportType: "marketplace",
  };
}

const shortSha = (s) => (typeof s === "string" && s.length >= 7 ? s.slice(0, 7) : "-");

/**
 * The disclosure sentence, printed on every collection report in every format, never conditionally.
 * A run answers "what would the next re-pin grade", not "what do installers get", and a reader who
 * skims the pin columns can still over-read a pass unless the limit is stated in words.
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
  out.push(`> Marketplace-scope evaluation of the ${m.coverage.total}-member catalogue${m.version ? ` (catalogue v${inert(m.version)})` : ""}. Each member is checked with the core rules and the house rules IT CHOSE, at ITS OWN Standard pin; the collection fails if any member fails, or if the catalogue itself is broken.`);
  out.push("");

  out.push("## 01 Verdict");
  out.push("");
  out.push(`**Collection verdict: ${m.word}. Graded ${m.coverage.graded} of ${m.coverage.total} member(s)${m.coverage.notGraded ? `, ${m.coverage.notGraded} not graded` : ""}${m.coverage.unresolvable ? `, ${m.coverage.unresolvable} unresolvable` : ""}. ${m.summary.errors} collection error(s), ${m.summary.warns} collection warning(s). Exit code ${m.exitCode}.**`);
  out.push("");
  if (m.result === RESULT.COULD_NOT_RUN) {
    out.push("> **Could not run is not a pass.** This catalogue lists members but none of them could be graded, so this run has no evidence to pass or fail on. Clone the members, pass `--members <dir>`, or map them explicitly in `askit.marketplace.json` at the catalogue root. If every entry is genuinely unreachable, the catalogue is undeliverable and that is the finding.");
    out.push("");
  }
  if (m.summary.failingMembers?.length) {
    out.push(`Members that fail: **${m.summary.failingMembers.map((n) => inert(n)).join(", ")}**. A graded member is listed here exactly when its own check, run with the same options, would not pass.${m.mode === "published-verdict" ? " In the published-verdict mode, a member's own waivers of core rules do not count." : ""}`);
    out.push("");
  }
  out.push(`> ${COLLECTION_LIMIT_NOTE}`);
  out.push("");

  out.push("## 02 Member ledger");
  out.push("");
  out.push(mdTable(
    ["Member", "Status", "Result", "Errors", "Warns", "Standard debt", "Entry version", "Pin", "Graded sha", "Divergence"],
    m.members.map((x) => [
      x.label, x.statusLabel,
      x.status === "resolved" ? x.resultCell : "-",
      ...x.counts,
      x.entryVersion ?? "-",
      shortSha(x.pinSha), shortSha(x.gradedSha),
      x.status !== "resolved" ? "-" : x.diverged ? "DIVERGED" : x.pinSha && x.gradedSha ? "in sync" : "not comparable",
    ])
  ));
  out.push("");
  out.push("**Standard debt** counts the findings held below their severity by that member's own Standard pin - either because the check did not exist at that pin, or because a tightening has not reached it yet. It is what makes a pass that rests on an old pin visible rather than flattering.");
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
    out.push("An **unresolvable** entry is a defect in the catalogue and fails the collection: an installer following it receives nothing. A member **not graded** is a gap in this machine, not in the artifact, and never fails it.");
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
    out.push(mdTable(["Severity", "Class", "Finding"], m.findings.map((f) => [f.severity, f.check, f.message])));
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
  out.push(mdTable(["Field", "Value"], [
    ["Catalogue", m.subject],
    ["Catalogue version", m.version ?? "(unspecified)"],
    ["Owner", m.owner ?? "(unspecified)"],
    ["Root", m.target],
    ["Member search roots", m.searchRoots.join(", ") || "(none)"],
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
  // A run that saw no member gets the tone of a failure, not of a pass: a reader who scans the colours is exactly
  // who a pass without evidence would mislead.
  const tone = toneOf(m.word);
  const chips = [
    `<span class="chip">Collection Evaluation</span>`,
    m.version ? `<span class="chip">Catalogue v${escapeHtml(m.version)}</span>` : "",
    m.date ? `<span class="chip">Evaluated ${escapeHtml(m.date)}</span>` : "",
    `<span class="chip ${m.exitCode === 0 ? "live" : ""}">Exit ${escapeHtml(String(m.exitCode))}</span>`,
  ].filter(Boolean).join("\n");

  const kpis = `<div class="kpis">
    <div class="kpi accent-${tone}"><div class="k">Collection verdict</div><div class="v words">${escapeHtml(m.word)}</div><div class="n">${m.result === RESULT.COULD_NOT_RUN ? "no member could be graded" : "self-consistency worst-member"}</div></div>
    <div class="kpi"><div class="k">Coverage</div><div class="v">${m.coverage.graded}<small>/${m.coverage.total}</small></div><div class="n">members graded</div></div>
    <div class="kpi accent-fail"><div class="k">Members that fail</div><div class="v">${m.summary.failingMembers?.length ?? 0}</div><div class="n">${(m.summary.failingMembers ?? []).map((n) => escapeHtml(n)).join(", ") || "none"}</div></div>
    <div class="kpi accent-warn"><div class="k">Collection findings</div><div class="v">${m.summary.errors + m.summary.warns}</div><div class="n">${m.summary.errors} error, ${m.summary.warns} warn</div></div>
    <div class="kpi"><div class="k">Unresolvable entries</div><div class="v">${m.coverage.unresolvable}</div><div class="n">broken catalogue entries</div></div>
  </div>`;

  const verdictCard = `<div class="verdictcard">
    <div class="lockup">${htmlSeal(m.word, "collection")}
    <div class="vtext"><div class="ve">Verdict</div><div class="vg">${m.result === RESULT.COULD_NOT_RUN ? "No member could be graded, so this run has no evidence to pass or fail on. This is not a pass." : m.result === RESULT.FAIL ? "At least one member fails, or the catalogue is broken" : "Every graded member passes"}</div>
    <div class="vsub">Graded ${m.coverage.graded} of ${m.coverage.total} member(s)${m.coverage.notGraded ? `; ${m.coverage.notGraded} not graded (absent locally or remote-only source)` : ""}${m.coverage.unresolvable ? `; ${m.coverage.unresolvable} unresolvable entr${m.coverage.unresolvable === 1 ? "y" : "ies"}` : ""}.</div></div></div></div>`;

  const masthead = `<header class="masthead" id="s01"><div class="wrap">
    <div class="mh-top">${chips}</div>
    <div class="mh-grid">
      <div class="mh-id"><h1>${escapeHtml(m.subject)}</h1><div class="vv">${m.version ? "catalogue version " + escapeHtml(m.version) : "catalogue version unspecified"}${m.owner ? " &nbsp;/&nbsp; " + escapeHtml(m.owner) : ""}</div>
      <p class="desc">Marketplace-scope evaluation. Every member is checked with the core rules and the house rules it chose, at its own Standard pin; the collection fails if any member fails, or if the catalogue itself is undeliverable.</p>${kpis}</div>
      ${verdictCard}
    </div></div></header>`;

  const ledger = `<div class="tablecard"><table>
    <thead><tr><th>Member</th><th>Status</th><th>Result</th><th>Err</th><th>Warn</th><th>Debt</th><th>Entry ver</th><th>Pin</th><th>Graded</th><th>Divergence</th></tr></thead>
    <tbody>${m.members.map((x) => `<tr>
      <td><span class="cn">${escapeHtml(x.label)}</span></td>
      <td><span class="badge ${x.statusLabel === "OK" ? "b-pass" : x.statusLabel === "NOT GRADED" ? "b-na" : "b-fail"}">${escapeHtml(x.statusLabel)}</span></td>
      <td>${escapeHtml(x.status === "resolved" ? x.resultCell : "-")}</td>
      ${x.counts.map((c) => `<td>${escapeHtml(c)}</td>`).join("\n      ")}
      <td>${escapeHtml(x.entryVersion ?? "-")}</td>
      <td><code>${escapeHtml(shortSha(x.pinSha))}</code></td>
      <td><code>${escapeHtml(shortSha(x.gradedSha))}</code></td>
      <td>${escapeHtml(x.status !== "resolved" ? "-" : x.diverged ? "DIVERGED" : x.pinSha && x.gradedSha ? "in sync" : "not comparable")}</td>
    </tr>`).join("")}</tbody></table></div>
    <div class="aside" style="margin-top:14px"><h4>What the columns mean</h4><p><b>Standard debt</b> counts findings held below their severity by that member's own Standard pin, whether the check postdates the pin or a tightening has not reached it yet: a pass that rests on an old pin, made visible. <b>Pin</b> is what the catalogue advertises; <b>Graded</b> is the checkout this run actually read. They are shown for every member, including the ones where they agree.</p></div>`;

  const retired = m.members.filter((x) => x.tierRetirementNotice);
  const retiredBody = retired.length
    ? `<div class="aside" style="margin-top:14px"><h4>Members that still have a <code>tier</code></h4><ul class="refs">${retired.map((x) => `<li><span class="tag">RETIRED</span><span><span class="ck">${escapeHtml(x.label)}</span> - ${escapeHtml(x.tierRetirementNotice)}</span></li>`).join("")}</ul></div>`
    : "";
  const warned = m.members.filter((x) => x.settingWarnings);
  const warnedBody = warned.length
    ? `<div class="aside" style="margin-top:14px"><h4>Warnings about a member's <code>askit.config.json</code></h4><p>They are about the configuration and not about the plugin, and the result above does not count them.</p><ul class="refs">${warned.flatMap((x) => x.settingWarnings.map((w) => `<li><span class="tag">SETTING</span><span><span class="ck">${escapeHtml(x.label)}</span> - ${escapeHtml(w)}</span></li>`)).join("")}</ul></div>`
    : "";
  const notResolved = m.members.filter((x) => x.status !== "resolved");
  const notResolvedBody = notResolved.length
    ? `<div class="aside"><h4>Two failures wear the word "unresolved", and only one fails the collection</h4><p>An <b>unresolvable</b> entry is a defect in the catalogue: an installer following it receives nothing, so it fails the collection. A member <b>not graded</b> is a gap in this machine rather than in the artifact, and never fails it.</p></div>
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
