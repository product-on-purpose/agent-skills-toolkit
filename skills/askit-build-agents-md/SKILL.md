---
name: askit-build-agents-md
description: Creates and improves a plugin's AGENTS.md (the agent navigation and instructions entrypoint) to the Advanced Skill Library Standard. Use when you need to author or sync AGENTS.md, align it with the component index, or trim an overgrown one to essential, mostly-positive guidance.
metadata:
  version: 0.1.1
  audience: intermediate
---

# askit-build-agents-md

## Purpose
Author and keep current a plugin's `AGENTS.md`: the project-level agent instructions and navigation entrypoint, the first thing an agent reads (Standard sec 3.10). It is the single most portable cross-tool surface (Claude, Codex, Gemini, Copilot, and Cursor all read `AGENTS.md`). Two modes: `create` authors a tight AGENTS.md; `improve` syncs it to the component index and trims it. Authoring depth is in [references/authoring-agents-md.md](references/authoring-agents-md.md). Follows the shared builder contract ([../../docs/reference/builder-pattern.md](../../docs/reference/builder-pattern.md)).

## When to use
When the user asks to author, write, sync, or trim `AGENTS.md` (or `CLAUDE.md`), or when components were added or removed and the navigation is stale.

## create mode
1. Brief interview: what the project is, the conventions (runtime, build/test/lint), and the boundaries. Skip if in context.
2. Author a TIGHT AGENTS.md: what-this-is, current-state (read before assuming capabilities), conventions, build/test/lint, where-to-look. Keep it minimal and essential-only, and prefer positive instructions over long "do not" lists. Verbose, generated-looking context files measurably reduce agent task success and raise cost, so brevity is a feature, not a shortcut.
3. Keep the component list aligned with `library.json` and the index. In a clone of this toolkit, `node scripts/generators/sync-agents-md.mjs <plugin-root>` prints the names of the skills on disk. Add the commands, subagents and other components by hand. Elsewhere, write the whole section by hand from `library.json`, or from the folders if that file has no component list.
4. Check the text yourself. U2 (root agent guide), a house rule, only sees that the file exists, and no rule reads what it says. Compare the component list with `library.json` and with the disk, and run each command that the file names.

## improve mode
1. Compare the component list with the disk and with `library.json`, and correct it.
2. Trim: remove redundancy and non-essential prohibitions; judge each change by whether it helps an agent act correctly, not by length.
3. Read the result once from top to bottom, as an agent that sees the repository for the first time.

## Scope
AGENTS.md is portable, and it is the cheapest credible cross-tool surface. Keep it brief and current. No rule compares its component section with the plugin, so compare it by hand whenever a component is added or removed. A `CLAUDE.md` is a Claude-specific sibling for the same purpose when a project needs Claude-only guidance.
