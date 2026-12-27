---
title: "Build a chain contract"
description: "Declare which components may invoke which others, so inter-component invocation is explicit and safe (Standard sec 3.6)."
audience: engineer
level: intermediate
---

# How to build a chain contract

Declare which components may invoke which others, so inter-component invocation is explicit and safe (Standard sec 3.6).

## When you need one

You need one when a skill or subagent invokes another component, which it declares as a `chain:` in its frontmatter. You also need the file when the plugin has a workflow. Any other plugin ships no contract.

## 1. Create

Invoke `askit-build-chain-contract` (create mode). It scans `chain:` declarations and authors `agents/_chain-permitted.yaml`, one entry per caller (copying `templates/chain-permitted.yaml` if needed):

```yaml
askit-build-skill:
  - askit-skill-author
```

## 2. Validate

    npx agent-skills-toolkit evaluate . --json --profile house

S4 (agent chains) is a house rule, so the command adds `--profile house`. That flag runs every house rule that your `askit.config.json` does not set to `off`, so ignore the findings about other parts of the plugin. S4 reports two kinds of problem:

- An **orphan** is a `chain:` invocation that the contract does not permit. Add the callee to the list of its caller.
- A **phantom** is an entry that names a missing component. Fix the name, remove the entry, or create the component.

Run the command again until no S4 finding is left. To keep the rule on, see [add house rules](add-house-rules.md).

## See also

- [`askit-build-chain-contract` reference](../reference/askit-build-chain-contract.md)
- [authoring-chain-contracts](../../skills/askit-build-chain-contract/references/authoring-chain-contracts.md)
- [The rules](../reference/rules.md#s4-agent-chains)
