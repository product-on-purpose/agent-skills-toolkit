// what-it-is:   the rule page generator and its drift guard (ADR 0067)
// what-it-does: joins the check registry and the profiles with one plain sentence per rule and renders
//               docs/reference/rules.md: the core rules, the house rules, the four results and how to switch
//               a house rule on; with no --write it fails when the committed page is out of date
// why:          which rules run by default is a fact about the code (provenance and the plain-plugin
//               profile). A hand-written list of it would be the first thing to go stale, and every report
//               links to this page
// used-by:      npm test (via tests/unit/gen-rules.test.mjs); run by hand with
//               `node scripts/gen-rules.mjs . --write`
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { CHECKS, provenanceByReq } from "./lib/registry.mjs";
import { PROFILE_ALIASES, PROFILES } from "./lib/profiles.mjs";
import { normalizeArgPath } from "./lib/fs-utils.mjs";

export const PAGE = "docs/reference/rules.md";

/**
 * What each rule checks, in one sentence. `finding` is the severity the check itself gives its finding;
 * tests/unit/gen-rules.test.mjs compares it with what the check really emits. `also` names an exception.
 */
export const RULE_TEXT = Object.freeze({
  U3: { name: "valid header", checks: "Every skill's header parses, and has a name, and a description within the length limit. The characters and the length of the name are checked only where it equals the folder name. Where it differs, U4 (name matches folder) reports that instead.", finding: "error" },
  U4: { name: "name matches folder", checks: "A skill's name equals its folder name.", finding: "error" },
  U6: { name: "links resolve", checks: "Every relative link of the form `[text](path)` in a `SKILL.md`, and in the Markdown files directly in its `references/`, leads to something that exists.", finding: "error" },
  U7: { name: "body length", checks: "A skill's body stays within 500 lines.", finding: "warn" },
  U8: { name: "manifests agree", checks: "`library.json` and the native manifests can be read, and carry the same name and version.", finding: "error", also: "A name that differs only warns." },
  U9: { name: "package version", checks: "`package.json`, where it has a version, carries the version of `library.json`.", finding: "error" },
  U11: { name: "MCP servers", checks: "Every MCP server definition is well-formed, and has no recognizable secret in its `env`, its `bearer_token` or its URL.", finding: "error", also: "An HTTP server with no address only warns." },
  U12: { name: "diagrams", checks: "Every Mermaid diagram is structurally valid.", finding: "error" },
  U13: { name: "skills registered", checks: "Where a manifest lists the skills, every skill on disk is listed and every listed skill exists.", finding: "error" },
  U14: { name: "refused agent fields", checks: "No agent declares a field that Claude Code refuses for security reasons.", finding: "error" },
  U15: { name: "agents folder", checks: "No `README.md` and no Markdown file with a leading underscore lies under `agents/`, because Claude Code loads each one as a subagent.", finding: "error" },
  U17: { name: "marketplace file", checks: "A marketplace file can be read and does not mix two kinds of source.", finding: "error" },
  U18: { name: "command size", checks: "A command stays under the size at which Codex silently skips it. It runs only when `library.json` names `codex` in `agent-targets`.", finding: "warn" },
  U1: { name: "library manifest", checks: "`library.json` exists and has a name, a version, a description and a Standard edition.", finding: "error" },
  U2: { name: "root agent guide", checks: "A root `AGENTS.md` exists.", finding: "error", also: "A plugin with no skills only warns." },
  U5: { name: "description score", checks: "A skill description says what the skill does and when to use it, by this toolkit's own score.", finding: "warn" },
  U16: { name: "header placement", checks: "Governance keys such as `version` sit under `metadata` in a skill's header.", finding: "error" },
  S1: { name: "agent targets", checks: "`library.json` names the agents the plugin supports.", finding: "error" },
  S2: { name: "name prefix", checks: "`library.json` declares a name prefix, and every skill, command and subagent carries it.", finding: "error" },
  S3: { name: "component list", checks: "The component list in `library.json` matches the files on disk.", finding: "error" },
  S4: { name: "agent chains", checks: "Every call that a component declares is permitted, and the contract names only components that exist.", finding: "error" },
  S5: { name: "workflow steps", checks: "Every workflow step names a skill that exists.", finding: "error" },
  S6: { name: "manifest per agent", checks: "Every supported agent has its own manifest file. It needs `agent-targets` (S1).", finding: "error" },
  S7: { name: "command mapping", checks: "Every command names the one skill or workflow it runs.", finding: "error" },
  S8: { name: "status agrees", checks: "A component's status in its header matches `library.json`.", finding: "error" },
  G1: { name: "hook write-ups", checks: "Every hook says what it is and what it fires on.", finding: "error" },
  G2: { name: "check in CI", checks: "A CI workflow calls this toolkit's check.", finding: "error" },
  G3: { name: "chain tests", checks: "Every chain and every hook is named in an eval file under `evals/`.", finding: "error" },
  G4: { name: "index current", checks: "The generated `INDEX.md` is up to date.", finding: "error" },
  G5: { name: "release notes", checks: "A `RELEASE-NOTES.md` exists beside the changelog.", finding: "error" },
  G6: { name: "retirement details", checks: "A deprecated component names its replacement and the version that removes it.", finding: "error" },
  G7: { name: "docs headers", checks: "Every published docs page has the header fields this toolkit uses.", finding: "error" },
  G8: { name: "folder READMEs", checks: "Each folder that the check looks at has a README that lists its contents.", finding: "error" },
  G9: { name: "source headers", checks: "Every source file in `scripts/`, `site/scripts/` and `hooks/` starts with this toolkit's four-line header.", finding: "error" },
  G10: { name: "docs sections", checks: "All four documentation sections have content, and the architecture pages link up.", finding: "error" },
});

