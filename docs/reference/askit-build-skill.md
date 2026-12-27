---
title: "askit-build-skill"
description: "Creates and improves skills to the Standard."
audience: engineer
level: intermediate
---

# Reference: askit-build-skill

Creates and improves skills to the Standard. Emits for Claude and Codex.

- **create:** brief interview -> scaffold `skills/<name>/` from `templates/SKILL.md`
  -> fill frontmatter (name == directory; a description that says what the skill does
  and when to use it, Standard sec 8.1) -> evaluate with `--profile house`.
- **improve:** consume `npx agent-skills-toolkit evaluate <skill> --json --profile house` ->
  resolve findings (description, body length, links) -> re-evaluate. U5 (description score)
  is a house rule, so it does not run without that option. An optional craft review by a
  model follows, and its advice never changes the result.
- **A la carte:** works inside any plugin; does not require the full anatomy and
  does not impose surrounding scaffold.
- **Authoring bar:** see the skill's `references/authoring-guide.md`.
- **Multi-agent emission:** declare `agent-targets` in `library.json` and run `npx agent-skills-toolkit gen-manifest . --write --target=all` (or `--target=claude` / `--target=codex` for one). Set `author`, `homepage` and `repository` in `library.json` first. The command writes `null` for each one that is missing, and `claude plugin validate` then fails. `agent-targets` is the declaration; there is no `--agent-target` flag. The skill can hand the authoring to the subagent [`askit-skill-author`](subagents.md#askit-skill-author).
