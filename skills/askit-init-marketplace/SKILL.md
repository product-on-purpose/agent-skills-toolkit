---
name: askit-init-marketplace
description: Creates and validates a marketplace index that catalogs plugins for Claude Code and Codex, checking each entry, its plugin reference, and version consistency. Use when standing up a marketplace, adding a plugin to a marketplace, or validating marketplace entries.
metadata:
  version: 0.2.1
  audience: advanced
---

# askit-init-marketplace

## Purpose
Scaffold and validate a distribution index that catalogs plugins, in each target's native format. `create` scaffolds the marketplace index per target; `validate` checks that every entry resolves to a real plugin and that versions are consistent. The two native formats and the entry shape are in [references/marketplace-format.md](references/marketplace-format.md).

## When to use
When standing up a marketplace, adding a plugin to one, or validating marketplace entries.

## create mode
1. Read the target agents and the plugin roster to catalog.
2. Scaffold the index per target: Claude Code `.claude-plugin/marketplace.json`; Codex `.agents/plugins/marketplace.json` (Standard sec 12). Each entry names the plugin, its source or path, and its version. The Claude Code file also needs a `name` and an `owner` with a `name` of its own at the top. Without them Claude Code rejects it.
3. Pick the source kind that matches how the plugin is actually distributed: a bare path, `url`/`github` (with a `sha` to pin it), `npm`, `archive` (which requires a `sha256`), or `git-subdir`. The full table is in the reference.
4. If an entry has shipped under a previous name, record it in `renames` so consumers following the old name can be redirected.
5. Keep the catalog separate from any single plugin's manifest (a marketplace catalogs plugins; it is not itself a plugin).
6. Check what you wrote: run `claude plugin validate <catalogue-root>` for the Claude Code file, and then `validate` mode. Correct each error in the index before you hand it over.

## validate mode
1. Each entry resolves to a real plugin: its source or path exists, and it holds a manifest or components. A `library.json` is not required.
2. Versions are consistent (an entry's version matches the version in the plugin's `library.json`, or in its native manifest if it has no `library.json`; no dangling or duplicate entries).
3. No `renames` value collides with a live entry name or with another entry's `renames`.
4. To check the whole catalogue, run `npx agent-skills-toolkit evaluate <catalogue-root>` (marketplace scope). It checks every member that resolves to a local folder, with the core rules, the house rules that the member chose and the member's own Standard edition, and reports the cross-member defects no per-plugin run can see: colliding skill and command names, a catalogue entry that resolves to nothing, and an entry version that differs from the member's `library.json`. For a member without a `library.json`, compare the version by hand.

## Scope
A marketplace catalogs plugins for distribution; it is a separate artifact from the plugins it lists (the marketplace-vs-plugin separation rule). The Standard registers a plugin at its first tagged release, not before (sec 12). This skill scaffolds and validates the index at any time; publishing an entry waits for that first tagged release. `askit-init-plugin` scaffolds a plugin; this skill scaffolds the marketplace that lists plugins.
