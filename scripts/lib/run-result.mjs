// what-it-is:   the result of a run, in words and in one machine value (ADR 0067)
// what-it-does: says which core and house rules a configuration puts in force, turns the counts into one of
//               the four results (Pass, Pass with warnings, Fail, Could not run), and writes the one-line
//               verdict that names both kinds of rule and the ones that did not run
// why:          a plugin used to be told it had earned a tier, and a rule that was switched off was counted as
//               passed. Every surface that states a result takes it from here,
//               so none of them can claim more than the rules that ran
// used-by:      scripts/check.mjs, scripts/evaluate.mjs, scripts/gen-result-badge.mjs,
//               scripts/gen-site-reports.mjs, scripts/gha-step-summary.mjs, scripts/lib/result-render.mjs,
//               scripts/lib/report-render.mjs, scripts/lib/sarif-render.mjs and scripts/lib/marketplace/evaluate-marketplace.mjs
import { CHECKS, provenanceByReq, ruleKind } from "./registry.mjs";
import { ORIGIN } from "./config.mjs";
import { resolveFindings } from "./resolve-config.mjs";
import { compareStandard, parseStandard } from "./standard-version.mjs";
import { finding, SEVERITY } from "./findings.mjs";
import { declaresNoTier } from "./retired-tier.mjs";
import { foundNothingToCheck, onlySkillIsAtTheRoot } from "./load-plugin.mjs";

/** The machine values of `result`. "Pass with warnings" is PASS plus a warning count, never a fourth value. */
export const RESULT = Object.freeze({ PASS: "pass", FAIL: "fail", COULD_NOT_RUN: "could-not-run" });

/** The version of every JSON report, from `check` and from `evaluate`. Format 1 described tiers. */
export const REPORT_SCHEMA_VERSION = 2;

/** The exit code that goes with a result. A report states both, so they come from one place. */
export const exitCodeOf = (result) => ({ [RESULT.PASS]: 0, [RESULT.FAIL]: 1 }[result] ?? 2);

/**
 * The result of a report about a marketplace, for all three formats that print one. A saved report of format 1 stated it
 * as a colour, in the field that now holds the sentence. Any other value is no result, and must not read as a pass.
 */
export const collectionResultOf = (report) =>
  Object.values(RESULT).includes(report.result) ? report.result : (OLD_COLOURS.get(report.verdict) ?? RESULT.COULD_NOT_RUN);

const OLD_COLOURS = new Map([["green", RESULT.PASS], ["red", RESULT.FAIL]]);

/**
 * What the coverage of a marketplace report adds about the members that were found and could not run, or "". The
 * coverage counts them as graded, because the run did reach them.
 */
export function stoppedMembersNote(members) {
  const n = members.filter((m) => m.result === RESULT.COULD_NOT_RUN).length;
  return n ? ` (${n} of them could not run)` : "";
}

/**
 * Said in place of "no member could be checked" about a saved marketplace report that did check some and states no
 * result that this version knows. Both read "Could not run", and only one of the two reasons is true.
 */
export const noKnownResult = (report) => (report.coverage?.graded > 0 ? "This report states no result that this version knows." : "");

/**
 * What a marketplace report prints about its catalogue. The report object keeps the three values as marketplace.json has
 * them, so one can be an object that cannot be turned into text. Anything that is no text counts as not stated.
 */
export function catalogueText(report) {
  const text = (value) => (typeof value === "string" ? value : null);
  const { name, version, owner } = report.catalogue ?? {};
  return { name: text(name), version: text(version), owner: text(owner) };
}

/** Said wherever a result is stated for a target that pins no Standard edition (ADR 0067 section 3, rule 5). */
export const NO_EDITION_CLAIMED = "No Standard edition claimed.";

/** Where a reader finds what each rule checks. Absolute, because reports are read outside this repository. */
export const RULES_URL = "https://product-on-purpose.github.io/agent-skills-toolkit/reference/rules/";

/** The page on what a result does not cover. Absolute for the same reason. */
export const LIMITATIONS_URL = "https://product-on-purpose.github.io/agent-skills-toolkit/explanation/limitations/";

/** What a result does and does not say. */
export const RESULT_SCOPE_SENTENCE =
  "A result covers the rules that ran and nothing else. It is deterministic and reproducible. " +
  "It is not a content review, a safety audit, or a statement that the skills work.";

