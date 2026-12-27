import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { evaluateMarketplace, formatMarketplaceReport } from "../../scripts/lib/marketplace/evaluate-marketplace.mjs";
import { formatReport } from "../../scripts/evaluate.mjs";
import { renderMarkdown, renderHtml, deriveCollectionModel } from "../../scripts/lib/report-render.mjs";
import { renderBanner, withBanner } from "../../scripts/gen-family-registry.mjs";
import { assertNoDashes, assertSelfContainedHtml, assertSnapshot } from "./_report-asserts.mjs";

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../fixtures");
const SNAP_DIR = path.join(FIXTURES, "golden/report-render");

const REVIEW_SKILL = "---\nname: review\ndescription: Reviews a draft and lists what is unclear. Use when the user asks to review a draft or a text.\n---\n# Review\n\nRead the whole draft first. Then list each sentence that a reader could misunderstand.\n";
const library = (name, version, standard) => JSON.stringify({ name, version, description: `The ${name} plugin.`, standard });

/**
 * The files of a small catalogue. It deliberately carries one of every case the report has to render honestly: a
 * member that passes with warnings, one that fails, one that passes clean, one absent from the machine, one whose
 * catalogue entry is broken, an in-sync pin, a diverged pin, a member with Standard debt, and a member with no sha.
 */
const catalogueFiles = (alphaSha) => ({
  "alpha/library.json": library("alpha", "1.2.0", "0.17"),
  "alpha/askit.config.json": JSON.stringify({ rules: { S1: "warn", S2: "warn" } }),
  "alpha/skills/review/SKILL.md": REVIEW_SKILL,
  // It has one dead link, and an agent with a field that a rule newer than its pinned edition refuses.
  "beta/library.json": library("beta", "0.9.0", "0.8"),
  "beta/skills/review/SKILL.md": REVIEW_SKILL,
  "beta/skills/ship/SKILL.md": "---\nname: ship\ndescription: Ships a release. Use when a release is ready.\n---\n# Ship\n\nFollow [the steps](references/steps.md).\n",
  "beta/commands/ship.md": "---\ndescription: Ship a release.\nmaps-to: ship\n---\nUse the ship skill.\n",
  "beta/agents/runner.md": "---\nname: runner\ndescription: Runs the release steps. Use when a release is ready.\nhooks: {}\n---\nRun the steps.\n",
  "example-catalogue/members/gamma/library.json": library("gamma", "2.0.0", "0.17"),
  "example-catalogue/members/gamma/skills/note/SKILL.md": "---\nname: note\ndescription: Files a note. Use when a note has no folder.\n---\n# Note\n\nPut the note in the folder that its first heading names.\n",
  "example-catalogue/.claude-plugin/marketplace.json": JSON.stringify({
    name: "example-catalogue", metadata: { version: "3.4.0" }, owner: { name: "Example Org" },
    plugins: [
      { name: "alpha", version: "1.2.0", source: { source: "url", url: "https://example.com/alpha.git", sha: alphaSha } },
      { name: "beta", version: "0.9.0", renames: ["beta-legacy"], source: { source: "url", url: "https://example.com/beta.git", sha: "2".repeat(40) } },
      { name: "gamma", version: "2.0.0", source: "./members/gamma" },
      { name: "delta", version: "5.1.0", source: { source: "url", url: "https://example.com/delta.git", sha: "4".repeat(40) } },
      { name: "epsilon", version: "1.0.0", source: "./members/epsilon" },
    ],
  }),
});

function put(base, files) {
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(base, rel)), { recursive: true });
    writeFileSync(path.join(base, rel), text);
  }
}

/** Make a folder a git checkout of `url` and return its commit. */
function checkout(dir, url) {
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  git("init", "-q");
  git("remote", "add", "origin", url);
  git("add", "-A");
  git("commit", "-q", "-m", "one");
  return git("rev-parse", "HEAD");
}

