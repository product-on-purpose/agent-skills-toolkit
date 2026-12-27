# Golden example: linear chain, runner-driven arc

**Demonstrates:** a straight arc across four independently useful skills, where the runner drives every handoff and the chain contract needs no entry.
**Provenance:** authored by `askit-build-workflow` create mode on 2026-07-26 during the SP2b metered authoring pass; raw run artifact under the gitignored `_local/audit/eval-runs/2026-07-26/`.

## Input

The user asked: "I want a workflow that takes a maintainer from zero to a plugin that passes the check in one session."

Create-mode interview answers:

| Question | Answer |
|---|---|
| Arc name | `new-plugin-to-pass` |
| Ordered skills | init, then author first skill, then document, then check |
| What is handed between steps | plugin root path; first skill name; documented README; evaluate report |
| Exit criteria | `askit-evaluate` reports the result Pass, or Pass with warnings |
| Target agents | claude and codex (all four skills are portable markdown) |

## Output

`_workflows/new-plugin-to-pass.md`

```markdown
---
name: new-plugin-to-pass
description: Scaffolds a new plugin from scratch, authors the first skill, documents it, and confirms that the check passes. Use when starting a brand-new plugin and wanting the full scaffold-to-grade arc in one session.
metadata:
  version: 0.1.0
  status: active
  agent-targets:
    - claude
    - codex
steps:
  - skill: askit-init-plugin
  - skill: askit-build-skill
  - skill: askit-build-docs
  - skill: askit-evaluate
---

# new-plugin-to-pass

## Steps

**Step 1: `askit-init-plugin` (interview mode)**

Input: the maintainer's answers to the onboarding questions (plugin name, scope, target agents, first skill name and description).

Output: a seed scaffold at `<plugin-root>/`: `library.json` with its four required fields, a root `AGENTS.md`, and `README.md` / `CHANGELOG.md` starters.

Artifact handed on: the plugin root path (e.g., `my-plugin/`) and the first skill name the maintainer named during the interview (e.g., `my-plugin-fetch`).

Exit criterion: `library.json` exists and contains `name`, `version`, `description` and `standard`. If any field is missing, re-run step 1 with the specific gap identified.

Failure: if the maintainer's answers are too sparse to scaffold, surface the onboarding questionnaire (`askit-init-plugin` questionnaire mode) and return to step 1 with the completed form.

**Step 2: `askit-build-skill` (create mode)**

Input: the plugin root from step 1 and the first skill name.

Output: `skills/<name>/SKILL.md` with conformant frontmatter and a procedure body.

Artifact handed on: the skill directory path (e.g., `skills/my-plugin-fetch/`).

Exit criterion: from the plugin root, `npx agent-skills-toolkit evaluate skills/<name> --profile house` reports 0 errors. Iterate in `askit-build-skill` improve mode until the skill is clean before proceeding.

Failure: if the skill still has errors after two improve passes, identify the blocking check by ID and address it directly (for example, a score below the bar of U5 (description score) requires rewriting the description to include the action verb and trigger keywords).

Why after step 1: a skill needs a plugin to live in, and step 1 creates it, with the `library.json` that carries the plugin's name and version.

**Step 3: `askit-build-docs` (create mode, readme mode)**

Input: the plugin root from step 1 (which now contains the skill from step 2).

Output: an updated `README.md` whose inventory section describes the first skill.

Artifact handed on: the `README.md` path confirming the inventory is current.

Exit criterion: the README exists, its `## Inventory` section lists `skills/<name>/` with a one-line description, and it has no relative links pointing to paths that do not exist. `askit-build-docs` folder-readme mode confirms the inventory. The rule for it, `G8` (folder READMEs), is a house rule, so run the check with `--profile house` to see it.

Failure: if `G8` reports that the README is missing inventory items after step 3, re-run `askit-build-docs` folder-readme mode with the current folder listing before step 4.

Why after step 2: the README describes the skills in the plugin; authoring documentation before the skill exists inverts the dependency and guarantees drift. The README inventory cannot list a skill until the skill is on disk.

**Step 4: `askit-evaluate` (conformance mode)**

Input: the plugin root.

Output: a report: the result, which rules ran, the error and warning counts, and remediation per finding.

