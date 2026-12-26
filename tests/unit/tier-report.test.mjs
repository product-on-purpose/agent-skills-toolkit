import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { computeTierReport } from "../../scripts/tier-report.mjs";
import { runGate } from "../../scripts/check.mjs";
import { tierRetirementNotice } from "../../scripts/lib/run-result.mjs";
import { configFrom } from "../../scripts/lib/config.mjs";

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../fixtures");
const golden = path.join(FIXTURES, "golden/minimal-skill");
const missing = path.join(FIXTURES, "anti/missing-library-json");

const NO_TIER = { tier: "none", satisfies: [], blocked: {}, declaredTier: null, declaredTierValid: true };
const houseErrors = (dir) => runGate(dir, undefined, { profile: "house" }).findings.filter((f) => f.effectiveSeverity === "error").map((f) => f.reqId);

test("golden, which declares universal, gets no grade, and its missing S1, S2 and S3 fail a house run", () => {
  assert.deepEqual(computeTierReport(golden), NO_TIER);
  // The minimal-skill fixture has no agent-targets, prefix or components. Its declared tier used to hold those back.
  for (const reqId of ["S1", "S2", "S3"]) assert.ok(houseErrors(golden).includes(reqId), `${reqId} expected`);
  assert.equal(runGate(golden, undefined, { profile: "house" }).exitCode, 1);
  assert.equal(runGate(golden).exitCode, 0, "and nobody who did not ask hears of them");
});

test("a target that declares no tier has no level and no ladder, whatever its findings (ADR 0067)", () => {
  const u1 = [{ check: "library-json", reqId: "U1", severity: "error", effectiveSeverity: "error", message: "x" }];
  for (const findings of [[], u1]) {
    assert.deepEqual(computeTierReport(missing, undefined, findings), { tier: "none", satisfies: [], blocked: {}, declaredTier: null, declaredTierValid: true });
  }
});

test("declared advanced but failing U2: no burndown, and U2 fails only a house run", () => {
  const dir = path.join(FIXTURES, "anti/overclaim-advanced");
  assert.deepEqual(computeTierReport(dir), NO_TIER);
  assert.ok(houseErrors(dir).includes("U2"));
  assert.ok(!runGate(dir).findings.some((f) => f.reqId === "U2" && f.effectiveSeverity === "error"));
});

test("computeTierReport names no declared tier, even for a library.json that has one", () => {
  assert.equal(computeTierReport(missing).declaredTier, null);
  assert.equal(computeTierReport(golden).declaredTier, null);
});

test("a tier field, readable or not, earns NO grade and gets the same one line", () => {
  const library = (data) => ({ data, parseError: null });
  const line = tierRetirementNotice(library({ tier: "universal" }), configFrom({}));
  assert.match(line, /^Tiers are retired/);
  // Presence is the question, not nullishness: `null` and "" are fields somebody wrote.
  for (const tier of ["advanced", "banana", "ADVANCED", "Gold", "", null, 3]) {
    assert.deepEqual(computeTierReport(".", { library: library({ tier }), root: "." }, []), NO_TIER, JSON.stringify(tier));
    assert.equal(tierRetirementNotice(library({ tier }), configFrom({})), line, `${JSON.stringify(tier)}: the line quotes nothing back`);
  }
  assert.equal(tierRetirementNotice(library({}), configFrom({})), "", "a MISSING field gets no line");
});
