---
title: "askit-init-plugin"
description: "Creates a starting plugin that passes the core rules and onboards the maintainer."
audience: engineer
level: intermediate
---

# askit-init-plugin (reference)

Creates a starting plugin that passes the core rules and onboards the maintainer.

## Modes
- `interview`: live Q&A, then scaffold.
- `questionnaire`: emit the onboarding template for async fill, then process it.
- `hybrid`: emit a context-tailored, pre-filled questionnaire, then process the corrected return.

## The seed anatomy
Scaffolds `templates/seed-plugin/` (`library.json` with the four required fields + `AGENTS.md` + README/CHANGELOG starters). The minimal set passes the 13 core rules, and also U1 (library manifest) and U2 (root agent guide), with 0 errors. With every house rule on, it fails until it has what S1 (agent targets), S2 (name prefix), S3 (component list), G2 (check in CI), G4 (index current) and G5 (release notes) ask for. See [onboarding-modes](../../skills/askit-init-plugin/references/onboarding-modes.md).

## Boundaries
Adopting an EXISTING repo is `askit-migrate`; a marketplace is `askit-init-marketplace`; the richer surfaces (README, CHANGELOG, ADRs, backlogs) are scaffolded by their own skills. See the [scaffold-a-plugin how-to](../how-to/scaffold-a-plugin.md).
