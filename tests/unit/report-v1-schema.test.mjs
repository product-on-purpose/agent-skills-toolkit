// what-it-is:   the test of report format 1, which this toolkit no longer writes
// what-it-does: validates saved reports of v1.24.0 against schemas/report.v1.json, and renders them
// why:          reports of format 1 exist outside this repository. Their schema is a published contract that is never
//               edited in place (ADR 0063 sec 5), and a caller may still hand a saved report to the renderer
// used-by:      npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { evaluate } from "../../scripts/evaluate.mjs";
import { renderHtml, renderMarkdown } from "../../scripts/lib/report-render.mjs";
import { validate } from "./_schema-validate.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCHEMA = JSON.parse(readFileSync(path.join(REPO, "schemas/report.v1.json"), "utf8"));
const FIXTURES = path.join(REPO, "tests/fixtures");
/** What `evaluate . --json` of v1.24.0 printed. Only the folder of the marketplace run was replaced. */
const saved = (name) => JSON.parse(readFileSync(path.join(FIXTURES, "report-format-1", `${name}.json`), "utf8"));

test("schemas/report.v1.json itself parses and declares the documented shape", () => {
  assert.equal(SCHEMA.title, "agent-skills-toolkit evaluation report, schema version 1");
  assert.ok(SCHEMA.definitions.health, "the health definition must exist");
  assert.ok(SCHEMA.definitions.healthCategory, "the healthCategory definition must exist");
});

test("the saved plugin report and the saved component report validate against report.v1.json", () => {
  for (const scope of ["plugin", "component"]) {
    const report = saved(scope);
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

test("a saved report of format 1 still renders, and its result is the one it had", () => {
  for (const scope of ["plugin", "component"]) {
    const report = saved(scope);
    const md = renderMarkdown(report, { library: null, date: "2026-12-25", exitCode: 0 });
    assert.ok(md.includes(`**${report.verdict}**`), scope);
    assert.ok(renderHtml(report, {}).includes(report.verdict), scope);
  }
  // Its verdict was a colour, and its members had fields about tiers beside their result.
  const catalogue = saved("marketplace");
  assert.deepEqual([catalogue.verdict, "result" in catalogue], ["red", false], "the control: this is the older shape");
  const md = renderMarkdown(catalogue, {});
  assert.match(md, /\*\*Collection verdict: Fail\. Graded 2 of 3/);
  assert.match(md, /Exit code 1\.\*\*/);
  assert.match(md, /^\| bad \| FAILS \| Fail \|/m);
  assert.match(md, /^\| silver-fixture \| OK \| Pass \|/m);
  assert.match(md, /^\| gone \| NOT GRADED \| - \|/m);
  assert.match(renderHtml(catalogue, {}), /<div class="v words">Fail<\/div>/);
  for (const [colour, word] of [["green", "Pass"], ["unknown", "Could not run"], [undefined, "Could not run"]]) {
    assert.match(renderMarkdown({ ...catalogue, verdict: colour, summary: { ...catalogue.summary, warns: 0 } }, {}), new RegExp(`\\*\\*Collection verdict: ${word}\\. `), String(colour));
  }
});
