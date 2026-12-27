# Migration workflow (reference)

Adopt an existing repository into the Standard. The three modes (`assess`, `plan`, `adopt`) form one arc: see what is there, decide the order and the rules, write the few files that adoption needs.

## Two sets of rules

The check always runs the core rules. They find plain defects, and things that the documentation of an agent rules out or advises against. The house rules are this toolkit's own conventions. Each one runs only when the plugin, or whoever runs the check, asks for it. A repo that passes the core rules is in good order, whether or not it chooses a house rule. [The rules](../../../docs/reference/rules.md) lists both sets.

### First: what the core rules look at in a repo like this

- Every skill has a valid header, with a `name` (1-64 characters, lowercase kebab) and a `description` (1-1024 characters): U3 (valid header).
- Each skill's `name` equals its folder name: U4 (name matches folder), a warning.
- Links in a `SKILL.md` and in its `references/` lead to files that exist: U6 (links resolve).
- A skill's body stays within 500 lines: U7 (body length), a warning.
- `library.json` and the native manifests carry the same name and version: U8 (manifests agree).
- MCP servers are well formed and contain no secret: U11 (MCP servers).
- A manifest that lists the skills lists all of them: U13 (skills registered).

### Then: the house rules worth a look, by what the repo contains

| If the plugin has | House rule to consider |
|---|---|
| A `library.json` that others read | U1 (library manifest) |
| A root `AGENTS.md` that must not disappear | U2 (root agent guide) |
| A component list in `library.json` | S3 (component list), and S8 (status agrees) if the headers carry a status |
| Skills or subagents that declare in their header which components they call | S4 (agent chains) |
| Workflows that list their steps in the header | S5 (workflow steps) |
| Users on both Claude Code and Codex | S1 (agent targets) and S6 (manifest per agent), together |
| Commands that each run one skill or workflow | S7 (command mapping) |
| Hooks | G1 (hook write-ups) |
| A generated `INDEX.md` | G4 (index current) |
| A CI workflow that has to keep running this check | G2 (check in CI) |
| Components that are being retired | G6 (retirement details) |
| Component names that could clash with those of another plugin | S2 (name prefix) |

[Add house rules](../../../docs/how-to/add-house-rules.md) names the other eight as well, and has the steps to switch a rule on.

A rule about how one writes and organizes a project, such as U5 (description score) or G9 (source headers), is a matter of taste. Offer it only when the maintainer asks for it.

## assess

Inventory first, then map. A foreign repo rarely uses the Standard's folder names, so classify by content:

| Found | Standard type | Canonical home |
|---|---|---|
| `SKILL.md` (header + body) | skill | `skills/<name>/SKILL.md` |
| slash-command markdown | command | `commands/<name>.md` |
| agent / delegate definition | subagent | `agents/<name>.md` |
| event script + registration | hook | hooks config |
| MCP server config | MCP | `.mcp.json` |
| `AGENTS.md` / `CLAUDE.md` | instructions | root |

Then run `npx agent-skills-toolkit check <repo> --profile core --mode published-verdict`. "Pass" or "Pass with warnings" means that the core rules hold, whatever the plugin switched off, lowered or waived in its own `askit.config.json`. "Fail" names the errors. An error marked `house` belongs to a house rule that the plugin chose. The same holds for U4 (name matches the folder): the Standard only warns there, so an error means that the plugin raised it for itself. "Could not run" is never a pass.

What the check can read depends on what is there:

| The repo has | What the check does |
|---|---|
| Components in the standard folders, with or without a manifest | Runs the core rules on them. Without `library.json`, the result line adds "No Standard edition claimed." |
| Only a native manifest | Runs, but has little to look at. A pass says little here |
| One `SKILL.md` at the root, and no `library.json` | "Could not run", exit code 2 |
| One `SKILL.md` at the root, and a `library.json` | Runs, but does not read that skill. A pass says nothing about it |
| Components in other folders only | "Could not run", exit code 2: "found nothing to check" |

In the last three cases, check one skill at a time with `npx agent-skills-toolkit evaluate <folder of the skill> --profile core --mode published-verdict`, as long as that folder has no `library.json`. Then move each skill to `skills/<name>/`, with its `references/` and other folders, before `adopt` writes a `library.json`.

To see what the house rules would say, add `--profile house`. Read that list as information. Its result will usually be "Fail", which says nothing about whether the plugin works. A house rule that the plugin's own `askit.config.json` sets to `"off"` stays off in this run too, and the result line then counts fewer than 22. Before a `library.json` exists the list is incomplete. Rules that read a setting in that file stay silent without it, such as S1 (agent targets), S2 (name prefix) and S3 (component list).

## plan

Stage the work so that the repo can be released after each stage:

1. **The core rules.** Move components that live outside the standard folders. Fix the errors: headers, links, manifests that disagree. Decide about the warnings. After every step, run the command from `assess` again, until it says "Pass" or "Pass with warnings". An error marked `house` can wait for stage 2.
2. **Adoption, and the house rules you chose.** Run `adopt`. Then make each chosen rule pass, one at a time, and change it from `"warn"` to `"error"` in `askit.config.json` when it does.
3. **More than one agent, if wanted.** Declare `agent-targets`, then emit the native manifests (see below). Add a chain contract only if components call each other.
4. **Optional parts.** Hooks, workflows, a docs site, samples.

