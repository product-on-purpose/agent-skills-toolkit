---
title: "Troubleshoot the gate"
description: "Find the rule that a finding names, see why it failed, and fix it with a command or an askit-build-* skill."
audience: engineer
level: intermediate
---

# How to troubleshoot the gate

The deterministic gate (`npx agent-skills-toolkit`) says whether a plugin passes and lists what to fix. Every finding carries the ID of its rule, such as `U6` or `S3`. This page maps the findings you hit most often to their cause and their fix. For a rule that is not here, [each rule in detail](../reference/rules.md#each-rule-in-detail) says what it looks at and how to fix it.

The gate is judgment-free: it never decides quality, only conformance to the Standard. Behavioral evaluation and review sit beside it (`askit-evaluate` / `/askit-evaluate`) and never change the result.

## First, read the findings

```
npx agent-skills-toolkit check .                  # the core rules, plus the house rules the plugin chose
npx agent-skills-toolkit check . --profile house  # all 35 rules
```

Each line is `[severity/basis] check (reqId): message -> file`. Two things matter:

- **Severity.** Any `error` fails the gate, and a `warn` never does (Standard sec 4.5). U4 (name matches folder), U5 (description score), U7 (body length) and U18 (command size) only warn. U4 becomes an error under `--profile house`. Your own `askit.config.json` can change the severity of a rule.
- **Which rules ran.** A plugin runs the 13 [core rules](../reference/rules.md), plus the house rules it chose. The result line says how many of each ran, and how many house rules did not.

The word after the slash says what the rule rests on. `objective` and `vendor-cited` mark a core rule, and `house` marks a house rule. If a house rule asks for something you do not want, take it out of `askit.config.json`.

Re-run the check after each fix.

## `U` rule findings

U1 (library manifest), U2 (root agent guide), U5 (description score) and U16 (header placement) are house rules, so each one runs only when you [switch it on](add-house-rules.md). The other `U` rules are core rules and run for every plugin.

### U1 (library manifest) - library.json missing or not valid

- **Symptom:** `library.json is missing...` or `...is not valid JSON` or `...missing required field "<key>"`.
- **Cause:** the manifest that makes a directory a plugin is absent, malformed, or missing one of the four required fields: `name`, `version`, `description`, `standard` (Standard sec 5.1). Without U1, a missing file is not reported, and a file that cannot be read is reported by U8 (manifests agree).
- **Fix:** scaffold one with `askit-init-plugin`, or add the missing field by hand. `version` needs three numbers, such as `1.0.0`. `standard` is the edition of the Standard that you target.

### U2 (root agent guide) - AGENTS.md missing

- **Symptom:** `AGENTS.md is required at the repository root`.
- **Cause:** no root `AGENTS.md`, the agent navigation entrypoint (Standard sec 3.10).
- **Fix:** generate one with `askit-build-agents-md`. The rule does not read the file, so keep its component list up to date yourself.

### U3 (valid header) - frontmatter invalid

- **Symptom:** `frontmatter does not parse...`, `missing required string "name"`, or a `name`/`description` length violation.
- **Cause:** a `SKILL.md` has malformed YAML, or `name`/`description` is missing or out of bounds. A `name` has 1 to 64 characters in kebab-case, and a `description` has 1 to 1024 characters (Standard sec 3.1).
- **Fix:** correct the YAML. A value that contains a colon and a space needs quotes around it. If you are authoring the skill, `askit-build-skill` writes conformant frontmatter for you.

### U4 (name matches folder) - name does not match directory (warn)

- **Symptom:** `frontmatter name "<x>" must equal the directory name "<y>"`.
- **Cause:** the skill's frontmatter `name` differs from its parent directory name (Standard sec 3.1).
- **Fix:** rename one to match the other. The directory name is usually the one to keep, since it carries the plugin `prefix`. To make this rule fail the check, set `"U4": "error"` under `rules` in `askit.config.json`.

### U5 (description score) - weak description (warn)

- **Symptom:** `description scores 0.NN (< 0.7)...`.
- **Cause:** the description does not clearly state **what** the component does and **when** to use it, or it leans on anti-pattern verbs ("helps with", "handles"), or it uses first person or angle brackets (Standard sec 8.1), or it still contains a placeholder such as `TODO`. The score runs from 0 to 1, and below `0.7` the rule warns. It never fails the check on its own, because the quality of a description is a matter of judgment. The score reads English only. It leaves out a description in another language, and sometimes a very short English one. A line with `NOT SCORED` says how many it left out.
- **Fix:** rewrite to lead with an action verb (creates, validates, generates...), add an explicit trigger ("use when..."), and include concrete keywords a user would actually say. `askit-build-skill` includes a description pass.

### U6 (links resolve) - reference link does not resolve

- **Symptom:** `reference link "<path>" does not resolve`.
- **Cause:** a relative markdown link in a `SKILL.md` body or a `references/*.md` file points at a path that does not exist. A `references/` file sits one directory deeper than `SKILL.md`, which is exactly where a copied `../../` prefix silently breaks (Standard sec 2.5).
- **Fix:** correct the path (links resolve relative to the file they live in), or create the missing target. For a file whose name contains a space, put the path in angle brackets, or write `%20` for the space. External `https:`/`mailto:`/anchor links are not checked. Links in commands and subagents are not checked either.

### U7 (body length) - instruction budget (warn)

- **Symptom:** `SKILL.md body is N lines (> ...); move deep content into references/`.
- **Cause:** the `SKILL.md` body is long enough to spend context that progressive disclosure should defer (Standard sec 1, 3.1).
- **Fix:** move deep procedural detail into `references/` (one level deep) and link to it. The body should carry the instructions; the references carry the depth.

### U8 (manifests agree) - native-manifest drift

- **Symptom:** `.claude-plugin/plugin.json <field> "<x>" differs from library.json "<y>"...`.
- **Cause:** a generated native manifest (`.claude-plugin/plugin.json` or `.codex-plugin/plugin.json`) has a `name` or `version` that no longer matches `library.json`, which is the single source of truth those files are generated from (Standard sec 5). This usually means someone hand-edited a generated file, or bumped `library.json` without regenerating. A different version is an error, and a different name is a warning. The rule also reports a manifest or a `library.json` that is not valid JSON.
- **Fix:** correct the JSON by hand if it is not valid. If `.claude-plugin/plugin.json` is the small file that came with the scaffold, correct the value there. If the manifest was generated, generate it again, and do not edit it by hand. Read [what `library.json` needs first](emit-for-multiple-agents.md#2-generate-the-native-manifests), so that Claude Code accepts the result. For a plugin that supports one agent, use `--target=claude` or `--target=codex`.

```
npx agent-skills-toolkit gen-manifest . --write --target=all
```

If the command writes nothing and names a field, see [Emit for multiple agents](emit-for-multiple-agents.md#5-adopting-a-plugin-with-hand-written-manifest-fields).

### U9 (package version) - package.json version drift

- **Symptom:** `package.json version (<x>) must equal library.json version (<y>)`.
- **Cause:** a `package.json` with a `version` field disagrees with `library.json`, which is the version source of truth (Standard sec 5). This is conditional: no `package.json`, or no `version` field, means it does not apply.
- **Fix:** set `package.json` `version` to match `library.json`. When you cut a release, bump in `library.json` first (or use `askit-release`, which keeps them aligned) and regenerate the native manifests.

### U11 (MCP servers) - .mcp.json invalid

- **Symptom:** an `mcp-valid` finding against `.mcp.json`.
- **Cause:** the portable MCP server definitions file is malformed or a server entry is not well-formed (Standard sec 3.9). Conditional: only fires when `.mcp.json` is present.
- **Fix:** correct the server that the message names, or regenerate its entry with `askit-build-mcp`. The message `no valid "mcpServers" object` names no server. Put the servers of that file under `mcpServers` and run the check again: a new message names the server. If the check passes then, the fault is one that `U11` does not look for under the wrapper. Look for a secret that is the default of a variable, such as `${TOKEN:-the-real-token}`, and run `claude plugin validate .`, which names a field that has the wrong form. Never commit secrets - use `env` indirection (Standard sec 9).

## `S` rule findings (house rules)

All the `S` rules are house rules. Each one runs only when you switch it on, under `rules` in `askit.config.json` or with `--profile house`. S1 (agent targets), S2 (name prefix) and S3 (component list) read `library.json`, and they check nothing in a plugin without that file.

### S1 (agent targets) - missing agent-targets

- **Symptom:** `library.json is missing "agent-targets"` or `...must be a non-empty array`.
- **Cause:** the plugin does not say which agents it supports (Standard sec 5.1, 2.2).
- **Fix:** add `"agent-targets": ["claude", "codex"]` (or just one). If you are unsure which to claim, see [choose-agent-targets](choose-agent-targets.md).

### S2 (name prefix) - missing prefix

- **Symptom:** `library.json is missing "prefix"` or `...must be lowercase kebab-case ending in "-"`.
- **Cause:** generic component names collide across plugins on agents that do not namespace. A short unique prefix, declared once in the manifest, prevents that (Standard sec 8.2).
- **Fix:** add `"prefix": "<short>-"` (this repo uses `"askit-"`). The same rule also flags each component whose name does not carry the prefix. [Add house rules](add-house-rules.md#if-you-chose-s2-name-prefix) lists the places to rename.

### S3 (component list) - components index drift

- **Symptom:** `library.json components.skills declares "<x>" but it is not on disk` (phantom entry), or `skills/<x> exists on disk but is not declared` (undeclared component). The same applies to `subagents`, `commands`, `workflows` and `mcpServers`.
- **Cause:** the manifest's `components` index no longer mirrors what is on disk (Standard sec 5.1, 10.3). An undeclared component and a dangling declaration both fail.
- **Fix:** add or remove the entry so the index matches disk, each entry carrying `{ name, path, version, status }`. Edit the list in `library.json` by hand, because no command writes it for you.

### S8 (status agrees) - components entry does not mirror frontmatter

- **Symptom:** `library.json components.<type> entry "<x>" declares status "<a>" but the component's frontmatter declares metadata.status "<b>"...`.
- **Cause:** the `status` of an entry differs from the one in the component's own frontmatter (Standard sec 5.1). G6 (retirement details) reads only the entry. So a component that is `deprecated` in its frontmatter and `active` in the entry would slip past it.
- **Fix:** align the `library.json` entry's `status` with the component frontmatter. If you are deprecating, drive it through `askit-deprecate` so both sides move together.

### S4 (agent chains) - chain contract orphan or phantom

- **Symptom:** `"<caller>" declares (frontmatter chain) that it may invoke "<callee>" but ... does not permit` it (orphan), or `chain-permitted contract ... points at a missing component` (phantom), or `chaining is used ... but agents/_chain-permitted.yaml is missing`.
- **Cause:** a chain contract is needed when one component declares that it invokes another, and when the plugin has a workflow (Standard sec 3.6). An **orphan** is an invocation declared in a component's frontmatter `chain:` that the contract does not permit. A **phantom** is a contract entry naming a caller or callee that matches no on-disk component.
- **Fix:** use `askit-build-chain-contract` to author or repair `agents/_chain-permitted.yaml`. For an orphan, add the `<caller>: [<callee>]` edge. For a phantom, remove the stale entry or create the missing component. If the plugin has a workflow and no calls, a file that contains only `{}` is enough. See [build-a-chain-contract](build-a-chain-contract.md).

### S5 (workflow steps) - workflow references a missing skill

- **Symptom:** `workflow "<x>" references skill "<y>" which does not exist on disk`.
- **Cause:** a `_workflows/` step names a skill that is not present (Standard sec 3.4). Conditional: only fires when workflows exist.
- **Fix:** correct the step's skill name, or create the skill. `askit-build-workflow` validates step references as it writes.

### S6 (manifest per agent) - native manifest missing for a declared target

- **Symptom:** `library.json declares agent-target "<x>" but its native manifest <file> is missing on disk`, or `plugin ships MCP servers (.mcp.json) but <file> does not carry "mcpServers"...`.
- **Cause:** you declared `claude` and/or `codex` but the matching `.claude-plugin/plugin.json` / `.codex-plugin/plugin.json` is absent (Standard sec 5.1, 10.1). Or the plugin has an `.mcp.json`, and a manifest does not point to it.
- **Fix:** generate the manifests. Read [what `library.json` needs first](emit-for-multiple-agents.md#2-generate-the-native-manifests), so that Claude Code accepts the result. For a plugin that supports one agent, use `--target=claude` or `--target=codex`.

```
npx agent-skills-toolkit gen-manifest . --write --target=all
```

### S7 (command mapping) - command contract incomplete

- **Symptom:** `commands/<x>.md is missing a non-empty "description"`, or `...must declare "maps-to"`, or `maps-to "<y>" but no skill or workflow by that name exists`.
- **Cause:** a command needs a `description` that is not empty, and a `maps-to` that names one skill or workflow on disk (Standard sec 3.2). The rule does not judge what the description says. Conditional: only fires when commands exist.
- **Fix:** add the `description` and a `maps-to` naming the backing skill or workflow. `askit-build-command` writes both and checks the target resolves. See [build-a-command](build-a-command.md).

## `G` rule findings (house rules)

All the `G` rules are house rules, and each one runs only when you switch it on. The full list is in [the rules](../reference/rules.md#house-rules).

### G2 (check in CI) - no CI workflow runs the check

- **Symptom:** `no CI workflow under .github/workflows/`, or `a CI workflow is present but none runs the conformance gate`.
- **Cause:** no workflow file under `.github/workflows/` runs this check (Standard sec 2.6 G2, sec 4). The rule reads the files, and it does not see whether a run passed.
- **Fix:** add a workflow that runs `npx agent-skills-toolkit check .`, directly or through an npm script. [Run the gate in GitHub Actions](run-the-gate-in-github-actions.md) has one to copy. Keep checks of your own out of the workflow file (Standard sec 4.4), so that everybody can repeat a CI failure on their own computer.

### G3 (chain tests) - a chain or hook has no eval

- **Symptom:** `chain "<caller> -> <callee>" has no eval/regression case under evals/`, or `hook event "<x>" has no eval/regression case`, or `covers chain "<...>" but agents/_chain-permitted.yaml does not permit that edge` (a stale eval - the regression signal).
- **Cause:** a permitted chain edge or a registered hook event is not named in any eval file. Or an eval file names an edge that the contract no longer permits, which says that a component or the contract changed underneath it (Standard sec 2.6 G3, sec 8.3).
- **Fix:** add `evals/<name>.eval.json` declaring `"covers": { "chain": ["<caller>", "<callee>"] }` (or `{ "hook": "<event>" }`) for each uncovered edge; remove or update a stale eval whose covered edge is gone. `templates/eval-set.json` scaffolds the shape. See [add-eval-coverage](add-eval-coverage.md). G3 checks that the files exist and name the right things. It does not check that CI runs the cases, and it does not judge them.

### G4 (index current) - INDEX drift

- **Symptom:** `INDEX.md is out of date with library.json + component frontmatter (a hand-edited generated file is an error, Standard sec 2.6 G4)`.
- **Cause:** `INDEX.md` is generated, never authored. The check regenerates it from `library.json` plus component frontmatter and compares. Any difference is reported. There are three ways to get one: a component or `library.json` changed and nobody generated the index again, someone edited `INDEX.md` by hand, or **the generator changed underneath a correct index**, which is what a toolkit upgrade can do.
- **Fix:** regenerate, then commit the result. Edit the source frontmatter or `library.json`, never `INDEX.md` itself.

```bash
npx agent-skills-toolkit gen-index . --write
```

Without `--write`, the command prints what the file should say and changes nothing. That lets you look at the difference first:

```bash
npx agent-skills-toolkit gen-index . | diff INDEX.md -
```

The folder is **positional**, not a flag. On Windows, a backslash-spelled path is normalized to forward slashes automatically before it reaches anything else, so `C:\plugins\my-lib` and `C:/plugins/my-lib` resolve identically - you no longer have to remember to retype it. (Before v1.10.1, a backslash path on Windows was silently read as a different directory, and the check could read an empty tree and print a clean pass; if you hit that on an older version, updating the toolkit is the fix, not retyping the path.)

**Upgrading to v1.10.0 or later puts you here if your index was generated by an older toolkit and the rule is on.** Before v1.10.0 the generator emitted two boilerplate sections, `## Manifests` and `## Documentation and governance`, as fixed text describing *this toolkit's* layout rather than yours. If your plugin does not ship a `.codex-plugin/`, a `templates/`, a `STANDARD.md`, or a `docs/internal/`, your `INDEX.md` has been linking files you do not have. v1.10.0 made both sections filter by what is actually on disk.

So a `G4` error after upgrading is not a regression. It is the first time the check has been able to tell you the index was wrong, because the old drift check compared your index against the same generator that wrote it, and wrong-but-consistent passed forever. Regenerating removes the dangling entries and nothing else. A plugin that has all of these files sees no difference.

### Other `G` findings, in brief

- **G1 (hook write-ups) - hook documentation:** a hook in `hooks/hooks.json` is missing a `type` per action or a `matcher` on a `PreToolUse`/`PostToolUse` event (Standard sec 2.6 G1, sec 3.5). In a plugin for Codex, the types `prompt` and `agent` are reported too, because Codex skips them. Fix with `askit-build-hook`, which writes documented hook entries. See [build-a-hook](build-a-hook.md).
- **G5 (release notes) - RELEASE-NOTES missing:** add a curated, user-facing `RELEASE-NOTES.md`, distinct from `CHANGELOG.md` (Standard sec 10.6). `askit-release` curates it. See [cut-a-release](cut-a-release.md).
- **G6 (retirement details) - deprecation policy:** a component with `status: deprecated` must also declare `deprecated-by` and `remove-in`, and all `status` values must be valid (Standard sec 3.7, 7.5). Drive it through `askit-deprecate`. See [deprecate-a-component](deprecate-a-component.md).

## General workflow

1. Run `npx agent-skills-toolkit check .` (or add `--json` for a report that a script can read).
2. For each finding, find its rule ID above or in [the rules](../reference/rules.md#each-rule-in-detail), and apply the fix.
3. Run the check again. When the error count is zero, it exits with `0`.
4. To have more checked, switch on one house rule at a time under `rules` in `askit.config.json`, and fix what it reports. See [Add house rules](add-house-rules.md).

If a finding cites a `Standard sec` you want to read in full, open [STANDARD.md](../../STANDARD.md) at that section - every message points at the rule it enforces.
