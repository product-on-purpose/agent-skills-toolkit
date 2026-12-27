---
title: "Gate configuration (askit.config.json)"
description: "Choose which rules run and how strict they are, with named profiles, per-rule severities, a suppressions baseline, and a published-verdict mode."
audience: engineer
level: intermediate
tags: [gate, config, profiles, suppressions, provenance]
---

# Gate configuration (`askit.config.json`)

> **For a plugin with a `tier`, this page describes version 2.0.0 and later.** In 1.24.0 the `tier` still switches house rules on. For a plugin without one, this page describes 1.24.0 too, with two exceptions. 1.24.0 crashes on a few odd values, such as `{"toString": 1}` as the `profile` or as the `message` of a suppression. And its `evaluate --json` still counts operator errors in `summary.errors` and has no `summary.operatorErrors`.

By default the check runs the 13 core rules, and none of the 22 house rules ([the rules](rules.md) lists both). An **optional** `askit.config.json` at the plugin root changes that without editing source: switch a house rule on, turn a rule down or off, or durably waive a known finding. A `tier` in `library.json` switches no rule on or off: tiers are retired, and version 1.24.0 was the last one that chose rules by the field ([Drop the tier](../how-to/drop-the-tier.md)). It has one effect left, on some mistakes in this file, and the next major version removes that too ([Schema](#schema)). The configuration is consumer-side and is NOT part of the plugin contract (STANDARD.md sec 7.7): a plugin conforms or not, however the person running the check sets it up.

## Schema

```json
{
  "mode": "local",
  "profile": "core",
  "rules": {
    "G4": "error",
    "G7": "warn",
    "U7": "off"
  },
  "suppressions": [
    { "reqId": "G7", "file": "docs/legacy/**", "reason": "pre-taxonomy archive, waived 2026-06" }
  ]
}
```

All keys are optional; an absent file, an empty `{}`, or any absent key falls back to the documented default. A malformed file is surfaced as a finding, never a crash.

**A problem in this file is an OPERATOR error, not a conformance defect of the plugin.** `askit.config.json` selects the rubric; it is not part of what is being checked. Every finding about this file is labelled `[operator/...]` and is never counted as an error of the plugin, in either CLI.

Most problems stop the run, such as a file that is not valid JSON, or a setting the check does not know. The rubric in force is then not the one you selected. So the run exits **2**, this CLI's code for an operator error, and not 1, which would say that the plugin failed. Both CLIs treat a broken rubric this way.

The two CLIs differ by design in what they read. `check.mjs` is for one plugin. For the folder of a single skill it exits 2 and names `evaluate.mjs`, which checks such a folder. It checks a folder with a catalogue of plugins as a plugin of its own, without its members; `evaluate.mjs` checks the members. This is how the two commands work, and not a requirement of the Standard.

Stated precisely, because the two CLIs report differently and one of them is not finished:

| Surface | Operator findings are... |
|---|---|
| `check.mjs` `errorCount` and `warnCount` | excluded; printed in their own labelled block ahead of the findings |
| `check.mjs --json` | kept in `findings` with `operator: true`, counted separately in `operatorErrorCount`; the block goes to stderr so stdout stays one document |
| `check.mjs --gha` | annotated first, labelled "operator problem" |
| `evaluate.mjs` result | the run reads "Could not run"; the finding is printed with an `[operator/...]` label |
| `evaluate.mjs --json` `summary.errors` | excluded; counted in `summary.operatorErrors` |
| `evaluate.mjs --json` `dispositions.realIssues` | **still counted**, so a config that does not load adds 1 to it. The total line of the text output counts both kinds together. |
| `--sarif` | emitted as an ordinary result at level `error` with `ruleId: "config"`, unlabelled. Also a follow-up. |
| The GitHub Action | reported as its own `operator-errors` output, separate from `errors`, and annotated on the diff. See [run the gate in GitHub Actions](../how-to/run-the-gate-in-github-actions.md). |

- **`mode`** (default `"local"`): `"local"` or `"published-verdict"`. See [Published-verdict mode](#published-verdict-mode).
- **`profile`** (default `"core"`): a named profile. See [Profiles](#profiles).
- **`rules`** (default `{}`): a map of `reqId` to an effective severity, `"error" | "warn" | "off"`. `off` drops every finding from that check; the others override the severity the check emitted. Naming a house rule here switches it on.
- **`suppressions`** (default `[]`): a baseline of waived findings. See [Suppressions](#suppressions).

**A setting the check cannot honour stops the run.** That covers an unknown key, rule ID, profile or mode, an invalid severity, and a suppression that names no rule. The message names the setting and the exit code is 2, because an ignored setting could be a rule you asked for.

There is one exception, for one major version. Version 1.24.0 ignored some of these mistakes without a word when `library.json` had a `tier`. For a plugin that still has the field, those only print a warning now, and the next major version stops the run:

- a file that contains only `null`
- a key the file does not know, or a key that is written twice
- an empty list as `rules`, or an extra key inside one rule
- a suppression with an unknown rule ID, an unknown key, or a `file` or `message` that is not text

## Provenance

Every check declares a `provenance`, so the report can separate portable, defensible failures from askit conventions:

- **`objective`**: a defect true regardless of any standard (a dead reference link, manifest drift, malformed JSON, a structurally broken diagram).
- **`vendor-cited`**: backed by an external authority (Claude Code, Codex, agentskills.io), for example the `SKILL.md` frontmatter validity and instruction-budget rules.
- **`house`**: a convention of this Standard with no external mandate (the library manifest, the root `AGENTS.md` anatomy, the description scorer, the placement of metadata, the `S` rules, and the `G` rules; see ADR 0029 (U2 and U5 became house rules) for the reclassification).

The text output of `evaluate` counts errors from core rules apart from errors from house rules. `check` prints one total, and names the kind of rule on each finding (`house`, `objective` or `vendor-cited`). The JSON report of `evaluate` also has `dispositions.realIssues` (objective and vendor-cited errors that are still errors). It has `dispositions.profileConformance` (house errors, and every finding that a profile or a rule setting lowered or switched off).

## Profiles

A profile selects a base severity map applied before `rules`. The built-in profiles:

- **`core`** (also `plain-plugin`; the default): the 13 core rules, which are portable and grounded in what the vendors document. The house rules are turned off - the manifest contract (`U1`, library manifest), the root `AGENTS.md` anatomy (`U2`, root agent guide), the description scorer (`U5`, description score), the placement of metadata (`U16`, header placement), the `S` rules (`S1-S8`) and the `G` rules (`G1-G10`) (ADR 0029, U2 and U5 became house rules). `U4` (name matches folder) warns. Use this to check a plain Claude Code or Codex plugin as itself.
- **`house`** (also `askit-library`): all 35 rules, each at its declared severity.
- **`house-style`**: the opt-in slot reserved (ADR 0028) for re-homed house preferences. It has no settings of its own today, so it runs the same 35 rules as `house`. The dash preference remains the shipped `hooks/no-dashes.mjs` hook.

Resolution runs in **four ordered steps** (ADR 0044). (1) Profile, then per-rule override, with precedence **per-rule override > profile > the severity the check emitted**. (2) Suppression matching. (3) The published-verdict trust step, which runs only in that mode and never for `house` findings. (4) The **Standard ceiling**, applied LAST and never raising, which holds a finding back to what your pinned `standard` permits.

The ordering matters and it changed at Standard 0.13: the pin used to be applied as a pre-pass BEFORE your configuration resolved, which meant a per-rule override outranked it. **It no longer does.** A `rules.X = "error"` on a check introduced or tightened after your pin is honoured and then held back, and the reason is reported rather than the override silently appearing ignored.

To check a plugin you do not own under a profile, pass `--profile <name>` on the CLI instead of writing a config file into its tree (see [CLI](#cli)). This is the intended path for a third-party plugin: `--profile core` switches off every house rule that the plugin does not name under `rules` itself.

`core` and `house` are the names to use. The two older names mean the same, version 1.23.0 and older know only those, and a machine-readable report still prints them.

When nobody has chosen any rules, `check.mjs` prints one line ahead of the findings that says so and names both ways to add house rules. It is a hint and nothing more: no finding, no severity, and no effect on the result or the exit code. A plugin that still has a `tier` gets the line about the retired field instead, after the result.

## Suppressions

A suppression durably waives a known finding so a team accepts it once instead of re-triaging every run. Each entry needs a `reqId` and a human `reason`; it may narrow by a `file` glob (`**` for any, `*` for any non-slash segment) and an optional case-sensitive `message` substring. An entry with neither a `file` nor a `message` waives every finding of its rule, also a later one.

```json
{ "reqId": "U11", "file": ".mcp.json", "message": "bearer_token", "reason": "false positive on an allowlisted field" }
```

A suppression that names an unknown rule stops the run, and so does a key that is written twice anywhere in the file. JSON keeps only the last of two equal keys, so a rule you switched on in the first one would be lost. For a plugin that still has a `tier`, both only print a warning, and the last of the two keys applies ([Schema](#schema)).

A suppressed finding is removed from gating and the counts and is listed separately in the report (with its reason), never silently dropped. A suppression with no recorded reason is a config warning.

## Published-verdict mode

`mode: "local"` (the default, for a team running its own CI) applies every override and suppression as written. `mode: "published-verdict"` is for publishing a result about someone else's plugin: it prevents the SUBJECT from weakening an `objective` or `vendor-cited` finding to dodge it.

**This changed at Standard 0.13, and the change is deliberate.** Through 0.12 such a finding was merely *clamped* up to a `warn`, which meant turning the mode on could never fail a passing gate. From 0.13 a subject-owned setting that lowers the finding is DISCARDED, and the finding returns to the severity a grader-selected rubric would give it - so **a published verdict can now fail where it previously passed.** A guarantee that protects the subject is the wrong guarantee in the one mode built to publish a verdict *about* the subject.

The rule is stated in terms of WHO chose the setting:

- **Subject-owned** (anything read from the graded plugin's own `askit.config.json`, including its `profile`) cannot LOWER an objective or vendor-cited finding. It can raise one: a plugin being stricter about itself is honoured.
- **Grader-owned** (anything you pass as a flag, such as `--profile plain-plugin` or `--mode`) is honoured in full, in either direction. Grading a third-party plugin against a rubric you chose is the intended use of the mode.
- A **subject-owned suppression is cleared**, not merely surfaced. A waiver and a lowered severity are two independent ways to dodge the same finding, and a gate needs both to be clean.
- A **`house` finding is never touched**, in any mode, so a consumer can always opt out of an askit convention.

Every trust action is reported with a `trustNotice` naming which of the subject's own settings was overruled, and the aggregate is available as `dispositions.trustActions`. The older `clampNotice` field remains for one minor, populated only where the old semantics are still literally true - a result that really is a `warn`.

## CLI

Both `scripts/check.mjs` and `scripts/evaluate.mjs` read `askit.config.json` automatically. A `--mode <local|published-verdict>` and a `--profile <name>` flag override the file for one run, so you can check a plugin you do not own under a chosen profile without writing a config file into its tree (an explicit per-rule override in a present config still wins):

```
npx agent-skills-toolkit .
npx agent-skills-toolkit . --mode published-verdict
npx agent-skills-toolkit <path> --profile core
npx agent-skills-toolkit <path> --profile house
npx agent-skills-toolkit evaluate <path> --json
npx agent-skills-toolkit evaluate <path> --format=html --profile core --out report.html
```

An unknown `--profile` or `--mode` is rejected with exit code 2, and so is an `askit.config.json` that does not load (see [Schema](#schema)).

## The advisory layer

Both scripts also run a deterministic advisory layer (`ADV1` to `ADV4`, ADR 0063, the advisory layer and health number). Its findings are reported in their own `advisoryFindings` list beside the result. They never change the result, the error and warning counts, or the exit code.

- **`--no-advisory`** switches the layer off for one run. The report then carries `advisoryLayer: "off"` and `advisoryFindings: null`, so a reader can tell "switched off" apart from "ran and found nothing".
- **Each profile carries an advisory off-set.** `plain-plugin` turns off the house-provenance advisory IDs, the same way it turns off the house rules. The vendor-cited and objective advisory IDs still run under it, because portability and security matter most when checking someone else's plugin.

Four screens ship. The first three run under every profile. `ADV4` is a house signal, so `core` (also `plain-plugin`) switches it off:

- **`ADV1` (portability)** - a top-level `SKILL.md` frontmatter key outside the Skills API's six-field whitelist (`allowed-tools`, `compatibility`, `description`, `license`, `metadata`, `name`); claude.ai and the Skills API reject it, Claude Code itself accepts it.
- **`ADV2` (preload cap)** - a subagent `skills:` frontmatter list naming more than 32 distinct skills, the count Claude Code preloads into the subagent's startup context.
- **`ADV3` (security screen)** - a match for a known risky pattern in a file that the runtime loads: an installer piped into a shell, a dangerous command, or a prompt-injection phrase. It is a screen and not a safety review.
- **`ADV4` (substance signals)** - a `SKILL.md` body of 20 words or fewer, placeholder text, or two skill descriptions that are nearly the same.