/** The same value with `change` applied to every string inside it. */
const mapStrings = (value, change) =>
  typeof value === "string" ? change(value)
    : Array.isArray(value) ? value.map((v) => mapStrings(v, change))
      : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapStrings(v, change)]))
        : value;

/**
 * What evaluateMarketplace() returns for that catalogue. It used to be an object written by hand, and a field that the
 * evaluator stopped writing stayed in it, so the snapshot went on passing. Only what differs between two machines is
 * replaced: the temporary folder and the two commit ids.
 */
const REPORT = (() => {
  // The real path, because a temporary folder behind a link could otherwise appear under two names.
  const base = realpathSync(mkdtempSync(path.join(tmpdir(), "askit-collection-")));
  try {
    put(base, catalogueFiles(""));
    const shas = { [checkout(path.join(base, "alpha"), "https://example.com/alpha.git")]: "1".repeat(40), [checkout(path.join(base, "beta"), "https://example.com/beta.git")]: "3".repeat(40) };
    put(base, catalogueFiles(Object.keys(shas)[0]));
    const report = evaluateMarketplace(path.join(base, "example-catalogue"));
    return mapStrings(report, (s) => {
      let text = s.replaceAll(base, "/repos").replaceAll(base.replace(/\\/g, "/"), "/repos").replace(/\\/g, "/");
      for (const [real, fixed] of Object.entries(shas)) text = text.replaceAll(real, fixed);
      return text;
    });
  } finally { rmSync(base, { recursive: true, force: true }); }
})();

