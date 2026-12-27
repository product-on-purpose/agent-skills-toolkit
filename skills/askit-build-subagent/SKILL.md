---
name: askit-build-subagent
description: Creates and improves Claude subagents (agents/<name>.md) to the Advanced Skill Library Standard. Use when you need to author a new subagent, scaffold an agents/ delegate, declare its tools and chain, or raise an existing subagent's conformance.
metadata:
  version: 0.2.4
  audience: intermediate
---

# askit-build-subagent

## Purpose
Author conformant subagents. Two modes: `create` scaffolds a new `agents/<name>.md` (frontmatter + role body); `improve` raises an existing subagent toward the quality bar. Subagents are Claude-only for plugin distribution (Codex v0.135 plugins cannot ship `[agents.*]`; Standard sec 3.3), so this skill emits no Codex artifact. Authoring depth is in [references/authoring-subagents.md](references/authoring-subagents.md).

## When to use
When the user asks to create, scaffold, write, or improve a subagent (an `agents/<name>.md` delegate).

## create mode
1. Brief interview: ask for the subagent name (kebab-case), the bounded job it owns, the narrowest tools it needs, and which components (if any) it may invoke. Skip the interview if these inputs are already in context.
2. Copy [`templates/agent.md`](../../templates/agent.md) into `agents/<name>.md`.
3. Fill the frontmatter: `name` equal to the file basename; a `description` that states what AND when (Standard sec 8.1); `tools` as the narrowest set (sec 9); optional `model`; `metadata.chain` naming the components it may invoke as a comma-separated string (the recommended shape - a YAML list is silently coerced to a string repr by the reference implementation, see `authoring-chain-contracts.md`; omit `chain` if there is none); `metadata.version`, `metadata.status`, and `metadata.agent-targets: [claude]` (sec 3.3 - subagents are Claude-only for plugin distribution).
4. Do **not** write `hooks`, `mcpServers`, or `permissionMode`. Claude Code states plainly that "for security reasons, plugin subagents don't support the `hooks`, `mcpServers`, or `permissionMode` frontmatter fields" ([subagents documentation](https://code.claude.com/docs/en/sub-agents#choose-the-subagent-scope), read 2026-09-28). Writing one does not configure anything; the runtime ignores it, and the author is left believing otherwise. The runtime also ignores `initialPrompt` on a plugin agent ([plugin components](https://code.claude.com/docs/en/plugins/components#frontmatter-fields-in-plugin-agents)), so leave that out too. The supported set is `name`, `description`, `model`, `effort`, `maxTurns`, `autoCompactWindow`, `tools`, `disallowedTools`, `skills`, `memory`, `background`, `omitClaudeMd`, `isolation` (whose only valid value is `worktree`), `color`, and the `cacheTtl` key of `experimental`. Marketplace scope reports this across every member of a catalogue.
5. Register the subagent in `library.json` `components.subagents` as `{ name, path, version, status }`. If `library.json` has no `components` yet, leave this step out, unless the plugin switched on S3 (component list). In that case list every component that the plugin has, and not only this one. Do not create a `library.json` for this step.
6. If the subagent declares a `chain`, add the entry to `agents/_chain-permitted.yaml` (`<name>: [<invoked>, ...]`) so that S4 (agent chains) reports no orphan.
7. Assess with `npx agent-skills-toolkit check . --json --profile house` and iterate until no finding names the new subagent. S3 (component list) and S4 look at it. Without `--profile house` the run covers only the core rules and the house rules this plugin chose, so it would not check the registration.

## improve mode
1. Run `npx agent-skills-toolkit check . --json --profile house` and read the report.
2. For each finding: an S3 error -> declare/undeclare the subagent in `components.subagents` to match disk; an S4 orphan -> add the missing `caller -> callee` to `agents/_chain-permitted.yaml`; an S4 phantom (the contract names a component not on disk) -> remove that contract entry, fix a misspelled name, or create the missing component. For another finding that names the subagent, apply the fix its message states. Leave the findings about the rest of the plugin alone: a house rule is the plugin's own choice.
3. Run the check again to confirm.

## Scope
Claude-only: a subagent is `agents/<name>.md` (Claude auto-discovers it). Codex does not ingest plugin-shipped subagents (Standard sec 3.3), so there is no Codex render. Authoring is performed inline by the running agent; the toolkit's own `askit-skill-author` subagent is the delegated authoring role for skills.
