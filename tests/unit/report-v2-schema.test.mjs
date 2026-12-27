// what-it-is:   the test of report format 2
// what-it-does: runs the two commands over a plugin, a skill, a catalogue and a folder that is none of them, with every
//               result and every report type, validates each JSON document against schemas/report.v2.json, and compares
//               its exit code with the one of the process
// why:          the schema is a published contract, and a schema that nothing real is held against describes nothing. The
//               exit code in the document is new, and a reader of a saved report has only that one
// used-by:      npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import { evaluate, formatReport } from "../../scripts/evaluate.mjs";
import { renderHtml, renderMarkdown } from "../../scripts/lib/report-render.mjs";
import { evaluateMarketplace } from "../../scripts/lib/marketplace/evaluate-marketplace.mjs";
import { resolveRunConfig } from "../../scripts/lib/config.mjs";
import { describeRules } from "../../scripts/lib/run-result.mjs";
import { validate } from "./_schema-validate.mjs";
import { edited, withFiles, withPlugin } from "./_tierless-plugin.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCHEMA = JSON.parse(readFileSync(path.join(REPO, "schemas/report.v2.json"), "utf8"));
const FIXTURES = path.join(REPO, "tests/fixtures");
const SILVER = path.join(FIXTURES, "golden/silver-fixture"); // passes the core rules, fails three house rules, has a tier
const SKILL = path.join(FIXTURES, "golden/lone-skill");

