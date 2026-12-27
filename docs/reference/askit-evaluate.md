---
title: "askit-evaluate"
description: "Assesses a known, local skill or plugin against the Standard."
audience: engineer
level: intermediate
---

# Reference: askit-evaluate

Assesses a known, local skill, plugin or marketplace against the Standard.

- **Scope:** auto-detected. A lone `SKILL.md` with no `library.json` -> component scope.
  A folder whose `.claude-plugin/marketplace.json` lists plugins, and that is no plugin
  itself -> [marketplace scope](marketplace-scope.md). A `library.json`, an `AGENTS.md` or a
  `skills/` folder -> plugin scope. None of these -> Could not run, with an error naming
  what was expected.
- **Command:** `npx agent-skills-toolkit evaluate <path> [--json]`
- **Output:** a result (Pass, Pass with warnings, Fail or Could not run), the rules
  that ran, and each finding with its severity. `--json` emits the full report, format 2
  (`schemaVersion: 2`, described in `schemas/report.v2.json`); see the skill's
  `references/report-format.md` for the shape.
- **Exit code:** 0 for a pass, with or without warnings. 1 when there is at least one error. 2 when nothing could be checked or a setting has to be corrected.
- **The skill's other modes:** a behavioral evaluation and a qualitative review. A model does both,
  so they never change the result.

## Core rules and house rules

The 13 core rules run for every plugin, and a single skill gets the ones that apply to a skill. The 22 house rules run only when the plugin's `askit.config.json` or the run asks for them, for example with `--profile house`. A rule that did not run is listed as not run and is never counted as passed. See [the rules](rules.md).
