import { test } from "node:test";
import assert from "node:assert/strict";
import { runGate } from "../../scripts/check.mjs";
import { evaluate } from "../../scripts/evaluate.mjs";

const REPO = process.cwd();

test("the repository seed passes its own gate", () => {
  const r = runGate(REPO);
  assert.equal(r.errorCount, 0, JSON.stringify(r.findings.filter((f) => f.severity === "error"), null, 2));
  assert.equal(r.warnCount, 0, JSON.stringify(r.findings.filter((f) => f.severity === "warn"), null, 2));
  assert.equal(r.exitCode, 0);
});

test("the repository self-validates with all 35 rules in force: no error and no warning", () => {
  const r = evaluate(REPO);
  assert.equal(r.verdict, "Pass: 13 core rules, and all 22 house rules this plugin chose.");
  assert.equal(r.checks.length, 35);
  assert.deepEqual(r.checks.filter((c) => c.outcome === "not-run").map((c) => c.reqId), []);
  assert.equal(r.summary.errors, 0);
  assert.equal(r.summary.warns, 0);
});
