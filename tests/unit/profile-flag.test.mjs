import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { evaluate } from "../../scripts/evaluate.mjs";
import { runGate } from "../../scripts/check.mjs";
import { loadPlugin } from "../../scripts/lib/load-plugin.mjs";

// The --profile flag (corpus-run finding A-1): grade a third-party plugin under a chosen profile WITHOUT
// writing askit.config.json into its tree. It mirrors --mode: an opts/CLI value that overrides the loaded
// config's profile, resolved through the same resolveFindings path. The silver fixture fails the house checks
// G2/G4/G5. plain-plugin, which is also the default, resolves them to "off"; the house profile resolves them
// to "error". Plain is the default, so a plain-plugin case also runs the house profile: that is what shows
// the option still arrives.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SF = path.join(ROOT, "tests/fixtures/golden/silver-fixture");
const GOLD_BLOCKERS = ["G2", "G4", "G5"];

const sevOf = (r, reqId) => r.findings.find((f) => f.reqId === reqId)?.effectiveSeverity;

function runCli(script, args) {
  try {
    const stdout = execFileSync(process.execPath, [path.join(ROOT, script), ...args], { encoding: "utf8" });
    return { code: 0, stdout };
  } catch (e) {
    return { code: e.status ?? 1, stdout: String(e.stdout ?? ""), stderr: String(e.stderr ?? "") };
  }
}

// --- evaluate(): opts.profile overrides the (absent) config profile ---

test("evaluate: opts.profile=plain-plugin turns the house Gold checks off without a config file", () => {
  const r = evaluate(SF, { profile: "plain-plugin" });
  assert.equal(r.profile, "plain-plugin", "the report records the active profile");
  for (const id of GOLD_BLOCKERS) {
    assert.equal(sevOf(r, id), "off", `${id} (a house check) is off under plain-plugin`);
  }
  assert.equal(sevOf(evaluate(SF, { profile: "house" }), "G2"), "error", "the option reaches the resolver");
});

test("evaluate: default profile is plain-plugin, and the house checks fire when asked for by either name (regression guard)", () => {
  const def = evaluate(SF);
  assert.equal(def.profile, "plain-plugin");
  assert.equal(sevOf(def, "G2"), "off");
  for (const profile of ["house", "askit-library"]) {
    const r = evaluate(SF, { profile });
    assert.equal(r.profile, "askit-library", "the report keeps the older name");
    assert.equal(sevOf(r, "G2"), "error", `G2 fires as an error under ${profile}`);
  }
});

// --- runGate() (the gate): opts.profile is honored too ---

test("runGate: opts.profile=plain-plugin resolves the house checks off", () => {
  const r = runGate(SF, loadPlugin(SF), { profile: "plain-plugin" });
  for (const id of GOLD_BLOCKERS) {
    assert.equal(r.findings.find((f) => f.reqId === id)?.effectiveSeverity, "off", `${id} off under plain-plugin`);
  }
  const house = runGate(SF, loadPlugin(SF), { profile: "house" });
  assert.equal(house.findings.find((f) => f.reqId === "G2")?.effectiveSeverity, "error", "the option reaches the gate");
});

// --- component scope (ADR 0034): --profile is resolved, not silently dropped ---
// Before the fix, evaluateComponent() never saw opts: a third-party single skill graded with
// --profile plain-plugin still got the house checks (U5), and report.profile was undefined.
// The vague anti-fixture fires U5 (house) as a warn under the default ladder - the discriminating signal.

const VAGUE = path.join(ROOT, "tests/fixtures/anti/weak-description/skills/vague");

test("evaluate component: opts.profile=plain-plugin turns the house U5 off and records the profile", () => {
  const r = evaluate(VAGUE, { profile: "plain-plugin" });
  assert.equal(r.scope, "component");
  assert.equal(r.profile, "plain-plugin", "the component report records the active profile");
  assert.equal(sevOf(r, "U5"), "off", "U5 (house provenance) resolves off under plain-plugin");
  assert.equal(r.summary.warns, 0, "an off finding is not counted as a warning");
  assert.equal(sevOf(evaluate(VAGUE, { profile: "house" }), "U5"), "warn", "the option reaches component scope");
});

test("evaluate component: a skill folder declares no tier, so its default is the core rules and U5 is off (ADR 0067)", () => {
  const r = evaluate(VAGUE);
  assert.equal(r.scope, "component");
  assert.equal(r.profile, "plain-plugin");
  assert.equal(sevOf(r, "U5"), "off");
  assert.equal(r.checks.find((c) => c.reqId === "U5").outcome, "not-run", "and it is not reported as passed");
});

