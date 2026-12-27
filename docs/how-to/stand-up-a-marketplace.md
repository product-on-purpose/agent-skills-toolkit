---
title: "Stand up a marketplace"
description: "Catalog plugins for distribution with `askit-init-marketplace`."
audience: engineer
level: intermediate
---

# How to stand up a marketplace

Catalog plugins for distribution with `askit-init-marketplace`.

## Scaffold (create)

Invoke `askit-init-marketplace` (create mode) with the target agents and the plugin roster. It scaffolds the native index per target: Claude Code `.claude-plugin/marketplace.json`, Codex `.agents/plugins/marketplace.json` (Standard sec 12). Each entry names a plugin, its source/path, and its version. Keep the catalog separate from any single plugin's manifest.

## Validate

Invoke `askit-init-marketplace` (validate mode) to confirm every entry resolves to a real plugin (its source exists and holds a plugin; a `library.json` is not required), versions match, and there are no orphan or duplicate entries.

You can also run the check on the folder that holds the catalogue:

    npx agent-skills-toolkit evaluate .

It checks each member that it finds, and reports an entry that leads nowhere. Use `evaluate` and not `check`, because `check` looks at one plugin.

## When to publish

Scaffolding and validating the index is fine at any time. Register a plugin in a marketplace at its first tagged release, and not before (Standard sec 12; D8, marketplace timing).

## See also

- [`askit-init-marketplace` reference](../reference/askit-init-marketplace.md)
- [marketplace-format](../../skills/askit-init-marketplace/references/marketplace-format.md)
- [Manage several plugins](manage-multiple-plugins.md)
