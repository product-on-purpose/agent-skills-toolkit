# evaluate report format

`npx agent-skills-toolkit evaluate <path> --json` prints one object. The fields to read first:

- `schemaVersion`: 2. The JSON schema is `schemas/report.v2.json`.
- `scope`: "plugin" | "component" | "unknown" (a catalogue has a document of its own)
- `target`: the evaluated path
- `result`: "pass" | "fail" | "could-not-run"
- `verdict`: the result as one sentence, with the rules that ran and how many did not
- `tierRetirementNotice`: a sentence when `library.json` still has a `tier`, and empty or missing otherwise. It says that the tier switches no rule on any more, and what to do
- `exitCode`: 0 for a pass, with or without warnings; 1 for a fail; 2 when the check could not run
- `summary`: `{ errors, warns, operatorErrors, operatorWarns }`. An operator error is a mistake in the settings, not in the plugin
- `checks`: one entry per rule, `{ reqId, id, kind, outcome }`. `kind` is "core" or "house". `outcome` is "pass", "warn", "fail", "not-applicable", "not-run" or "waived-by-pin"
- `findings`: one entry per finding, with `reqId`, `severity`, `effectiveSeverity`, `message` and `file`
- `byRule`: the same findings, grouped by rule ID
- `profile`, `mode`: which settings applied. The report uses the older names: `plain-plugin` for the profile `core`, and `askit-library` for `house`. A run that finds nothing to check has neither field
- `health`, `advisoryFindings`: information beside the result, which never changes it

**Read `effectiveSeverity`, not `severity`.** The list also contains what a rule found that is switched off, such as a house rule that nobody asked for. Such a finding has the `effectiveSeverity` "off". It is not part of the result, so do not report it as a defect. An `effectiveSeverity` of "error" fails the check, and "warn" is shown and does not fail it. A finding with `suppressed: true` was waived, so it does not count either, even if its `effectiveSeverity` is "error". A finding with `operator: true` names a mistake in the command, the folder or the settings. When the result is "could-not-run", its message says what to correct.

A single skill has no `library.json`, so only the core rules for a single skill run, plus the ones that the command asks for.

## Does the plugin meet the core rules?

A pass does not always answer that. In its own `askit.config.json`, a plugin can switch a core rule off, lower it to a warning, or waive what it found. The run then passes. The `verdict` shows only a rule that is switched off: "12 of 13 core rules (this plugin switched off U6)". A waived error leaves no trace in it.

One command answers the question. For a plugin:

```
npx agent-skills-toolkit check <path> --profile core --mode published-verdict
```

For a single skill (a folder with its own `SKILL.md`) or a marketplace:

```
npx agent-skills-toolkit evaluate <path> --profile core --mode published-verdict
```

"Pass" or "Pass with warnings" means that the core rules hold, whatever the plugin switched off, lowered or waived in its own `askit.config.json`. "Fail" names the errors. If the plugin chose single house rules under `rules`, an error of one of them makes the run fail too, and `check` marks that error `house`. The same happens when the plugin raised U4 (name matches the folder), which is only a warning in the Standard. The report on a marketplace gives only the number of errors, so run the first command on the folder of each plugin that fails. "Could not run" is never a pass.

The check reads skills only in `skills/<name>/`. A `SKILL.md` at the root beside a `library.json` is not read, so a pass says nothing about it.

The edition in the `standard` field of `library.json` still counts. If it is an older one, an error of a newer rule is only a warning, and the line "Standard debt" counts these.

## Designed report formats (--format)

`npx agent-skills-toolkit evaluate <path> --format=<text|json|md|html> [--out <file>]` renders the SAME report object four ways, so the terminal, JSON, Markdown, and HTML never diverge:

- `text` (default): the terminal summary.
- `json`: the raw object (`--json` is an alias for `--format=json`).
- `md`: a Markdown report for PR review and for agents to read.
- `html`: a self-contained HTML page for a non-engineer (inline CSS, one small inline script for the table of contents, the copy buttons, and print; no external assets, no web fonts).

Only `evaluate` makes these reports. A plugin that has no `library.json`, no `AGENTS.md` and no `skills/` folder can only be checked with `check`, so it has no designed report.

With `--out <file>` the report is written to the file and a `Wrote <file>` line is printed to stderr; without it the report goes to stdout. The exit code always reflects the result, never the chosen format, so rendering a report never hides a failure.

The HTML and Markdown share seven sections: (01) Summary, (02) What was checked, (03) The rules, (04) What to fix, (05) How to read this report, (06) Why each rule matters, (07) Health (informational). The HTML is one long page with a table of contents at the side and a print button; nothing is hidden behind tabs. The rules and the edition of the Standard are read when the report is made, never hard-coded.

The renderer adds no finding, runs no model, and never changes the result or the exit code.

## Report types (--report)

`npx agent-skills-toolkit evaluate <path> --report=<conformance|release>` selects what the chosen format renders:

- `conformance` (default): the report above.
- `release`: the same report, with a deterministic go / no-go for a release on top. It says go only when three things are true. The check passes. `library.json`, `package.json`, `.claude-plugin/plugin.json` and `.codex-plugin/plugin.json` all exist and carry the same version. A `RELEASE-NOTES.md` is present. So a plugin without one of the four files always gets a no-go, even if it never needed that file. The text format does not show the go / no-go, and the exit code does not change with it. Add `--format=md`, `html` or `json`, and read `release.goNoGo` in the JSON.

Combine with `--format` and `--out`, for example `--report=release --format=html --out release.html`.

## Advisory report types (review, behavioral)

`--report=review` and `--report=behavioral` render the two ADVISORY reports. A model produces their content (`askit-reviewer` and `askit-quality-grader`), and the renderer reads it from a file:

```
npx agent-skills-toolkit evaluate <path> --report=review --advisory <file.json> --format=html --out review.html
```

`--advisory <file.json>` carries the block the skill produced: `{ "review": { model, effort, date, findings: [...] }, "insights": [...] }` for review, or `{ "behavioral": { model, effort, date, cases: [...], summary } }` for behavioral.

The renderer keeps the advisory part apart from the result (Design Principle 3 / ADR 0023, the linter and the judge):

- The advisory part NEVER changes the result or the exit code.
- It renders in a block of its own ("Review (advisory)" / "Behavioral evidence (advisory)"), which names the model, the effort and the date.
- Review findings carry a `provenance` (objective / vendor-cited / house-preference), so a reader knows which would survive a second run. Behavioral cases carry a fire/no-fire and an output-quality verdict.

The public reference is [`docs/reference/evaluation-reports.md`](../../../docs/reference/evaluation-reports.md).
