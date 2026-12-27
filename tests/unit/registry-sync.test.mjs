import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadPlugin } from "../../scripts/lib/load-plugin.mjs";
import { CHECKS, runAllChecks, provenanceByReq } from "../../scripts/lib/registry.mjs";
import { PROVENANCE } from "../../scripts/lib/findings.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

// Guards the deterministic/LLM boundary (Design Principle 3, ADR 0023): every gate check
// MUST be synchronous and return an array. A future check that calls a model (returning a
// Promise) would fail here, before it could affect a CI pass/fail.
test("every registered check returns an array synchronously (deterministic gate)", () => {
  const ctx = loadPlugin(REPO_ROOT);
  for (const m of CHECKS) {
    const r = m.check(ctx);
    assert.ok(Array.isArray(r), `check ${m.meta?.id} must return an array synchronously (got ${r && r.constructor ? r.constructor.name : typeof r})`);
  }
  assert.ok(Array.isArray(runAllChecks(ctx)));
});

// The 30-check spine: Bronze U1-U9, U11-U13 (12) + Silver S1-S8 (8) + Gold G1-G10 (10). Adding or
// removing a check is a deliberate spine change, so this count is asserted explicitly (it caught
// silent +1 drift historically). Bump it WITH the check, never to make a red test green. U10
// (no-dashes) was retired in Standard v0.11; U13 (skill-registration) was added in Standard v0.12 (ADR 0035);
// U14 (agent-restricted-fields) was added in Standard v0.13 (ADR 0045); U18 (command-size-cap) was
// added in Standard v0.16 (ADR 0058).
test("the spine is exactly 35 checks (U1-U9, U11-U18 + S1-S8 + G1-G10)", () => {
  assert.equal(CHECKS.length, 35);
});

// Every check backs a distinct reqId (a duplicate would let two modules claim one requirement).
test("every registered check has a unique reqId", () => {
  const reqIds = CHECKS.map((m) => m.meta?.reqId).filter((r) => r != null);
  assert.equal(new Set(reqIds).size, reqIds.length, "duplicate reqId among registered checks");
});

// ADR 0027 (F1): every check declares the Standard version it was introduced at (meta.since), so the
// standard-aware gate can downgrade a post-pin requirement to warn. A check that forgets `since` would
// default to the baseline sentinel and silently never downgrade; this assertion makes the omission fail.
test("every registered check declares a non-empty meta.since [R-SINCE-1]", () => {
  for (const m of CHECKS) {
    assert.equal(typeof m.meta?.since, "string", `check ${m.meta?.id} must declare a string meta.since`);
    assert.ok(m.meta.since.length > 0, `check ${m.meta?.id} meta.since must be non-empty`);
  }
});

// The since values are fixed by ADR 0027 + ADR 0035 + ADR 0045: the five ADR 0024 checks (U12 + G7-G10)
// are "0.10"; U13 (skill-registration) is "0.12" (the first Standard growth since 0.11, ADR 0035); U14
// (agent-restricted-fields) is "0.13" (ADR 0045); every other check is the "0.x" pre-policy baseline
// (0.11 was a relaxation, so it adds no new since). Diff this against the F1 SPEC sec 3 table with zero
// discrepancies.
test("the reqId -> since map matches the ADR 0027 + ADR 0035 + ADR 0045 + ADR 0046 + ADR 0050 + ADR 0052 + ADR 0058 baseline table [R-SINCE-2]", () => {
  const since010 = new Set(["U12", "G7", "G8", "G9", "G10"]);
  const since012 = new Set(["U13"]);
  const since013 = new Set(["U14"]);
  const since014 = new Set(["U15", "U16", "U17"]);
  const since016 = new Set(["U18"]);
  for (const m of CHECKS) {
    const expected = since016.has(m.meta.reqId) ? "0.16" : since014.has(m.meta.reqId) ? "0.14" : since013.has(m.meta.reqId) ? "0.13" : since012.has(m.meta.reqId) ? "0.12" : since010.has(m.meta.reqId) ? "0.10" : "0.x";
    assert.equal(m.meta.since, expected, `${m.meta.reqId} (${m.meta.id}) should be since ${expected}`);
  }
});

// F3: every check declares a provenance in the allowed set, and provenanceByReq() covers the whole spine,
// so the report's real-issues vs profile-conformance split (and the published-verdict clamp) can rely on
// it. A future check that forgets `provenance` fails here rather than silently defaulting in production.
test("every registered check declares a meta.provenance in the PROVENANCE enum [F3]", () => {
  const allowed = new Set(Object.values(PROVENANCE));
  for (const m of CHECKS) {
    assert.ok(allowed.has(m.meta?.provenance), `check ${m.meta?.id} must declare a provenance in ${[...allowed].join("/")} (got ${m.meta?.provenance})`);
  }
  assert.equal(provenanceByReq().size, CHECKS.length, "provenanceByReq() covers every registered reqId");
});

// Tiers are retired (ADR 0067). A `tier` in a meta would be a second way to sort the rules beside the provenance,
// and the two could disagree about one rule. The folder is read from disk and not from CHECKS, because a module
// that is not registered, like agentskills.mjs, would otherwise be missed.
test("no check module has a tier in its meta", async () => {
  const dir = path.join(REPO_ROOT, "scripts/checks");
  const files = readdirSync(dir).filter((f) => f.endsWith(".mjs"));
  assert.ok(files.length > CHECKS.length, "the control: the folder holds every registered check and the one that is not");
  for (const file of files) {
    const { meta } = await import(pathToFileURL(path.join(dir, file)).href);
    assert.ok(meta, `${file} exports no meta`);
    assert.equal(Object.hasOwn(meta, "tier"), false, `${file} has a tier in its meta again`);
  }
});
