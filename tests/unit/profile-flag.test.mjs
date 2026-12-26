import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execFileSync } from "node:child_process";
import { evaluate } from "../../scripts/evaluate.mjs";
import { evaluateMarketplace } from "../../scripts/lib/marketplace/evaluate-marketplace.mjs";
import { runGate } from "../../scripts/check.mjs";
import { loadPlugin } from "../../scripts/lib/load-plugin.mjs";
import { edited, withPlugin } from "./_tierless-plugin.mjs";

// The --profile flag (corpus-run finding A-1): grade a third-party plugin under a chosen profile WITHOUT
// writing askit.config.json into its tree. It mirrors --mode: an opts/CLI value that overrides the loaded
// config's profile, resolved through the same resolveFindings path. The silver fixture fails the house checks
// G2/G4/G5. plain-plugin, which is also the default, resolves them to "off"; the house profile resolves them
// to "error". Plain is the default, so on a plugin that chose nothing a dropped plain-plugin flag shows nowhere.
// Every plain-plugin case therefore grades a copy whose own config chose the house rules.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SF = path.join(ROOT, "tests/fixtures/golden/silver-fixture");
const GOLD_BLOCKERS = ["G2", "G4", "G5"];

const sevOf = (r, reqId) => r.findings.find((f) => f.reqId === reqId)?.effectiveSeverity;

/** Hand `use` a copy of a fixture whose own askit.config.json chooses the house rules. */
function choosingHouse(fixture, use) {
  const dir = path.join(mkdtempSync(path.join(tmpdir(), "askit-profile-flag-")), path.basename(fixture));
  try {
    cpSync(fixture, dir, { recursive: true });
    writeFileSync(path.join(dir, "askit.config.json"), JSON.stringify({ profile: "house" }));
    return use(dir);
  } finally { rmSync(path.dirname(dir), { recursive: true, force: true }); }
}

function runCli(script, args) {
  try {
    const stdout = execFileSync(process.execPath, [path.join(ROOT, script), ...args], { encoding: "utf8" });
    return { code: 0, stdout };
  } catch (e) {
    return { code: e.status ?? 1, stdout: String(e.stdout ?? ""), stderr: String(e.stderr ?? "") };
  }
}

// --- evaluate(): opts.profile overrides the config's profile ---

