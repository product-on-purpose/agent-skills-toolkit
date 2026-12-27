---
title: "askit-build-agents-md"
description: "Authors and syncs a plugin's `AGENTS.md` (the agent navigation + instructions entrypoint, Standard sec 3.10)."
audience: engineer
level: intermediate
---

# askit-build-agents-md (reference)

Authors and syncs a plugin's `AGENTS.md` (the agent navigation + instructions entrypoint, Standard sec 3.10). It is the most portable cross-tool surface. U2 (root agent guide), a house rule, asks for the file.

## Modes
- `create`: interview (what the project is, conventions, boundaries), author a tight AGENTS.md, render the component section via `sync-agents-md`, evaluate.
- `improve`: sync the component list to disk and trim redundancy / non-essential prohibitions.

## The bar
- Sections: what-this-is, current-state, conventions, build/test/lint, where-to-look.
- Brevity is a feature: verbose, generated-looking context files measurably reduce agent task success and raise cost; prefer positive instructions over long "do not" lists.
- Keep the component section in sync with `library.json` whenever a component is added or removed. In a clone of this toolkit, `node scripts/generators/sync-agents-md.mjs <plugin-root>` prints the section. The npm package does not contain it.

## Cross-tool
`AGENTS.md` is read by Claude Code, Codex, Gemini CLI, Copilot, and Cursor. See the [build-agents-md how-to](../how-to/build-agents-md.md) and [authoring-agents-md](../../skills/askit-build-agents-md/references/authoring-agents-md.md).
