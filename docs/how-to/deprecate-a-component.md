---
title: "Deprecate a component"
description: "Retire a component cleanly with `askit-deprecate`."
audience: engineer
level: intermediate
---

# How to deprecate a component

Retire a component cleanly with `askit-deprecate`.

## Mark it (deprecate)

Invoke `askit-deprecate` (deprecate mode). Set the component's `status` to `deprecated` in `library.json` (and its frontmatter `metadata.status`), and record `deprecated-by` (the replacement) and `remove-in` (the target plugin version for removal). Point users at the replacement in the component's description. Do not delete it yet.

## Check the contract

Invoke `askit-deprecate` (check mode), or run `npx agent-skills-toolkit check . --profile house`. G6 (retirement details) is a house rule. It confirms every deprecated component declares `deprecated-by` + `remove-in` and that no status is invalid. A deprecated component must keep validating until `remove-in` - the migration window is the point.

## Remove later

At the `remove-in` version, `askit-release` cuts the release that drops the component and records the removal in the CHANGELOG.

## See also

- [`askit-deprecate` reference](../reference/askit-deprecate.md)
- [deprecation-policy](../../skills/askit-deprecate/references/deprecation-policy.md)
- [The rules](../reference/rules.md#g6-retirement-details)
