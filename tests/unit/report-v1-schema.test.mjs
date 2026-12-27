// what-it-is:   the test of report format 1, which this toolkit no longer writes
// what-it-does: validates saved reports of v1.24.0 against schemas/report.v1.json, and gives them to everything that
//               prints a report
// why:          reports of format 1 exist outside this repository. Their schema is a published contract that is never
//               edited in place (ADR 0063 sec 5), and a caller may still hand a saved report to the renderer
// used-by:      npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readdirSync, readFileSync } from "node:fs";
import { evaluate, formatReport } from "../../scripts/evaluate.mjs";
import { formatMarketplaceReport } from "../../scripts/lib/marketplace/evaluate-marketplace.mjs";
import { renderHtml, renderMarkdown } from "../../scripts/lib/report-render.mjs";
import { validate } from "./_schema-validate.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCHEMA = JSON.parse(readFileSync(path.join(REPO, "schemas/report.v1.json"), "utf8"));
const FIXTURES = path.join(REPO, "tests/fixtures");
/**
 * What `node <v1.24.0>/scripts/evaluate.mjs . --json` printed, run from the source of the tag v1.24.0 in the folder of
 * the subject. Only the folder above the two catalogues was replaced, with /repos.
 *
 * - plugin.json: tests/fixtures/golden/minimal-skill without the `tier` in its library.json.
 * - plugin-with-tier.json: the same plugin as it is, with `"tier": "universal"`.
 * - component.json: tests/fixtures/golden/lone-skill.
 * - marketplace.json: a catalogue with three entries. silver-fixture is the golden fixture and has a tier, bad has none
 *   and has a dead link, and gone is not on the machine.
 * - marketplace-not-checked.json: a catalogue whose only entry is gone.
 *
 * Make them again only with that version. The code after it has printed other fields under the same schemaVersion.
 */
const saved = (name) => JSON.parse(readFileSync(path.join(FIXTURES, "report-format-1", `${name}.json`), "utf8"));

test("schemas/report.v1.json itself parses and declares the documented shape", () => {
  assert.equal(SCHEMA.title, "agent-skills-toolkit evaluation report, schema version 1");
  assert.ok(SCHEMA.definitions.health, "the health definition must exist");
  assert.ok(SCHEMA.definitions.healthCategory, "the healthCategory definition must exist");
});

