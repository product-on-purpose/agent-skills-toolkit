import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { toGithubOutputLines, validateReport } from "../../scripts/gha-action-outputs.mjs";
import { validateReport as validateSummaryReport } from "../../scripts/gha-step-summary.mjs";
import { verdictLine } from "../../scripts/lib/run-result.mjs";

// Proves the Action's outputs bridge (action.yml wraps scripts/check.mjs --json and this script).
// Standard sec 4.1/4.4 requires CI configuration to hold no validation logic of its own - this file
// is where the decision of what becomes an output actually lives, so action.yml itself is a pure pipe.

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const SCRIPT = path.join(ROOT, "scripts", "gha-action-outputs.mjs");
const CHECK_SCRIPT = path.join(ROOT, "scripts", "check.mjs");
const SILVER_FIXTURE = path.join(ROOT, "tests", "fixtures", "golden", "silver-fixture");

// --- toGithubOutputLines: the pure function, given an already-built report object ---

test("toGithubOutputLines projects result/errorCount/warnCount/operatorErrorCount/advisory into GITHUB_OUTPUT-format lines", () => {
  const lines = toGithubOutputLines({ schemaVersion: 2, errorCount: 0, warnCount: 2, exitCode: 0, result: "pass", operatorErrorCount: 0, advisoryLayer: "on", advisoryFindings: [] });
  assert.deepEqual(lines, ["result=pass", "errors=0", "warnings=2", "operator-errors=0", "advisory-count=0"]);
});

test("validateReport refuses a missing or unknown result, so a workflow never branches on an empty one (ADR 0067)", () => {
  const base = { schemaVersion: 2, errorCount: 0, warnCount: 0, exitCode: 0, operatorErrorCount: 0, advisoryLayer: "off", advisoryFindings: null };
  for (const result of [undefined, "", "green", "warn"]) {
    assert.ok(validateReport({ ...base, result }).some((p) => p.startsWith("result:")), JSON.stringify(result));
  }
  for (const result of ["pass", "fail", "could-not-run"]) assert.deepEqual(validateReport({ ...base, result }), []);
});

// --- ADR 0063 sec 1: advisoryLayer / advisoryFindings, the fail-closed off-marker ---

test("toGithubOutputLines projects advisory-count from advisoryFindings.length when the layer is on", () => {
  const lines = toGithubOutputLines({ schemaVersion: 2, errorCount: 0, warnCount: 0, exitCode: 0, result: "pass", operatorErrorCount: 0, advisoryLayer: "on", advisoryFindings: [{ advisoryId: "ADV1" }, { advisoryId: "ADV2" }] });
  assert.equal(lines[4], "advisory-count=2");
});

test("toGithubOutputLines projects advisory-count as EMPTY (not 0) when the layer is off", () => {
  const lines = toGithubOutputLines({ schemaVersion: 2, errorCount: 0, warnCount: 0, exitCode: 0, result: "pass", operatorErrorCount: 0, advisoryLayer: "off", advisoryFindings: null });
  assert.equal(lines[4], "advisory-count=", "an empty output, not a string '0', so a workflow can tell 'off' from 'ran and found nothing'");
});

test("validateReport rejects a report with no advisoryLayer at all", () => {
  const problems = validateReport({ schemaVersion: 2, errorCount: 0, warnCount: 0, exitCode: 0, result: "pass", operatorErrorCount: 0 });
  assert.ok(problems.some((p) => p.startsWith("advisoryLayer:")), `expected an advisoryLayer problem, got:\n${problems.join("\n")}`);
});

test("validateReport rejects advisoryLayer \"off\" beside a non-null advisoryFindings array", () => {
  const problems = validateReport({ schemaVersion: 2, errorCount: 0, warnCount: 0, exitCode: 0, result: "pass", operatorErrorCount: 0, advisoryLayer: "off", advisoryFindings: [] });
  assert.ok(problems.some((p) => p.startsWith("advisoryFindings:")), `expected an advisoryFindings problem, got:\n${problems.join("\n")}`);
});

test("validateReport rejects advisoryLayer \"on\" beside a non-array advisoryFindings", () => {
  const problems = validateReport({ schemaVersion: 2, errorCount: 0, warnCount: 0, exitCode: 0, result: "pass", operatorErrorCount: 0, advisoryLayer: "on", advisoryFindings: null });
  assert.ok(problems.some((p) => p.startsWith("advisoryFindings:")), `expected an advisoryFindings problem, got:\n${problems.join("\n")}`);
});

