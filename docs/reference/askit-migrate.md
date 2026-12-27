---
title: "askit-migrate"
description: "Adopts an existing skills repository into the Standard - the core rules first, then the house rules its maintainer chooses."
audience: engineer
level: intermediate
---

# askit-migrate (reference)

Adopts an existing skills repository into the Standard: the core rules first, then the house rules its maintainer chooses.

## Modes
- `assess`: inventory the repo's components, map each to a Standard component type, run the core rules, and list the house rules that fit what the repo contains. It changes nothing, and it needs no `library.json`.
- `plan`: put the core rules first, which includes moving each component to its standard folder, help the maintainer choose house rules (or none), and name what does each step (an `askit-build-*` skill, a rule's message, or `askit-evaluate`).
- `adopt`: write the minimal `library.json`, a root `AGENTS.md` if it is wanted, and an `askit.config.json` with the chosen house rules. Then run the check and compare the number of house rules with the choice. This mode starts only when each skill is in `skills/<name>/`, because the check reads skills nowhere else.

## Boundary
Migrate adopts an existing repo; `askit-init-plugin` starts a new one. Migrate writes the adoption files and the plan; the builders and `askit-evaluate` carry it out step by step.

## Notes
See the [adopt-a-foreign-repo how-to](../how-to/adopt-a-foreign-repo.md) and [migration-workflow](../../skills/askit-migrate/references/migration-workflow.md).
