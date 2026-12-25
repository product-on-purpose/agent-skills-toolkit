---
title: "The toolkit's rules, and what each plugin relies on"
description: "The 13 core rules and 22 house rules as they stood when the tiers were retired, and the house rules that each plugin keeps"
status: approved
last-updated: "2026-12-25"
---

# The toolkit's rules, and what each plugin relies on

Written 2026-12-25 for the tier-removal plan ([RELEASE-PLAN.md](RELEASE-PLAN.md)). The rule list was read from the code at toolkit commit `f243821`. The plugin results come from running the rules on throwaway copies of each plugin's `main` branch.

Today no single page shows this split. The rules are spread over `docs/reference/universal-checks.md`, `silver-checks.md` and `gold-checks.md`, and the split between core and house rules lives in `scripts/lib/profiles.mjs`. The plan replaces those three pages with one generated page.

## Core rules (13)

These rules ask whether a plugin works. Each one is either a plain defect or a documented limit of Claude Code, Codex or the agentskills.io format. The `plain-plugin` setting keeps exactly these.

| Rule | What it checks | Blocks today? |
|---|---|---|
| U3 (valid header) | Every component's header parses and has a name and a description within the length limit | Yes |
| U4 (name matches folder) | A component's name equals its folder name | Warns under `plain-plugin` |
| U6 (links resolve) | Every link to a reference file points to a file that exists | Yes |
| U7 (body length) | A component's body stays under the instruction budget | Warns |
| U8 (manifests agree) | The Claude and Codex manifests carry the same name and version as `library.json` | Yes for a version or an unreadable file. A name only warns |
| U9 (package version) | `package.json` and `library.json` carry the same version | Yes |
| U11 (MCP servers) | Every MCP server definition is well formed and contains no secret | Yes |
| U12 (diagrams) | Every Mermaid diagram is structurally valid | Yes |
| U13 (skills registered) | Every skill on disk is listed, and every listed skill exists | Yes |
| U14 (refused agent fields) | No agent declares a field that Claude Code refuses for security reasons | Yes |
| U15 (agents folder) | Every Markdown file under `agents/` is a registered subagent | Yes |
| U17 (marketplace file) | A marketplace file is readable and does not mix two kinds of source | Yes |
| U18 (command size) | A command stays under the size at which Codex silently skips it. It runs only when `library.json` names `codex` in `agent-targets` | Warns |

## House rules (22)

These rules are the toolkit's own conventions. No runtime enforces them. Today they are grouped into the tiers.

| Rule | What it checks | Group today |
|---|---|---|
| U1 (library manifest) | `library.json` exists and has the toolkit's required fields, including `tier` | Bronze |
| U2 (root agent guide) | A root `AGENTS.md` and the standard folders exist | Bronze |
| U5 (description score) | A skill description scores at least 0.7 for clarity; this only warns | Bronze |
| U16 (header placement) | Governance keys sit under `metadata` in the header | Bronze |
| S1 (agent targets) | `library.json` names the agents the plugin supports | Silver |
| S2 (name prefix) | `library.json` declares a name prefix | Silver |
| S3 (component list) | The component list in `library.json` matches the files on disk | Silver |
| S4 (agent chains) | Every agent-to-agent call is permitted and points to something real | Silver |
| S5 (workflow steps) | Every workflow step names a skill that exists | Silver |
| S6 (manifest per agent) | Every supported agent has its own manifest file | Silver |
| S7 (command mapping) | Every command names the one skill or workflow it runs | Silver |
| S8 (status agrees) | A component's status in its header matches `library.json` | Silver |
| G1 (hook write-ups) | Every hook documents its type and what it fires on | Gold |
| G2 (gate in CI) | A CI workflow runs the toolkit's check | Gold |
| G3 (chain tests) | Every agent chain and hook has a test case | Gold |
| G4 (index current) | The generated `INDEX.md` is up to date | Gold |
| G5 (release notes) | A `RELEASE-NOTES.md` exists beside the changelog | Gold |
| G6 (retirement details) | A deprecated component names its replacement and removal version | Gold |
| G7 (docs headers) | Every published docs page has the toolkit's header fields | Gold |
| G8 (folder READMEs) | Every meaningful folder has a README listing its contents | Gold |
| G9 (source headers) | Every source file has the toolkit's four-line header | Gold |
| G10 (docs sections) | All four documentation sections have content | Gold |

## What each plugin relies on

"Relies on" means three things are all true: the plugin contains what the rule protects, the plugin passes the rule today, and the rule catches a broken reference or a stale file rather than a style choice. A defect was seeded for every kept rule, and each one was caught with the tier removed.

| Plugin | House rules to keep | What they protect there |
|---|---|---|
| thinking-framework-skills | G4, S1, S3, S4, S5, S6, S7 | Generated index, 70 skills, 3 agents with chains, 9 workflows, 10 commands, a Codex manifest |
| critique-skills | G4, S3, S4, S5, S8 | Generated index, 7 skills, 1 agent with a chain, 1 workflow, status fields in headers |
| product-lifecycle-templates | G4, S3, S8 | Generated index, 4 skills, status fields in headers |
| prisant-powertools | S1, S3, S6 | 18 skills, a Codex manifest |
| pm-skills | none | Its CI never runs the toolkit. It fails or has never adopted most house rules, and it has its own checks |
| writing-style-catalog | none | Its CI never runs the toolkit, and it has its own checks |
| nonfiction-studio | none | It already runs `plain-plugin` and has its own inventory and link checks |

**What stops being enforced.** Any house rule not listed for a plugin stops running there, including rules the plugin passes today. This matters most for thinking-framework-skills, critique-skills and product-lifecycle-templates, which meet nearly all 22. The main ones they let go are folder READMEs (G8), source headers (G9), docs headers (G7), docs sections (G10), the release-notes file (G5) and the description score (U5). The files stay in place, but CI no longer notices if they go stale.

**S1 and S6 go together.** S6 (manifest per agent) checks nothing when the plugin stops listing its agents, and S1 (agent targets) is the rule that notices the missing list.

**G3 (chain tests) is a close call.** thinking-framework-skills and critique-skills pass it today. It checks that a test file exists for each agent chain, not that the test passes, so it is left out.

**Any row can change.** Adding or removing a rule is one line in that plugin's `askit.config.json`.

## Writing your own house rules

You can switch the toolkit's 22 house rules on or off today, and set each to block or warn. **You cannot add a rule of your own.** The configuration loader ignores any rule name that it does not recognise.

The original intent is written down. `scripts/lib/config.mjs` says the configuration makes the check "a framework for a team's own house rules", and the v1.3.0 program plan says the same. Removing the tiers helps, because the 22 rules stop being a ladder and become one example of a house rule set. The plan leaves room for custom rules and treats them as the next piece of work.
