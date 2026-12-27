---
title: "Add eval coverage (G3)"
description: "Give each chain and hook an eval case, so that G3 (chain tests) passes (Standard sec 2.6, sec 8.3)."
audience: engineer
level: intermediate
---

# How to add eval coverage (G3)

Give each chain and hook an eval case, so that G3 (chain tests) passes (Standard sec 2.6, sec 8.3).

## Find what is uncovered

G3 (chain tests) is a house rule, so it runs only when you switch it on. Add `"rules": { "G3": "error" }` to `askit.config.json`, or add `--profile house` to one run. Then run `npx agent-skills-toolkit check .`. Each finding names the edge or the event and the file to add.

## Add a chain eval

For each `<caller> -> <callee>` edge in `agents/_chain-permitted.yaml`, add an `evals/<name>.eval.json` (copy `templates/eval-set.json`):

```json
{
  "covers": { "chain": ["<caller>", "<callee>"] },
  "description": "One line: the chained behavior this exercises.",
  "cases": [
    { "given": "the input", "expect": "what the chain should produce" }
  ]
}
```

## Add a hook eval

For each event with a hook in `hooks/hooks.json`, add an eval with `"covers": { "hook": "<event>" }`.

## Keep evals honest (the regression signal)

If you remove or rename a component, the chain edge its eval covers disappears from the contract and the eval becomes stale - G3 flags it. Update or delete the stale eval, or restore the chain. That flag is the point: it catches a change that would otherwise silently break a chained consumer.

## See also

- [The rules](../reference/rules.md#g3-chain-tests)
- [Add house rules](add-house-rules.md)
