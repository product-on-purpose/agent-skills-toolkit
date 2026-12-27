import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { evaluate, formatReport } from "../../scripts/evaluate.mjs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../fixtures");

test("plugin scope: the golden plugin's tier holds nothing back: it passes on the core rules, and S1, S2 and S3 are errors under the house rules (ADR 0067)", () => {
  const golden = path.join(FIXTURES, "golden/minimal-skill");
  const r = evaluate(golden);
  assert.equal(r.scope, "plugin");
  assert.deepEqual(["tier", "satisfies", "blocked", "blockedFindings"].filter((key) => key in r), [], "format 2 has no field about tiers");
  assert.equal(r.schemaVersion, 2);
  assert.equal(r.result, "pass");
  assert.equal(r.verdict, "Pass: 13 core rules. 22 house rules not run.");
  assert.equal(r.summary.errors, 0);
  // The fixture declares the universal tier, which used to hold these three back.
  const house = evaluate(golden, { profile: "house" });
  assert.equal(house.result, "fail");
  for (const id of ["S1", "S2", "S3"]) {
    assert.equal(house.byRule[id]?.[0].effectiveSeverity, "error", `${id} is a counted error`);
  }
  assert.ok(house.summary.errors >= 3);
  assert.ok(typeof r.byRule === "object");
});

test("plugin scope: missing library.json reports a U1 error grouped by rule", () => {
  const r = evaluate(path.join(FIXTURES, "anti/missing-library-json"), { profile: "house" });
  assert.equal(r.scope, "plugin");
  assert.ok(r.summary.errors >= 1);
  assert.ok(r.byRule.U1 && r.byRule.U1.length >= 1);
  assert.equal(r.byRule.U1[0].effectiveSeverity, "error");
});

test("component scope: lone skill runs skill-level rules only, no tier", () => {
  const r = evaluate(path.join(FIXTURES, "golden/lone-skill"));
  assert.equal(r.scope, "component");
  assert.equal(r.summary.errors, 0);
  assert.equal(r.tier, undefined);
  assert.equal(r.byRule.U1, undefined);
  assert.equal(r.byRule.U2, undefined);
});

test("component scope: weak description is a U5 warn, not an error", () => {
  const r = evaluate(path.join(FIXTURES, "anti/weak-description/skills/vague"), { profile: "house" });
  assert.equal(r.scope, "component");
  assert.equal(r.summary.errors, 0);
  assert.ok(r.byRule.U5 && r.byRule.U5[0].effectiveSeverity === "warn");
});

test("neither plugin nor skill: returns an actionable error finding", () => {
  const empty = mkdtempSync(path.join(tmpdir(), "ev-"));
  const r = evaluate(empty);
  assert.equal(r.scope, "unknown");
  // The command named the wrong folder. No plugin has an error, so it is counted with the run and not with a plugin.
  assert.deepEqual(r.summary, { errors: 0, warns: 0, operatorErrors: 1, operatorWarns: 0 });
  assert.deepEqual([r.result, r.exitCode], ["could-not-run", 2]);
  assert.match(formatReport(r), /^  \[error\] scope-detection: not a plugin or skill/m, "a person reads the same line as before");
  assert.match(formatReport(r), /^1 error\(s\), 0 warning\(s\)\.$/m);
  assert.match(r.findings[0].message, /library\.json|SKILL\.md/);
});

test("formatReport prints the verdict and no Tier line, for a plugin and for a component", () => {
  const plugin = formatReport(evaluate(path.join(FIXTURES, "golden/minimal-skill")));
  assert.match(plugin, /^Pass: 13 core rules\. 22 house rules not run\.$/m);
  assert.ok(!/Tier:/.test(plugin), "a plugin report must not print a Tier line");
  assert.match(plugin, /\d+ error\(s\)/);
  const comp = formatReport(evaluate(path.join(FIXTURES, "golden/lone-skill")));
  assert.match(comp, /^Pass: 4 core rules for a single skill\./m);
  assert.ok(!/Tier:/.test(comp), "component report must not print a Tier line");
});
