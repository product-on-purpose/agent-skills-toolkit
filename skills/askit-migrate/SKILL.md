---
name: askit-migrate
description: Assesses an existing skills repository against the Advanced Skill Library Standard, plans the work in order (the core rules first, then the house rules its maintainer chooses), and writes the few files the repo needs to adopt the Standard. Use when adopting a foreign or ad-hoc skills repo, bringing an inherited plugin into conformance, migrating a Claude-only plugin toward Codex, or deciding which house rules an existing plugin should switch on.
metadata:
  version: 0.3.0
  audience: advanced
---

# askit-migrate

## Purpose
Adopt an existing skills repository into the Standard, in a fixed order: first the core rules, which run for every plugin, then the house rules that the maintainer chooses. Three modes. `assess` surveys the repo and runs the check, and changes nothing. `plan` turns the result into an ordered list of steps and settles which house rules to switch on. `adopt` writes the few files that adoption needs: `library.json`, `askit.config.json` for the chosen house rules, and a root `AGENTS.md` if it is wanted. The rules are listed in [the rules](../../docs/reference/rules.md), and the detail of each mode is in [references/migration-workflow.md](references/migration-workflow.md).

## When to use
When adopting a foreign or ad-hoc skills repo, bringing an inherited plugin into conformance, migrating a Claude-only plugin toward Codex, or deciding which house rules an existing plugin should switch on.

## assess mode (read-only)
1. Discover what exists: skills, commands, subagents, hooks, MCP config, instructions (`AGENTS.md` / `CLAUDE.md`), and any manifest. Map each to a Standard component type (sec 3).
2. Run the core rules at once: `npx agent-skills-toolkit check <repo> --profile core --mode published-verdict`. This needs no `library.json`. A folder with a native manifest, or with components in the standard folders, is enough. "Pass" or "Pass with warnings" means that the core rules hold, whatever the plugin switched off, lowered or waived in its own `askit.config.json`. "Fail" names the errors. "Could not run" is never a pass.
3. If the result is "Could not run", read the message. If it names a setting in `askit.config.json`, that setting has to be corrected first. Usually nothing was found in the standard folders. Then the inventory is the assessment, and moving the components to their standard folders is the first step of the plan. This holds for a repo with one `SKILL.md` at its root too. Assess that skill with `npx agent-skills-toolkit evaluate <repo> --profile core --mode published-verdict`, and plan its move to `skills/<name>/`, together with its `references/` and other folders.
4. Report the result line as written, then the errors of the core rules, then their warnings. An error marked `house` belongs to a house rule that the plugin chose. Then name each core rule that `askit.config.json` switches off, lowers or waives. The run itself shows only those that found something. Name the components that the check did not find, because it says nothing about them.
5. List the house rules that fit what the repo contains. The table in the reference pairs each kind of content with its rule. Report them as choices, never as defects.

## plan mode
1. **Core rules first.** Components outside the standard folders move there before anything else, and a manifest entry that points to one changes with it. Then comes one step for each error, in an order that leaves the repo working after every step. This part is finished when the command of `assess` step 2 says "Pass" or "Pass with warnings". An error marked `house` can wait for the next part. Then decide about each warning: fix it, or leave it on purpose.
2. **Then the house rules.** For each candidate from `assess`, ask three questions. Does the plugin contain the thing the rule protects? Does it pass the rule today, or will a step of this plan make it pass (`npx agent-skills-toolkit check <repo> --profile house` shows it, except for a rule that `askit.config.json` switches off or waives)? Does the rule catch a broken reference or a stale file, and not a matter of style? Recommend the rules with three yes answers, and let the maintainer decide. Choosing none is a normal answer.
3. **Then the optional parts:** hooks, workflows, a docs site, samples. Propose one only when the maintainer has a use for it (the why-gate, see `askit-backlog`).
4. For each step, name what does it: the `askit-build-*` skill that authors the component, the rule whose message states the fix, or `askit-evaluate` to confirm.
5. Record the plan in the repo, with the chosen house rules, so that the work can be resumed in a later session.

## adopt mode
Show the maintainer the files before writing them. Do not start until the choice of house rules is settled and each skill is in `skills/<name>/`. The check reads skills nowhere else: beside a `library.json`, a broken `SKILL.md` at the root passes unseen. Commit first, so that each file can be restored.

1. Write the minimal `library.json` (sec 5.1): `name`, `version`, `description` and `standard`, the edition of the Standard that the plugin adopts. The current edition stands at the top of [STANDARD.md](../../STANDARD.md). If the repo has a `library.json` already, keep it and add only what is missing. Take the name, version and description from an existing native manifest, or else from `.claude-plugin/marketplace.json`. If neither has a version, take the one in `package.json`, and start at 0.1.0 only if no file has one. Any other version can make U8 (manifests agree) or U9 (package version) fail, and can send the next release back to a lower number. If the file has a `tier` field, it has no effect any more; [Drop the tier](../../docs/how-to/drop-the-tier.md) says how to remove it.
2. Add a root `AGENTS.md` if there is none and the maintainer wants one (sec 3.10).
3. Write the chosen house rules into `askit.config.json`: `"profile": "core"`, and one line per rule under `rules`. Use `"error"` for a rule that passes. Use `"warn"` for a rule that a later step of the plan will make pass, and change it to `"error"` in that step. If no house rule was chosen and there is no such file, do not write one.
   If the file exists already, read it first, because it may contain choices of its own. The profile `house` runs every house rule. A line under `rules` wins over the profile, in both directions. Show the maintainer the house rules that the file switches on or off now, and bring them into line with the choice. Set the profile to `core`, delete the lines of house rules that were not chosen, and add or change the lines of those that were. This applies to the choice "none" as well. If a waiver under `suppressions` covers a chosen rule, ask the maintainer whether it should stay, because it hides what the rule finds. Keep all other settings.
4. Run `npx agent-skills-toolkit check <repo>`. The result line names how many house rules ran. That number must be the number chosen, and the rules under `rules` must be the chosen ones. If the check reports an error that `assess` did not show, a file from this mode caused it. Correct that file before you go on. An example is U8 (manifests agree), when the version in the new `library.json` differs from the one in a native manifest.
5. For a plugin that should work on more than one agent, continue with "Emit native manifests" in the reference. Copy the hand-written fields into `library.json` first, and add `author`, `homepage` and `repository`. `gen-manifest` refuses to drop a field that `library.json` does not have. If a field has no place in `library.json`, stop there: keep the native manifest that somebody wrote by hand, or move what it describes first, as the reference says. Do not pass `--allow-field-loss` unless the maintainer agreed to lose each field that the refusal names. If the repo has a `.claude-plugin/plugin.json` afterwards, run `claude plugin validate <repo>`, and correct what it rejects.
6. Hand off to the `askit-build-*` skills and `askit-evaluate` for the rest of the plan.

## Scope
`askit-migrate` adopts an existing repo. `askit-init-plugin` starts a new one. This skill writes the adoption files and the plan; the `askit-build-*` skills and `askit-evaluate` carry out the plan step by step. It does not rename components to add a prefix, and it does not rewrite skills on its own.
