// what-it-is:   the command line of the gate
// what-it-does: parseArgs() reads the folder and the flags, and argsProblems() says why a run with them cannot start
// why:          check.mjs and tier-report.mjs state the same result with the same exit code, so they have to read a
//               command line the same way. Two parsers disagreed as soon as somebody mistyped a flag
// used-by:      scripts/check.mjs and scripts/tier-report.mjs
import { statSync } from "node:fs";
import { normalizeArgPath } from "./fs-utils.mjs";
import { isProfileName, profileNames } from "./profiles.mjs";

/**
 * Parse the CLI: the first non-flag token is the root (normalized through normalizeArgPath, so a
 * Windows backslash path is not silently misread - the historical defect); --strict and --mode <val>
 * (or --mode=<val>) are flags. Any other `--flag` is collected in `unknown` so the CLI can refuse it:
 * `--stict` used to be dropped without a word, and the gate ran without the --strict the caller asked
 * for and exited 0. Exported for unit testing (tests/unit/argv-path-normalization.test.mjs).
 */
export function parseArgs(argv) {
  let root, mode, profile, strict = false, json = false, sarif = false, gha = false, noAdvisory = false;
  const unknown = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--strict") strict = true;
    else if (a === "--json") json = true;
    else if (a === "--sarif") sarif = true;
    else if (a === "--gha") gha = true;
    // ADR 0063 sec 1: turns off the ADV advisory layer only. Unrelated to evaluate.mjs's
    // `--advisory <file.json>` (a model's scored review, merged by applyAdvisory()) - the two can both
    // appear in one evaluate.mjs run; this flag is check.mjs's own, and check.mjs has no `--advisory`.
    else if (a === "--no-advisory") noAdvisory = true;
    // A flag at the end has no value. "" is refused like any other wrong name; undefined would mean "not given",
    // and the run would then choose the rules itself.
    else if (a === "--mode") mode = argv[++i] ?? "";
    else if (a.startsWith("--mode=")) mode = a.slice("--mode=".length);
    else if (a === "--profile") profile = argv[++i] ?? "";
    else if (a.startsWith("--profile=")) profile = a.slice("--profile=".length);
    else if (a.startsWith("--")) unknown.push(a);
    else if (root === undefined) root = normalizeArgPath(a);
  }
  return { root: root ?? process.cwd(), mode, profile, strict, json, sarif, gha, noAdvisory, unknown };
}

/** One line for each reason why these arguments cannot start a run. Empty when they can. */
export function argsProblems({ root, mode, profile, json, sarif, gha, unknown }) {
  if (unknown.length) return unknown.map((f) => `unknown flag '${f}'`);
  if (mode !== undefined && mode !== "local" && mode !== "published-verdict") return [`invalid --mode '${mode}'; expected 'local' or 'published-verdict'`];
  if (profile !== undefined && !isProfileName(profile)) return [`invalid --profile '${profile}'; expected one of ${profileNames().join(", ")}`];
  // At most one machine-readable output mode: each emits ONLY its own format on stdout (no human
  // banner), so a consumer piping check.mjs never has to guess which document it is parsing.
  if ([json, sarif, gha].filter(Boolean).length > 1) return ["only one of --json, --sarif, --gha may be given"];
  // A root that does not exist was graded as an EMPTY plugin: "library.json is missing", exit 1 - a
  // confident verdict on a directory that is not there, which is most often a typo in the path.
  let rootIsDir = false;
  try { rootIsDir = statSync(root).isDirectory(); } catch { rootIsDir = false; }
  return rootIsDir ? [] : [`root '${root}' is not a directory`];
}
