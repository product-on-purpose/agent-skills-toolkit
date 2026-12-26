import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { mkdtempSync, cpSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { buildResultBadgePayload, resolveGradedSha } from "../../scripts/gen-tier-badge.mjs";
import { mkdirSync } from "node:fs";

// Proves workstream 3 of v1.11.0 ("reach"): a CI-generated, sha-pinned badge. The payload is a pure
// serialization of an already-computed result plus the facts the caller supplies (rule counts, sha,
// Standard pin, date) - no new grading decision is made there.
// See the module docblock in scripts/gen-tier-badge.mjs for the shields.io endpoint-badge contract.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCRIPT = path.join(ROOT, "scripts", "gen-tier-badge.mjs");
const SILVER_FIXTURE = path.join(ROOT, "tests", "fixtures", "golden", "silver-fixture");

// --- buildResultBadgePayload: the pure function, every input pinned ---

const INPUT = { result: "pass", warns: 0, core: 13, house: 22, standard: "0.12", sha: "ad507e2", gradedAt: "2026-08-11" };

test("buildResultBadgePayload emits a valid shields.io endpoint-badge shape (schemaVersion 1, label, message, color)", () => {
  const p = buildResultBadgePayload(INPUT);
  assert.equal(p.schemaVersion, 1);
  assert.equal(p.label, "rule check");
  assert.equal(typeof p.message, "string");
  assert.equal(typeof p.color, "string");
});

test("buildResultBadgePayload's message names the result, the rules that ran, the sha, the Standard pin, and the date", () => {
  const p = buildResultBadgePayload(INPUT);
  assert.equal(p.message, "pass (13 core, 22 house) @ ad507e2 - Standard 0.12 - 2026-08-11");
});

test("buildResultBadgePayload carries the same facts as top-level fields too, for a consumer reading the JSON directly rather than through shields.io", () => {
  const p = buildResultBadgePayload(INPUT);
  assert.equal(p.result, "pass");
  assert.equal(p.tier, "none", "readers of this file may require a string");
  assert.equal(p.sha, "ad507e2");
  assert.equal(p.standard, "0.12");
  assert.equal(p.gradedAt, "2026-08-11");
});

test("buildResultBadgePayload picks a distinct color per result (pass/fail/could-not-run all differ)", () => {
  const colors = ["pass", "fail", "could-not-run"].map((result) => buildResultBadgePayload({ ...INPUT, result }).color);
  assert.ok(colors.every((c) => /^[0-9a-f]{6}$/.test(c)), `every result has a color: ${colors.join(", ")}`);
  assert.equal(new Set(colors).size, colors.length, "every result must render a visually distinct color");
});

test("buildResultBadgePayload handles a null Standard pin (no library.json standard field) without throwing", () => {
  const p = buildResultBadgePayload({ ...INPUT, standard: null });
  assert.equal(p.standard, null);
  assert.match(p.message, /no Standard edition claimed/);
  assert.doesNotThrow(() => JSON.stringify(p));
});

test("buildResultBadgePayload reads a failing result as a real, unsoftened claim, not a fabricated pass", () => {
  const p = buildResultBadgePayload({ ...INPUT, result: "fail", warns: 2 });
  assert.match(p.message, /^fail \(/);
  assert.doesNotMatch(p.message, /pass/);
});

// --- resolveGradedSha: environment first, git fallback, never throws ---

test("resolveGradedSha prefers GITHUB_SHA (short-formed to 7 chars) over a git subprocess", () => {
  const sha = resolveGradedSha(ROOT, { GITHUB_SHA: "ad507e2abcdef1234567890abcdef1234567890" });
  assert.equal(sha, "ad507e2");
});

test("resolveGradedSha falls back to `git rev-parse` when GITHUB_SHA is not set", () => {
  const sha = resolveGradedSha(ROOT, {});
  assert.match(sha, /^[0-9a-f]{7,40}$|^unknown$/, "must be a short hex sha or the explicit unknown fallback");
});

// --- CLI: real output for this repository, and the required broken-input demonstration ---

test("CLI gen-tier-badge.mjs prints a parseable JSON payload for this repository's own root", () => {
  const stdout = execFileSync(process.execPath, [SCRIPT, ROOT], { encoding: "utf8" });
  const parsed = JSON.parse(stdout);
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.label, "rule check");
  assert.ok(parsed.sha, "must carry a graded sha");
  assert.ok(parsed.gradedAt, "must carry a graded date");
});

test("CLI gen-tier-badge.mjs --out writes the payload to a file instead of stdout", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-badge-out-"));
  try {
    const outFile = path.join(dir, "tier.json");
    execFileSync(process.execPath, [SCRIPT, ROOT, "--out", outFile], { encoding: "utf8" });
    const parsed = JSON.parse(readFileSync(outFile, "utf8"));
    assert.equal(parsed.schemaVersion, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// deploy-pages.yml writes into site/dist/badges/tier.json, a subdirectory `astro build` does not
// create on its own - the generator must make the parent directory itself rather than assume it
// exists, the same way this repository's other generators (gen-index.mjs, gen-manifest.mjs) do.
test("CLI gen-tier-badge.mjs --out creates a non-existent parent directory rather than failing", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-badge-nested-"));
  try {
    const outFile = path.join(dir, "dist", "badges", "tier.json");
    execFileSync(process.execPath, [SCRIPT, ROOT, "--out", outFile], { encoding: "utf8" });
    const parsed = JSON.parse(readFileSync(outFile, "utf8"));
    assert.equal(parsed.schemaVersion, 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The required "proof it is live" demonstration (W3 acceptance: "the badge reflects a real graded
// sha, and a deliberately-broken fixture changes it"). Copies the Silver-shaped golden fixture, asks for
// S1 by name, runs the generator to get the baseline, then deliberately removes `agent-targets` and
// re-runs it, proving the result - and therefore the badge's message and color - actually moves in
// response to a real change on disk, not just in theory. The fixture's `tier` decides none of it.
test("CLI gen-tier-badge.mjs: a deliberately-broken fixture changes the badge's result, message, and color (the required live-proof demonstration)", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-badge-demo-"));
  try {
    cpSync(SILVER_FIXTURE, dir, { recursive: true });
    const libPath = path.join(dir, "library.json");
    const configPath = path.join(dir, "askit.config.json");
    const badge = () => JSON.parse(execFileSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" }));
    writeFileSync(configPath, JSON.stringify({ rules: { S1: "error" } }), "utf8");
    const before = badge();
    assert.equal(before.result, "pass", "the unmodified Silver fixture must pass with S1 switched on");

    // Deliberately break it: remove the field S1 requires.
    const lib = JSON.parse(readFileSync(libPath, "utf8"));
    delete lib["agent-targets"];
    writeFileSync(libPath, JSON.stringify(lib, null, 2), "utf8");

    const after = badge();
    assert.equal(after.result, "fail", "removing agent-targets must fail S1");
    assert.equal(after.tier, "none");
    assert.notEqual(after.message, before.message, "the badge message must visibly change");
    assert.notEqual(after.color, before.color, "the badge color must visibly change");

    // The tier still says Silver, and S1 is no longer asked for: nothing is left to fail.
    rmSync(configPath);
    assert.equal(badge().result, "pass", "a tier in library.json switches no house rule on");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- the badge is a PUBLISHED verdict, and its subject must not be able to raise it ---

test("a subject cannot raise its own public badge", () => {
  // This is the single most public artifact the project produces: a badge on a README stating a result to
  // strangers. The generator once resolved it through the SUBJECT'S OWN askit.config.json - so a plugin could suppress a finding about itself and publish a
  // passing badge at a commit whose published-verdict gate fails. ADR 0044 draws exactly that boundary
  // everywhere except, until now, the one output nobody reading it can inspect.
  //
  // The fixture isolates ONE core-rule error on purpose. An earlier version of this probe left U13
  // failing beside U6, so suppressing U6 could not move the result and the check reported "no difference"
  // both before and after the fix - passing for a reason that had nothing to do with the behavior.
  const dir = mkdtempSync(path.join(tmpdir(), "askit-badge-trust-"));
  try {
    mkdirSync(path.join(dir, "skills", "demo"), { recursive: true });
    writeFileSync(path.join(dir, "library.json"), JSON.stringify({
      name: "t", version: "0.1.0",
      description: "A fixture isolating exactly one Universal-tier error, so this test measures what it claims to.",
      standard: "0.13", tier: "universal", prefix: "t",
      components: { skills: [{ name: "demo", path: "skills/demo", version: "0.1.0", description: "A demo skill registered properly so U13 passes." }] },
    }, null, 2));
    writeFileSync(path.join(dir, "AGENTS.md"), "# t\n\nGuidance.\n");
    writeFileSync(path.join(dir, "skills", "demo", "SKILL.md"),
      "---\nname: demo\ndescription: A demo skill carrying a deliberately broken reference link.\n---\n\n# demo\n\nSee [missing](./nope.md).\n");

    const badgeResult = () => JSON.parse(execFileSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" })).result;

    assert.equal(badgeResult(), "fail", "the fixture really does fail on its own, with no config at all");

    // Every subject-owned lever that could plausibly raise a result.
    for (const [label, cfg] of [
      ["a suppression of its own U6", { suppressions: [{ reqId: "U6", reason: "we accept this" }] }],
      ["turning U6 off outright", { rules: { U6: "off" } }],
      ["reducing U6 to a warning", { rules: { U6: "warn" } }],
      ["selecting a laxer profile", { profile: "plain-plugin" }],
    ]) {
      writeFileSync(path.join(dir, "askit.config.json"), JSON.stringify(cfg, null, 2));
      assert.equal(badgeResult(), "fail", `${label} must not raise the published badge`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
