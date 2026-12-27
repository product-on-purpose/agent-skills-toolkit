---
title: The catalog
description: The builder skills, the judgment subagents, and the validation spine the toolkit ships.
---

The toolkit ships the full v1 catalog: builder skills for every component type, governance and lifecycle skills, onboarding skills, a delegate-subagent roster, and a deterministic validation spine.

## Builder skills

`askit-build-skill`, `askit-build-subagent`, `askit-build-command`, `askit-build-mcp`, `askit-build-hook`, `askit-build-chain-contract`, `askit-build-agents-md`, `askit-build-output-style`, `askit-build-workflow`, `askit-build-docs` (including an Astro Starlight site mode), `askit-build-samples`, `askit-build-statusline`, `askit-build-settings`. Each follows one builder pattern with create and improve modes.

## Assess, govern, onboard

- **Assess:** `askit-evaluate` (conformance, plus opt-in behavioral and review modes).
- **Govern and lifecycle:** `askit-backlog`, `askit-decision` (ADRs and RFCs), `askit-release` (version, changelog, release-notes, gate), `askit-deprecate`, `askit-standards-watch` (does the pinned agentskills.io upstream still match, and what would a change touch).
- **Onboard and adopt:** `askit-init-plugin` (interview, questionnaire, hybrid), `askit-init-marketplace`, `askit-migrate` (adopt an existing repo), `askit-onboard` (sequence a person's adoption of this toolkit over weeks, routing into the skills and docs pages above), `askit-template-manager`.
- **Advise:** `askit-capability-advisor` (what a target agent supports, and which house rules are worth switching on).
- **Stay current:** `askit-capability-whats-new` (what the agent platforms shipped since you last looked, as a dated survey) and `askit-capability-gap-analysis` (what a finding means for your matrix, your Standard and your components). Together with `askit-capability-advisor` these form the capability family, sharing one capability matrix.

## The judgment subagents

A reusable Claude-only delegate roster: `askit-skill-author`, `askit-evaluator` (deterministic conformance), `askit-quality-grader` (behavioral judge), `askit-reviewer` (qualitative review), and the `askit-explorer` / `askit-file-search` / `askit-file-ops` primitives.

## The validation spine

A portable Node spine (one runtime dependency, a YAML parser) checks a plugin against the Standard with 35 rules. 13 core rules run for every plugin, and the 22 house rules run when you ask for them. [The rules](../reference/rules/) lists each one. The aggregate gate (`npx agent-skills-toolkit check .`) prints Pass, Pass with warnings, Fail or Could not run, runs in CI, and needs no model.

See the full reference and how-to docs in the [GitHub repository](https://github.com/product-on-purpose/agent-skills-toolkit/tree/main/docs).
