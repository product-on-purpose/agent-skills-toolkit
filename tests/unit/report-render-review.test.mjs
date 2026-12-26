import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { evaluate, applyAdvisory, buildConditional } from "../../scripts/evaluate.mjs";
import { renderMarkdown, renderHtml } from "../../scripts/lib/report-render.mjs";
import { CHECKS } from "../../scripts/lib/registry.mjs";
import { gateExitFromFindings } from "../../scripts/check.mjs";
import { assertNoDashes, assertSelfContainedHtml, assertSnapshot } from "./_report-asserts.mjs";

const FIXTURES = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../fixtures");
const SF = path.join(FIXTURES, "golden/silver-fixture"); // fails three house rules; the review must not change that
const SNAP_DIR = path.join(FIXTURES, "golden/report-render");
const SPINE = CHECKS.map((m) => ({ reqId: m.meta.reqId, id: m.meta.id, tier: m.meta.tier }));

function optsFor(r, target, reportType) {
  const lib = JSON.parse(readFileSync(path.join(target, "library.json"), "utf8"));
  const forGate = r.findings.filter((f) => !f.suppressed).map((f) => ({ ...f, severity: f.effectiveSeverity ?? f.severity }));
  const { exitCode } = gateExitFromFindings(forGate);
  return { library: lib, spine: SPINE, conditional: buildConditional(target), date: "2026-01-01", exitCode, reportType };
}

// A frozen review object. These are produced by an LLM layer (askit-reviewer) at runtime; the test injects a
// fixed one so the renderer (a pure projection) is what is under test.
function reviewObject() {
  return {
    ...evaluate(SF, { profile: "house" }),
    reportType: "review",
    review: {
      model: "claude-opus-4-8",
      effort: "high",
      date: "2026-01-01",
      findings: [
        { area: "scoping", severity: "major", message: "the single skill mixes drafting and review responsibilities; consider splitting", file: "skills/sf-do-thing/SKILL.md", provenance: "objective" },
        { area: "naming", severity: "minor", message: "sf-do-thing names the prefix but not the concrete action", file: "skills/sf-do-thing/SKILL.md", provenance: "house-preference" },
      ],
    },
    insights: [
      "The library is small and correctness-clean; its only real gap is the self-proving Gold tail.",
      "Sharper component naming would improve agent routing.",
    ],
  };
}

test("review render: advisory findings and insights render, labeled advisory, with a model stamp", () => {
  const r = reviewObject();
  const o = optsFor(r, SF, "review");
  const md = renderMarkdown(r, o);
  const html = renderHtml(r, o);
  assertNoDashes(md, "review MD");
  assertNoDashes(html, "review HTML");
  assertSelfContainedHtml(html);
  assert.match(md, /advisory/i);
  assert.ok(md.includes("claude-opus-4-8"), "the generating model is stamped");
  assert.ok(md.includes("objective") && md.includes("house-preference"), "the provenance tags render");
  assert.ok(md.includes("Sharper component naming"), "the insights render");
});

test("review render: the advisory layer never moves the deterministic result", () => {
  const r = reviewObject();
  const md = renderMarkdown(r, optsFor(r, SF, "review"));
  assert.equal(r.result, "fail", "the gate result is preserved");
  assert.ok(md.includes(`**${r.verdict}**`), "the gate verdict is the one stated");
  assert.match(md, /^\| Result \| Fail \|$/m);
  assert.equal(r.result, "fail", "the result is the gate's, unchanged by the review");
});

test("review: a hostile advisory cannot overwrite the exit code, findings, or the stated result (applyAdvisory allowlist)", () => {
  const base = evaluate(SF, { profile: "house" });
  // A malformed or hallucinated advisory that also carries deterministic keys it must NOT be able to set.
  const hostile = { review: { model: "x", effort: "high", date: "2026-01-01", findings: [] }, insights: [], tier: "advanced", exitCode: 9, result: "pass", verdict: "Pass: forged.", checks: [], findings: [], byRule: {}, summary: { errors: 0, warns: 0 }, satisfies: ["advanced"], blocked: {} };
  const r = applyAdvisory(base, "review", hostile);
  assert.equal(r.exitCode, base.exitCode, "the advisory cannot overwrite the exit code");
  assert.equal("tier" in r, false, "nor add a field of its own");
  assert.equal(r.findings.length, base.findings.length, "the advisory cannot overwrite the gate findings");
  assert.equal(Object.keys(r.byRule).length, Object.keys(base.byRule).length, "the advisory cannot overwrite byRule");
  const md = renderMarkdown(r, optsFor(r, SF, "review"));
  assert.equal(r.result, base.result, "the advisory cannot overwrite the gate result");
  assert.equal(r.verdict, base.verdict, "the advisory cannot overwrite the gate verdict");
  assert.equal(r.checks.length, base.checks.length, "the advisory cannot overwrite the rule outcomes");
  assert.ok(md.includes(`**${base.verdict}**`), "the verdict stated is the gate's, not the advisory's");
  assert.match(md, /^\| Result \| Fail \|$/m, "the failing result is not laundered to a pass");
  assert.ok(!md.includes("forged"), "the advisory did not write the verdict");
});

test("review render: golden MD snapshot", () => {
  const r = reviewObject();
  assertSnapshot(renderMarkdown(r, optsFor(r, SF, "review")), SNAP_DIR, "review-silver.expected.md");
});

test("review render: golden HTML snapshot", () => {
  const r = reviewObject();
  assertSnapshot(renderHtml(r, optsFor(r, SF, "review")), SNAP_DIR, "review-silver.expected.html");
});

// --- v1.4.1 hardening (Codex review) ---

test("review render: a malformed advisory (missing findings) renders without crashing", () => {
  const r = { ...evaluate(SF), reportType: "review", review: { model: "x" } };
  assert.doesNotThrow(() => {
    renderMarkdown(r, optsFor(r, SF, "review"));
    renderHtml(r, optsFor(r, SF, "review"));
  });
});

test("review render: a hostile advisory message and model are HTML-escaped in Markdown", () => {
  const r = { ...evaluate(SF), reportType: "review", review: { model: "<img src=x onerror=alert(1)>", effort: "high", date: "2026-01-01", findings: [{ area: "scoping", severity: "major", message: "bad <script>alert(1)</script>", file: "f", provenance: "objective" }] } };
  const md = renderMarkdown(r, optsFor(r, SF, "review"));
  assert.ok(!md.includes("<script>alert(1)</script>"), "a raw script tag must not survive in the Markdown");
  assert.ok(!md.includes("<img src=x"), "a raw img tag (the model name) must not survive in the Markdown");
  assert.ok(md.includes("&lt;script&gt;"), "the angle brackets are escaped");
});

test("review render: a hostile advisory insight is HTML-escaped in the Markdown (completes the advisory escaping)", () => {
  // Insights are untrusted free-text from the review advisory layer, the same data class as a finding message.
  // The HTML renderer escapes them; the Markdown twin must too, or a raw tag survives into a rendered .md.
  const r = { ...evaluate(SF), reportType: "review", review: { model: "x", effort: "high", date: "2026-01-01", findings: [] }, insights: ["sneaky <script>steal()</script> insight"] };
  const md = renderMarkdown(r, optsFor(r, SF, "review"));
  assert.ok(!md.includes("<script>steal()</script>"), "a raw script tag in an insight must not survive in the Markdown");
  assert.ok(md.includes("&lt;script&gt;"), "the insight's angle brackets are escaped");
});
