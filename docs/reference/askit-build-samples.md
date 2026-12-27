---
title: "askit-build-samples"
description: "Creates and validates a skill's samples and eval sets, following the builder pattern."
audience: engineer
level: intermediate
---

# askit-build-samples (reference)

Creates and validates a skill's samples and eval sets, following the builder pattern.

## Modes
- `create`: generate `examples/` (>= 3 golden + >= 1 anti, sec 7.2) and `evals/<name>.eval.json` (a >= 20-case triggering set, sec 8.3, plus chain behavior cases).
- `validate`: re-run samples and evals against current behavior; drift is an error.

## Format
The eval-set format is the one that G3 (chain tests, the `library-regression` check), a house rule, validates and the behavioral runner executes (`covers` + `cases`). Full format + the example-threads convention: [samples-format](../../skills/askit-build-samples/references/samples-format.md).

## Boundaries
G3 (chain tests, the `library-regression` check) checks that chains and hooks have a case, when the plugin or the run switches it on. Behavioral judging is the opt-in `askit-evaluate` behavioral mode (via `askit-quality-grader`), never part of the check in CI. See the [build-samples how-to](../how-to/build-samples.md).
