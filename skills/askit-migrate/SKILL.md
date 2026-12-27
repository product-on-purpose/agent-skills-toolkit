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
2. Run the core rules at once: `npx agent-skills-toolkit check <repo>`. This needs no `library.json`. A folder with a native manifest, or with components in the standard folders, is enough.
3. If the result is "Could not run", read the message. Usually nothing was found in the standard folders. Then the inventory is the assessment, and moving the components to their standard folders is the first step of the plan.
4. Report the result line as written, then the errors of the core rules, then their warnings. Name the components that the check did not find, because it says nothing about them.
5. List the house rules that fit what the repo contains. The table in the reference pairs each kind of content with its rule. Report them as choices, never as defects.

## plan mode
1. **Core rules first.** One step for each error, in an order that leaves the repo working after every step. Then decide about each warning: fix it, or leave it on purpose.
2. **Then the house rules.** For each candidate from `assess`, ask three questions. Does the plugin contain the thing the rule protects? Does it pass the rule today, or will a step of this plan make it pass (`npx agent-skills-toolkit check <repo> --profile house` shows it)? Does the rule catch a broken reference or a stale file, and not a matter of style? Recommend the rules with three yes answers, and let the maintainer decide. Choosing none is a normal answer.
3. **Then the optional parts:** hooks, workflows, a docs site, samples. Propose one only when the maintainer has a use for it (the why-gate, see `askit-backlog`).
4. For each step, name what does it: the `askit-build-*` skill that authors the component, the rule whose message states the fix, or `askit-evaluate` to confirm.
5. Record the plan in the repo, with the chosen house rules, so that the work can be resumed in a later session.

## adopt mode
Show the maintainer the files before writing them. Do not start until the choice of house rules is settled.

1. Write the minimal `library.json` (sec 5.1): `name`, `version`, `description` and `standard`, the edition of the Standard that the plugin adopts. The current edition stands at the top of [STANDARD.md](../../STANDARD.md). If the repo has a `library.json` already, keep it and add only what is missing. Take the name, version and description from an existing native manifest, so that U8 (manifests agree) stays quiet. Without a manifest, start at version 0.1.0. If the file has a `tier` field, it has no effect any more; [Drop the tier](../../docs/how-to/drop-the-tier.md) says how to remove it.
2. Add a root `AGENTS.md` if there is none and the maintainer wants one (sec 3.10).
3. Write the chosen house rules into `askit.config.json`: `"profile": "core"`, and one line per rule under `rules`. Use `"error"` for a rule that passes. Use `"warn"` for a rule that a later step of the plan will make pass, and change it to `"error"` in that step. If the file exists already, keep its other settings. If no house rule was chosen, do not write the file.
4. Run `npx agent-skills-toolkit check <repo>`. The result line names how many house rules ran. That number must be the number chosen.
5. For a plugin that should work on more than one agent, continue with "Emit native manifests" in the reference. Copy the hand-written fields first, because `gen-manifest` refuses to drop a field that `library.json` does not have.
6. Hand off to the `askit-build-*` skills and `askit-evaluate` for the rest of the plan.

## Scope
`askit-migrate` adopts an existing repo. `askit-init-plugin` starts a new one. This skill writes the adoption files and the plan; the `askit-build-*` skills and `askit-evaluate` carry out the plan step by step. It does not rename components to add a prefix, and it does not rewrite skills on its own.