const DROP_THE_TIER_URL = "https://product-on-purpose.github.io/agent-skills-toolkit/how-to/drop-the-tier/";

/**
 * The one informational line for a plugin whose library.json still has a `tier`, or "" for any other. It is not
 * a finding: it changes no count, no severity and no exit code. It says how to keep the house rules only when
 * nobody chose a profile or a rule, because a plugin that did has already answered that. A run that stopped used
 * no rules, and it may have stopped over the very setting that chose them, so it says nothing about either.
 */
export function tierRetirementNotice(library, config, result) {
  if (library?.parseError || declaresNoTier(library)) return "";
  const nobodyChose = result !== RESULT.COULD_NOT_RUN && config.profile.origin === ORIGIN.DEFAULT && Object.keys(config.rules).length === 0;
  return "Tiers are retired (ADR 0067). The `tier` in library.json no longer switches a rule on or holds an error back. " +
    (nobodyChose ? "This run used the core rules. To keep every house rule too, put \"profile\": \"house\" in askit.config.json. " : "") +
    `To drop the line: ${DROP_THE_TIER_URL}`;
}

/**
 * The finding for a folder that holds nothing a rule could look at, or whose only skill a plugin check would
 * not read, or null. It is an OPERATOR finding: it is
 * about the command, not about a plugin, so it stays out of every count and turns the run into "could not
 * run" (exit 2). Without it an empty folder, or the wrong one, would satisfy every core rule and read "Pass".
 */
export function nothingToCheckFinding(ctx) {
  const singleSkill = onlySkillIsAtTheRoot(ctx);
  if (!singleSkill && !foundNothingToCheck(ctx)) return null;
  const message = singleSkill
    ? "a plugin check reads skills only under skills/<name>/, and there is none there. It does not read the SKILL.md at the root of this folder. " +
      "Check that skill with `npx agent-skills-toolkit evaluate .` in this folder" +
      (ctx.claudeManifest || ctx.codexManifest ? ", or move it to skills/<name>/SKILL.md to have the whole plugin checked" : "")
    : "found nothing to check: this folder has no library.json, no native plugin manifest, and no skills, agents, commands, workflows, hooks or MCP servers. Is this the right folder?";
  return { ...finding("target", SEVERITY.ERROR, message, { reqId: null }), operator: true };
}

/**
 * The rule IDs this configuration switches off, out of `reqIds`.
 *
 * Asked of resolveFindings() itself, with a stand-in error per rule and no suppressions, instead of reading
 * the profile and the overrides a second time here. The answer therefore includes the published-verdict
 * trust step: a core rule that a plugin tried to switch off is in force there, and is reported as such.
 * @returns {Set<string>}
 */
export function switchedOffRules(config, reqIds = CHECKS.map((m) => m.meta.reqId)) {
  const probes = reqIds.map((reqId) => ({ check: "probe", severity: SEVERITY.ERROR, message: "", reqId }));
  return new Set(
    resolveFindings(probes, { ...config, suppressions: [] }, provenanceByReq())
      .filter((f) => f.effectiveSeverity === "off")
      .map((f) => f.reqId)
  );
}

/**
 * Which rules a run applies, split into the two kinds ADR 0067 defines. House rules are the ones with
 * provenance "house"; tests/unit/house-provenance.test.mjs already proves that this set and the one
 * plain-plugin switches off are the same.
 *
 * `houseChosenBy` answers "who switched these on": "plugin" for the plugin's own askit.config.json, "run" for
 * whoever started this run, "both" when each chose some, null when none is in force.
 */
export function describeRules(config, reqIds = CHECKS.map((m) => m.meta.reqId)) {
  const provenance = provenanceByReq();
  const off = switchedOffRules(config, reqIds);
  const split = (kind) => {
    const all = reqIds.filter((r) => ruleKind(r, provenance) === kind);
    return { total: all.length, on: all.filter((r) => !off.has(r)), off: all.filter((r) => off.has(r)) };
  };
  const core = split("core");
  const house = split("house");
  const owners = new Set(house.on.map((r) => (config.rules[r] ?? config.profile).origin === ORIGIN.GRADER ? "run" : "plugin"));
  return { core, house, houseChosenBy: owners.size === 0 ? null : owners.size === 2 ? "both" : [...owners][0], notRun: off };
}