test("validateReport accepts advisoryLayer \"off\" paired with advisoryFindings: null, and \"on\" paired with an array", () => {
  assert.deepEqual(validateReport({ schemaVersion: 2, errorCount: 0, warnCount: 0, exitCode: 0, result: "pass", operatorErrorCount: 0, advisoryLayer: "off", advisoryFindings: null }), []);
  assert.deepEqual(validateReport({ schemaVersion: 2, errorCount: 0, warnCount: 0, exitCode: 0, result: "pass", operatorErrorCount: 0, advisoryLayer: "on", advisoryFindings: [] }), []);
});

// Finding 2 (pre-release adversarial review, v1.11.0): the bridge must FAIL CLOSED, never substitute a
// default. A parseable-but-schema-incomplete report - a JSON contract drift, or output truncated into a
// differently-shaped-but-still-valid object - must never be read as a clean, zero-error result. This
// replaces an older test that asserted the exact fail-open behavior this finding requires removing.

const VALID = { schemaVersion: 2, errorCount: 0, warnCount: 0, exitCode: 0, result: "pass", operatorErrorCount: 0, advisoryLayer: "on", advisoryFindings: [] };

test("a report of another format is refused, and format 1 is another format", () => {
  assert.deepEqual(validateReport(VALID), [], "the control");
  for (const schemaVersion of [undefined, null, 1, 3, "2"]) {
    assert.deepEqual(validateReport({ ...VALID, schemaVersion }), [`schemaVersion: expected 2, got ${JSON.stringify(schemaVersion)}`]);
  }
  // What check --json printed before format 2: a tier block, and no version at all.
  const { schemaVersion, ...format1 } = VALID;
  assert.throws(() => toGithubOutputLines({ ...format1, tierReport: { tier: "none", satisfies: [], blocked: {} } }), /schemaVersion: expected 2, got undefined/);
});

test("a tier in the report never becomes an output again", () => {
  // The Action's `tier` output is gone. A workflow that still reads it gets an empty text.
  assert.ok(toGithubOutputLines({ ...VALID, tier: "advanced", tierReport: { tier: "advanced" } }).every((line) => !line.includes("tier")));
});

test("toGithubOutputLines throws naming every missing/invalid field when the report is empty", () => {
  assert.throws(() => toGithubOutputLines({}), (err) => {
    assert.match(err.message, /schemaVersion/);
    assert.match(err.message, /errorCount/);
    assert.match(err.message, /warnCount/);
    assert.match(err.message, /exitCode/);
    return true;
  });
});

test("toGithubOutputLines throws on a non-integer or negative errorCount/warnCount", () => {
  assert.throws(
    () => toGithubOutputLines({ schemaVersion: 2, errorCount: "0", warnCount: 0, exitCode: 0, result: "pass", operatorErrorCount: 0 }),
    /errorCount/
  );
  assert.throws(
    () => toGithubOutputLines({ schemaVersion: 2, errorCount: 0, warnCount: -1, exitCode: 0, result: "pass", operatorErrorCount: 0 }),
    /warnCount/
  );
});

// REWRITTEN, not forced green. This test asserted that exitCode 2 is rejected, which became an
// assertion of a defect the moment check.mjs started returning 2 for an askit.config.json that does not
// load (F-011, the grader config drags the tier down). Rejecting it failed the Action's outputs step
// with "exitCode: expected 0 or 1, got 2" and left every output unset. 2 is now in the domain; the
// test's real job - that an out-of-domain or absent exitCode is refused rather than defaulted - is kept.
test("toGithubOutputLines accepts exitCode 2 (an operator error) and throws on anything outside {0, 1, 2}", () => {
  assert.deepEqual(
    toGithubOutputLines({ schemaVersion: 2, errorCount: 0, warnCount: 1, exitCode: 2, result: "could-not-run", operatorErrorCount: 1, advisoryLayer: "on", advisoryFindings: [] }),
    ["result=could-not-run", "errors=0", "warnings=1", "operator-errors=1", "advisory-count=0"],
    "a plugin without an error whose rubric did not load still gets its outputs"
  );
  assert.throws(
    () => toGithubOutputLines({ schemaVersion: 2, errorCount: 0, warnCount: 0, exitCode: 3, operatorErrorCount: 0 }),
    /exitCode/
  );
  assert.throws(
    () => toGithubOutputLines({ schemaVersion: 2, errorCount: 0, warnCount: 0, operatorErrorCount: 0 }),
    /exitCode/
  );
});

test("toGithubOutputLines refuses a report with no operatorErrorCount rather than defaulting it to 0", () => {
  // The same fail-closed rule the other counts get. Defaulting would report "operator-errors=0" for a
  // report this file could not actually read that field from - a green answer derived from absence,
  // which is the failure mode this module exists to refuse.
  assert.throws(
    () => toGithubOutputLines({ schemaVersion: 2, errorCount: 0, warnCount: 0, exitCode: 0, result: "pass" }),
    /operatorErrorCount/
  );
});

