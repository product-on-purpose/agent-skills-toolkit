import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { migrateReport } from "../../scripts/lib/migrate-report.mjs";
import { buildConditional } from "../../scripts/evaluate.mjs";
import { renderMarkdown, renderHtml } from "../../scripts/lib/report-render.mjs";
import { CHECKS } from "../../scripts/lib/registry.mjs";
import { gateExitFromFindings } from "../../scripts/check.mjs";
import { assertNoDashes, assertSelfContainedHtml, assertSnapshot } from "./_report-asserts.mjs";

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../fixtures");
const SF = path.join(FIXTURES, "golden/silver-fixture"); // declares convergent; only G2/G4/G5 fail
const SNAP_DIR = path.join(FIXTURES, "golden/report-render");
const SPINE = CHECKS.map((m) => ({ reqId: m.meta.reqId, id: m.meta.id, tier: m.meta.tier }));

function optsFor(r, target, reportType) {
  const lib = JSON.parse(readFileSync(path.join(target, "library.json"), "utf8"));
  const forGate = r.findings.filter((f) => !f.suppressed).map((f) => ({ ...f, severity: f.effectiveSeverity ?? f.severity }));
  const { exitCode } = gateExitFromFindings(forGate);
  return { library: lib, spine: SPINE, conditional: buildConditional(target), date: "2026-01-01", exitCode, reportType };
}

// --- B.1: the migration report object ---

test("migrateReport: decorates the conformance object with a migration block", () => {
  const r = migrateReport(SF, { targetTier: "advanced" });
  assert.equal(r.reportType, "migration");
  assert.equal(r.scope, "plugin");
  assert.equal(r.migration.currentTier, "none", "the tier in library.json is not a level the plugin has");
  assert.equal(r.migration.targetTier, "advanced");
});

test("migrateReport: stages list each tier from current+1 to target with its blockers", () => {
  const r = migrateReport(SF, { targetTier: "advanced" });
  // The plan starts at the bottom whatever library.json declares. Only the last stage has anything to close.
  assert.deepEqual(r.migration.stages.map((s) => s.tier), ["universal", "convergent", "advanced"]);
  assert.deepEqual(r.migration.stages.slice(0, 2).map((s) => s.blockers), [[], []]);
  const adv = r.migration.stages[2];
  assert.deepEqual(adv.blockers.map((b) => b.reqId).sort(), ["G2", "G4", "G5"]);
  assert.ok(adv.blockers.every((b) => b.fixPrompt && b.effort), "each blocker carries a fix prompt and an effort estimate");
});

test("migrateReport: a declared tier does not shorten the plan to the same target", () => {
  const r = migrateReport(SF, { targetTier: "convergent" });
  assert.deepEqual(r.migration.stages, [{ tier: "universal", blockers: [] }, { tier: "convergent", blockers: [] }]);
});

test("migrateReport: an invalid targetTier throws instead of producing an empty plan", () => {
  assert.throws(() => migrateReport(SF, { targetTier: "bogus" }), /invalid targetTier/);
});

// --- B.3: the migration renderer ---

test("migration render: MD and HTML are clean, self-contained, and show the staged plan", () => {
  const r = migrateReport(SF, { targetTier: "advanced" });
  const o = optsFor(r, SF, "migration");
  const md = renderMarkdown(r, o);
  const html = renderHtml(r, o);
  assertNoDashes(md, "migration MD");
  assertNoDashes(html, "migration HTML");
  assertSelfContainedHtml(html);
  const plan = md.split(/^## \d\d Plan by level$/m)[1].split(/^## /m)[0];
  assert.match(plan, /^\| Bronze \|  \| Nothing to fix\. \|/m, "a level with nothing to fix keeps its row");
  for (const id of ["G2", "G4", "G5"]) assert.match(plan, new RegExp(`^\\| Gold \\| ${id} \\|`, "m"));
  assert.match(html, /Plan by level/);
  assert.doesNotMatch(md + html, /earns|not declared|satisfies its claimed grade|fully satisfied/i, "it grades nobody");
});

test("a migration plan and its prompts repeat the run that found the errors, house rules included", () => {
  const r = migrateReport(SF, { targetTier: "advanced" });
  for (const b of r.migration.stages[2].blockers) assert.match(b.fixPrompt, /Then run node scripts\/check\.mjs \. --profile house and confirm/);
  assert.match(renderMarkdown(r, optsFor(r, SF, "migration")), /`node scripts\/check\.mjs \. --profile house` reproduces it/);
});

test("migration render: golden MD snapshot", () => {
  const r = migrateReport(SF, { targetTier: "advanced" });
  assertSnapshot(renderMarkdown(r, optsFor(r, SF, "migration")), SNAP_DIR, "migration-silver-to-gold.expected.md");
});

test("migration render: golden HTML snapshot", () => {
  const r = migrateReport(SF, { targetTier: "advanced" });
  assertSnapshot(renderHtml(r, optsFor(r, SF, "migration")), SNAP_DIR, "migration-silver-to-gold.expected.html");
});