/** The machine value for a run. A run that could not happen outranks whatever it would have found. */
export function resultOf({ errors = 0, couldNotRun = false } = {}) {
  if (couldNotRun) return RESULT.COULD_NOT_RUN;
  return errors > 0 ? RESULT.FAIL : RESULT.PASS;
}

/** The word a person reads for a result. Only a stated pass reads as one: a value this version does not know is none. */
export function resultWord(result, warns = 0) {
  if (result === RESULT.FAIL) return "Fail";
  if (result !== RESULT.PASS) return "Could not run";
  return warns > 0 ? "Pass with warnings" : "Pass";
}

const rules = (n, kind) => `${n} ${kind} rule${n === 1 ? "" : "s"}`;

/** "13 core rules, and 3 house rules this plugin chose. 19 house rules not run." */
export function rulesSentence(described, { scope = "plugin" } = {}) {
  const { core, house, houseChosenBy } = described;
  const where = scope === "component" ? " for a single skill" : "";
  const coreText = core.off.length === 0
    ? `${rules(core.total, "core")}${where}`
    : `${core.on.length} of ${rules(core.total, "core")}${where} (this plugin switched off ${core.off.join(", ")})`;
  const chooser = { plugin: "this plugin chose", run: "this run chose", both: "this plugin and this run chose" }[houseChosenBy];
  const all = house.off.length === 0 && house.total > 1 ? "all " : "";
  const houseText = house.on.length === 0 ? "" : `, and ${all}${rules(house.on.length, "house")} ${chooser}`;
  const notRun = house.off.length === 0 ? "" : ` ${rules(house.off.length, "house")} not run.`;
  return `${coreText}${houseText}.${notRun}`;
}

/** Does this target pin a Standard edition the tool can read? "0.x" and "banana" are not editions. */
export function claimsEdition(library) {
  const pinned = library?.data?.standard;
  return parseStandard(pinned) !== null && compareStandard(pinned, "0.0") >= 0;
}

/** A JSON report keeps the older profile names, so that a reader of it sees no new value. People read these. */
export const SHORT_PROFILE_NAMES = { "plain-plugin": "core", "askit-library": "house" };

/**
 * The command that repeats a run, as a report prints it. It carries the options of whoever started the run, and no
 * others. What the plugin chose is in its own askit.config.json, where the command finds it again. As a flag it
 * would count as the caller's choice, which published-verdict mode trusts, and the verdict could change.
 *
 * It is meant for the folder that was checked, which commandFolder() names. A plugin has no copy of this
 * toolkit's scripts, and a path in a report that gets shared would show how somebody's disk is laid out.
 * @param {string} scope the scope of the report: `check` reads one plugin, so anything else needs `evaluate`
 * @param {{profile?: string, mode?: string}} given the options as they were given, not as they were resolved
 */
export function repeatCommand(scope, { profile, mode } = {}) {
  return `npx agent-skills-toolkit ${(scope ?? "plugin") === "plugin" ? "check" : "evaluate"} .${profile ? ` --profile ${SHORT_PROFILE_NAMES[profile] ?? profile}` : ""}${mode ? ` --mode ${mode}` : ""}`;
}

/** The command in a report. A report that an older version wrote has none. */
export const commandOf = (report) => report?.run?.command ?? repeatCommand(report?.scope);

/** Where that command belongs. */
export const commandFolder = (report) => ({ component: "the folder of this skill", marketplace: "the folder of this catalogue", unknown: "the folder that was checked" }[report?.scope] ?? "the folder of this plugin");

/** A fix prompt that ends by repeating the run of THIS report, so an agent that follows it checks the rule it fixed. */
export const withCommandOf = (prompt, report) => prompt.replace(/Then run node scripts\/check\.mjs and/, () => `Then, in ${commandFolder(report)}, run ${commandOf(report)} and`);

/**
 * The verdict line: the result, the rules behind it, and the ones that did not run.
 * @param {{result: string, warns?: number, described: object, library?: object, scope?: string}} run
 */
export function verdictLine({ result, warns = 0, described, library, scope = "plugin" }) {
  if (result === RESULT.COULD_NOT_RUN) return "Could not run: the command or the configuration has to be corrected first.";
  const edition = claimsEdition(library) ? "" : ` ${NO_EDITION_CLAIMED}`;
  return `${resultWord(result, warns)}: ${rulesSentence(described, { scope })}${edition}`;
}
