---
title: "Run the gate in GitHub Actions"
description: "Check your skill library on every push using the published Action, get findings inline on the pull request, and send them to your repository's Security tab."
audience: both
level: beginner
tags: [ci, github-actions, gate, sarif]
---

# How to run the gate in GitHub Actions

This toolkit publishes a **GitHub Action**. Add it to a workflow and every push checks your skill
library, reports the result, and marks each finding on the file that caused it, with the line when the check
knows it.

*A result covers the rules that ran and nothing else. It is deterministic and reproducible. It is not a
content review, a safety audit, or a statement that the skills work. The full evaluation report also
carries a health number beside the result (ADR 0063, the advisory layer and health number). That number
is for information, and it never changes the result.* See
[what this toolkit cannot do](../explanation/limitations.md).

## The shortest version that works

```yaml
name: Skill library gate

on:
  push:
  pull_request:

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7

      - uses: product-on-purpose/agent-skills-toolkit@v2.0.1
        with:
          path: .
```

That is the whole thing. The job fails if the check finds an error or cannot run, and passes if neither happens. By
default it runs the 13 core rules. If your plugin has an `askit.config.json`, the job also runs the house rules named
there. [Add house rules](add-house-rules.md) shows how to choose some.

**Check out your repository first.** The Action checks a directory that is already on disk; it does
not clone anything for you.

## Pin a released tag, not a branch

```yaml
uses: product-on-purpose/agent-skills-toolkit@v2.0.1   # a tag, or a full commit sha
```

A tag or a sha means your build is checked by a version you chose. `@main` means an upstream change
can alter your result on a day you did not touch your repository.

## Getting findings into the Security tab