const BASIS = { objective: "a plain defect", "vendor-cited": "a runtime's documentation" };
const EFFECT = { error: "Fails", warn: "Warns", off: "Off" };
const DETAILS = { U: "universal-checks.md", S: "silver-checks.md", G: "gold-checks.md" };

/** Every rule as one record, in registry order. Throws when the registry and RULE_TEXT name different rules. */
export function ruleRecords(checks = CHECKS, provenance = provenanceByReq()) {
  const known = new Set(checks.map((m) => m.meta.reqId));
  const missing = [...known].filter((id) => !RULE_TEXT[id]);
  const stale = Object.keys(RULE_TEXT).filter((id) => !known.has(id));
  if (missing.length || stale.length) {
    throw new Error(`RULE_TEXT does not match the registry: no sentence for ${missing.join(", ") || "none"}; a sentence for a rule that is gone: ${stale.join(", ") || "none"}`);
  }
  const core = PROFILES[PROFILE_ALIASES.core].rules;
  return checks.map(({ meta }) => ({
    reqId: meta.reqId, id: meta.id, ...RULE_TEXT[meta.reqId],
    house: provenance.get(meta.reqId) === "house",
    basis: BASIS[provenance.get(meta.reqId)] ?? null,
    // What the core rules do with it: their own severity, unless the profile says otherwise (U4 warns there).
    underCore: core[meta.reqId] ?? RULE_TEXT[meta.reqId].finding,
  }));
}

