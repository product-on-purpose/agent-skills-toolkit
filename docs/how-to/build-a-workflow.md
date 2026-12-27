---
title: "Build a workflow"
description: "Formalize a recurring multi-skill sequence as a workflow (Standard sec 3.4)."
audience: engineer
level: intermediate
---

# How to build a workflow

Formalize a recurring multi-skill sequence as a workflow (Standard sec 3.4).

## 1. Create

Invoke `askit-build-workflow` (create mode). It asks for the ordered skills, what is handed between steps, and the exit criteria, then authors `_workflows/<name>.md` (copying `templates/workflow.md`) with a `steps` list and a body describing handoffs and exit criteria.

## 2. Make sure the parts exist and are permitted

Every skill named in a step must exist on disk, which S5 (workflow steps) checks. Every chaining step must be permitted by the chain contract (sec 3.4 + 3.6). Author the permission with `askit-build-chain-contract` if needed. S4 (agent chains) asks for the contract file as soon as the plugin has a workflow, but it does not compare the steps with it.

## 3. Validate

    npx agent-skills-toolkit evaluate . --json --profile house

Both rules are house rules, so the command adds `--profile house`. Resolve an S5 finding by fixing the name or creating the skill. S5 reads the `steps` in the header, and it does not see a step that stands only in the text. Run the command again until no finding names your workflow.

## See also

- [`askit-build-workflow` reference](../reference/askit-build-workflow.md)
- [`askit-build-chain-contract` how-to](build-a-chain-contract.md)
- [authoring-workflows](../../skills/askit-build-workflow/references/authoring-workflows.md)
- [The rules](../reference/rules.md#s5-workflow-steps)
