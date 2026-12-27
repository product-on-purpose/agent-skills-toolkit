---
title: "Build AGENTS.md"
description: "Author the agent navigation + instructions entrypoint (Standard sec 3.10) and keep it in sync."
audience: engineer
level: intermediate
---

# How to build AGENTS.md

Author the agent navigation + instructions entrypoint (Standard sec 3.10) and keep it in sync.

## 1. Create

Invoke `askit-build-agents-md` (create mode). It asks what the project is, its conventions, and its boundaries, then authors a tight AGENTS.md with the standard sections: what-this-is, current-state, conventions, build/test/lint, where-to-look.

## 2. Keep it brief and positive

Verbose, generated-looking AGENTS.md files measurably reduce agent task success and raise cost, and long "do not X" lists backfire. Keep it essential-only and prefer positive, concrete instructions.

## 3. Sync the component section

    node scripts/generators/sync-agents-md.mjs

renders the component list from `library.json` so it cannot drift. Regenerate it when components change instead of hand-editing.

**This generator ships with the plugin, not with the npm package.** The npm package carries the check and `STANDARD.md`, but not this generator. If you installed that way and want the component section kept current, ask your agent to run `askit-build-agents-md` in improve mode instead.

## 4. Validate

    node scripts/evaluate.mjs . --json --profile house

U2 (root agent guide) checks that `AGENTS.md` exists. It is a house rule, so the command above adds `--profile house`.

## See also

- [`askit-build-agents-md` reference](../reference/askit-build-agents-md.md)
- [authoring-agents-md](../../skills/askit-build-agents-md/references/authoring-agents-md.md)
