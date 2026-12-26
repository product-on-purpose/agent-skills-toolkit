// what-it-is:   the one-line result, under the name of the report it replaced
// what-it-does: runs the same rules as check.mjs, prints the result in one line (or as JSON with --json), and exits
//               the way check.mjs exits
// why:          this command used to name the highest tier a plugin satisfied. Tiers are retired (ADR 0067), and a
//               script that still runs it should get the current answer and not an old one
// used-by:      scripts/gen-site-reports.mjs, and anyone who still runs `agent-skills-toolkit tier-report`
import { loadPlugin } from "./lib/load-plugin.mjs";
import { runAllChecks, provenanceByReq } from "./lib/registry.mjs";
import { SINCE_BY_REQ } from "./lib/standard-gate.mjs";
import { resolveRunConfig } from "./lib/config.mjs";
import { resolveFindings } from "./lib/resolve-config.mjs";
import { formatOperatorBlock, isOperatorFinding } from "./lib/findings.mjs";
import { argsProblems, parseArgs } from "./lib/gate-args.mjs";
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
  const args = parseArgs(process.argv.slice(2));
  const { root, mode, profile, strict, json, sarif, gha } = args;
  const problems = argsProblems(args);
  if (problems.length === 0 && (sarif || gha)) problems.push("tier-report prints one line, or JSON with --json. For --sarif and --gha, use check");
  if (problems.length) {
    for (const p of problems) console.error(p);
    process.exit(2);
  }
  const ctx = loadPlugin(root);
  const { config, findings: configFindings } = resolveRunConfig(root, ctx.library, { mode, profile });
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
