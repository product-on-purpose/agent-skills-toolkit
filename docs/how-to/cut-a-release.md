---
title: "Cut a release"
description: "Promote the changelog, curate notes, compute the version, and check readiness (Standard sec 4.3, 7.4, 10.6; ADR 0022)."
audience: engineer
level: intermediate
---

# How to cut a release

Promote the changelog, curate notes, compute the version, and check readiness (Standard sec 4.3, 7.4, 10.6; ADR 0022).

## 1. Compute the version

Invoke `askit-release` (version mode). It takes the max component bump since the last release (MAJOR beats MINOR beats PATCH, sec 7.4), and applies it to `library.json`, and to `package.json` if there is one. U9 (package version) fails the check when the two differ. Then it generates the native manifests again with `npx agent-skills-toolkit gen-manifest . --write --target=all`. For a plugin that supports one agent, use `--target=claude` or `--target=codex`. Before that command runs, make sure that `library.json` has `author`, `homepage` and `repository`. The command writes `null` for each one that is missing, and `claude plugin validate` then fails. If your only native manifest is the small `.claude-plugin/plugin.json` that came with the scaffold, you can change its `version` by hand instead.

## 2. Promote the changelog and curate notes

`askit-release` (changelog mode) promotes `[Unreleased]` to a dated `[X.Y.Z]`. `askit-release` (notes mode) writes the user-facing `RELEASE-NOTES.md` entry (distinct from the changelog).

## 3. Run the readiness gate

`askit-release` (gate mode), or the checklist in `docs/internal/RELEASE.md`: version consistency, a dated CHANGELOG section, RELEASE-NOTES present, README status current, generated files up to date, the check green (`npx agent-skills-toolkit check .`), and the Codex round-trip recorded. Tag only when all of it holds. These are steps for you or your agent: the npm package has no command that runs them all.

## Marketplace

Register a plugin in a marketplace at its first tagged release, and not before (Standard sec 12).

## See also

- [`askit-release` reference](../reference/askit-release.md)
- [release-workflow](../../skills/askit-release/references/release-workflow.md)
- [RELEASE.md checklist](../internal/RELEASE.md)
