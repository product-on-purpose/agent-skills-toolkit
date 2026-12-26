import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readFileSync, existsSync, mkdtempSync, cpSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

import { renderIndex, parseArgs, publishedResult, RESULT_FILES } from "../../scripts/gen-site-reports.mjs";
import { renderBanner } from "../../scripts/gen-family-registry.mjs";
import { runGate } from "../../scripts/check.mjs";
import { edited, withFiles, withPlugin } from "./_tierless-plugin.mjs";
import { TIER_SCOPE_SENTENCE, LIMITATIONS_URL } from "../../scripts/lib/tier-scope.mjs";
import { RESULT_SCOPE_SENTENCE, RULES_URL } from "../../scripts/lib/run-result.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../..");
const CLI = path.join(REPO, "scripts/gen-site-reports.mjs");

// Passes the core rules and fails the house rules, and still has a `tier`. Fast, unlike grading the
// repository itself.
const BROKEN_LINK = edited("skills/nb-tidy/SKILL.md", "references/headings.md", "references/gone.md");
const FAILING_FIXTURE = path.join(REPO, "tests/fixtures/golden/chain-string-fixture");

function run(args) {
  const r = spawnSync(process.execPath, [CLI, ...args], { cwd: REPO, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return { code: r.status, out: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}

const outDir = () => mkdtempSync(path.join(tmpdir(), "askit-reports-"));

/* ------------------------------------------------------------------------
 * RS-D3: the verdict behind the badge gets published, not just the 8 fields.
 * ---------------------------------------------------------------------- */

test("RS-D3: the generator writes every artifact and stamps provenance on the JSON", () => {
  const dir = outDir();
  const { code, out } = run([FAILING_FIXTURE, "--out-dir", dir]);
  assert.equal(code, 0, out);

  for (const f of ["result.json", "tier-report.json", "report.html", "index.html"]) {
    assert.ok(existsSync(path.join(dir, f)), `${f} was not written`);
  }

  const j = JSON.parse(readFileSync(path.join(dir, "result.json"), "utf8"));
  // The whole list. The report of the check also has every finding and the settings of the plugin, and no field about
  // tiers may come back.
  assert.deepEqual(Object.keys(j).sort(), ["errors", "gradedAt", "result", "schemaVersion", "sha", "standard", "verdict", "warnings"]);
  assert.deepEqual([j.schemaVersion, j.result, j.errors, j.warnings], [2, "pass", 0, 0]);
  assert.match(j.verdict, /^Pass: 13 core rules\./);
  // Provenance is ADDED by this generator rather than expected from check.mjs, whose --json output
  // is a consumer-facing contract. Asserted so a later "tidy-up" cannot drop it: a published verdict that
  // does not say WHICH COMMIT it graded is the stale-front-door defect the badge exists to retire.
  assert.match(j.gradedAt, /^\d{4}-\d{2}-\d{2}$/, "the published verdict must say when it was graded");
  assert.ok("sha" in j, "the published verdict must say what it graded");
  assert.ok("standard" in j, "the published verdict must say which Standard it graded against");
});

test("the machine-readable result has two public addresses with the same content, and the index links the new one", () => {
  // result.json is the address to use. tier-report.json is the old one, and it is NOT a leftover: the release notes of
  // v1.18.0 offer it "if you want to script against it", nobody can tell which scripts do, and GitHub Pages cannot
  // redirect. A script that reads it finds the result and no tier (ADR 0067).
  assert.deepEqual(RESULT_FILES, ["result.json", "tier-report.json"]);
  // The folder is part of both addresses, and only the workflow names it. site/dist/ is the root of the site.
  const { steps } = parseYaml(readFileSync(path.join(REPO, ".github/workflows/deploy-pages.yml"), "utf8")).jobs.build;
  const publish = steps.map((s) => String(s.run ?? "")).filter((run) => run.includes("../scripts/gen-site-reports.mjs"));
  assert.equal(publish.length, 1);
  assert.match(publish[0], /--out-dir dist\/reports(?:\s|$)/);
  const dir = outDir();
  const { code, out } = run([FAILING_FIXTURE, "--out-dir", dir]);
  assert.equal(code, 0, out);
  const [current, old] = ["result.json", "tier-report.json"].map((f) => readFileSync(path.join(dir, f), "utf8"));
  assert.equal(old, current);
  const links = [...readFileSync(path.join(dir, "index.html"), "utf8").matchAll(/<li><a href="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(links, ["report.html", "result.json", "../badges/result.json"]);
  assert.match(readFileSync(path.join(REPO, "RELEASE-NOTES.md"), "utf8"), /\/reports\/tier-report\.json\b/, "the reason for the second file still holds");
});

test("a report that is not the one this script reads is refused, and not published with a field missing", () => {
  const where = { sha: "abc1234", gradedAt: "2026-12-26", standard: null };
  const good = { schemaVersion: 2, result: "fail", verdict: "Fail: 13 core rules.", errorCount: 1, warnCount: 2, findings: [{}], config: {} };
  assert.deepEqual(publishedResult(good, where), { schemaVersion: 2, result: "fail", verdict: "Fail: 13 core rules.", errors: 1, warnings: 2, ...where });
  assert.throws(() => publishedResult({ ...good, schemaVersion: 1 }, where), /expected a report of format 2, and got 1/);
  assert.throws(() => publishedResult(null, where), /format 2/);
  for (const field of ["result", "verdict", "errorCount", "warnCount"]) {
    const { [field]: gone, ...rest } = good;
    assert.throws(() => publishedResult(rest, where), /no result, no verdict, or no number/, field);
  }
  assert.throws(() => publishedResult({ ...good, result: "green" }, where), /no result/);
});

test("RS-D3: a FAILING grade is still published - that is the grade a reader most needs", () => {
  // The trap this guards. `check.mjs` and `evaluate.mjs` exit NON-ZERO to report a failing grade.
  // A generator that treated a non-zero child exit as its own failure would publish reports only while
  // the repository was green, which is exactly backwards, and it would fail the site build for the
  // ordinary, correct case of a plugin that fails.
  //
  // This was demonstrated accidentally before it was asserted: mid-change, this repository briefly failed
  // G8 (a new script not yet in its folder README), and the generator published that result rather
  // than refusing or crashing. The fixture makes that repeatable.
  // A copy that asks for the house rules: the fixture itself passes the core rules, and others use it.
  const failing = outDir();
  cpSync(FAILING_FIXTURE, failing, { recursive: true });
  writeFileSync(path.join(failing, "askit.config.json"), JSON.stringify({ profile: "house" }));
  const dir = outDir();
  const { code, out } = run([failing, "--out-dir", dir]);
  assert.equal(code, 0, `a failing GRADE must not be a failing RUN\n${out}`);

  const j = JSON.parse(readFileSync(path.join(dir, "result.json"), "utf8"));
  assert.equal(j.result, "fail", "the fixture is chosen because it fails; if it stopped failing this test proves nothing");
  assert.ok(j.errors > 0, "and it says how many errors there are");

  const html = readFileSync(path.join(dir, "report.html"), "utf8");
  assert.ok(html.length > 1000, "the rendered report must be a real document, not an empty shell");
  assert.match(html, /<html/i);
});

test("no page is written when the two commands did not check the same thing", () => {
  // One of them reads this folder as a plugin, and the other as the single skill at its root.
  const skill = (link) => `---\nname: a-note\ndescription: Files a note. Use when a note has no folder.\n---\n\nText${link}.\n`;
  withFiles({ ".claude-plugin/plugin.json": '{ "name": "two-things", "version": "1.0.0" }', "SKILL.md": skill(""), "skills/a-note/SKILL.md": skill(" [gone](gone.md)") }, (both) => {
    const dir = outDir(), { code, out } = run([both, "--out-dir", dir]);
    assert.equal(code, 1, out);
    assert.match(out, /did not check the same thing/);
    assert.equal(existsSync(path.join(dir, "index.html")), false);
  });
});

test("a waiver that quotes the other result does not hide that the two commands disagree", () => {
  const skill = (link) => `---\nname: a-note\ndescription: Files a note. Use when a note has no folder.\n---\n\nText${link}.\n`;
  const files = { ".claude-plugin/plugin.json": '{ "name": "two-things", "version": "1.0.0" }', "SKILL.md": skill(" [gone](gone.md)"), "skills/a-note/SKILL.md": skill("") };
  const { verdict } = withFiles(files, (both) => JSON.parse(spawnSync(process.execPath, [path.join(REPO, "scripts/check.mjs"), both, "--json"], { encoding: "utf8" }).stdout));
  assert.match(verdict, /^Pass: /, "the control: the plugin passes, and the skill at its root does not");
  withFiles({ ...files, "askit.config.json": JSON.stringify({ suppressions: [{ reqId: "U6", reason: verdict }] }) }, (both) => {
    const dir = outDir(), { code, out } = run([both, "--out-dir", dir]);
    assert.equal(code, 1, out);
    assert.match(out, /did not check the same thing/);
    assert.equal(existsSync(path.join(dir, "index.html")), false);
  });
});

test("a plugin cannot waive a core rule for itself on its public pages, as it cannot on the badge", () => {
  withPlugin({ change: BROKEN_LINK, config: { suppressions: [{ reqId: "U6", reason: "not now" }] } }, (plugin) => {
    assert.equal(runGate(plugin).result, "pass", "the control: in its own check the waiver counts");
    const dir = outDir();
    const { code, out } = run([plugin, "--out-dir", dir]);
    assert.equal(code, 0, out);
    const [json, report, index] = ["result.json", "report.html", "index.html"].map((f) => readFileSync(path.join(dir, f), "utf8"));
    assert.equal(JSON.parse(json).result, "fail");
    for (const [name, page] of Object.entries({ report, index })) assert.match(page, /<(?:strong|h1|p|div)[^>]*>Fail: /, name);
    assert.match(report, /suppression was cleared/, "and the report says why");
    assert.match(index, /The plugin's own waivers of core rules do not count on this page\./, "and so does the index");
  });
});

test("RS-D3 / RS-E3: the index carries the result-scope sentence and links what each rule checks", () => {
  const html = renderIndex({ verdict: "Pass: 13 core rules.", sha: "abc1234", gradedAt: "2026-09-02", standard: "0.15", registryAvailable: false });
  assert.ok(html.includes("Pass: 13 core rules."), "the claim itself");
  assert.ok(html.includes(RESULT_SCOPE_SENTENCE), "the concession must travel with the claim");
  assert.ok(html.includes(RULES_URL), "and it must link the page that says more");
  assert.ok(!html.includes(TIER_SCOPE_SENTENCE) && !html.includes(LIMITATIONS_URL), "and it speaks of no tier");
  assert.ok(html.includes("abc1234"), "the page names the commit it describes");
  assert.ok(html.includes("2026-09-02"), "and the date it was measured");
});

test("RS-E3: the scope sentence is ONE canonical wording, not a paraphrase per surface", () => {
  // The item's whole point: the sentence lives in one place that every surface inherits, so the count of
  // placements stops being load-bearing. Pinned verbatim here - if the wording is ever revised it should
  // be revised deliberately, in one commit, with this assertion updated alongside it.
  assert.equal(
    RESULT_SCOPE_SENTENCE,
    "A result covers the rules that ran and nothing else. It is deterministic and reproducible. " +
      "It is not a content review, a safety audit, or a statement that the skills work.",
  );
  // The committed documents still quote the tier sentence, so its wording stays pinned while they do.
  //
  // W6 finding 9 (pre-merge adversarial review): "A report also carries a health number" was false on
  // two of the surfaces that print this constant - scripts/gha-step-summary.mjs's job summary and the
  // generated family-registry page carry no health field at all. Naming the artifact that DOES ("The
  // full evaluation report") keeps the sentence true everywhere it is printed.
  assert.equal(
    TIER_SCOPE_SENTENCE,
    "This tier reports structural conformance to a written Standard - deterministic and reproducible; " +
      "it is not a content review, a safety audit, or a statement that the skills work. The full " +
      "evaluation report also carries a health number beside the tier (ADR 0063); it is informational " +
      "and never changes this tier.",
  );
});

test("RS-E3: every generated page and document carries one of the two canonical sentences, and quotes it verbatim", () => {
  // Two wordings are live while the documents still speak of tiers: what this toolkit generates states a result,
  // and the documents below quote the tier sentence until they are rewritten (ADR 0067).
  // The item's own numbers disagreed three ways - audit row 19 said four placements, its change list six,
  // its acceptance criterion five - which is what a count maintained by hand does. The fix is not a better
  // count: it is one exported constant, so a surface either imports it or is caught here. The sixth
  // placement, the cohort page header, ships at cut 5 because that page does not exist yet.
  const has = (rel) => readFileSync(path.join(REPO, rel), "utf8").includes(TIER_SCOPE_SENTENCE);
  assert.ok(has("README.md"), "the README status block presents a tier and must qualify it");
  assert.ok(has("RELEASE-NOTES.md"), "release notes name a tier to the least technical audience this project has");
  assert.ok(has("docs/reference/family-registry.md"), "the registry presents six tiers at once");
  // The badge's click-through target, and the SARIF rule metadata, are asserted where they are produced:
  // renderIndex above, and tests/unit/sarif-render.test.mjs's rule-catalog test.
  assert.ok(renderIndex({ verdict: "Pass", sha: "a", gradedAt: "b", standard: null, registryAvailable: false }).includes(RESULT_SCOPE_SENTENCE));
  assert.ok(renderBanner({ measuredAt: "b", catalogueSha: "a", failures: [] }).includes(RESULT_SCOPE_SENTENCE), "the registry page, once it is measured");

  // And the same one. A paraphrase per surface is the failure this item exists to prevent, so the
  // constant is the single definition and these files quote it verbatim.
  const sarifSrc = readFileSync(path.join(REPO, "scripts/lib/sarif-render.mjs"), "utf8");
  assert.match(sarifSrc, /helpUri: RULES_URL/, "SARIF must link the constant, not a hardcoded URL that can drift");
});

test("RS-E3: the standing note stays OUT of any extracted release body", () => {
  // Interaction with E57. A literal FOOTER would sit inside the oldest release's section, and
  // check-release-notes-section.mjs would extract it into that release's GitHub body - attaching a
  // standing caveat to one arbitrary historical release. The header is outside every version section.
  const notes = readFileSync(path.join(REPO, "RELEASE-NOTES.md"), "utf8");
  const firstHeading = notes.indexOf("\n## ");
  assert.ok(firstHeading > 0, "expected at least one version section");
  assert.ok(notes.slice(0, firstHeading).includes(TIER_SCOPE_SENTENCE), "the note must precede every version section");
  assert.ok(!notes.slice(firstHeading).includes(TIER_SCOPE_SENTENCE), "and appear in none of them");
});

test("RS-D3: the index offers the registry only when a registry was actually measured", () => {
  const without = renderIndex({ verdict: "Pass", sha: "a", gradedAt: "2026-09-02", standard: null, registryAvailable: false });
  const with_ = renderIndex({ verdict: "Pass", sha: "a", gradedAt: "2026-09-02", standard: null, registryAvailable: true });
  assert.ok(!without.includes("registry.html"), "a link to a page this deploy did not write is a 404 with a promise on it");
  assert.ok(with_.includes("registry.html"));
});

test("RS-D3: --out-dir is required, and an unknown flag is refused rather than ignored", () => {
  assert.ok(parseArgs(["."]).error, "writing the artifacts somewhere is the whole job; there is no sensible default");
  assert.ok(parseArgs([".", "--out-dir", "x", "--wat"]).error, "a silently ignored flag is a silently wrong run");
  assert.deepEqual(parseArgs([".", "--out-dir", "x"]), { root: ".", outDir: "x", withRegistry: false });
  assert.equal(parseArgs([".", "--out-dir", "x", "--with-registry"]).withRegistry, true);
  assert.equal(run(["."]).code, 2, "bad arguments exit 2, distinct from the 1 that means it could not write");
});

/* ------------------------------------------------------------------------
 * The wiring. A generator no workflow calls publishes nothing.
 * ---------------------------------------------------------------------- */

test("RS-D3: the deploy publishes the reports, in the same job and after the build", () => {
  const doc = parseYaml(readFileSync(path.join(REPO, ".github/workflows/deploy-pages.yml"), "utf8"));
  const steps = doc.jobs.build.steps;
  // Matched on the RUN COMMAND, never on the bare script name. The install step's own NAME mentions
  // the badge generator, so a name-substring match finds that step instead and the ordering assertion
  // reads three steps too early - which is exactly how this test first failed against a correct
  // workflow. Same class as E56, where G2 counted a workflow that only mentioned the gate in a string.
  const idx = (needle) => steps.findIndex((s) => String(s.run ?? "").includes(needle));
  const build = idx("npm run build");
  const badge = idx("../scripts/gen-result-badge.mjs");
  const reports = idx("../scripts/gen-site-reports.mjs");
  const upload = steps.findIndex((s) => String(s.uses ?? "").includes("upload-pages-artifact"));
  assert.ok(reports !== -1, "nothing publishes the reports");
  assert.ok(build < reports, "astro build owns dist/ and would wipe anything written before it");
  assert.ok(reports < upload, "written after the artifact is uploaded is written nowhere");
  // Same JOB as the badge, so one deploy cannot publish a badge and a report naming different commits.
  // Asserted as co-location in the step list rather than adjacency: the registry generator legitimately
  // sits between them (it must write the page before the index that links it), and an adjacency check
  // would call that correct ordering a failure.
  assert.ok(badge !== -1, "the badge is generated in some other job now; the two can drift apart");
  assert.ok(build < badge && badge < upload, "the badge must be published from this same build");
});

test("RS-D3: a PULL REQUEST exercises the generator, not only the deploy that publishes it", () => {
  // deploy-pages.yml fires on push to main. A generator wired only there is found broken by the deploy
  // that publishes the break - which is the exact shape of both escaped Action defects, where self-CI
  // never ran the path that mattered. build-site runs it on every PR into a throwaway dist/.
  const doc = parseYaml(readFileSync(path.join(REPO, ".github/workflows/ci.yml"), "utf8"));
  const steps = JSON.stringify(doc.jobs["build-site"].steps);
  assert.ok(steps.includes("gen-site-reports.mjs"), "no PR ever runs the generator");
  assert.ok(!steps.includes("upload-pages-artifact"), "the PR job must not be able to publish anything");
});
