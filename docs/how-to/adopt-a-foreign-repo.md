---
title: "Adopt a foreign repo"
description: "Bring an existing skills repository to the Standard with `askit-migrate`."
audience: engineer
level: intermediate
---

# How to adopt a foreign repo

Bring an existing skills repository to the Standard with `askit-migrate`.

## Assess the gap

Invoke `askit-migrate` (assess mode). It inventories the repo (skills, commands, subagents, hooks, MCP, instructions, any manifest) and maps each to a Standard component type. Then it runs the core rules, which need no `library.json`, and reports the result with its errors and warnings. It also names the house rules that fit what the repo contains, as choices and not as defects.

If the result is "Could not run", the check usually found nothing in the standard folders. Then moving the components there is the first step of the plan. A repo with one `SKILL.md` at its root is such a case: the skill moves to `skills/<name>/` before anybody writes a `library.json`.

## Plan the migration

Invoke `askit-migrate` (plan mode) to put the work in order. The errors of the core rules come first. The house rules you choose come second, and choosing none is a normal answer. Optional parts, such as hooks or a docs site, come last. Each step names what does it, so the plan reads as a checklist of `askit-build-*` skills and fixes.

## Adopt (write the few files it needs)

Invoke `askit-migrate` (adopt mode). It writes at most three files:

- A minimal `library.json` with `name`, `version`, `description` and `standard`. These are the fields that U1 (library manifest) requires. A version that the repo has already stays.
- A root `AGENTS.md`, if there is none and you want one.
- An `askit.config.json` with the house rules you chose, if you chose any, or if the file exists already and switches on others.

The prefix, `agent-targets`, the `components` index and the native manifests come later, when a step of the plan needs them.

## Check it

```bash
npx agent-skills-toolkit check .
```

The result line says how many house rules ran. That number has to be the number you chose. If it is not, look in `askit.config.json` for an older entry under `rules`, because such an entry beats the profile, and for `"profile": "house"`, which runs every house rule. From there, work through the plan, and run the check after each step.

## See also

- [`askit-migrate` reference](../reference/askit-migrate.md)
- [migration-workflow](../../skills/askit-migrate/references/migration-workflow.md)
- [Add house rules](add-house-rules.md)
- [Drop the tier](drop-the-tier.md), if the repo has a `library.json` with a `tier`
