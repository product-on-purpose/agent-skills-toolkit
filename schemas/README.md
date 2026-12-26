---
title: "schemas - folder guide"
---

# schemas

JSON Schemas for this toolkit's own machine-readable output. These are published contracts: a schema
here describes a shape external tooling can validate against, and a breaking change to one needs its
own versioned file (`report.v2.json`, never an in-place edit of `report.v1.json`) per ADR 0063 sec 5.

## Inventory

- `report.v2.json` - the JSON Schema for the documents the toolkit prints now, with `schemaVersion: 2`.
  It has one definition for each: `evaluation` for `scripts/evaluate.mjs --json` on a plugin, a single
  skill or a folder that is neither, in every report type; `marketplace` for the same command on a
  catalogue; and `check` for `scripts/check.mjs --json`. A document has to match exactly one of them.
  Each states a `result` and the `exitCode` that belongs to it, and none has a field about tiers
  (ADR 0067), except `tierRetirementNotice`, a sentence that appears while `library.json` still has a
  `tier`. (The copy of a member's own `library.json` in a catalogue's report shows what that file says.) A document can hold more than the schema describes, and it does, for example in these places: the
  `review`, `behavioral` and `insights` blocks, which a model wrote; what a member of a catalogue
  carries from its own files (`library`, `entry`, `skills`, `subagents`, `agentDocs`); and the
  entries of the three lists in a catalogue's `advisory`. The schema does not cover the SARIF output,
  the badge payload, or the records of the evaluation pipeline. `tests/unit/report-v2-schema.test.mjs`
  holds real output of each kind against it.
- `report.v1.json` - reports made by v1.24.0 and earlier, which exist outside this repository. The
  toolkit no longer writes them. It was the JSON Schema for the report object `scripts/evaluate.mjs` built for plugin and
  component scope (ADR 0063 sec 5: "the report object becomes versioned and additive"). Covers
  `schemaVersion`, `run`, `checks[]`, `components[]`, `blockedFindings[]`, `advisoryLayer`,
  `advisoryFindings[]` and `health{}`, alongside the pre-existing `findings[]`/`byRule`/`summary`
  shape. Deliberately does NOT cover the `--json` output of `scripts/check.mjs` (`buildJsonReport()`),
  which is a separate contract validated by `validateReport()` in `scripts/gha-action-outputs.mjs`
  (ADR 0063 sec 5), nor the marketplace collection report, which report.v1 does not describe.
