import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runGate, gateExitFromFindings } from "../../scripts/check.mjs";

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../fixtures");
const golden = path.join(FIXTURES, "golden/minimal-skill");
const missing = path.join(FIXTURES, "anti/missing-library-json");

test("golden gate passes (exitCode 0, no errors)", () => {
  const r = runGate(golden);
  assert.equal(r.exitCode, 0);
  assert.equal(r.errorCount, 0);
});

test("missing library.json fails the gate under the house rules, which is where U1 lives (ADR 0067)", () => {
  const r = runGate(missing, undefined, { profile: "house" });
  assert.ok(r.findings.some((f) => f.reqId === "U1" && f.effectiveSeverity === "error"));
  assert.ok(r.errorCount >= 1);
});

test("a folder that holds nothing to check could not be run, whatever the profile (exitCode 2, never a pass)", () => {
  // The fixture is one AGENTS.md. With core rules as the default nothing would fail, so without this the
  // wrong folder would read "Pass".
  for (const opts of [{}, { profile: "core" }, { profile: "house" }, { mode: "published-verdict" }]) {
    const r = runGate(missing, undefined, opts);
    assert.equal(r.exitCode, 2, JSON.stringify(opts));
    assert.equal(r.result, "could-not-run", JSON.stringify(opts));
  }
});

test("warnings alone do not fail the gate", () => {
  const r = runGate(path.join(FIXTURES, "anti/weak-description"));
  assert.equal(r.exitCode, 0);
  assert.ok(r.warnCount >= 1);
});

test("gateExitFromFindings: universal-declared, convergent-only error -> exit 0", () => {
  const findings = [{ check: "x", severity: "error", message: "m", file: null, reqId: "S1" }];
  const { exitCode, errorCount } = gateExitFromFindings(findings, "universal");
  assert.equal(exitCode, 0);
  assert.equal(errorCount, 0);
});

test("gateExitFromFindings: universal-declared, universal error -> exit 1", () => {
  const findings = [{ check: "x", severity: "error", message: "m", file: null, reqId: "U1" }];
  const { exitCode, errorCount } = gateExitFromFindings(findings, "universal");
  assert.equal(exitCode, 1);
  assert.equal(errorCount, 1);
});

test("gateExitFromFindings: no declared tier -> all errors count (back-compat)", () => {
  const findings = [{ check: "x", severity: "error", message: "m", file: null, reqId: "S1" }];
  const { exitCode } = gateExitFromFindings(findings, undefined);
  assert.equal(exitCode, 1);
});

test("gateExitFromFindings: convergent-declared, convergent error -> exit 1", () => {
  const findings = [{ check: "x", severity: "error", message: "m", file: null, reqId: "S1" }];
  const { exitCode } = gateExitFromFindings(findings, "convergent");
  assert.equal(exitCode, 1);
});