test("toGithubOutputLines accepts a fully valid report and never substitutes a default", () => {
  const lines = toGithubOutputLines({ schemaVersion: 2, errorCount: 0, warnCount: 0, exitCode: 0, result: "pass", operatorErrorCount: 0, advisoryLayer: "on", advisoryFindings: [] });
  assert.deepEqual(lines, ["result=pass", "errors=0", "warnings=0", "operator-errors=0", "advisory-count=0"]);
});

// --- validateReport: the underlying schema check, exercised directly ---

test("validateReport returns an empty array for a fully valid report", () => {
  assert.deepEqual(validateReport({ schemaVersion: 2, errorCount: 0, warnCount: 0, exitCode: 0, result: "pass", operatorErrorCount: 0, advisoryLayer: "on", advisoryFindings: [] }), []);
});

test("validateReport returns one problem per missing/invalid field, not just the first", () => {
  const problems = validateReport({});
  assert.equal(problems.length, 7, `expected 7 problems (schemaVersion, result, errorCount, warnCount, exitCode, operatorErrorCount, advisoryLayer), got:\n${problems.join("\n")}`);
});

// --- CLI: reads a real check.mjs --json file and emits the four lines ---

test("CLI gha-action-outputs.mjs reads a check.mjs --json file and prints result/errors/warnings/operator-errors/advisory-count lines", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-gha-out-"));
  try {
    const reportFile = path.join(dir, "gate.json");
    // The house rules are asked for, so the run exits 1: this fixture's tier no longer holds its errors back.
    let gateJson;
    try {
      gateJson = execFileSync(process.execPath, [CHECK_SCRIPT, SILVER_FIXTURE, "--json", "--profile", "house"], { encoding: "utf8" });
    } catch (e) {
      gateJson = e.stdout;
    }
    writeFileSync(reportFile, gateJson, "utf8");
    const out = execFileSync(process.execPath, [SCRIPT, reportFile], { encoding: "utf8" });
    const lines = out.trim().split("\n");
    assert.equal(lines.length, 5);
    assert.match(lines[0], /^result=fail$/);
    assert.match(lines[1], /^errors=3$/);
    assert.match(lines[2], /^warnings=\d+$/);
    assert.match(lines[3], /^operator-errors=0$/, "this fixture carries no askit.config.json, so nothing is wrong with the RUN");
    // ADV4 (W6) fires once on this fixture's own deliberately short skill body - a real substance
    // signal, not a defect in this test or the fixture (advisory findings never gate anything).
    assert.match(lines[4], /^advisory-count=1$/, "ADV4's substance floor fires on this fixture's short skill body");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI gha-action-outputs.mjs exits 2 with a usage message when no file argument is given", () => {
  try {
    execFileSync(process.execPath, [SCRIPT], { encoding: "utf8" });
    assert.fail("must exit non-zero with no argument");
  } catch (e) {
    assert.equal(e.status, 2);
    assert.match(String(e.stderr), /usage/i);
  }
});

