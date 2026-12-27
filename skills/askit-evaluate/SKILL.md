---
name: askit-evaluate
description: Evaluates a skill or plugin against the Advanced Skill Library Standard across three modes, producing deterministic conformance findings and a pass-or-fail result, an opt-in behavioral pass, and a qualitative review. Use when you want to audit conformance, judge whether a skill behaves and triggers correctly, get a qualitative review, or see which rules a plugin breaks and how to fix them.
metadata:
  version: 0.2.0
  audience: intermediate
  chain: askit-evaluator, askit-quality-grader, askit-reviewer
---

# askit-evaluate

## Purpose
Assess a known, local component or plugin against `STANDARD.md`. Three modes. `conformance` (the default) runs the deterministic portable scripts and returns a per-rule report, a result (Pass, Pass with warnings, Fail or Could not run), and concrete remediation. Every plugin runs the 13 core rules, plus the house rules it chose ([the rules](../../docs/reference/rules.md)). `behavioral` runs a skill against its eval-set and judges whether it triggers and behaves as expected, delegating to `askit-quality-grader`. `review` forms a qualitative judgment (correctness, altitude, naming, whether a component is warranted), delegating to `askit-reviewer`. Only `conformance` is deterministic and gate-safe; `behavioral` and `review` are opt-in LLM-judged passes that produce evidence, never a CI gate result (Design Principle 3, ADR 0023).

## When to use
When the user asks to evaluate, audit, or check a skill or plugin, asks "does this pass" or "which rules does this break" (conformance), asks whether a skill actually triggers and behaves correctly (behavioral), or wants a qualitative review (review).

## conformance mode (default, deterministic)
1. Determine the target path: a plugin root (a folder with a `library.json`, or with components in the standard folders), or a single skill directory with `SKILL.md`.
2. Run: `npx agent-skills-toolkit evaluate <path> --json`.
3. Lead with the `verdict` line as written: it says which rules ran and how many did not. Then the findings grouped by rule, errors before warnings, with the remediation. Go by each finding's `effectiveSeverity`, and leave out the findings where it is `off`: they come from house rules that nobody asked for. A pass covers the rules that ran and nothing else, so do not turn it into a judgment of the plugin. If the result is `could-not-run`, say what has to be corrected and stop there.
4. For a shareable, designed report, render the same object: `npx agent-skills-toolkit evaluate <path> --format=html --out report.html` (a self-contained page for a non-engineer) or `--format=md` (the Markdown twin for PR review and agents). It renders the same deterministic object the terminal shows, adds no judgment, and does not change the verdict. See [references/report-format.md](references/report-format.md).
5. If there are warnings or errors, point the user at the `askit-build-*` skill of the component that the finding names, in its `improve` mode: `askit-build-skill` for a skill, `askit-build-command` for a command, and so on.

## behavioral mode (opt-in, LLM-judged)
1. Locate the target's eval-set under `evals/` (triggering `{query, should_trigger}` cases and `{given, expect}` behavior cases). The `evals/` convention is forward-looking: most real targets do not ship one. If it is absent, the grader DERIVES a case set instead - should-fire queries and adversarial near-misses from the target's description (read sibling skills' descriptions to make the no-fire cases genuinely competitive), plus behavior cases from the documented workflow - judges by static analysis of the artifact, and says so in the evidence.
2. Delegate to `askit-quality-grader`: it runs the skill against the cases (on-disk or derived) and judges fire / no-fire and output quality.
3. Report the verdict per case with evidence. This is evidence, not a gate result; it never fails CI.

## review mode (opt-in, qualitative)
1. Delegate to `askit-reviewer`: it reviews the component or change for correctness, altitude, naming, and whether it is warranted.
2. Report findings by severity with remediation. Like behavioral, this is advisory, not a gate result.

## Scope
The conformance core is deterministic and is what CI runs (Design Principle 3). Behavioral and review are opt-in LLM-judged layers beside the gate: the Standard defers the full eval engine to roadmap, and G3 (chain tests), a house rule, requires only the deterministic baseline (ADR 0023). See [references/report-format.md](references/report-format.md) for the report shape. The delegations are permitted in `agents/_chain-permitted.yaml` (`askit-evaluate` may invoke `askit-evaluator` for conformance, `askit-quality-grader` for behavioral, and `askit-reviewer` for review).