function run(command, dir, ...args) {
  const r = spawnSync(process.execPath, [path.join(REPO, "scripts", `${command}.mjs`), dir, "--json", ...args], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  assert.notEqual(r.stdout, "", `${command} ${args.join(" ")} printed no document: ${r.stderr}`);
  return { status: r.status, report: JSON.parse(r.stdout) };
}

const RESULTS = ["pass", "fail", "could-not-run"];
/** Run a command, and hold its document to the schema, to the result that is expected, and to the exit code of the run. */
function hold(definition, result, command, dir, ...args) {
  const { status, report } = run(command, dir, ...args);
  const label = `${command} ${args.join(" ")} (${report.scope ?? "check"}, ${result})`;
  assert.deepEqual(validate(SCHEMA, report, definition), [], label);
  assert.deepEqual(validate(SCHEMA, report), [], `${label}: it is one of the three kinds of document, and only one`);
  assert.equal(report.result, result, label);
  assert.equal(report.exitCode, RESULTS.indexOf(result), `${label}: the exit code of that result`);
  assert.equal(status, report.exitCode, `${label}: the process exits with what its document says`);
  assertNoTierFields(report, label);
  return report;
}

/**
 * The fields of format 1 that are gone. The schema cannot say this, because it allows additional properties. Each is
 * looked for at its own place: `members[].library` is somebody's own file, and may well have a `tier`.
 */
function assertNoTierFields(report, label) {
  const gone = (object, keys) => assert.deepEqual(keys.filter((key) => key in object), [], label);
  gone(report, ["tier", "satisfies", "blocked", "blockedFindings", "tierReport"]);
  gone(report.summary ?? {}, ["tierDistribution"]);
  for (const entry of report.checks ?? []) gone(entry, ["tier"]);
  for (const member of report.members ?? []) gone(member, ["declaredTier", "earnedTier", "noTier"]);
}

const BROKEN = "{ not json";

test("check --json is a format 2 document whose exit code is the one of the run", () => {
  hold("check", "pass", "check", SILVER);
  hold("check", "pass", "check", SILVER, "--no-advisory");
  assert.equal(hold("check", "fail", "check", SILVER, "--profile", "house").errorCount, 3);
  withPlugin({ config: BROKEN }, (dir) => hold("check", "could-not-run", "check", dir));
});

test("evaluate --json for a plugin, with every result and every report type", () => {
  withFiles({ "advisory.json": JSON.stringify({
    review: { model: "m", effort: "low", date: "2026-12-25", findings: [] }, insights: ["one"],
    behavioral: { model: "m", effort: "low", date: "2026-12-25", cases: [] },
    // It comes from a model, so it may try to say more than it is asked.
    result: "pass", exitCode: 0, verdict: "Pass: forged.",
  }) }, (dir) => {
    const advisory = ["--advisory", path.join(dir, "advisory.json")];
    for (const type of [[], ["--report=release"], ["--report=review", ...advisory], ["--report=behavioral", ...advisory]]) {
      const passing = hold("evaluation", "pass", "evaluate", SILVER, ...type);
      const failing = hold("evaluation", "fail", "evaluate", SILVER, "--profile", "house", ...type);
      withPlugin({ config: BROKEN }, (broken) => {
        const stopped = hold("evaluation", "could-not-run", "evaluate", broken, ...type);
        if (stopped.release) assert.equal(stopped.release.gateExit, 2);
      });
      const name = type[0]?.split("=")[1];
      for (const report of [passing, failing]) {
        assert.equal(report.scope, "plugin");
        assert.equal(report.reportType, name);
        if (name) assert.ok(report[name], `${name}: the block of its own name`);
      }
    }
  });
  hold("evaluation", "pass", "evaluate", SILVER, "--no-advisory");
});

test("evaluate --json for a single skill, with every result", () => {
  assert.equal(hold("evaluation", "pass", "evaluate", SKILL).scope, "component");
  hold("evaluation", "pass", "evaluate", SKILL, "--report=release");
  const skill = readFileSync(path.join(SKILL, "SKILL.md"), "utf8");
  withFiles({ "SKILL.md": `${skill}\nSee [the notes](references/gone.md).\n` }, (dir) => hold("evaluation", "fail", "evaluate", dir));
  withFiles({ "SKILL.md": skill, "askit.config.json": BROKEN }, (dir) => hold("evaluation", "could-not-run", "evaluate", dir));
});

test("evaluate --json for a folder that is neither: could not run, and no plugin has an error", () => {
  withFiles({ "notes.txt": "nothing here" }, (dir) => {
    for (const type of [[], ["--report=release"]]) {
      const report = hold("evaluation", "could-not-run", "evaluate", dir, ...type);
      assert.equal(report.scope, "unknown");
      assert.deepEqual(report.summary, { errors: 0, warns: 0, operatorErrors: 1, operatorWarns: 0 });
      if (type.length) assert.equal(report.release.gateExit, 2, "the release card says what the command exits with");
    }
  });
});

test("evaluate --json for a catalogue, with every result", () => {
  let failing;
  const members = (map) => ({
    ".claude-plugin/marketplace.json": JSON.stringify({ name: "c", metadata: { version: "1.0.0" }, owner: { name: "o" }, plugins: Object.keys(map).map((name) => ({ name, source: { source: "url", url: `https://example.com/${name}.git` } })) }),
    "askit.marketplace.json": JSON.stringify({ members: Object.fromEntries(Object.entries(map).filter(([, dir]) => dir)) }),
  });
  withPlugin({}, (good) => withPlugin({ change: edited("skills/nb-tidy/SKILL.md", "references/headings.md", "references/gone.md") }, (bad) => withPlugin({ config: BROKEN }, (stopped) => {
    withFiles(members({ good, absent: null }), (dir) => {
      const report = hold("marketplace", "pass", "evaluate", dir);
      assert.deepEqual(report.members.map((m) => m.result), ["pass", null]);
      assert.equal(report.verdict, "Pass: 1 of 2 members checked.");
    });
    withFiles(members({ good, bad, stopped }), (dir) => {
      const report = hold("marketplace", "fail", "evaluate", dir);
      assert.deepEqual(report.members.map((m) => [m.result, m.exitCode]), [["pass", 0], ["fail", 1], ["could-not-run", 2]]);
      assert.deepEqual(report.summary.failingMembers, ["bad", "stopped"]);
      assert.equal(report.verdict, "Fail: 2 of 3 members checked, 1 of them does not pass, 1 member could not run, 2 collection warnings.");
      assert.equal(report.coverage.graded, 3, "it was found, so it is no gap in the coverage");
    });
    // A member that was found and could not run was not checked, and it still fails the catalogue.
    withFiles(members({ stopped }), (dir) => {
      const report = hold("marketplace", "fail", "evaluate", dir);
      assert.equal(report.verdict, "Fail: 0 of 1 member checked, 1 member could not run.");
      assert.deepEqual(report.summary.failingMembers, ["stopped"]);
      // The coverage counts it, so every format says there that it could not run.
      assert.ok(formatReport(report).includes("Collection verdict: Fail - graded 1 of 1 member(s) (1 of them could not run)."));
      assert.ok(renderMarkdown(report, {}).includes("Graded 1 of 1 member(s) (1 of them could not run). "));
      assert.ok(renderHtml(report, {}).includes("Graded 1 of 1 member(s) (1 of them could not run)."));
    });
    // Two of each, for the plural of every part of the sentence.
    const two = members({ bad, bad2: bad, stopped, stopped2: stopped });
    const catalogue = JSON.parse(two[".claude-plugin/marketplace.json"]);
    catalogue.plugins.push({ name: "x", source: "./nowhere" }, { name: "y", source: "./nowhere-else" });
    withFiles({ ...two, ".claude-plugin/marketplace.json": JSON.stringify(catalogue) }, (dir) => {
      const report = hold("marketplace", "fail", "evaluate", dir);
      assert.match(report.verdict, /^Fail: 2 of 6 members checked, 2 of them do not pass, 2 members could not run, 2 collection errors, \d+ collection warnings\.$/);
      for (const text of [formatReport(report), renderMarkdown(report, {}), renderHtml(report, {})]) assert.match(text, /raded 4 of 6 member\(s\) \(2 of them could not run\)/);
      failing = report;
    });
    // Only the collection's own result says pass here. Every member still says what it said.
    const pass = { result: "pass", exitCode: 0, verdict: "Pass: x" }, clean = { ...failing.summary, errors: 0 };
    const passed = withFiles(members({ good, absent: null }), (dir) => evaluate(dir));
    assert.deepEqual(validate(SCHEMA, passed, "marketplace"), [], "the control");
    const first = (change) => ({ ...passed, members: [{ ...passed.members[0], ...change }, ...passed.members.slice(1)] });
    for (const [what, broken, message] of [
      ["an entry that leads nowhere", { ...passed, coverage: { ...passed.coverage, unresolvable: 1 } }, /^\$\.coverage\.unresolvable: expected 0, got 1$/m],
      ["an error of the collection", { ...passed, findings: [{ severity: "error", check: "x", message: "x" }] }, /^\$\.findings\[0\]\.severity: expected "warn", got "error"$/m],
      ["a member that fails its own claim", first({ failsOwnClaim: true }), /^\$\.members\[0\]\.failsOwnClaim: expected false, got true$/m],
      ["a member whose check crashed", first({ gradingError: "x" }), /^\$\.members\[0\]\.gradingError: expected type null, got string$/m],
      ["no member that has a result", first({ result: null }), /^\$: matched 0 of 2 oneOf branches.*no item is of the kind/m],
      ["members in an empty catalogue", { ...passed, coverage: { ...passed.coverage, total: 0, graded: 0 } }, /^\$: matched 0 of 2 oneOf branches/m],
      ["failing members", { ...failing, ...pass, summary: clean }, /^\$\.summary\.failingMembers: 4 items, and at most 0 allowed$/m],
      ["a member that failed", { ...failing, ...pass, summary: { ...clean, failingMembers: [] } }, /^\$\.members\[0\]\.result: "fail" is not one of /m],
      ["a member that could not run", { ...failing, ...pass, summary: { ...clean, failingMembers: [] } }, /^\$\.members\[2\]\.result: "could-not-run" is not one of /m],
      ["no member that was checked", { ...failing, ...pass, summary: { ...clean, failingMembers: [] }, members: [], coverage: { ...failing.coverage, graded: 0 } }, /^\$: matched 0 of 2 oneOf branches/m],
    ]) assert.match(validate(SCHEMA, broken, "marketplace").join("\n"), message, `a pass with ${what}`);
    // A document that the schema takes can leave out what a member's result is about.
    const { rules, ...bare } = failing.members[0];
    assert.match(formatReport({ ...failing, members: [bare] }), /^ {2}\[FAILS\] bad: Fail; 1 error\(s\), /m);
    withFiles(members({}), (dir) => hold("marketplace", "pass", "evaluate", dir));
    // The one exit code that changed with this format. It was 1.
    withFiles(members({ absent: null }), (dir) => assert.deepEqual(hold("marketplace", "could-not-run", "evaluate", dir).members.map((m) => m.result), [null]));
    // An entry that leads nowhere is a defect that was found, so it fails even though no member could be checked.
    withFiles({ ".claude-plugin/marketplace.json": JSON.stringify({ name: "c", plugins: [{ name: "x", source: "./nowhere" }] }) }, (dir) => hold("marketplace", "fail", "evaluate", dir));
    // A member whose check threw. No real plugin does that on purpose, so a screen that returns no list does it here.
    withFiles(members({ good, absent: null }), (dir) => {
      const thrown = JSON.parse(JSON.stringify(evaluateMarketplace(dir, { advisoryModules: [{ meta: { advisoryId: "ADV-test" }, check: () => null }] })));
      assert.deepEqual([thrown.members[0].result, typeof thrown.members[0].gradingError, thrown.result], [null, "string", "fail"]);
      assert.equal(thrown.verdict, "Fail: 0 of 2 members checked, 1 collection error.", "the error is about the member, so the sentence does not blame the catalogue");
      assert.deepEqual(validate(SCHEMA, thrown, "marketplace"), []);
    });
  })));
});

test("what is wrong with the run is counted apart from what is wrong with the plugin, as check does", () => {
  // An unknown setting is only a warning for a plugin whose library.json still has a `tier`, as this one does.
  withFiles({}, (dir) => {
    cpSync(SILVER, dir, { recursive: true });
    writeFileSync(path.join(dir, "askit.config.json"), JSON.stringify({ profil: "core" }));
    const report = hold("evaluation", "pass", "evaluate", dir);
    assert.deepEqual(report.summary, { errors: 0, warns: 0, operatorErrors: 0, operatorWarns: 1 });
    assert.match(formatReport(evaluate(dir)), /^0 error\(s\), 1 warning\(s\)\.$/m, "the text line still counts both together");
  });
  withPlugin({ change: { "RELEASE-NOTES.md": null }, config: BROKEN }, (dir) => {
    const { summary } = hold("evaluation", "could-not-run", "evaluate", dir, "--profile", "house");
    const gate = hold("check", "could-not-run", "check", dir, "--profile", "house");
    assert.ok(summary.errors > 0, "the control: the plugin has an error of its own");
    assert.deepEqual([summary.errors, summary.warns, summary.operatorErrors], [gate.errorCount, gate.warnCount, gate.operatorErrorCount]);
  });
});

test("checks[].kind is the kind that the verdict counts, for every rule and in both scopes", () => {
  const { config } = resolveRunConfig(SILVER, undefined);
  const { core, house } = describeRules(config);
  assert.deepEqual([core.total, house.total], [13, 22]);
  for (const dir of [SILVER, SKILL]) {
    const { checks } = evaluate(dir);
    const of = (kind) => checks.filter((c) => c.kind === kind).map((c) => c.reqId);
    assert.deepEqual(of("core"), [...core.on, ...core.off]);
    assert.deepEqual(new Set(of("house")), new Set([...house.on, ...house.off]));
  }
});

test("the scored and the switched-off health categories both validate", () => {
  // With the house profile, because the core rules switch the house advisory signals and two health categories off.
  const potemkin = path.join(FIXTURES, "audit-corpus/potemkin-gold");
  const house = evaluate(potemkin, { profile: "house" });
  assert.ok(house.advisoryFindings.length > 0, "there are advisory findings to validate");
  assert.deepEqual([house.health.categories.currency.state, house.health.categories.substance.state], ["scored", "scored"]);
  const core = evaluate(potemkin, { profile: "plain-plugin" });
  assert.equal(core.health.categories.substance.state, "off-by-profile");
  for (const report of [house, core]) assert.deepEqual(validate(SCHEMA, JSON.parse(JSON.stringify(report))), []);
});

test("validation can fail: each broken report is refused, and the message names the field", () => {
  const good = evaluate(SKILL);
  assert.deepEqual(validate(SCHEMA, good, "evaluation"), [], "the control");
  const { health, ...withoutHealth } = good;
  const { kind, ...withoutKind } = good.checks[0];
  for (const [broken, message] of [
    [withoutHealth, /missing required property "health"/],
    [{ ...good, schemaVersion: 1 }, /schemaVersion: expected 2/],
    // The layer is off, and there is still health data in the report.
    [{ ...good, advisoryLayer: "off", advisoryFindings: null }, /health: expected type null/],
    [{ ...good, checks: [{ ...good.checks[0], outcome: "maybe" }] }, /outcome: "maybe"/],
    [{ ...good, checks: [withoutKind] }, /missing required property "kind"/],
    [{ ...good, checks: [{ ...good.checks[0], kind: "universal" }] }, /kind: "universal"/],
    [{ ...good, summary: { errors: 0, warns: 0 } }, /missing required property "operatorErrors"/],
    [{ ...good, exitCode: 1 }, /matched 0 of 3 oneOf branches/],
    [{ ...good, result: "green" }, /result: "green"/],
  ]) assert.match(validate(SCHEMA, broken, "evaluation").join("\n"), message);
  assert.throws(() => validate({ uniqueItems: true }, "y"), /does not know the keyword "uniqueItems"/);
});

/**
 * The fields that every document of a kind must have, written here a second time on purpose. When somebody takes one out
 * of the list in the schema, this copy is what notices.
 */
const REQUIRED = {
  evaluation: ["schemaVersion", "scope", "target", "findings", "byRule", "summary", "advisoryLayer", "advisoryFindings", "health", "run", "checks", "components", "result", "exitCode", "verdict"],
  marketplace: ["schemaVersion", "scope", "target", "run", "catalogue", "result", "exitCode", "verdict", "coverage", "members", "findings", "summary", "searchRoots", "advisory"],
  check: ["schemaVersion", "findings", "errorCount", "warnCount", "operatorErrorCount", "exitCode", "result", "config", "hints", "advisoryLayer", "advisoryFindings", "descriptionsNotScored", "standardEditionNotice", "verdict"],
  member: ["name", "index", "status", "reason", "sourceKind", "pinSha", "entryVersion", "gradedSha", "diverged", "result", "errors", "warns", "standardDebt", "exitCode", "failsOwnClaim", "gradingError", "advisoryLayer", "advisoryFindings", "health"],
};

/** One real document of each kind that passes, and one that has something wrong with it. */
function realReports() {
  const jsonOf = (value) => JSON.parse(JSON.stringify(value));
  const catalogue = (map) => ({
    ".claude-plugin/marketplace.json": JSON.stringify({ name: "c", metadata: { version: "1.0.0" }, plugins: Object.keys(map).map((name) => ({ name, source: { source: "url", url: `https://example.com/${name}.git` } })) }),
    "askit.marketplace.json": JSON.stringify({ members: map }),
  });
  const marketplace = withPlugin({}, (good) => withFiles(catalogue({ good }), (dir) => jsonOf(evaluate(dir))));
  return {
    evaluation: jsonOf(evaluate(SILVER)), marketplace, member: marketplace.members[0], check: run("check", SILVER).report,
    release: run("evaluate", SILVER, "--report=release").report,
    unknown: withFiles({ "notes.txt": "nothing here" }, (dir) => jsonOf(evaluate(dir))),
    stoppedCheck: withPlugin({ config: BROKEN }, (dir) => run("check", dir).report),
  };
}

test("every field that a kind of document must have is missed when it is gone", () => {
  const real = realReports();
  for (const [kind, fields] of Object.entries(REQUIRED)) {
    assert.deepEqual(validate(SCHEMA, real[kind], kind), [], `the control: ${kind}`);
    for (const field of fields) {
      const { [field]: gone, ...broken } = real[kind];
      assert.ok(validate(SCHEMA, broken, kind).includes(`$: missing required property "${field}"`), `${kind}.${field}`);
    }
  }
});

test("a document that contradicts itself is refused", () => {
  const { evaluation, marketplace, check, release, unknown, stoppedCheck } = realReports();
  for (const [kind, report] of [["evaluation", release], ["evaluation", unknown], ["check", stoppedCheck]]) assert.deepEqual(validate(SCHEMA, report, kind), [], "the control");
  assert.deepEqual([evaluation.result, marketplace.result, check.result, release.result, unknown.result, stoppedCheck.result], ["pass", "pass", "pass", "pass", "could-not-run", "could-not-run"], "the control");
  const summary = (report, change) => ({ ...report, summary: { ...report.summary, ...change } });
  const { release: block, ...withoutBlock } = release;
  const releaseOf = (setup) => withPlugin(setup, (dir) => run("evaluate", dir, "--report=release").report);
  const failed = releaseOf({ change: edited("skills/nb-tidy/SKILL.md", "references/headings.md", "references/gone.md") }), stopped = releaseOf({ config: BROKEN });
  assert.deepEqual([failed, stopped].map((r) => [r.exitCode, r.release.gateExit]), [[1, 1], [2, 2]], "the control");
  for (const report of [failed, stopped]) assert.deepEqual(validate(SCHEMA, report, "evaluation"), [], "the control");
  const gateExit = (report, code) => ({ ...report, release: { ...report.release, gateExit: code } });
  const PASS = { result: "pass", exitCode: 0, verdict: "Pass: x" }, FAIL = { result: "fail", exitCode: 1, verdict: "Fail: x" };
  for (const [what, kind, broken, message] of [
    ["the exit code is another one's", "evaluation", { ...evaluation, result: "fail" }, /matched 0 of 3 oneOf branches/],
    ["the same in a marketplace", "marketplace", { ...marketplace, result: "fail" }, /matched 0 of 3 oneOf branches/],
    ["the same in check", "check", { ...check, result: "fail" }, /matched 0 of 3 oneOf branches/],
    ["a pass with an error of the plugin", "evaluation", summary(evaluation, { errors: 1 }), /^\$\.summary\.errors: expected 0, got 1$/],
    ["the same in a marketplace", "marketplace", summary(marketplace, { errors: 1 }), /^\$\.summary\.errors: expected 0, got 1$/],
    ["the same in check", "check", { ...check, errorCount: 1 }, /^\$\.errorCount: expected 0, got 1$/],
    ["a pass with an error of the run", "evaluation", summary(evaluation, { operatorErrors: 1 }), /^\$\.summary\.operatorErrors: expected 0, got 1$/m],
    ["the same in check", "check", { ...check, operatorErrorCount: 1 }, /^\$\.operatorErrorCount: expected 0, got 1$/m],
    ["a failure with an error of the run", "evaluation", summary({ ...evaluation, ...FAIL }, { operatorErrors: 1 }), /^\$\.result: expected "could-not-run", got "fail"$/],
    ["the same in check", "check", { ...stoppedCheck, ...FAIL }, /^\$\.result: expected "could-not-run", got "fail"$/],
    ["a folder that is neither, and passes", "evaluation", summary({ ...unknown, ...PASS }, { operatorErrors: 0 }), /^\$\.result: expected "could-not-run", got "pass"$/],
    ["a release report without its block", "evaluation", withoutBlock, /^\$: missing required property "release"$/],
    ["a release block with another exit code", "evaluation", { ...release, release: { ...block, gateExit: 2 } }, /^\$: matched 0 of 3 oneOf branches instead of one .*gateExit/],
    ["a failed run whose sentence says pass", "evaluation", { ...failed, verdict: evaluation.verdict }, /does not match \^Fail/],
    ["a stopped run whose sentence says pass", "check", { ...stoppedCheck, verdict: check.verdict }, /does not match \^Could not run/],
    ["a pass whose sentence says fail", "marketplace", { ...marketplace, verdict: "Fail: x" }, /does not match \^Pass/],
    ["a failed run that says go", "evaluation", { ...failed, release: { ...failed.release, goNoGo: "go" } }, /^\$\.release\.gateExit: expected 0, got 1$/m],
    ["go without release notes", "evaluation", { ...release, release: { ...block, goNoGo: "go", notesPresent: false } }, /^\$\.release\.notesPresent: expected true, got false$/m],
    ["go with two versions", "evaluation", { ...release, release: { ...block, goNoGo: "go", versionConsistency: { ok: false, detail: "" } } }, /^\$\.release\.versionConsistency\.ok: expected true, got false$/m],
    ["no-go with nothing against it", "evaluation", { ...release, release: { ...block, goNoGo: "no-go", notesPresent: true, versionConsistency: { ok: true, detail: "" } } }, /^\$\.release\.goNoGo: expected "go", got "no-go"$/m],
    ["the block of a failed run with 0", "evaluation", gateExit(failed, 0), /matched 0 of 3 oneOf branches instead of one .*gateExit/],
    ["the block of a stopped run with 0", "evaluation", gateExit(stopped, 0), /matched 0 of 3 oneOf branches instead of one .*gateExit/],
    ["the block of a stopped run with 1", "evaluation", gateExit(stopped, 1), /matched 0 of 3 oneOf branches instead of one .*gateExit/],
    ["findings of a layer that is off", "check", { ...check, advisoryLayer: "off", advisoryFindings: [] }, /^\$\.advisoryFindings: expected type null, got array$/],
  ]) {
    const errors = validate(SCHEMA, broken, kind);
    assert.match(errors.join("\n"), message, `${kind}: ${what}`);
    assert.notDeepEqual(validate(SCHEMA, broken), [], `${kind}: ${what}, held against the whole schema`);
  }
});

test("a real release report is valid, whatever stands between it and a go", () => {
  // Each of the three conditions alone turns the go into a no-go, and the schema must know all three.
  const go = { "package.json": JSON.stringify({ name: "notebook-tools", version: "1.2.0" }) };
  for (const [what, change, expected] of [
    ["nothing", go, ["go", 0, true, true]],
    ["a failed check", { ...go, ...edited("skills/nb-tidy/SKILL.md", "references/headings.md", "references/gone.md") }, ["no-go", 1, true, true]],
    ["no release notes", { ...go, "RELEASE-NOTES.md": null }, ["no-go", 0, false, true]],
    ["a manifest that is missing", {}, ["no-go", 0, true, false]],
  ]) withPlugin({ change }, (dir) => {
    const { report } = run("evaluate", dir, "--report=release");
    const { goNoGo, gateExit, notesPresent, versionConsistency } = report.release;
    assert.deepEqual([goNoGo, gateExit, notesPresent, versionConsistency.ok], expected, what);
    assert.deepEqual(validate(SCHEMA, report, "evaluation"), [], what);
  });
});

test("a review whose file has no block is a valid report, because the command writes one", () => {
  withFiles({ "null.json": "null", "other.json": JSON.stringify({ review: { findings: [] } }) }, (dir) => {
    for (const [file, type] of [["null.json", "review"], ["other.json", "behavioral"]]) {
      const report = hold("evaluation", "pass", "evaluate", SILVER, `--report=${type}`, "--advisory", path.join(dir, file));
      assert.deepEqual([report.reportType, type in report], [type, false]);
    }
  });
});

function mdFiles(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) mdFiles(p, out);
    else if (e.name.endsWith(".md")) out.push(p);
  }
  return out;
}

// W6, found by CI on Linux 2026-10-31: components[].sizeBytes measured raw bytes on disk, so a
// Windows checkout with core.autocrlf reported 206 B where CI's LF checkout reported 198 B for the
// same SKILL.md, and every golden report snapshot drifted between the two. Standard sec 4.4 requires
// identical results locally and in CI, so the same tree written once with LF and once with CRLF line
// endings must report the same sizes.
test("components[].sizeBytes does not depend on the checkout's line endings", () => {
  const sizesWith = (eol) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "askit-eol-"));
    try {
      cpSync(SILVER, dir, { recursive: true });
      for (const f of mdFiles(dir)) writeFileSync(f, readFileSync(f, "utf8").replace(/\r\n/g, "\n").replace(/\n/g, eol));
      return evaluate(dir).components.map((c) => [c.name, c.sizeBytes]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  };
  const lf = sizesWith("\n");
  assert.ok(lf.length > 0 && lf.every(([, n]) => Number.isInteger(n) && n > 0), "the fixture must report real sizes, or this test compares nothing");
  assert.deepEqual(sizesWith("\r\n"), lf);
});
