// what-it-is:   the one-line result, under the name of the report it replaced
// what-it-does: runs the same rules as check.mjs, prints the result in one line (or as JSON with --json), and exits
//               the way check.mjs exits
// why:          this command used to name the highest tier a plugin satisfied. Tiers are retired (ADR 0067), and a
//               script that still runs it should get the current answer and not an old one
// used-by:      scripts/gen-site-reports.mjs, and anyone who still runs `agent-skills-toolkit tier-report`
import { formatOperatorBlock } from "./check.mjs";
import { loadPlugin } from "./lib/load-plugin.mjs";
import { runAllChecks, provenanceByReq } from "./lib/registry.mjs";
import { SINCE_BY_REQ } from "./lib/standard-gate.mjs";
import { MODES, resolveRunConfig } from "./lib/config.mjs";
import { isProfileName, profileNames } from "./lib/profiles.mjs";
import { resolveFindings } from "./lib/resolve-config.mjs";
import { isOperatorFinding } from "./lib/findings.mjs";
import { normalizeArgPath } from "./lib/fs-utils.mjs";
import { describeRules, nothingToCheckFinding, RESULT, resultOf, tierRetirementNotice, verdictLine } from "./lib/run-result.mjs";

/**
 * The tier block that report format 1 still carries, the same for every plugin: no tier, and nothing blocked.
 * Readers of that format expect the fields to be there. "none" is a value they already know, and it can never
 * be taken for an award. Report format 2 has no such block.
 */
export function computeTierReport() {
  return { tier: "none", satisfies: [], blocked: {}, declaredTier: null, declaredTierValid: true };
}

if (process.argv[1]?.endsWith("tier-report.mjs")) {
  // Normalized through normalizeArgPath so a Windows backslash root is not silently misread (the
  // historical defect: docs/how-to/troubleshoot-the-gate.md). Only the argv-sourced value is
  // normalized; the process.cwd() default is left as the OS gave it.
  // Only a word that starts with "--" is a flag. An unknown one stops the run, as in check.mjs: the exit code is the
  // result now, and a dropped flag could turn Fail into Pass. Anything else
  // is the path, "-x" included: a mistyped path must not end up as a check of the current folder. For the same
  // reason, a word after --mode or --profile that cannot be its value is the path when the command names no other.
  const accepts = { mode: (v) => MODES.has(v), profile: isProfileName };
  const given = {}, unknown = [];
  let rawRoot, stray, strict = false, json = false;
  for (const args = process.argv.slice(2); args.length > 0;) {
    const arg = args.shift();
    const flag = /^--(mode|profile)(?:=(.*))?$/.exec(arg);
    if (flag) {
      const word = flag[2] ?? args[0] ?? "";
      given[flag[1]] = word;
      if (flag[2] === undefined && args.length > 0 && !word.startsWith("--")) {
        args.shift();
        if (!accepts[flag[1]](word)) stray ??= word;
      }
    } else if (arg === "--strict") strict = true;
    else if (arg === "--json") json = true;
    else if (arg === "--no-advisory") continue; // this command prints no advisories
    else if (arg.startsWith("--")) unknown.push(arg);
    else rawRoot ??= arg;
  }
  if (unknown.length > 0) {
    for (const flag of unknown) console.error(`unknown flag '${flag}'`);
    process.exit(2);
  }
  rawRoot ??= stray;
  if (rawRoot === "") {
    console.error("root '' is not a directory");
    process.exit(2);
  }
  const root = rawRoot !== undefined ? normalizeArgPath(rawRoot) : process.cwd();
  const ctx = loadPlugin(root);
  const options = given;
  if (options.profile !== undefined && !isProfileName(options.profile)) {
    console.error(`invalid --profile '${options.profile}'; expected one of ${profileNames().join(", ")}`);
    process.exit(2);
  }
  if (options.mode !== undefined && !MODES.has(options.mode)) {
    console.error(`invalid --mode '${options.mode}'; expected one of ${[...MODES].join(", ")}`);
    process.exit(2);
  }
  const { config, findings: configFindings } = resolveRunConfig(root, ctx.library, options);
  const live = resolveFindings([...configFindings, ...runAllChecks(ctx)], config, provenanceByReq(), {
    pinned: strict ? undefined : ctx.library?.data?.standard,
    sinceByReq: SINCE_BY_REQ,
  }).filter((f) => !f.suppressed);
  const count = (severity, operator) => live.filter((f) => isOperatorFinding(f) === operator && f.effectiveSeverity === severity).length;
  const nothing = nothingToCheckFinding(ctx);
  const result = resultOf({ errors: count("error", false), couldNotRun: nothing !== null || count("error", true) > 0 });
  process.exitCode = { [RESULT.PASS]: 0, [RESULT.FAIL]: 1, [RESULT.COULD_NOT_RUN]: 2 }[result];
  const verdict = verdictLine({ result, warns: count("warn", false), described: describeRules(config), library: ctx.library });
  const notice = tierRetirementNotice(ctx.library, config, result);
  // What is wrong with askit.config.json. A setting that was ignored does not change the result, so nothing else says it.
  const settings = live.filter(isOperatorFinding).filter((f) => f.effectiveSeverity !== "off").map((f) => ({ severity: f.effectiveSeverity, message: f.message, file: f.file }));
  const block = formatOperatorBlock(live);
  if (block) (json ? console.error : console.log)(`${block}\n`);
  if (json) console.log(JSON.stringify({ ...computeTierReport(), result, verdict, ...(notice ? { tierRetirementNotice: notice } : {}), ...(settings.length ? { operatorFindings: settings } : {}) }, null, 2));
  else if (nothing) console.log(`Could not run: ${nothing.message}`);
  else console.log(notice ? `${verdict}\n${notice}` : verdict);
}