test("CLI gha-action-outputs.mjs exits 1 with a clear message on unparseable input", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-gha-out-bad-"));
  try {
    const badFile = path.join(dir, "not-json.txt");
    writeFileSync(badFile, "not json at all {{{", "utf8");
    try {
      execFileSync(process.execPath, [SCRIPT, badFile], { encoding: "utf8" });
      assert.fail("must exit non-zero on unparseable input");
    } catch (e) {
      assert.equal(e.status, 1);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- CLI: fail closed on a parseable-but-schema-incomplete report (Finding 2) ---

test("CLI gha-action-outputs.mjs exits non-zero on a schema-incomplete-but-valid-JSON report, naming the missing fields", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-gha-out-schema-"));
  try {
    const badFile = path.join(dir, "malformed.json");
    // Valid JSON, parseable, but not check.mjs's report shape - e.g. a differently-shaped object that
    // happens to still be valid JSON, which is exactly the drift-or-truncation scenario Finding 2 names.
    writeFileSync(badFile, JSON.stringify({ ok: true, count: 3 }), "utf8");
    try {
      execFileSync(process.execPath, [SCRIPT, badFile], { encoding: "utf8" });
      assert.fail("must exit non-zero on a schema-incomplete report");
    } catch (e) {
      assert.equal(e.status, 1);
      assert.match(String(e.stderr), /schemaVersion/);
      assert.match(String(e.stderr), /errorCount/);
      assert.match(String(e.stderr), /warnCount/);
      assert.match(String(e.stderr), /exitCode/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("CLI gha-action-outputs.mjs exits non-zero on a REAL check.mjs --json report truncated mid-stream", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-gha-out-truncated-"));
  try {
    // Start from a real, full check.mjs --json report, then cut it exactly where a truncated write in
    // practice would land: after "warnCount" but before "exitCode"/"result" ever got written. That
    // is the realistic failure this finding calls out - not hand-authored garbage, an honest prefix of
    // a real report that still happens to close as valid JSON.
    const fullJson = execFileSync(process.execPath, [CHECK_SCRIPT, SILVER_FIXTURE, "--json"], { encoding: "utf8" });
    const cut = fullJson.indexOf('"warnCount"');
    assert.ok(cut > 0, "fixture assumption: buildJsonReport must still serialize a warnCount field");
    const lineEnd = fullJson.indexOf("\n", cut);
    const truncated = fullJson.slice(0, lineEnd).replace(/,\s*$/, "") + "\n}\n";
    JSON.parse(truncated); // sanity: the truncated fixture itself must still be valid JSON
    const truncatedFile = path.join(dir, "truncated.json");
    writeFileSync(truncatedFile, truncated, "utf8");
    try {
      execFileSync(process.execPath, [SCRIPT, truncatedFile], { encoding: "utf8" });
      assert.fail("must exit non-zero on a truncated report, even though it still parses as JSON");
    } catch (e) {
      assert.equal(e.status, 1);
      assert.match(String(e.stderr), /exitCode/, "the truncated fields (exitCode, result) must be named");
      assert.match(String(e.stderr), /result: expected/);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// --- the stand-in for a report that check.mjs did not write ---

/** Runs the bridge on a file with this text, and returns what it printed, its exit code and the file afterwards. */
function bridge(text, ...args) {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-outputs-"));
  try {
    const file = path.join(dir, "askit-gate.json");
    writeFileSync(file, text);
    let status = 0, stdout = "";
    try {
      stdout = execFileSync(process.execPath, [SCRIPT, file, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    } catch (e) {
      status = e.status;
      stdout = String(e.stdout);
    }
    return { status, stdout, after: readFileSync(file, "utf8") };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("an empty report after exit code 2 becomes could-not-run, and the bridge still exits 1", () => {
  const r = bridge("", "2");
  assert.equal(r.status, 1);
  assert.deepEqual(r.stdout.trim().split("\n"), ["result=could-not-run", "errors=0", "warnings=0", "operator-errors=1", "advisory-count="]);
  const report = JSON.parse(r.after);
  assert.deepEqual(validateSummaryReport(report), [], "the summary step can read it");
  assert.equal(report.verdict, verdictLine({ result: "could-not-run" }), "the same sentence as in every other report");
});

test("any other empty or damaged report is refused without an output, as before", () => {
  for (const [text, ...args] of [[""], ["", "0"], ["", "1"], ["", "134"], ["{{{", "2"], ["{}", "2"], ['{"schemaVersion":2,', "2"], ["null", "2"]]) {
    const r = bridge(text, ...args);
    assert.equal(r.status, 1, JSON.stringify([text, ...args]));
    assert.equal(r.stdout, "", JSON.stringify([text, ...args]));
    assert.equal(r.after, text, "the file is left as it was");
  }
});

test("a complete report does not count when the check ended with another exit code than it says", () => {
  const report = (exitCode, result) => JSON.stringify({ schemaVersion: 2, errorCount: 0, warnCount: 0, exitCode, result, operatorErrorCount: exitCode === 2 ? 1 : 0, advisoryLayer: "off", advisoryFindings: null });
  for (const [text, code] of [[report(0, "pass"), "137"], [report(0, "pass"), "1"], [report(1, "fail"), "0"], [report(2, "could-not-run"), "134"], [report(0, "pass"), ""]]) {
    const r = bridge(text, code);
    assert.equal(r.status, 1, `${text} ${code}`);
    assert.match(r.stdout, /^result=could-not-run\nerrors=0\nwarnings=0\noperator-errors=1\nadvisory-count=\n$/, `${text} ${code}`);
    // The job summary step reads the same file, and it must not show the result that does not count.
    const left = JSON.parse(r.after);
    assert.equal(left.result, "could-not-run", `${text} ${code}`);
    assert.match(left.verdict, /the check broke off after it wrote its report/);
  }
  for (const [text, code] of [[report(0, "pass"), "0"], [report(1, "fail"), "1"], [report(2, "could-not-run"), "2"]]) {
    assert.equal(bridge(text, code).status, 0, `${text} ${code}`);
    assert.equal(bridge(text).status, 0, "without the exit code, as before");
  }
});
