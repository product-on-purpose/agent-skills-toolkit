// what-it-is:   the GitHub Action's outputs bridge
// what-it-does: reads the --json report scripts/check.mjs already produced (buildJsonReport's shape:
//               schemaVersion, errorCount, warnCount, exitCode, advisoryLayer, advisoryFindings, plus
//               the full findings/config check.mjs already computes), VALIDATES that shape, and prints
//               GITHUB_OUTPUT-format "name=value" lines for the outputs action.yml exposes: result,
//               errors, warnings, operator-errors, advisory-count
// why:          Standard sec 4.1/4.4 (CI-agnostic runner, local/CI parity) requires CI configuration
//               to hold no validation logic of its own, only invoke a portable script; action.yml
//               states the same invariant applies to the published Action. This file is where the
//               decision of what becomes an output lives, so action.yml's own shell step is a pure
//               pipe with nothing left to decide - a straight field projection, no new computation.
//               Validation here is FAIL CLOSED, not decorative: a parseable-but-schema-incomplete
//               report - a JSON contract drift, or output truncated into a differently-shaped-but-
//               still-valid object - must never be read as errors=0/warnings=0, because a
//               gate that reports success because it could not find the result is the worst possible
//               failure mode for this project specifically (pre-release adversarial review, Finding 2).
//               One case has no report to read: check.mjs refused its arguments and exited 2 with an empty
//               stdout. Then this file writes the report that says so, prints its outputs and exits 1, which
//               ends the step. An empty file after any other exit code is a crash and is refused.
// used-by:      action.yml (this repository's own published GitHub Action)
import { readFileSync, writeFileSync } from "node:fs";

// The one report format this file reads. Written out here and not imported from the code that writes the report, so
// that a change of the format has to be a change of this file too.
const SCHEMA_VERSION = 2;
const VALID_RESULTS = ["pass", "fail", "could-not-run"];

/**
 * Schema check for the ALREADY-COMPUTED buildJsonReport() object (scripts/check.mjs's --json shape).
 * Returns an array of human-readable problem strings, each naming the offending field; an empty array
 * means the report is trustworthy enough to project into outputs. Never substitutes a default for a
 * missing or wrongly-typed field - that is precisely the fail-open behavior this function replaces.
 */
export function validateReport(report) {
  if (report === null || typeof report !== "object" || Array.isArray(report)) {
    return ["report: expected a JSON object"];
  }

  const problems = [];
  if (report.schemaVersion !== SCHEMA_VERSION) {
    problems.push(`schemaVersion: expected ${SCHEMA_VERSION}, got ${JSON.stringify(report.schemaVersion)}`);
  }
  // Validated like every other field, because a workflow that
  // branches on an empty `result` would read "not fail" as a pass.
  if (!VALID_RESULTS.includes(report.result)) {
    problems.push(`result: expected one of ${VALID_RESULTS.join(", ")}, got ${JSON.stringify(report.result)}`);
  }
  if (!Number.isInteger(report.errorCount) || report.errorCount < 0) {
    problems.push(`errorCount: expected a non-negative integer, got ${JSON.stringify(report.errorCount)}`);
  }
  if (!Number.isInteger(report.warnCount) || report.warnCount < 0) {
    problems.push(`warnCount: expected a non-negative integer, got ${JSON.stringify(report.warnCount)}`);
  }
  // 2 joined this domain when a defect in the GRADER's own askit.config.json stopped being counted as
  // a conformance defect of the plugin (F-011, the grader config drags the tier down). check.mjs has
  // always returned 2 for an operator error - an unknown flag, an invalid --mode or --profile, a root
  // that is not a directory - and writes no report for those; noResultReport() below stands in for it.
  // For an unloadable rubric it does: the gate grades, writes a full report, and
  // exits 2. Rejecting it here failed the Action's outputs step with "exitCode: expected 0 or 1, got 2",
  // which reads as a toolkit bug rather than as "your askit.config.json does not parse", and left result,
  // errors, warnings and sarif-path unset for the rest of the job.
  if (![0, 1, 2].includes(report.exitCode)) {
    problems.push(`exitCode: expected 0, 1 or 2, got ${JSON.stringify(report.exitCode)}`);
  }
  // Validated, never defaulted, exactly like the other counts: this file's whole premise is that a
  // report it cannot fully read must not be projected into outputs at all. check.mjs has emitted this
  // field since the same change that introduced exit 2, and the Action runs check.mjs from its own
  // action_path, so there is no version skew for it to be absent across.
  if (!Number.isInteger(report.operatorErrorCount) || report.operatorErrorCount < 0) {
    problems.push(`operatorErrorCount: expected a non-negative integer, got ${JSON.stringify(report.operatorErrorCount)}`);
  }
  // ADR 0063 sec 1: "A missing advisoryLayer, or a value that disagrees with the array, is a
  // validation problem, because a field that silently dropped out of the report must never read as
  // zero." Fail-closed, exactly like every count above: a report missing advisoryLayer entirely (an
  // older toolkit version, or a JSON-contract drift) must never let advisory-count silently read "0"
  // or "" - either reading would claim the layer ran (or did not) when this file actually has no idea.
  const layer = report.advisoryLayer;
  if (layer !== "on" && layer !== "off") {
    problems.push(`advisoryLayer: expected "on" or "off", got ${JSON.stringify(layer)}`);
  } else if (layer === "off" && report.advisoryFindings !== null) {
    problems.push(`advisoryFindings: expected null when advisoryLayer is "off", got ${JSON.stringify(report.advisoryFindings)}`);
  } else if (layer === "on" && !Array.isArray(report.advisoryFindings)) {
    problems.push(`advisoryFindings: expected an array when advisoryLayer is "on", got ${JSON.stringify(report.advisoryFindings)}`);
  }
  return problems;
}

