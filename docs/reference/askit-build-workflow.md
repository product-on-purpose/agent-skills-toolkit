---
title: "askit-build-workflow"
description: "Authors a plugin's workflows (ordered multi-skill arcs, `_workflows/<name>.md`, Standard sec 3.4)."
audience: engineer
level: intermediate
---

# askit-build-workflow (reference)

Authors a plugin's workflows (ordered multi-skill arcs, `_workflows/<name>.md`, Standard sec 3.4).

## Modes
- `create`: identify the arc (ordered skills, handoffs, exit criteria), author `_workflows/<name>.md` (copy `templates/workflow.md`), ensure referenced skills exist and chaining steps are chain-permitted, then evaluate with `--profile house`.
- `improve`: resolve findings of S5 (workflow steps), such as a step that names a missing skill, and tighten handoffs / exit criteria.

## Rules (sec 3.4)
- Every referenced skill MUST exist. S5 checks it.
- Every chaining step MUST be permitted by the chain contract (sec 3.6); author it with `askit-build-chain-contract`.
- A workflow SHOULD declare its agent targets.

## Validation
S5 (the `workflow-skills` check) is a house rule, so it runs only when the plugin or the run switches it on. It checks that every step names a skill that exists. A workflow-step chain-permission (orphan) check is a planned enhancement. See the [build-a-workflow how-to](../how-to/build-a-workflow.md) and [authoring-workflows](../../skills/askit-build-workflow/references/authoring-workflows.md).