test("evaluate: opts.profile=plain-plugin turns the house checks off for a plugin that chose them", () => {
  choosingHouse(SF, (dir) => {
    for (const id of GOLD_BLOCKERS) assert.equal(sevOf(evaluate(dir), id), "error", `the control: ${id} fires without the option`);
    for (const profile of ["plain-plugin", "core"]) {
      const r = evaluate(dir, { profile });
      assert.equal(r.profile, "plain-plugin", "the report records the active profile");
      for (const id of GOLD_BLOCKERS) assert.equal(sevOf(r, id), "off", `${id} (a house check) is off under ${profile}`);
    }
  });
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

test("runGate: opts.profile=plain-plugin resolves the house checks off for a plugin that chose them", () => {
  choosingHouse(SF, (dir) => {
    assert.equal(runGate(dir, loadPlugin(dir)).exitCode, 1, "the control: it fails its own choice");
    const r = runGate(dir, loadPlugin(dir), { profile: "plain-plugin" });
    for (const id of GOLD_BLOCKERS) assert.equal(sevOf(r, id), "off", `${id} off under plain-plugin`);
    assert.equal(r.exitCode, 0);
  });
  assert.equal(sevOf(runGate(SF, loadPlugin(SF), { profile: "house" }), "G2"), "error", "house reaches the gate too");
});

test("a catalogue passes the caller's profile to a member that chose the house rules", () => {
  choosingHouse(SF, (dir) => {
    const root = path.dirname(dir);
    mkdirSync(path.join(root, ".claude-plugin"));
    writeFileSync(path.join(root, ".claude-plugin/marketplace.json"), JSON.stringify({ name: "c", plugins: [{ name: "silver-fixture", version: "0.1.0", source: "./silver-fixture" }] }));
    assert.equal(evaluateMarketplace(root).members[0].result, "fail", "the control");
    assert.equal(evaluateMarketplace(root, { profile: "core" }).members[0].result, "pass");
  });
});

// --- component scope (ADR 0034): --profile is resolved, not silently dropped ---
// Before the fix, evaluateComponent() never saw opts: a third-party single skill graded with
// --profile plain-plugin still got the house checks (U5), and report.profile was undefined.
// The vague anti-fixture fires U5 (house) as a warn under the default ladder - the discriminating signal.

const VAGUE = path.join(ROOT, "tests/fixtures/anti/weak-description/skills/vague");

test("evaluate component: opts.profile=plain-plugin turns the house U5 off and records the profile", () => {
  choosingHouse(VAGUE, (dir) => {
    assert.equal(sevOf(evaluate(dir), "U5"), "warn", "the control: the skill's own config chose the house rules");
    const r = evaluate(dir, { profile: "plain-plugin" });
    assert.equal(r.scope, "component");
    assert.equal(r.profile, "plain-plugin", "the component report records the active profile");
    assert.equal(sevOf(r, "U5"), "off", "U5 (house provenance) resolves off under plain-plugin");
    assert.equal(r.summary.warns, 0, "an off finding is not counted as a warning");
  });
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
  const { code, stdout } = choosingHouse(VAGUE, (dir) => runCli("scripts/evaluate.mjs", [dir, "--format=json", "--profile", "plain-plugin"]));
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
  const { code, stdout } = choosingHouse(SF, (dir) => runCli("scripts/evaluate.mjs", [dir, "--format=json", "--profile", "plain-plugin"]));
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

test("CLI check.mjs and tier-report.mjs: --profile plain-plugin overrides a plugin that chose the house rules", () => {
  choosingHouse(SF, (dir) => {
    for (const script of ["scripts/check.mjs", "scripts/tier-report.mjs"]) {
      assert.equal(runCli(script, [dir]).code, 1, `the control: ${script} fails it on its own choice`);
      assert.equal(runCli(script, [dir, "--profile", "plain-plugin"]).code, 0, script);
      assert.equal(runCli(script, [dir, "--profile=core"]).code, 0, script);
    }
  });
  assert.equal(runCli("scripts/check.mjs", [SF, "--profile", "house"]).code, 1, "house reaches the gate CLI too");
});

test("CLI tier-report.mjs takes --strict and refuses an unknown flag, exactly as check.mjs does", () => {
  // The pin of this fixture holds its one error back, so only --strict makes it fail.
  const held = path.join(ROOT, "tests/fixtures/anti/chain-string-orphan-rules-error");
  for (const [args, code] of [[[held], 0], [[held, "--strict"], 1], [[held, "--stict"], 2], [[SF, "--proflie=house"], 2], [[SF, "--no-advisory"], 0], [[SF, "--json"], 0]]) {
    for (const script of ["scripts/check.mjs", "scripts/tier-report.mjs"]) assert.equal(runCli(script, args).code, code, `${script} ${args.slice(1).join(" ")}`);
  }
  // Command lines that a second parser read in another way than check's.
  for (const args of [["--profile", held], [held, "--mode"], [path.join(SF, "gone")], [path.join(SF, "library.json")], [""], ["-x"], [held, "--strict", "--profile=core"], [held, SF, "--strict"]]) {
    const [check, tier] = ["scripts/check.mjs", "scripts/tier-report.mjs"].map((script) => runCli(script, args));
    assert.equal(tier.code, check.code, args.slice(1).join(" "));
  }
  assert.match(runCli("scripts/tier-report.mjs", [SF, "--proflie=house"]).stderr, /unknown flag '--proflie=house'/);
  for (const flag of ["--sarif", "--gha"]) {
    const { code, stderr } = runCli("scripts/tier-report.mjs", [SF, flag]);
    assert.equal(code, 2, flag);
    assert.match(stderr, /For --sarif and --gha, use check/, "it prints no such document, and says who does");
  }
});

test("a flag without its value is refused in all three commands, even when the flag follows again", () => {
  // The first flag took the next word: here the folder to check, or --strict. The run then answered another question.
  const bad = path.join(ROOT, "tests/fixtures/anti/bad-frontmatter"), house = path.join(ROOT, "tests/fixtures/golden/silver-fixture");
  for (const script of ["scripts/check.mjs", "scripts/tier-report.mjs", "scripts/evaluate.mjs"]) {
    assert.equal(runCli(script, [bad, "--profile", "core"]).code, 1, `${script}: the control`);
    for (const args of [["--profile", bad, "--profile", "core"], ["--mode", bad, "--mode=local"], [bad, "--profile=", "--profile", "core"]]) {
      assert.equal(runCli(script, args).code, 2, `${script} ${args.length} words, first ${args[0]}`);
    }
    assert.equal(runCli(script, [house, "--profile", "core", "--profile", "house"]).code, 1, `${script}: of two good values the last one wins`);
    assert.equal(runCli(script, [house, "--profile=house", "--profile", "core"]).code, 0, `${script}: whichever way they are written`);
  }
  assert.equal(runCli("scripts/check.mjs", [house, "--mode", "--strict", "--mode", "local"]).code, 2);
});

test("of two good modes the last one decides, in all three commands", () => {
  // In its own check this plugin passes, because it waives its one problem. A published verdict ignores that waiver.
  withPlugin({ change: edited("skills/nb-tidy/SKILL.md", "references/headings.md", "references/gone.md"), config: { suppressions: [{ reqId: "U6", reason: "not now" }] } }, (dir) => {
    for (const script of ["scripts/check.mjs", "scripts/tier-report.mjs", "scripts/evaluate.mjs"]) {
      assert.equal(runCli(script, [dir, "--mode", "local", "--mode", "published-verdict"]).code, 1, script);
      assert.equal(runCli(script, [dir, "--mode=published-verdict", "--mode", "local"]).code, 0, script);
    }
  });
});

test("importing tier-report runs nothing, whatever the importing script is called", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-import-"));
  try {
    // The guard in check.mjs accepts any file name that ends in "check.mjs", so importing it here would start a check.
    const script = path.join(dir, "release-check.mjs");
    writeFileSync(script, `import { computeTierReport } from ${JSON.stringify(pathToFileURL(path.join(ROOT, "scripts/tier-report.mjs")).href)};\nconsole.log(computeTierReport().tier);\n`);
    assert.equal(execFileSync(process.execPath, [script, "--own-flag"], { encoding: "utf8", cwd: dir }).trim(), "none");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