test("the saved reports are what v1.24.0 wrote, with nothing of the machine left in them", () => {
  const text = readdirSync(path.join(FIXTURES, "report-format-1")).map((name) => JSON.stringify(saved(path.basename(name, ".json")))).join("\n");
  assert.doesNotMatch(text, /\b[A-Za-z]:(?:\\|\/(?!\/))|\bUsers\b|\/home\/|\/tmp\//);
  for (const name of ["plugin", "plugin-with-tier", "component"]) assert.equal(saved(name).run.toolkitVersion, "1.24.0", name);
  // That version wrote the sentence or the line about the tier, and never both. Its marketplace report had no `run`.
  assert.deepEqual(["plugin", "plugin-with-tier"].map((name) => ["verdict" in saved(name), "tierRetirementNotice" in saved(name)]), [[true, false], [false, true]]);
  for (const name of ["marketplace", "marketplace-not-checked"]) assert.equal("run" in saved(name), false, name);
});

test("the saved plugin reports and the saved component report validate against report.v1.json", () => {
  for (const [name, scope] of [["plugin", "plugin"], ["plugin-with-tier", "plugin"], ["component", "component"]]) {
    const report = saved(name);
    assert.deepEqual([report.scope, report.schemaVersion], [scope, 1]);
    assert.deepEqual(validate(SCHEMA, report), []);
    const { health, ...broken } = report;
    assert.deepEqual(validate(SCHEMA, broken), ['$: missing required property "health"'], "the control: validation can fail");
  }
});

test("a report of format 2 does not pass for format 1", () => {
  const errors = validate(SCHEMA, evaluate(path.join(FIXTURES, "golden/lone-skill")));
  for (const expected of ["$.schemaVersion: expected 1, got 2", '$: missing required property "blockedFindings"', '$.checks[0]: missing required property "tier"']) assert.ok(errors.includes(expected), expected);
});

test("a saved report of a plugin without a tier, and of a skill, still prints in every format, with the result it had", () => {
  for (const scope of ["plugin", "component"]) {
    const report = saved(scope);
    const md = renderMarkdown(report, { library: null, date: "2026-12-25", exitCode: 0 });
    assert.ok(md.includes(`**${report.verdict}**`), scope);
    assert.ok(renderHtml(report, {}).includes(report.verdict), scope);
    const text = formatReport(report);
    assert.ok(text.includes(`\n${report.verdict}\n`), scope);
    // Its totals already count what is wrong with the run, and it has no numbers of their own for that.
    assert.match(text, new RegExp(`^${report.summary.errors} error\\(s\\), ${report.summary.warns} warning\\(s\\)\\.$`, "m"), scope);
  }
  assert.equal(saved("component").summary.warns, 1, "the control: one of the two has something to count");
});

test("a saved report of a plugin with a tier is refused, and the message says to run evaluate again", () => {
  const report = saved("plugin-with-tier");
  assert.equal(report.result, "pass", "the control: a page could have called it a pass");
  for (const render of [renderMarkdown, renderHtml]) assert.throws(() => render(report, {}), /has no verdict, so it cannot be rendered\. .*Run evaluate again on the same folder\./);
  assert.match(formatReport(report), /^No result in this report\. Run evaluate again on the same folder\.$/m, "the text says so where the result belongs");
});

/** The word for the result in each of the three formats that print a marketplace report. */
const wordsOf = (report) => [
  formatMarketplaceReport(report).match(/^Collection verdict: (.+?) - graded /m)[1],
  renderMarkdown(report, {}).match(/\*\*Collection verdict: (.+?)\. Graded /)[1],
  renderHtml(report, {}).match(/Collection verdict<\/div><div class="v words">(.+?)<\/div>/)[1],
];

test("a saved marketplace report of format 1 prints in every format, and a red one never reads as a pass", () => {
  // Its verdict was a colour, and its members had fields about tiers beside their result.
  const failed = saved("marketplace"), notChecked = saved("marketplace-not-checked");
  assert.deepEqual([failed, notChecked].map((r) => [r.verdict, "result" in r, "exitCode" in r]), [["red", false, false], ["unknown", false, false]], "the control: this is the older shape");
  const md = renderMarkdown(failed, {});
  assert.match(md, /Graded 2 of 3 .*Exit code 1\.\*\*/);
  assert.match(md, /^\| bad \| FAILS \| Fail \|/m);
  assert.match(md, /^\| silver-fixture \| OK \| Pass with warnings \|/m);
  assert.match(md, /^\| gone \| NOT GRADED \| - \|/m);
  assert.match(formatMarketplaceReport(failed), /^ {2}\[FAILS\] bad: Fail: 13 core rules\./m);
  assert.match(formatMarketplaceReport(notChecked), /This is not a pass\./);
  assert.match(renderMarkdown(notChecked, {}), /Exit code 2\.\*\*/, "that run exited with 1, and its report does not say so");
  const word = (report, expected) => assert.deepEqual(wordsOf(report), [expected, expected, expected]);
  word(failed, "Fail");
  word(notChecked, "Could not run");
  word({ ...failed, verdict: "green" }, "Pass");
  word({ ...failed, verdict: undefined }, "Could not run");
});

test("a result that no version ever wrote does not read as a pass", () => {
  const failed = saved("marketplace");
  for (const [change, word] of [[{ result: "red" }, "Fail"], [{ result: "unknown" }, "Fail"], [{ result: "green", verdict: "a sentence" }, "Could not run"], [{ verdict: "constructor" }, "Could not run"]]) {
    const report = { ...failed, ...change };
    assert.deepEqual(wordsOf(report), [word, word, word], JSON.stringify(change));
    for (const format of [formatMarketplaceReport, renderHtml]) assert.equal(/This is not a pass\./.test(format(report)), word === "Could not run", "with the note that belongs to the word");
    for (const format of [formatMarketplaceReport, renderMarkdown, renderHtml]) {
      assert.equal(format(report).includes("This report states no result that this version knows."), word === "Could not run");
      assert.doesNotMatch(format(report), /none of them could be graded|no member could be graded/i, "two of its members were graded");
    }
  }
  const odd = { ...failed, members: failed.members.map((m) => (m.result === "fail" ? { ...m, result: "maybe" } : m)) };
  assert.match(formatMarketplaceReport(odd), /^ {2}\[FAILS\] bad: Could not run: /m);
});

test("a member without a result, as versions before 1.24.0 wrote it, does not read as a pass", () => {
  const report = saved("marketplace");
  const older = { ...report, members: report.members.map(({ result, rules, noTier, ...m }) => m) };
  const text = formatMarketplaceReport(older);
  assert.match(text, /^ {2}\[ok\] silver-fixture: no result in this report; 0 error\(s\), 1 warning\(s\)/m);
  assert.match(text, /^ {2}\[FAILS\] bad: no result in this report; 1 error\(s\)/m);
  assert.match(renderMarkdown(older, {}), /^\| silver-fixture \| OK \| - \| 0 \| 1 \|/m);
});
