---
title: "Build a hook"
description: "Add an event-driven hook to a plugin - author it, register it, and document its behavior."
audience: engineer
level: intermediate
---

# How to build a hook

Add an event-driven hook to a plugin: author it, register it, and document its behavior.

## 1. Create

Invoke `askit-build-hook` (create mode). It asks for the event (for example PreToolUse), the trigger/matcher, the hook type (`command` / `http` / `mcp_tool` / `prompt` / `agent`), the scope, and the failure behavior. It scaffolds the hook + its `hooks/hooks.json` registration (copying `templates/hooks.json` if needed).

## 2. Document the four required facts

Event, trigger, scope, and failure behavior (Standard sec 3.5). A blocking hook must also carry an actionable message, and must be idempotent if its event can repeat.

## 3. Register

Add the hook to `library.json` `components.hooks` as `{ name, version, status }`. For Codex, verify current plugin-hook ingestion at build time and set `agent-targets` to match.

## 4. Validate

    npx agent-skills-toolkit evaluate . --json --profile house

G1 (hook write-ups) checks that each hook names its type, and that a `PreToolUse` or `PostToolUse` hook names its matcher. G3 (chain tests) checks that each hook event has an eval file. Both are house rules, so the command adds `--profile house`. No rule checks the scope, the failure behavior or the idempotency, so read those three through yourself.

## See also

- [`askit-build-hook` reference](../reference/askit-build-hook.md)
- [authoring-hooks](../../skills/askit-build-hook/references/authoring-hooks.md)
- [The rules](../reference/rules.md#g1-hook-write-ups)
