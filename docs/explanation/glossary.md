---
title: Glossary
description: Define the toolkit's vocabulary - look up a term when a doc uses a word you do not yet know
audience: both
level: beginner
---

# Glossary

The vocabulary here is strict on purpose, because two axes never mix. **Structure** is what a thing physically is: a component, a plugin, a workspace, a marketplace. **Quality** is whether a plugin conforms to the Standard. A *skill library* is a property of a plugin, not a separate artifact.

Every term below is defined in one sentence, and the sections run roughly in the order you meet these words elsewhere. Where you want the reasoning behind a rule rather than its meaning, the explanation pages carry that; where you want the details of a rule, [the rules](../reference/rules.md) has them.

## Structure - what a thing physically is

**Component** - the unit of reuse: one building block (a skill, command, subagent, hook, workflow, chain contract, or MCP server) that works standalone, droppable into any repo without adopting the rest.

**Skill** - the atomic capability: one `SKILL.md` directory packaging procedural knowledge an agent loads on demand.

**Plugin** - the unit of release: a package of components with a manifest and exactly one version, the installable artifact that carries the version.

**Workspace** - a directory holding several plugins developed together (for example `product-on-purpose/`), not itself installable.

**Marketplace** - a catalog that lists plugins for discovery and install, kept separate from any plugin it lists.

## Quality - what a plugin conforms to

**Skill library** - the designation for a plugin that conforms to the Standard, a property rather than an artifact you install.

**Core rule** - one of the 13 rules that run for every plugin, each of which finds a plain defect or something that the documentation of Claude Code, Codex or the agentskills.io format rules out or advises against.

**House rule** - one of the 22 rules that are this toolkit's own conventions and run only when a plugin or a run switches them on.

**Result** - what a run states about the rules that ran, which is Pass, Pass with warnings, Fail or Could not run.

**Waiver** - an entry under `suppressions` in `askit.config.json` that hides findings of one rule and gives the reason. It hides the findings that fit its `file` and its `message`. With neither a `file` nor a `message`, it hides every finding of that rule, also a later one.

## The checking machinery

**The gate** - the deterministic core that decides pass or fail: `npx agent-skills-toolkit` runs the checks and exits with a real status code, so a plugin proves itself in CI rather than relying on an opinion.

**Check** - one validation rule implemented as a portable module under `scripts/checks/`, emitting `error` or `warn` findings, where the gate fails on any `error` and never on a `warn` alone.

**reqId** - the stable identifier a check backs, such as `U6` (links resolve), whose first letter (`U`, `S` or `G`) is kept from earlier editions and does not say whether the rule is a core rule or a house rule.

**Spine** - the 35 checks the toolkit ships: `U1-U9` and `U11-U18`, `S1-S8`, and `G1-G10`, the gap at `U10` being a check retired in Standard v0.11 whose number was never reused.

**Edition** - one version of the Standard, such as 0.19, which a plugin pins in the field `standard` of its `library.json` so that later rules only warn.

**Conformance** - the property of a plugin that pins an edition of the Standard and has no error from a core rule at that edition, whatever its own settings waive or lower.

**Eval (judgment-based evaluation)** - the behavioral and qualitative review the `askit-evaluate` skill can run beside the gate as opt-in evidence, which informs a decision but never makes one.

**Eval-set** - a skill's collection of cases proving it behaves and triggers correctly: golden examples, at least one anti-example, and a triggering set of `{query, should_trigger}` pairs.

## Emission and the canonical files

**library.json** - the authored single source of truth for a plugin's cross-agent metadata (name, version, agent targets, prefix, component index), from which the native per-agent manifests are generated.

**Emission** - generating each component in the correct format for each target agent from that one `library.json`, so Claude Code and Codex stay in lockstep.

**Per-target manifest** - an agent's native manifest (Claude's `.claude-plugin/plugin.json`, Codex's `.codex-plugin/plugin.json`) generated from `library.json`, where `U8` (manifests agree) reports a version or a name that no longer matches.

**Chain contract** - the `agents/_chain-permitted.yaml` file declaring, per component, which other components it may invoke, required only when chaining is actually used.

**agentskills.io spec** - the open Agent Skills specification that the Standard is a strict superset of, so a skill that meets the Standard's skill rules is portable across the broader ecosystem.

## See also

- [Core rules and house rules](core-and-house-rules.md) - which rules run, and what a result says.
- [The rules](../reference/rules.md) - every rule, with its source file and how to fix it.
- [`STANDARD.md`](../../STANDARD.md) - the normative (RFC-2119) definitions these terms summarize.
- [`README.md`](../../README.md) - the toolkit overview and the catalog of skills, subagents, and commands.
