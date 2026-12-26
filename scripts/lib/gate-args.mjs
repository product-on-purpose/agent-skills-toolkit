// what-it-is:   the command line of the gate
// what-it-does: parseArgs() reads the folder and the flags, and argsProblems() says why a run with them cannot start
// why:          check.mjs and tier-report.mjs state the same result with the same exit code, so they have to read a
//               command line the same way. Two parsers disagreed as soon as somebody mistyped a flag
// used-by:      scripts/check.mjs and scripts/tier-report.mjs; scripts/evaluate.mjs has more flags and its own reader,
//               and shares the two messages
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
  let root, strict = false, json = false, sarif = false, gha = false, noAdvisory = false;
  // Every value that was given, because the last one wins and a mistake before it still swallowed the word it took.
  const modes = [], profiles = [], unknown = [];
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
    else if (a === "--mode") modes.push(argv[++i] ?? "");
    else if (a.startsWith("--mode=")) modes.push(a.slice("--mode=".length));
    else if (a === "--profile") profiles.push(argv[++i] ?? "");
    else if (a.startsWith("--profile=")) profiles.push(a.slice("--profile=".length));
    else if (a.startsWith("--")) unknown.push(a);
    else if (root === undefined) root = normalizeArgPath(a);
  }
  return { root: root ?? process.cwd(), mode: modes.at(-1), profile: profiles.at(-1), modes, profiles, strict, json, sarif, gha, noAdvisory, unknown };
}

/** The message for the first of these values that --mode or --profile cannot take, or undefined. */
export const badMode = (modes) => modes.filter((m) => m !== "local" && m !== "published-verdict").map((m) => `invalid --mode '${m}'; expected 'local' or 'published-verdict'`)[0];
export const badProfile = (profiles) => profiles.filter((p) => !isProfileName(p)).map((p) => `invalid --profile '${p}'; expected one of ${profileNames().join(", ")}`)[0];

/** One line for each reason why these arguments cannot start a run. Empty when they can. */
export function argsProblems({ root, modes, profiles, json, sarif, gha, unknown }) {
  if (unknown.length) return unknown.map((f) => `unknown flag '${f}'`);
  const bad = badMode(modes) ?? badProfile(profiles);
  if (bad) return [bad];
  // At most one machine-readable output mode: each emits ONLY its own format on stdout (no human
  // banner), so a consumer piping check.mjs never has to guess which document it is parsing.
  if ([json, sarif, gha].filter(Boolean).length > 1) return ["only one of --json, --sarif, --gha may be given"];
  // A root that does not exist was graded as an EMPTY plugin: "library.json is missing", exit 1 - a
  // confident verdict on a directory that is not there, which is most often a typo in the path.
  let rootIsDir = false;
  try { rootIsDir = statSync(root).isDirectory(); } catch { rootIsDir = false; }
  return rootIsDir ? [] : [`root '${root}' is not a directory`];
}