Exit criterion: the result is Pass or Pass with warnings (`"result": "pass"` in the JSON report), and no core rule is switched off or waived. Record any warnings, so that someone decides about each one.

Failure: if the report shows errors, read the rule ID and the file it names. Route back to the step that owns that file: a skill routes back to step 2, the README to step 3, and a manifest (`U8`, manifests agree, or `U9`, package version) to step 1. Re-run the owning step and re-run step 4.

## Why this order matters

Steps 1 through 4 are non-swappable: each step depends on the on-disk artifact the prior step produced. Steps 2 and 3 could be swapped only if the README did not list the skill; in practice the skill is the plugin's primary subject, so step 2 comes first.

## Exit criteria

`askit-evaluate` (step 4) reports Pass or Pass with warnings. The maintainer has the plugin root, the first skill, the README, and a passing check in one session.

## No chain contract is owed

This arc is runner-driven: the runner (human or orchestrating agent) reads each step's output, then manually invokes the next skill. No skill in this arc dispatches another. The chain contract (Standard sec 3.6) is a CONDITIONAL MUST, required if and only if a component invokes another component. Since no invocations happen here, the contract needs no entry. A plugin that switches on the house rule `S4` (agent chains) still needs the file `agents/_chain-permitted.yaml`, because `S4` asks for it as soon as a workflow exists. A file with only `{}` satisfies it. An entry "to be safe" would permit a call that does not exist.
```

## Why this is golden

- **Sec 3.4 (workflow):** the arc formalizes a recurring sequence (a new plugin that passes the check is the most common starting task) across skills that are each independently useful: `askit-init-plugin` is invoked on its own when onboarding, `askit-build-skill` is invoked on its own when adding a skill, and so on. The workflow buys repeatability and reviewability; it does not collapse the skills.
- **Body completeness (craft doc "The body is the part nothing checks"):** each step names the artifact handed on (not "passes the result along"), states an evaluable exit criterion (a condition a reader can check, not "the step is done"), names the failure branch and what to do, and explains why the order cannot be swapped. The gate never reads the body; this discipline is the author's own guarantee.
- **No chain contract obligation (sec 3.6):** the commentary in the body is explicit that the arc is runner-driven and the contract needs no entry. This is the distinction authors get wrong most often in the "safe" direction: they create an entry in `_chain-permitted.yaml` "to be safe" and manufacture phantom governance and, where `G3` (chain tests) is switched on, an eval obligation for an invocation that never happens.
- **`agent-targets` narrowed honestly (sec 3.4):** all four skills are portable markdown and work on both claude and codex, so `agent-targets: [claude, codex]` is accurate rather than copied blindly from the template.
- **S5 (workflow steps) would pass:** every skill named in `steps` exists on disk. Verified by hand below.

## Verification

Skills listed in `steps` verified on disk:

```
$ ls skills/askit-init-plugin/SKILL.md
skills/askit-init-plugin/SKILL.md

$ ls skills/askit-build-skill/SKILL.md
skills/askit-build-skill/SKILL.md

$ ls skills/askit-build-docs/SKILL.md
skills/askit-build-docs/SKILL.md

$ ls skills/askit-evaluate/SKILL.md
skills/askit-evaluate/SKILL.md
```

Frontmatter parsed with `node -e "import('./scripts/lib/frontmatter.mjs').then(m=>{const fs=require('fs');const f=fs.readFileSync('<scratch>/wf-golden1.md','utf8');console.log(JSON.stringify(m.parseFrontmatter(f).frontmatter,null,2))})"`:

```json
{
  "name": "new-plugin-to-pass",
  "description": "Scaffolds a new plugin from scratch, authors the first skill, documents it, and confirms that the check passes. Use when starting a brand-new plugin and wanting the full scaffold-to-grade arc in one session.",
  "metadata": {
    "version": "0.1.0",
    "status": "active",
    "agent-targets": [
      "claude",
      "codex"
    ]
  },
  "steps": [
    { "skill": "askit-init-plugin" },
    { "skill": "askit-build-skill" },
    { "skill": "askit-build-docs" },
    { "skill": "askit-evaluate" }
  ]
}
```

`steps` is a YAML sequence; each element is a mapping with `skill:`. S5 reads exactly this shape.

No relative markdown links in this file (all file paths written as inline code).
