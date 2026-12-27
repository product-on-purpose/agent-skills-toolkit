---
name: askit-init-plugin
description: Creates a starting plugin that passes the core rules and onboards the maintainer, in three modes (interview, questionnaire, hybrid). Use when starting a new plugin from scratch, onboarding a maintainer, or generating a scaffolding questionnaire.
metadata:
  version: 0.1.1
  audience: beginner
---

# askit-init-plugin

## Purpose
Onboard a maintainer and scaffold a starting point that passes the core rules from the first commit. Three modes: `interview` runs a live conversational Q&A, then scaffolds; `questionnaire` emits the structured [onboarding template](../../templates/onboarding-questionnaire.template.md) (with per-section maintainer-feedback and agent-response blocks) for the maintainer to fill async, then processes it; `hybrid` pre-fills that questionnaire with suggestions from chat context, still leaving the feedback blocks. All three scaffold the same seed from [`templates/seed-plugin/`](../../templates/seed-plugin/) (`library.json` with its four required fields + `AGENTS.md` + a minimal `.claude-plugin/plugin.json` (`name`, `version`, `description` only, ADR 0043) + README/CHANGELOG starters) so the new plugin passes the conformance core immediately AND installs on Claude Code and Codex from the first commit. Fill `name`/`description` identically in `library.json` and `.claude-plugin/plugin.json`. U8 (manifests agree) warns when the names differ, and fails when the versions differ. No rule compares the descriptions. `interview` mode additionally asks for an optional author, so a plugin scaffolded that way carries a real attribution and passes `claude plugin validate --strict` outright; declining leaves the manifest exactly as minimal as the template, still `--strict`-warning and correctly so (ADR 0043). Mode and anatomy detail are in [references/onboarding-modes.md](references/onboarding-modes.md).

## When to use
When starting a brand-new plugin from scratch, onboarding a maintainer, or generating a scaffolding questionnaire. (To adopt an EXISTING repo instead, use `askit-migrate`.)

## interview mode
1. Ask the maintainer the onboarding questions live (theme/scope, target agents, first components, and an optional author: a name, and optionally a url/email).
2. Synthesize a starting config and scaffold from [`templates/seed-plugin/`](../../templates/seed-plugin/), filling `name`/`description` in BOTH `library.json` and `.claude-plugin/plugin.json` (the same values in both) and `AGENTS.md`. If the maintainer supplied an author, add `author: { name, [url], [email] }` (only `name` is required by the vendor's schema) to BOTH `library.json` (its existing OPTIONAL field, Standard sec 5.1, so that `npx agent-skills-toolkit gen-manifest` can carry it into the native manifests) and `.claude-plugin/plugin.json`. If the maintainer declined or skipped, emit NO `author` key in either file - never a placeholder (ADR 0043).
3. Check the result in the new folder. `npx agent-skills-toolkit check .` has to read "Pass", and `claude plugin validate .` has to end in "Validation passed". Without an author it ends in "Validation passed with warnings" and names the author, which is right. Correct any other complaint in the file that it names. What the second command says about the plugin directory does not change its result.
4. Hand off: `askit-build-skill` for the first skill, `askit-build-docs` for docs, `askit-evaluate` to confirm that it passes.

## questionnaire mode
1. Emit the [onboarding template](../../templates/onboarding-questionnaire.template.md) for the maintainer to fill async.
2. On return, process the maintainer-feedback blocks into a config, then scaffold and check the result as in interview mode.

## hybrid mode
1. From chat context, emit a tailored questionnaire pre-filled with suggested answers (keeping the feedback blocks).
2. Process the returned, corrected questionnaire, then scaffold and check the result as in interview mode.

## Scope
The seed scaffold is the smallest sound plugin (the structural match the asserted test enforces, ADR 0023, not a byte-exact diff): it passes the 13 core rules, and also the house rules U1 (library manifest) and U2 (root agent guide), with 0 errors. It switches on no house rule. That is the maintainer's choice, and `askit-migrate` (plan mode) helps to make it. The minimal `.claude-plugin/plugin.json` is install recognition ONLY, not per-target emission, which S6 (manifest per agent) looks at: it does not carry `agent-targets`, `prefix`, a `components` index, or a second native manifest, so the seed does not claim behavior it has not built (ADR 0043). The richer surfaces (a real README via `askit-build-docs`, CHANGELOG via `askit-release`, ADRs via `askit-decision`, backlogs via `askit-backlog`, and the full per-target manifests via `npx agent-skills-toolkit gen-manifest` once `library.json` names its `agent-targets`, `author`, `homepage` and `repository`) are scaffolded by their own skills, so init composes the toolkit rather than duplicating it. Marketplace scaffolding is `askit-init-marketplace`.