test("evaluate component: U5 still warns when the house rules are asked for, by either name (regression guard)", () => {
  for (const profile of ["house", "askit-library"]) {
    const r = evaluate(VAGUE, { profile });
    assert.equal(r.profile, "askit-library", "the report keeps the older name");
    assert.equal(sevOf(r, "U5"), "warn", profile);
  }
});

test("CLI evaluate.mjs component scope threads --profile through to the JSON report", () => {
  const { code, stdout } = runCli("scripts/evaluate.mjs", [VAGUE, "--format=json", "--profile", "plain-plugin"]);
  const r = JSON.parse(stdout);
  assert.equal(r.scope, "component");
  assert.equal(r.profile, "plain-plugin");
  assert.equal(r.findings.find((f) => f.reqId === "U5")?.effectiveSeverity, "off");
  assert.equal(code, 0, "an off finding must not fail the gate exit");
  const house = JSON.parse(runCli("scripts/evaluate.mjs", [VAGUE, "--format=json", "--profile", "house"]).stdout);
  assert.equal(house.findings.find((f) => f.reqId === "U5")?.effectiveSeverity, "warn", "the flag reaches component scope");
});

test("evaluate component: opts.mode threads through and defaults to local", () => {
  assert.equal(evaluate(VAGUE).mode, "local");
  assert.equal(evaluate(VAGUE, { mode: "published-verdict" }).mode, "published-verdict");
});

// --- component scope + a skill-dir config: file-scoped suppressions must match the finding paths ---
// The config and the findings must share one root (the skill directory). If findings stay rooted at the
// parent dir (file "linkrot/SKILL.md") while the config sits in the skill dir, a natural file glob
// ("SKILL.md") never matches and the suppressed error still fails the gate.

const LINKROT = path.join(ROOT, "tests/fixtures/anti/component-config/linkrot");

test("evaluate component: a file-scoped suppression in the skill-dir config waives the error", () => {
  const r = evaluate(LINKROT);
  const u6 = r.findings.find((f) => f.reqId === "U6");
  assert.ok(u6, "the dangling link fires U6");
  assert.equal(u6.suppressed, true, "the file-scoped suppression matches the component finding path");
  assert.equal(r.summary.errors, 0, "a suppressed error is not counted");
});

test("CLI evaluate.mjs component scope: a suppressed error does not fail the gate (exit 0)", () => {
  const { code } = runCli("scripts/evaluate.mjs", [LINKROT, "--format=json"]);
  assert.equal(code, 0);
});

// --- the CLI surface on both entry points ---

test("CLI evaluate.mjs --profile plain-plugin threads through to the JSON report", () => {
  const { code, stdout } = runCli("scripts/evaluate.mjs", [SF, "--format=json", "--profile", "plain-plugin"]);
  const r = JSON.parse(stdout);
  assert.equal(r.profile, "plain-plugin");
  assert.equal(r.findings.find((f) => f.reqId === "G2")?.effectiveSeverity, "off");
  assert.equal(code, 0, "the report and the process exit must agree after profile resolution");
  const house = runCli("scripts/evaluate.mjs", [SF, "--format=json", "--profile", "house"]);
  assert.equal(JSON.parse(house.stdout).findings.find((f) => f.reqId === "G2")?.effectiveSeverity, "error");
  assert.equal(house.code, 1, "the flag reaches the exit code too");
});

test("CLI evaluate.mjs rejects an unknown --profile with exit 2", () => {
  const { code, stderr } = runCli("scripts/evaluate.mjs", [SF, "--profile", "bogus"]);
  assert.equal(code, 2);
  assert.match(stderr, /invalid --profile/);
});

test("CLI check.mjs rejects an unknown --profile with exit 2", () => {
  const { code, stderr } = runCli("scripts/check.mjs", [SF, "--profile", "bogus"]);
  assert.equal(code, 2);
  assert.match(stderr, /invalid --profile/);
});

test("CLI check.mjs --profile plain-plugin grades the silver fixture without error", () => {
  const { code } = runCli("scripts/check.mjs", [SF, "--profile", "plain-plugin"]);
  assert.equal(code, 0, "plain-plugin grades the valid silver fixture clean");
  assert.equal(runCli("scripts/check.mjs", [SF, "--profile", "house"]).code, 1, "the flag reaches the gate CLI");
});
