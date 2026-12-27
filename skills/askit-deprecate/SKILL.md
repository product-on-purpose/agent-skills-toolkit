---
name: askit-deprecate
description: Validates and records a component's deprecation (status, replacement, and removal target) and keeps deprecated components validating until removal. Use when deprecating a component, recording its replacement, or checking the deprecation contract.
metadata:
  version: 0.1.1
  audience: advanced
---

# askit-deprecate

## Purpose
Manage a component's end-of-life cleanly. Two modes: `deprecate` marks a component `status: deprecated` and records its replacement (`deprecated-by`) and the version it will be removed in (`remove-in`), per Standard sec 3.7 / 7.5; `check` runs the house rule G6 (retirement details), which sees whether the contract is complete, and confirms a deprecated component still validates until its `remove-in` version, so consumers get a migration window rather than a sudden break. Policy and the lifecycle are in [references/deprecation-policy.md](references/deprecation-policy.md).

## When to use
When deprecating a component, recording its replacement, or checking that deprecated components still validate before their removal version.

## deprecate mode
1. Set the component's `status` to `deprecated` in its entry in `library.json` (and the component frontmatter `metadata.status`). If the component has no entry there yet, add one under `components`. If `components.skills` does not exist yet, the new list has to name every skill of the plugin. U13 (skills registered), a core rule, fails the plugin for each skill that such a list leaves out.
2. Record `deprecated-by` (the replacement component) and `remove-in` (the target plugin version for removal) in the same entry of `library.json`.
3. Point users at the replacement in the component's description or body; do not delete it yet.
4. Run `npx agent-skills-toolkit check .` and compare the result with the one before the change. If a new error appears, correct the entry in `library.json` before you go on.

## check mode
1. Run `npx agent-skills-toolkit check . --profile house` and read the findings of G6. A plain run leaves G6 out unless the plugin switched it on. No finding means that every `deprecated` component declares `deprecated-by` and `remove-in`, and that no component carries an invalid status. S8 (status agrees) reports a header whose status differs from `library.json`.
2. Confirm that each deprecated component still passes the rules that the plugin runs until `remove-in` (a deprecated component must keep validating during the migration window).

## Scope
G6 checks that the contract is complete. It does not check that the replacement exists, or that the component is gone at `remove-in`, so check both by hand. Actual removal at the `remove-in` version is a release-time action driven by `askit-release` (and recorded in the CHANGELOG). A dedicated removal-automation skill is on the roadmap.