test("the report the snapshots are made from is a real one, with nothing of this machine left in it", () => {
  const text = JSON.stringify(REPORT);
  assert.ok(text.includes('"/repos/alpha"'), "the control: the paths were replaced and not dropped");
  assert.doesNotMatch(text, /askit-collection-|\b[A-Za-z]:\/|Users|\/tmp\//);
  assert.equal(REPORT.schemaVersion, 2);
  assert.deepEqual(REPORT.members.map((m) => m.result), ["pass", "fail", "pass", null, null]);
  assert.deepEqual(REPORT.members.map((m) => m.identityConfirmed), [true, true, null, null, null]);
  assert.equal(REPORT.verdict, "Fail: 3 of 5 members checked, 1 of them does not pass, 1 collection error, 2 collection warnings.");
});

const OPTS = { date: "2026-01-01", exitCode: 1, reportType: "marketplace" };

test("no output says that a member's own check is silent about the collection findings, because it reports one kind of them too", () => {
  assert.ok(REPORT.findings.some((f) => f.check === "marketplace-agent-restricted-fields"), "the control: the finding that U14 (refused agent fields) reports for the member");
  const text = formatMarketplaceReport(REPORT);
  assert.match(text, /^ {2}Collection findings \(about the catalogue and between its members\):$/m);
  for (const page of [text, renderMarkdown(REPORT, OPTS), renderHtml(REPORT, OPTS)]) assert.doesNotMatch(page, /own gate|only between members/i);
});

test("deriveCollectionModel: projects the verdict, coverage and per-member labels without inventing anything", () => {
  const m = deriveCollectionModel(REPORT, OPTS);
  assert.equal(m.subject, "example-catalogue");
  assert.deepEqual([m.result, m.word], ["fail", "Fail"]);
  assert.deepEqual(m.coverage, { graded: 3, total: 5, notGraded: 1, unresolvable: 1 });
  assert.deepEqual(m.members.map((x) => x.statusLabel), ["OK", "FAILS", "OK", "NOT GRADED", "UNRESOLVABLE"]);
  assert.deepEqual(m.members.map((x) => x.resultCell), ["Pass with warnings", "Fail", "Pass", "-", "-"]);
});

test("a member whose check threw is not shown as OK, and its unknown counts are not shown as zeros", () => {
  // What gradeMember() returns when it catches, from a real run: a screen that returns no list breaks the check itself.
  const base = mkdtempSync(path.join(tmpdir(), "askit-collection-"));
  let thrown;
  try {
    put(base, catalogueFiles("1".repeat(40)));
    const breaksGamma = { meta: { advisoryId: "ADV-test" }, check: (ctx) => (path.basename(ctx.root) === "gamma" ? null : []) };
    const real = evaluateMarketplace(path.join(base, "example-catalogue"), { advisoryModules: [breaksGamma] });
    thrown = real.members[2];
    assert.deepEqual([real.members[0].gradingError, thrown.result, typeof thrown.gradingError], [null, null, "string"]);
    assert.equal(real.coverage.graded, 2);
  } finally { rmSync(base, { recursive: true, force: true }); }
  thrown = { ...thrown, gradingError: "EACCES: a file could not be read" };
  const report = { ...REPORT, members: [thrown, REPORT.members[0]] };
  const row = /^\| gamma \| NOT CHECKED \| No result: EACCES: a file could not be read \| - \| - \| - \|/m;
  assert.match(renderMarkdown(report, OPTS), row);
  const [cell, control] = renderHtml(report, OPTS).split("<tbody>")[1].split("</tr>");
  assert.match(cell, /<span class="badge b-fail">NOT CHECKED<\/span>/);
  assert.match(cell, /EACCES/);
  assert.equal(cell.match(/<td>-<\/td>/g).length, 3, "three counts nobody knows");
  assert.match(control, /<span class="badge b-pass">OK<\/span>/, "the control: a checked member keeps its badge");
  assert.match(formatMarketplaceReport({ ...report, catalogue: REPORT.catalogue }), /^ {2}\[not checked\] gamma: no result \| pin/m);
});

test("deriveCollectionModel: a report missing its optional blocks still renders rather than throwing", () => {
  const m = deriveCollectionModel({ scope: "marketplace", target: "/x/y", result: "pass" }, {});
  assert.equal(m.subject, "y");
  assert.deepEqual(m.members, []);
  assert.deepEqual(m.advisory, { triggerSurface: [], commandSkillDivergence: [], contentLineage: [] });
  assert.equal(m.exitCode, 0, "a collection that passes, with no explicit exitCode, reads 0");
  // Without a result nobody knows, and that never reads as a pass.
  const nothing = deriveCollectionModel({ scope: "marketplace", target: "/x/y" }, {});
  assert.deepEqual([nothing.word, nothing.exitCode], ["Could not run", 2]);
});

test("collection render: the pin columns are present for EVERY member, including the ones that agree", () => {
  const md = renderMarkdown(REPORT, OPTS);
  // alpha's pin and graded sha are identical; the row must still carry both plus an explicit "in sync",
  // because a report that shows them only on disagreement teaches a reader to assume agreement from
  // silence (ADR 0039 question 1, and the ADR 0038 failure it generalizes).
  assert.match(md, /\| alpha \| OK \|.*\| 1111111 \| 1111111 \| in sync \|/);
  assert.match(md, /\| beta \| FAILS \|.*\| 2222222 \| 3333333 \| DIVERGED \|/);
  // gamma has no sha on either side: "not comparable" is stated rather than left blank or called in-sync.
  assert.match(md, /\| gamma \| OK \|.*\| - \| - \| not comparable \|/);
});

test("collection render: coverage and the local-checkout limit are stated in words, unconditionally", () => {
  const md = renderMarkdown(REPORT, OPTS);
  assert.match(md, /Graded 3 of 5 member\(s\), 1 not graded, 1 unresolvable/);
  assert.match(md, /graded the LOCAL CHECKOUT of each member/);
  assert.match(md, /Remote fetch-at-sha is deferred/);
});

test("collection render: the two 'unresolved' cases are told apart in the rendered output", () => {
  const md = renderMarkdown(REPORT, OPTS);
  assert.match(md, /\*\*delta\*\* \(NOT GRADED/);
  assert.match(md, /\*\*epsilon\*\* \(UNRESOLVABLE/);
  assert.match(md, /a gap in this machine, not in the catalogue/);
  assert.match(md, /an installer following it receives nothing/);
});

test("collection render: the advisory block is rendered but is never presented as a finding", () => {
  const md = renderMarkdown(REPORT, OPTS);
  const advisoryIndex = md.indexOf("## 04 Advisory");
  const findingsIndex = md.indexOf("## 03 Collection findings");
  assert.ok(findingsIndex > 0 && advisoryIndex > findingsIndex, "advisory comes after, and outside, the findings section");
  assert.match(md, /Nothing in this section can move the collection verdict or the exit code/);
  // The advisory rows must not appear inside the findings table.
  const findingsSection = md.slice(findingsIndex, advisoryIndex);
  assert.ok(!findingsSection.includes("trigger-surface"), "an advisory row must never render as a finding");
});

test("collection render: MD and HTML are house-clean and the HTML is self-contained", () => {
  const md = renderMarkdown(REPORT, OPTS);
  const html = renderHtml(REPORT, OPTS);
  assertNoDashes(md, "collection MD");
  assertNoDashes(html, "collection HTML");
  assertSelfContainedHtml(html);
  assert.match(html, /Collection Evaluation/);
  assert.match(html, /self-consistency worst-member/);
});

test("a catalogue reads Pass, Fail or Could not run in text, in Markdown and in HTML, and never as a colour", () => {
  const visible = (html) => html.replace(/<(style|script)[\s\S]*?<\/\1>/g, " ").replace(/<[^>]+>/g, " ");
  const files = catalogueFiles("1".repeat(40)), manifest = "example-catalogue/.claude-plugin/marketplace.json";
  const [alpha, , gamma, delta, epsilon] = JSON.parse(files[manifest]).plugins;
  for (const [word, tone, exit, plugins] of [
    ["Pass", "pass", 0, [gamma]],
    ["Pass with warnings", "warn", 0, [gamma]], // a catalogue that states no version
    ["Fail", "fail", 1, [gamma, epsilon]],
    ["Could not run", "fail", 2, [delta]],
    ["Fail", "fail", 1, [gamma, alpha, delta, epsilon]],
  ]) {
    const base = mkdtempSync(path.join(tmpdir(), "askit-collection-"));
    try {
      put(base, { ...files, [manifest]: JSON.stringify({ name: "example-catalogue", ...(word === "Pass with warnings" ? {} : { metadata: { version: "3.4.0" } }), plugins }) });
      const report = evaluateMarketplace(path.join(base, "example-catalogue"), { searchRoots: [path.join(base, "nowhere")] });
      const what = `${word}, ${plugins.length} entries: ${report.verdict}`;
      assert.equal(report.exitCode, exit, what);
      const text = formatMarketplaceReport(report), md = renderMarkdown(report, {}), html = renderHtml(report, {});
      const page = withBanner(html, renderBanner({ measuredAt: "2026-12-26", catalogueSha: "abc1234", failures: [] }));
      assert.ok(text.includes(`\nCollection verdict: ${word} - graded `), what);
      assert.ok(md.includes(`**Collection verdict: ${word}. Graded `), what);
      assert.ok(html.includes(`<div class="kpi accent-${tone}"><div class="k">Collection verdict</div><div class="v words">${word}</div>`), what);
      assert.ok(html.includes(`<div class="seal ${tone}"><div><div class="word">${word}</div><div class="tlbl">collection</div></div></div>`), what);
      for (const [name, out] of Object.entries({ text, md, page: visible(page) })) assert.doesNotMatch(out, /\b(green|reds?|unknown)\b/i, `${name}: ${what}`);
      assert.equal(formatReport(report), text, `the package export prints what the command prints: ${what}`);
      // Every place that states the result says what it means when no member could be checked, and only then.
      assert.equal(/This is not a pass\./.test(text) && /This is not a pass\./.test(visible(html)), exit === 2, what);
      assert.equal(md.includes("**Could not run is not a pass.** This catalogue lists members but none of them could be graded"), exit === 2, what);
      assert.equal(html.includes('<div class="n">no member could be graded</div>'), exit === 2, what);
    } finally { rmSync(base, { recursive: true, force: true }); }
  }
});

test("a catalogue whose name, version or owner is no text is reported in every format, and the JSON keeps the value", () => {
  // An object like this one cannot be turned into text, and each format ended with a stack trace.
  const odd = { toString: null }, files = catalogueFiles("1".repeat(40)), manifest = "example-catalogue/.claude-plugin/marketplace.json";
  const { plugins } = JSON.parse(files[manifest]);
  const base = mkdtempSync(path.join(tmpdir(), "askit-collection-"));
  try {
    put(base, { ...files, [manifest]: JSON.stringify({ name: odd, metadata: { version: odd }, owner: { name: odd }, plugins: [plugins[2]] }) });
    const report = evaluateMarketplace(path.join(base, "example-catalogue"));
    assert.deepEqual([report.catalogue.name, report.catalogue.version, report.catalogue.owner], [odd, odd, odd]);
    assert.equal(report.exitCode, 1, "the control: a catalogue without a name is an error of the catalogue");
    assert.match(report.findings[0].message, /missing a non-empty "name"/);
    assert.match(formatMarketplaceReport(report), /^Catalogue: \(unnamed\), 1 entry$/m);
    const md = renderMarkdown(report, {});
    assert.match(md, /^# example-catalogue - Collection Evaluation$/m, "the name of the folder stands in");
    for (const field of ["Catalogue version", "Owner"]) assert.ok(md.includes(`| ${field} | (unspecified) |`), field);
    assert.match(renderHtml(report, {}), /<h1>example-catalogue<\/h1><div class="vv">catalogue version unspecified<\/div>/);
  } finally { rmSync(base, { recursive: true, force: true }); }
});

test("text from a catalogue or from a member cannot add markup to the report about them", () => {
  const nasty = "<img src=x onerror=alert(1)> \\| ![x](https://example.invalid/p) | [x]: https://example.invalid/p\n# Forged";
  const tainted = (value) => mapStrings(value, (s) => `${s} ${nasty}`);
  const [first, ...others] = REPORT.members;
  const report = {
    ...REPORT, target: tainted(REPORT.target), catalogue: tainted(REPORT.catalogue), searchRoots: [nasty], advisory: tainted(REPORT.advisory),
    summary: { ...REPORT.summary, failingMembers: [nasty] },
    findings: REPORT.findings.map((f) => ({ ...f, check: tainted(f.check), message: tainted(f.message) })),
    // The status is a word of this toolkit. Everything else in a member may repeat what the catalogue says.
    members: [{ ...first, gradingError: nasty }, ...others].map(({ status, tierRetirementNotice, result, ...m }) => ({ ...tainted({ settingWarnings: ["a setting"], ...m }), status, result })),
  };
  const md = renderMarkdown(report, OPTS), html = renderHtml(report, OPTS);
  const shown = md.split("\n").filter((l) => l.includes("example.invalid"));
  assert.ok(shown.length >= 20, `the control: the text is in ${shown.length} lines, so there is something to escape`);
  // Active means: a "]" that can close a link, after an EVEN number of backslashes.
  for (const line of shown) assert.doesNotMatch(line, /(?<!\\)(?:\\\\)*\][([:]/, line);
  assert.doesNotMatch(md, /<img|^# Forged/m);
  const live = (row) => [...row.matchAll(/(\\*)\|/g)].filter((m) => m[1].length % 2 === 0).length;
  const rows = md.split("\n");
  for (const [i, row] of rows.entries()) if (row.startsWith("|") && rows[i - 1].startsWith("|")) assert.equal(live(row), live(rows[i - 1]), `a pipe added a column: ${row}`);
  assert.doesNotMatch(html, /<img/);
  assert.ok(html.split("&lt;img src=x").length > 20, "it is shown, escaped, and not dropped");
});

test("collection render: golden MD snapshot", () => {
  assertSnapshot(renderMarkdown(REPORT, OPTS), SNAP_DIR, "marketplace-collection.expected.md");
});

test("collection render: golden HTML snapshot", () => {
  assertSnapshot(renderHtml(REPORT, OPTS), SNAP_DIR, "marketplace-collection.expected.html");
});
