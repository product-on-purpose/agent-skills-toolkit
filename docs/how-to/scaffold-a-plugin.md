---
title: "Scaffold a new plugin"
description: "Start a new plugin that passes the check, with `askit-init-plugin`."
audience: engineer
level: intermediate
---

# How to scaffold a new plugin

Start a new plugin that passes the check, with `askit-init-plugin`.

## Pick a mode

- `interview` - answer live questions; fastest when you have the answers ready.
- `questionnaire` - get the onboarding template to fill async; good for handing to a maintainer.
- `hybrid` - get a pre-filled questionnaire tailored from what you have already said, then correct it.

## What you get

A seed copied from `templates/seed-plugin/`:

- a `library.json` with the four required fields (name, version, description, standard)
- a small `.claude-plugin/plugin.json`, so that the plugin can be installed
- an `AGENTS.md`, and starters for the README and the changelog

It passes [the core rules](../reference/rules.md#core-rules) at once. Run `npx agent-skills-toolkit check .` in the new folder to see it:

```text
Pass: 13 core rules. 22 house rules not run.

0 error(s), 0 warning(s).
```

## Then

- First skill: `askit-build-skill` (create).
- Docs: `askit-build-docs`.
- More things checked: choose the house rules that fit, as [Add house rules](add-house-rules.md) shows.
- More than one agent: declare `agent-targets` and generate the native manifests, as [Emit for multiple agents](emit-for-multiple-agents.md) shows.

## See also

- [`askit-init-plugin` reference](../reference/askit-init-plugin.md)
- [onboarding-modes](../../skills/askit-init-plugin/references/onboarding-modes.md)
- [adopt-a-foreign-repo](adopt-a-foreign-repo.md) (for an existing repo instead)
