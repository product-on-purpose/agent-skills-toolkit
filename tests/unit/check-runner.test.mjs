import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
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
  // The one house rule that only warns is asked for by name, on a copy, so that nothing else can fail the run.
  const dir = mkdtempSync(path.join(tmpdir(), "askit-warnonly-"));
  try {
    cpSync(path.join(FIXTURES, "anti/weak-description"), dir, { recursive: true });
    writeFileSync(path.join(dir, "askit.config.json"), JSON.stringify({ rules: { U5: "warn" } }));
    const r = runGate(dir);
    assert.equal(r.exitCode, 0);
    assert.ok(r.warnCount >= 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("gateExitFromFindings: an S error counts, also for an older caller that still passes the lowest tier (ADR 0067)", () => {
  const findings = [{ check: "x", severity: "error", message: "m", file: null, reqId: "S1" }];
  const { exitCode, errorCount } = gateExitFromFindings(findings, "universal");
  assert.equal(exitCode, 1);
  assert.equal(errorCount, 1);
});

test("gateExitFromFindings: a U error counts, also for a caller that still passes a tier", () => {
  const findings = [{ check: "x", severity: "error", message: "m", file: null, reqId: "U1" }];
  const { exitCode, errorCount } = gateExitFromFindings(findings, "universal");
  assert.equal(exitCode, 1);
  assert.equal(errorCount, 1);
});

test("gateExitFromFindings: an S error counts when the second argument is undefined", () => {
  const findings = [{ check: "x", severity: "error", message: "m", file: null, reqId: "S1" }];
  const { exitCode } = gateExitFromFindings(findings, undefined);
  assert.equal(exitCode, 1);
});

test("gateExitFromFindings: an S error counts for a caller that still passes the tier it belonged to", () => {
  const findings = [{ check: "x", severity: "error", message: "m", file: null, reqId: "S1" }];
  const { exitCode } = gateExitFromFindings(findings, "convergent");
  assert.equal(exitCode, 1);
});
