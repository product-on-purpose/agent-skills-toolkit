---
title: "Deprecate a component"
description: "Retire a component cleanly with `askit-deprecate`."
audience: engineer
level: intermediate
---

# How to deprecate a component

Retire a component cleanly with `askit-deprecate`.

## Mark it (deprecate)

Invoke `askit-deprecate` (deprecate mode). Set the component's `status` to `deprecated` in `library.json` (and its frontmatter `metadata.status`). In the same entry of `library.json`, record `deprecated-by` (the replacement) and `remove-in` (the target plugin version for removal). Point users at the replacement in the component's description. Do not delete it yet.

## Check the contract

Invoke `askit-deprecate` (check mode), or run `npx agent-skills-toolkit check . --profile house`. Two house rules look at a deprecation:

- G6 (retirement details) reports a deprecated entry in `library.json` without `deprecated-by` or `remove-in`, and a status that is not valid.
- S8 (status agrees) reports an entry whose status differs from the one in the component's frontmatter.

To keep them on, name both in `askit.config.json`, as [Add house rules](add-house-rules.md) shows. A deprecated component must keep validating until `remove-in`, because users need that time to move.

## Remove later

At the `remove-in` version, `askit-release` cuts the release that drops the component and records the removal in the CHANGELOG.

## See also

- [`askit-deprecate` reference](../reference/askit-deprecate.md)
- [deprecation-policy](../../skills/askit-deprecate/references/deprecation-policy.md)
- [The rules](../reference/rules.md#g6-retirement-details)
