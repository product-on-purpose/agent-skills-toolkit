---
title: "The builder pattern"
description: "Every `askit-build-<type>` skill follows one shape."
audience: engineer
level: advanced
---

# The builder pattern (reference)

Every `askit-build-<type>` skill follows one shape.

There is no per-component "render engine". What a component becomes on each agent is fixed by its type:

- **Skills and MCP servers** are portable files. The native manifests wire them up.
- **Subagents and output styles** are Claude-only.
- **A command** has no separate Codex file. On Codex, its backing skill is the invocable form.

So the shared thing is the builder skill pattern, and it is captured here once.

## The shape (create mode)
1. Interview the component's inputs (or read them from context).
2. Copy the type's template from `templates/` to the canonical file (`commands/<name>.md`, `agents/<name>.md`, `skills/<name>/SKILL.md`, ...). If the repository keeps its own template for that type, copy that one instead: a house template governs over the toolkit's, because the repository's own gate enforces it.
3. Author the Claude-native canonical file: frontmatter (per Standard sec 3.8 for the type) + body.
4. Register the component in `library.json` `components.<type>` as `{ name, path, version, status }`. For a skill, add it only to lists that exist already, and to every one of them (`library.json`, `.claude-plugin/marketplace.json`, a native manifest).
5. Wire any per-target manifest pointer by running `npx agent-skills-toolkit gen-manifest . --write --target=all` (skills/MCP are referenced by the native manifests; Claude auto-discovers `commands/` and `agents/`). For a plugin that supports one agent, use `--target=claude` or `--target=codex`. Set `author`, `homepage` and `repository` in `library.json` first. The command writes `null` for each one that is missing, and Claude Code then rejects its manifest. A manifest that the command refuses to write is kept by hand.
6. Assess: `npx agent-skills-toolkit evaluate . --json --profile house`, and iterate until no finding names the component. The registration is checked by house rules, which are off by default.

## The shape (improve mode)
1. `npx agent-skills-toolkit evaluate . --json --profile house` and read the findings. Without `--profile house`, a missing `maps-to` and a weak description are not checked.
2. Fix each finding per its message (a missing `maps-to`, a description below the bar, a drifted manifest). Tighten an over-scoped tool set as well, which no rule reports.
3. Re-run to confirm.

## Cross-agent emission (what each type does)
- **Skill / MCP:** portable file, referenced by each native manifest (`gen-manifest`). Plugin-distributable on both agents.
- **Subagent / output style:** Claude-only (`agent-targets: [claude]`); no Codex artifact (Standard sec 3.3).
- **Command:** a new Claude `commands/<name>.md`; on Codex the backing skill IS the invocable form (Standard sec 3.2 parity) - no separate Codex file.
- **Chain contract / AGENTS.md:** agent-agnostic; one file, no per-target form.

There is no `gen-<type>.mjs` render engine - per-target wiring is `gen-manifest`'s job, and Claude-only types have no Codex artifact. Add a per-target renderer ONLY if a genuinely divergent, both-ingestible type ever appears (none in the v1 set).
