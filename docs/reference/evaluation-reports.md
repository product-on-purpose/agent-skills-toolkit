---
title: "Evaluation reports (--format, --report)"
description: "Render a plugin's evaluation as a designed HTML page or Markdown twin, in four report types, all over the one deterministic report object."
audience: engineer
level: intermediate
tags: [evaluate, report, html, markdown, release, review, behavioral]
---

# Evaluation reports (`--format`, `--report`)

`scripts/evaluate.mjs` produces ONE structured report object over a plugin's conformance. Beside the terminal summary and `--json`, it can render that object as a designed, self-contained HTML page or a Markdown twin, so a result is consumable by a non-engineer (HTML) and a reviewer or agent (Markdown), never only in a terminal. MD, HTML, JSON, and terminal all derive from the same object, so they cannot diverge.

```
npx agent-skills-toolkit evaluate <path> --format=html --out report.html
npx agent-skills-toolkit evaluate <path> --format=md
```

The HTML is fully self-contained: inline CSS, one small inline script (TOC scroll-spy, copy-prompt buttons, print), no external assets and no web fonts, so it opens offline. It is a linear scroll with a left-docked sticky table of contents and a print / Save-PDF affordance; nothing is hidden behind tabs or accordions. The on-disk spine and the Standard version are read live at render time, never hard-coded.

## Formats (`--format`)

`--format=<text|json|md|html>` with optional `--out <file>`:

- **`text`** (default): the terminal summary.
- **`json`**: the raw report object (`--json` is an alias).
- **`md`**: a Markdown report for PR review and for agents.
- **`html`**: the self-contained designed page.

Only `evaluate` makes these reports. A plugin that has no `library.json`, no `AGENTS.md` and no `skills/` folder, for example one with only hooks, can only be checked with `check`, which makes no designed report.

With `--out <file>` the report is written to the file and a `Wrote <file>` line goes to stderr; otherwise it prints to stdout. The process exit code always reflects the deterministic gate, never the chosen format, so rendering a report never masks a failing gate.

## Report types (`--report`)

`--report=<conformance|release|review|behavioral>` selects which report object the format renders. All four use one renderer, parameterized by report type. The first two are deterministic; the last two carry an advisory layer. A marketplace has only the conformance report.

| Report | What it shows | Source |
|---|---|---|
| `conformance` (default) | the rule check: the result, one row for each rule with its evidence, what to fix, and the health number | `evaluate.mjs` |
| `release` | a release-readiness go / no-go: clean gate AND version-consistent manifests AND a `RELEASE-NOTES.md` present (mirrors the `release.yml` guard) | `release-report.mjs` |
| `review` | an advisory qualitative review beside the deterministic verdict | `askit-reviewer` (LLM), via `--advisory` |
| `behavioral` | advisory fire/no-fire and output-quality evidence beside the deterministic verdict | `askit-quality-grader` (LLM), via `--advisory` |

The conformance and release reports are pure decorators over the deterministic object: they add a typed block and never run a model or change the exit code. Example:

```
npx agent-skills-toolkit evaluate <path> --report=release --format=md
```

## The deterministic / advisory boundary

Three layers, not two (ADR 0063, the advisory layer and health number). The check alone decides the result (Design Principle 3 and ADR 0023). Beside it sit two advisory layers, both outside the result and never inside `findings[]`, but different in how they are produced:

- **The deterministic advisory layer (`ADV1`-`ADV4`).** Computed by this process, with no model and no sampling - running the check again reproduces it exactly. It travels on the report object's own `advisoryLayer` / `advisoryFindings` fields, turned off with `--no-advisory`, and rendered in its own "Advisory" section (never merged into the table of rules). See [limitations.md section 2](../explanation/limitations.md) for the OTHER advisory layer's measured limits, which do not apply to this one.
- **The model-judgment advisory layer (`review` / `behavioral`, below).** Judged by a model at runtime over sampled inputs - not reproducible, and the layer the rest of this section describes.

The review and behavioral reports add the model-judgment layer, so the renderer keeps it strictly beside the verdict, never on top of it:

- The result at the top of the report and the table of rules come from the check, and the advisory layer NEVER changes them or the exit code.
- The advisory content renders in a clearly-labeled block, and the methodology section is stamped with the generating model, effort, and date so a reader knows it is judgment, not a reproducible gate result.
- Review findings carry a `provenance` tag (objective / vendor-cited / house-preference), echoing the gate's own [provenance taxonomy](gate-config.md#provenance), so a reader knows which findings survive a re-run.

Because the advisory content is model-produced, it is supplied to the renderer rather than computed by it. The `askit-reviewer` and `askit-quality-grader` subagents produce an advisory JSON block, and the CLI merges it onto the conformance object:

```
npx agent-skills-toolkit evaluate <path> --report=review --advisory review.json --format=html --out review.html
```

where `review.json` is `{ "review": { "model", "effort", "date", "findings": [ { "area", "severity", "message", "file", "provenance" } ] }, "insights": [ ... ] }`, and a behavioral advisory file is `{ "behavioral": { "model", "effort", "date", "cases": [ { "kind", "id", "expected", "observed", "verdict", "evidence" } ], "summary": { "fired", "missed", "behaviorPass", "behaviorFail" } } }`.

The behavioral `summary` counters have fixed semantics (so two graders fill them the same way): `fired` counts should-fire trigger cases that fired; `missed` counts should-fire trigger cases that did not fire; `behaviorPass` / `behaviorFail` count every other judged case - the `{given, expect}` behavior cases by their verdict, and a **false fire** (a should-NOT-fire trigger case that fires) counts in `behaviorFail`, since it is a failed case that is neither `fired` nor `missed`. Every case appears in exactly one counter.
