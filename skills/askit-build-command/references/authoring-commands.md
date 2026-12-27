# Authoring commands (reference)

A command is a Claude slash command at `commands/<name>.md` - an explicit, user-invocable entry point to a skill. The filename (minus `.md`) is the command name; there is no `name` frontmatter. Standard sec 3.2, 3.8.

## Frontmatter
- `description` (REQUIRED; the label a caller sees beside the command: what invoking it does; sec 3.2). It is not a trigger surface, so the bar for skills (sec 8.1) does not apply.
- `maps-to` (REQUIRED; the Standard convention key naming the ONE backing skill or workflow this command invokes).
- `argument-hint` (OPTIONAL; e.g. `[path]` - what args the command takes).
- `allowed-tools`, `model` (OPTIONAL Claude-native fields).
- `metadata.version` (REQUIRED, semver).

## Body
The command body is the prompt. Invoke the backing skill and pass `$ARGUMENTS` (all args) or `$1`/`$2` (positional). Keep it thin - the command is a wrapper that hands off to the skill.

## Codex parity (sec 3.2)
On Codex a command is realized as its backing skill (custom prompts are deprecated). So a command emits NO Codex artifact: the backing skill (already a portable, explicitly-invocable skill) is the Codex form. Tooling and docs set this expectation rather than implying a byte-for-byte command on both agents.

## One target (sec 3.2)
A command MUST map to exactly one skill or workflow. The house rule S7 (command mapping) reports an error if the `description` or `maps-to` is missing, or if `maps-to` names no skill or workflow on disk.
