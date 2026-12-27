---
title: "Cut a release"
description: "Promote the changelog, curate notes, compute the version, and check readiness (Standard sec 4.3, 7.4, 10.6; ADR 0022)."
audience: engineer
level: intermediate
---

# How to cut a release

Promote the changelog, curate notes, compute the version, and check readiness (Standard sec 4.3, 7.4, 10.6; ADR 0022).

## 1. Compute the version

Invoke `askit-release` (version mode). It takes the max component bump since the last release (MAJOR beats MINOR beats PATCH, sec 7.4), and writes it into every file that carries the plugin's version: `library.json`, `package.json`, the native manifests, and your own `.claude-plugin/marketplace.json`. U9 (package version) and U8 (manifests agree) fail the check when `package.json` or a native manifest differs from `library.json`. No rule compares `marketplace.json`.

If `library.json` has `author`, `homepage` and `repository`, the native manifests are generated with `npx agent-skills-toolkit gen-manifest . --write --target=all`. For a plugin that supports one agent, use `--target=claude` or `--target=codex`. The command writes `null` for each field that is missing, and Claude Code rejects a manifest with that `null`. So if `library.json` lacks one of them, as it does right after the scaffold, or if the command refuses to write, change only the `version` line of the manifest by hand. One refused manifest stops the whole run of `--target=all`, so generate the others one by one: the other agent alone, and `manifest.generated.json`, if there is one, with `--target=resolved`.

## 2. Promote the changelog and curate notes

`askit-release` (changelog mode) promotes `[Unreleased]` to a dated `[X.Y.Z]`. `askit-release` (notes mode) writes the user-facing `RELEASE-NOTES.md` entry (distinct from the changelog).

## 3. Run the readiness gate

`askit-release` (gate mode), or the checklist in `docs/internal/RELEASE.md`: version consistency, a dated CHANGELOG section, RELEASE-NOTES present, README status current, generated files up to date, `claude plugin validate .` passed (if the plugin has a `.claude-plugin/plugin.json` or a `.claude-plugin/marketplace.json`), no `null` in the Codex manifest, the check green (`npx agent-skills-toolkit check .`), and the Codex round-trip recorded. Tag only when all of it holds.

A second run shows whether your plugin hides an error of a core rule from itself: `npx agent-skills-toolkit check . --profile core --mode published-verdict`. "Pass" or "Pass with warnings" means that the core rules hold, whatever you switched off, lowered or waived in `askit.config.json`. "Fail" names the errors, and you decide whether to release with them. "Could not run" is never a pass.

These are steps for you or your agent: the npm package has no command that runs them all.

## Marketplace

Register a plugin in a marketplace at its first tagged release, and not before (Standard sec 12).

## See also

- [`askit-release` reference](../reference/askit-release.md)
- [release-workflow](../../skills/askit-release/references/release-workflow.md)
- [RELEASE.md checklist](../internal/RELEASE.md)