const number = (r) => Number(r.reqId.slice(1));
const order = (a, b) => "USG".indexOf(a.reqId[0]) - "USG".indexOf(b.reqId[0]) || number(a) - number(b);
const table = (head, rows) => [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");
const ruleCell = (r) => `[\`${r.reqId}\`](${DETAILS[r.reqId[0]]}) ${r.name}`;
const effect = (severity, r) => `${EFFECT[severity]}${r.also ? `. ${r.also}` : ""}`;

/** The whole page. Pure: the same registry and profiles always give the same text. */
export function renderRules(records = ruleRecords()) {
  const core = records.filter((r) => !r.house).sort(order);
  const house = records.filter((r) => r.house).sort(order);
  return `---
title: "The rules"
description: "The ${core.length} core rules that run by default, the ${house.length} house rules you can switch on, and what each result means."
audience: both
level: beginner
---

# Reference: the rules

**Generated by \`scripts/gen-rules.mjs\` from the code that runs the rules. Do not edit this page.** A test fails when the two disagree.

The toolkit has ${records.length} rules. The ${core.length} **core rules** ask whether a plugin works. Each one finds a plain defect, or something the documentation of Claude Code, Codex or the agentskills.io format rules out or advises against. They run by default for every plugin.

The ${house.length} **house rules** are this toolkit's own conventions. No runtime enforces them. They are off until you switch them on, one by one or all together.

## Core rules

${table(["Rule", "What it checks", "Based on", "Effect"], core.map((r) => [ruleCell(r), r.checks, r.basis, effect(r.underCore, r)]))}

A rule that warns does not fail a plugin. To make it block, set it to \`error\` as shown under [Switch on house rules](#switch-on-house-rules). The profile \`house\` does this for U4 (name matches folder).

## House rules

${table(["Rule", "What it checks", "Effect once switched on"], house.map((r) => [ruleCell(r), r.checks, effect(r.finding, r)]))}

## Switch on house rules

Name the ones you want in \`askit.config.json\`, at the root of the plugin. This keeps the core rules and adds two house rules:

\`\`\`json
{
  "profile": "core",
  "rules": { "G4": "error", "S3": "error" }
}
\`\`\`

Both \`error\` and \`warn\` switch a rule on. With \`error\` its findings are errors, and with \`warn\` they are warnings. A finding that the Standard added or tightened after the edition in \`library.json\` only warns, unless the check runs with \`--strict\`. The last column of the table above says what happens under the profile \`house\`.

To run all of them, use \`"profile": "house"\` there, or \`--profile house\` for one run:

\`\`\`bash
npx agent-skills-toolkit check . --profile house
\`\`\`

\`core\` and \`house\` are short names for the two older profile names, \`${PROFILE_ALIASES.core}\` and \`${PROFILE_ALIASES.house}\`. Both pairs work. A machine-readable report still uses the older ones. [Gate configuration](gate-config.md) has every setting.

A setting the toolkit does not recognise, such as a misspelled rule, stops the run. Otherwise a rule you asked for could be left out without a word. Some of these mistakes only warn for now when \`library.json\` still has a \`tier\` ([Gate configuration](gate-config.md)).

## What a result means

${table(["Result", "Meaning", "Exit code"], [
    ["Pass", "No error and no warning, apart from findings that are waived.", "0"],
    ["Pass with warnings", "No error, and at least one warning.", "0"],
    ["Fail", "At least one error.", "1"],
    ["Could not run", "The command, the folder or the configuration has to be corrected first.", "2"],
  ])}

A result covers the rules that ran and nothing else. It says how many house rules did not run. It is not a review of the content, a safety audit, or a statement that the skills work. A pass is a claim about a Standard edition only when \`library.json\` pins one, and only when the plugin does not waive, lower or switch off a core rule that would report an error.

## Plugins that still declare a tier

Tiers (Bronze, Silver and Gold) are retired. Version 1.24.0 is the last one that checks a plugin against its \`tier\`. The version after it, which is not released yet, ignores the field: it switches no rule on, and it holds no error back. The check says so in one line when it finds the field. [Drop the tier](../how-to/drop-the-tier.md) shows how to move, and [ADR 0067 (retire the tiers)](../internal/decisions/0067-retire-the-tiers-core-rules-for-everyone-house-rules-by-choice.md) says why.
`;
}

if (process.argv[1]?.endsWith("gen-rules.mjs")) {
  const args = process.argv.slice(2);
  const root = normalizeArgPath(args.find((a) => !a.startsWith("--")) ?? ".");
  const target = path.join(root, PAGE);
  const page = renderRules();
  if (args.includes("--write")) {
    writeFileSync(target, page);
    console.log(`wrote ${PAGE}`);
  } else if (existsSync(target) && readFileSync(target, "utf8").replace(/\r\n/g, "\n") === page) {
    console.log(`${PAGE} is current`);
  } else {
    console.error(`${PAGE} is out of date. Regenerate it: node scripts/gen-rules.mjs . --write`);
    process.exitCode = 1;
  }
}