For each step, name what does it: the `askit-build-<type>` skill authors a missing component, the message of the failing rule states the fix, and `askit-evaluate` confirms it. Record the plan in the repo (a backlog or a migration note), with the chosen house rules and one line on why each was chosen.

## adopt

Three files at most:

- **`library.json`**, with exactly four fields (sec 5.1): `name`, `version`, `description` and `standard`. The last one says which edition of the Standard the plugin adopts. The current edition stands at the top of [STANDARD.md](../../../STANDARD.md). If a plugin names an older one, an error of a rule that came in later is only a warning. The fields for several agents (`agent-targets`, `prefix`, a `components` index) come later, and only if the plan needs them.
- **`AGENTS.md`** at the root, if there is none and the maintainer wants one.
- **`askit.config.json`**, if the maintainer chose house rules, or if the file exists already and switches on other ones than those chosen:

```json
{
  "profile": "core",
  "rules": { "U1": "error", "U2": "error", "S3": "warn" }
}
```

Here two rules already block, and the third only warns until its step in the plan is done. A rule ID that does not exist stops the run with exit code 2, so a misspelled choice cannot go unnoticed.

If the file exists already, three settings in it can defeat the choice:

- `"profile": "house"` runs all house rules. Set it to `"core"`.
- A line under `rules` for a house rule that nobody chose runs that rule. Delete the line, also when the choice is "none".
- A line with `"off"` for a rule that was chosen keeps the rule off, whatever the profile says. Change it.

A waiver under `suppressions` for a chosen rule hides what the rule finds, so ask the maintainer whether it should stay. Show the maintainer all these changes first, and keep the other settings.

Run `npx agent-skills-toolkit check <repo>` and compare the result line with the choice. For the example above it ends in "13 core rules, and 3 house rules this plugin chose. 19 house rules not run." The number alone does not say which rules ran, so compare the lines under `rules` with the choice too.

To keep the result from then on, run the same check in CI. The [how-to for GitHub Actions](../../../docs/how-to/run-the-gate-in-github-actions.md) shows the workflow.

### Emit native manifests

`npx agent-skills-toolkit gen-manifest . --write --target=all` writes `.claude-plugin/plugin.json` and `.codex-plugin/plugin.json` from `library.json`, and the combined `manifest.generated.json`. Declare `agent-targets` first. The command does not read that list: for a plugin that supports one agent, use `--target=claude` or `--target=codex`. Commit before you run it, so that each file can be restored.

Put `author`, `homepage` and `repository` into `library.json` before you run it. For each one that is missing, the command writes `null` into the native manifests, and `claude plugin validate` reports that as an error.

The repo may already have native manifests that somebody wrote by hand. Copy their fields into `library.json` before you run the command:

| Field in the native manifest | Where it goes in `library.json` |
|---|---|
| `homepage`, `repository`, `license`, `author`, `keywords` | the same key, at the top |
| Codex `interface.displayName` and `interface.category` | `displayName` and `category`, at the top and not in an `interface` object |
| Every other Codex `interface` field, such as `shortDescription`, `websiteURL` or `brandColor` | the `codex.interface` object, which is passed through as written |
| An inline `mcpServers` object, a `skills` field with a folder of its own, or any other field | nowhere |

`gen-manifest` refuses to write when the new file would drop, empty or replace a field that `library.json` does not supply. This is E72 (adopting a plugin can wipe its hand-written manifest fields). The refusal names each field, its file, and the key to set when that differs. Add the field and run it again.

If the refusal says that no `library.json` field carries a value, stop. The generated file cannot hold it, and the plugin would lose what the field switches on, such as an MCP server or its skills. There are two safe ways:

- **Move what the field describes, and generate then.** Put all inline MCP servers into a `.mcp.json` at the root, and skills from another folder into `skills/`. Then delete the field from the native manifest by hand and run the command again. It adds the pointer to `.mcp.json` by itself.
- **Keep the native manifest that somebody wrote by hand.** Do not run the command for that agent. Change the name and the version there by hand whenever `library.json` changes. U8 (manifests agree) reports a difference in either. With `--target=all`, one refused manifest stops the whole run, so generate the others one by one: the other agent alone, and `manifest.generated.json`, if there is one, with `--target=resolved`.

The option `--allow-field-loss` drops all fields that the refusal names, in every manifest of that run, and not only one of them. Use it only after the maintainer has seen that list and agreed to lose each field on it.

Check the result every time. If the repo has a `.claude-plugin/plugin.json`, run `claude plugin validate .`, and read its last line, "Validation passed" or "Validation failed". What it says about the plugin directory does not change the result. If it rejects a `null`, add that field to `library.json` and generate again. If the plugin has no such address, delete the `null` line from the generated file. The next run writes the line again. Look for `null` in the Codex manifest yourself, because the command does not read that file.

## Handing off

`askit-evaluate` confirms each step, and the `askit-build-*` skills author what is missing. `adopt` does not rename components and does not rewrite skill bodies. Those are single steps of the plan, and each can be checked on its own.

## Boundary with init

`askit-migrate` adopts an existing repo. `askit-init-plugin` starts a new plugin from an interview. The split keeps each skill's job clear: migrate brings together what exists and the Standard, and init starts from nothing.