/**
 * Pure: takes the ALREADY-COMPUTED buildJsonReport() object and returns the GITHUB_OUTPUT lines
 * the Action exposes as outputs. Throws when validateReport() finds any problem, naming every field
 * involved, rather than defaulting - see the file header for why a default here is not an option.
 */
export function toGithubOutputLines(report) {
  const problems = validateReport(report);
  if (problems.length > 0) {
    throw new Error(`gha-action-outputs: report failed schema validation:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  }
  // `operator-errors` is a SEPARATE output rather than folded into `errors`, because the two answer
  // different questions and a workflow running with `fail-on-error: false` reads them. `errors` is what
  // is wrong with the plugin; `operator-errors` is what is wrong with the run. Folding them would put
  // back the very falsehood F-011 removed, in the one place a machine reads it.
  // ADR 0063 sec 1: "`"on"` projects the array's length, and a `0` then means 'ran and found
  // nothing'. `"off"` projects an empty output, not `0`." A consumer's workflow that reads
  // advisory-count as a number must be able to tell "nothing found" from "the layer did not run" -
  // collapsing "off" to "0" would erase exactly that distinction on the one surface a workflow author
  // is most likely to read without opening the JSON report at all.
  const advisoryCount = report.advisoryLayer === "on" ? String(report.advisoryFindings.length) : "";
  return [
    `result=${report.result}`,
    `errors=${report.errorCount}`,
    `warnings=${report.warnCount}`,
    `operator-errors=${report.operatorErrorCount}`,
    `advisory-count=${advisoryCount}`,
  ];
}

const COULD_NOT_START = {
  verdict: "Could not run: the command or the configuration has to be corrected first.",
  message: "The check could not start, so it wrote no report. The log of the step that ran it names the reason, for example a profile that does not exist or a path that is not a folder.",
};
const BROKE_OFF = {
  verdict: "Could not run: the check broke off after it wrote its report.",
  message: "The report does not count. The log of the step that ran the check can name the reason.",
};

/**
 * The report for a run without a result. It has the fields that the outputs and the job summary read, and not the
 * ones that only a run can know, such as `config`. The verdicts are written out here, because this file imports
 * nothing from the check; a test compares the first one with verdictLine().
 */
export function noResultReport({ verdict, message } = COULD_NOT_START) {
  return {
    schemaVersion: SCHEMA_VERSION,
    result: "could-not-run",
    verdict,
    errorCount: 0,
    warnCount: 0,
    operatorErrorCount: 1,
    exitCode: 2,
    advisoryLayer: "off",
    advisoryFindings: null,
    findings: [{ check: "target", severity: "error", effectiveSeverity: "error", operator: true, message }],
  };
}

function main() {
  const [file, gateExit] = process.argv.slice(2);
  if (!file) {
    process.stderr.write("gha-action-outputs: usage: gha-action-outputs.mjs <path-to-check.mjs---json-output-file> [exit code of check.mjs]\n");
    process.exitCode = 2;
    return;
  }
  let report, lines;
  try {
    const text = readFileSync(file, "utf8");
    if (gateExit === "2" && text.trim() === "") return publishNoResult(file, COULD_NOT_START);
    report = JSON.parse(text);
  } catch (e) {
    process.stderr.write(`gha-action-outputs: failed to read/parse ${file}: ${e.message}\n`);
    process.exitCode = 1;
    return;
  }
  try {
    lines = toGithubOutputLines(report);
  } catch (e) {
    process.stderr.write(`${e.message}\n`);
    process.exitCode = 1;
    return;
  }
  // The check sets its exit code from the report, so another code means that it broke off after writing it.
  if (gateExit !== undefined && gateExit !== String(report.exitCode)) return publishNoResult(file, BROKE_OFF);
  process.stdout.write(lines.join("\n") + "\n");
}

/** Say "could-not-run" in the outputs, and in the file that the job summary step reads, and fail the step. */
function publishNoResult(file, reason) {
  const report = noResultReport(reason);
  process.exitCode = 1; // whatever fail-on-error says
  process.stdout.write(toGithubOutputLines(report).join("\n") + "\n");
  process.stderr.write(`gha-action-outputs: ${reason.message}\n`);
  writeFileSync(file, JSON.stringify(report)); // last, so that the outputs are there even if this fails
}

// Guarded like every other CLI entry point in this repo: main() runs only when invoked as a script,
// never on import, so tests can import toGithubOutputLines without spawning a real process.
if (process.argv[1]?.endsWith("gha-action-outputs.mjs")) {
  main();
}