Findings can be published as [SARIF](https://sarifweb.azurewebsites.net/), which is the format
GitHub's code-scanning view reads. Turn it on and upload the file:

```yaml
jobs:
  check:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      security-events: write     # required to upload SARIF
    steps:
      - uses: actions/checkout@v7

      - id: gate
        uses: product-on-purpose/agent-skills-toolkit@v2.0.1
        with:
          path: .
          sarif: true

      - if: always() && steps.gate.outputs.sarif-path != ''
        uses: github/codeql-action/upload-sarif@v4
        with:
          sarif_file: ${{ steps.gate.outputs.sarif-path }}
          category: agent-skills-toolkit
```

Three things in that block are load-bearing:

- **`permissions: security-events: write`.** Without it the upload step fails.
- **`if: always()`.** A failing run is exactly when you most want the findings published, and
  without this the upload is skipped on the run that matters.
- **`category:`.** If another tool already uploads SARIF for the same commits, two uploads sharing a
  category overwrite each other's results.

Every rule in the SARIF carries a `helpUri`. For the 35 rules it points to [the rules](../reference/rules.md). For an
advisory signal (ADV1 to ADV4) it points to [what this toolkit cannot do](../explanation/limitations.md).

## Reading the result without opening a log

The Action writes a **job summary** by default. It goes to the run's Summary page, which a reviewer opens from a pull request's Checks tab.

It shows the result, the three counts and the top findings grouped by rule. The list has a cap, and the summary states how many rules the cap left out. For a plugin that still has a `tier`, it also says in one line that [the field can go](drop-the-tier.md).

The summary is written on a failing run too, because that is when you want the detail most. The step appends to the summary, so it never erases what an earlier step in the same job wrote. Set `summary: false` to skip it.

If `GITHUB_STEP_SUMMARY` is unset - a local run, or a runner with job summaries disabled - the step
reports that to its own log and writes nothing; it does not fail the build, because the summary is
additive presentation, never the result itself.

## Inputs

| Input | Default | What it does |
| --- | --- | --- |
| `path` | `.` | The directory to check, relative to the workspace. Must already be checked out. |
| `fail-on-error` | `true` | Whether a result of `fail` or `could-not-run` fails the step. Set `false` to report without blocking. |
| `annotations` | `true` | Emit `::error` / `::warning` annotations inline on the diff. |
| `sarif` | `false` | Write a SARIF document and expose its path as `sarif-path`. |
| `profile` | *(none)* | Which rules to run, in place of the profile in `askit.config.json`: `core`, or `house` for all 35 rules. |
| `strict` | `false` | Check against the full live Standard instead of the version your plugin pins. |
| `node-version` | `24` | The Node version to set up. |
| `summary` | `true` | Write a job summary - the result, the counts and the top findings - to the run's **Summary** page. Set `false` to skip it. |
| `advisory` | `true` | Run the deterministic ADV1-ADV4 advisory layer (ADR 0063, the advisory layer and health number). `false` passes `--no-advisory`; the layer's findings never affect `errors`, `warnings`, or the gate either way. |

## Outputs

| Output | Example | Notes |
| --- | --- | --- |
| `result` | `pass` | One of `pass`, `fail`, `could-not-run`. |
| `errors` | `0` | Errors that count against the result. |
| `warnings` | `3` | Warnings, which never fail the gate. |
| `operator-errors` | `0` | Problems with the **run**, not the plugin: a setting in `askit.config.json` that the check cannot use, a folder with nothing to check, an unknown `profile`, or a `path` that is not a folder. Non-zero means the check did not run. Then `result` is `could-not-run`, and `errors` and `warnings` say nothing about the plugin. |
| `sarif-path` | `/tmp/...sarif` | Empty unless `sarif: true`. |
| `advisory-count` | `2` | Count of deterministic advisory findings (ADV1-ADV4); never affects `errors`, `warnings`, or the gate. Empty when the `advisory` input turned the layer off, not `0`. |

The step itself exits with 1 in both cases, and its log names the exit code of the check: **1** means the check
found an error, **2** means the run was misconfigured. Read the `result` output (`fail` or `could-not-run`) to
tell them apart in a workflow. With `fail-on-error: false` neither fails the build, which is why
`operator-errors` exists as an output.

Two mistakes are an exception: a `profile` that the check does not know, and a `path` that is not a folder.
The check then cannot start, and the step fails even with `fail-on-error: false`. `result` is `could-not-run`,
and the log names the mistake. `advisory-count` and `sarif-path` are empty.

Branch on `result`, and not on `errors` alone: `errors` is `0` when nothing was checked.

Read them like any other step output:

```yaml
      - run: echo "Result ${{ steps.gate.outputs.result }} with ${{ steps.gate.outputs.errors }} error(s)"
```

## Report without blocking, while you fix findings

Adopting the Standard on an existing library usually means starting with findings to fix. Report
first, block later:

```yaml
        with:
          path: .
          fail-on-error: false     # findings appear; the build stays green
```

Flip it to `true` once you are passing, so it stays that way.
[Add house rules](add-house-rules.md) shows how to choose more rules.

## What the Action does not install

It does **not** download `agent-skills-toolkit` from npm. When your workflow says
`uses: product-on-purpose/agent-skills-toolkit@<ref>`, GitHub checks out that repository at that ref
and runs the scripts committed there. The only thing installed from the registry is `yaml`, the gate's
single runtime dependency.

That matters for two reasons. The version you pin is the version that checks you, exactly. And the
Action keeps working regardless of the package's npm publish status.

If you would rather run it as a package - locally, or on CI that is not GitHub Actions - see
[install and run via npm](install-and-run-via-npm.md).

## Troubleshooting

**The check is red but lists no findings.** The gate did not run. Look at the log of the step that
failed: usually an earlier one, such as the Node setup, or the gate step itself when `path` does not exist. A failed Node setup
shipped to consumers in v1.16.2, so if you are pinned at or below that tag, move up.

**"Resource not accessible by integration" on the SARIF upload.** The job is missing
`permissions: security-events: write`.

**You expected a different result.** The check runs the 13 core rules, plus the house rules that your plugin asks for in
`askit.config.json`. It applies the Standard edition that your `library.json` pins. Run
`npx agent-skills-toolkit@latest check .` locally to see the findings, and see
[troubleshoot the gate](troubleshoot-the-gate.md).

## Related

- [Install and run via npm](install-and-run-via-npm.md) - the same gate, outside GitHub Actions.
- [Troubleshoot the gate](troubleshoot-the-gate.md) - what a finding means and how to clear it.
- [Core rules and house rules](../explanation/core-and-house-rules.md) - which rules run, and what a result says.
- [What this toolkit cannot do](../explanation/limitations.md) - the scope of the claim.
