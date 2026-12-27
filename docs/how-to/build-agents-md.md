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

Ask your agent to run `askit-build-agents-md` in improve mode when components change. It brings the component section up to date.

In a clone of this toolkit you can also print the list of your skills:

    node scripts/generators/sync-agents-md.mjs /path/to/your-plugin

The command prints the section and writes nothing, so paste the output into `AGENTS.md`. It lists skills only. The npm package does not contain it.

## 4. Validate

    npx agent-skills-toolkit evaluate . --json --profile house

U2 (root agent guide) checks that `AGENTS.md` exists. It is a house rule, so the command adds `--profile house`. It does not read the file, so an old component list or a dead link passes. Read the page through once yourself.

## See also

- [`askit-build-agents-md` reference](../reference/askit-build-agents-md.md)
- [authoring-agents-md](../../skills/askit-build-agents-md/references/authoring-agents-md.md)
