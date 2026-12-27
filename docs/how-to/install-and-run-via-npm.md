---
title: "Install and run via npm"
description: "Install the gate with npm or run it with a single npx command, in CI or locally, without a Claude Code or Codex checkout."
audience: engineer
level: beginner
---

# How to install and run via npm

Everything else in these docs assumes you already have the toolkit installed as a Claude Code or Codex plugin. This page is for the other case: you just want **the deterministic gate** - `node scripts/check.mjs` and `askit-evaluate`'s CLI twin - as an ordinary command-line tool or library, with no agent runtime involved at all. That is the one-minute experience this package exists for: point it at a plugin directory and get a result back.

## Run it once, no install

```bash
npx agent-skills-toolkit /path/to/your-plugin
```

`npx` fetches the package, runs the gate against the path you gave it, and exits with the gate's own exit code: `0` for Pass or Pass with warnings, `1` for Fail, and `2` when the check could not run. With no path, it checks the current directory.

By default it runs the 13 core rules, plus the house rules that the plugin asks for in its `askit.config.json`. [Add house rules](add-house-rules.md) shows how to choose some.

## Install it

```bash
npm install --save-dev agent-skills-toolkit    # in a project that wants the gate in its own toolchain
npm install --global agent-skills-toolkit      # to get the `agent-skills-toolkit` command everywhere
```

Once installed, `agent-skills-toolkit <path>` behaves identically to the `npx` form above.

## The subcommands

The package name is the toolkit, not any single tool, so the bin dispatches by subcommand. A bare path with no subcommand is shorthand for `check` - that is deliberate, since checking a plugin is the one-minute experience the whole package is built around.

```bash
agent-skills-toolkit [path]                    # the check (default) - same as `check`
agent-skills-toolkit check [path] [--strict] [--mode <local|published-verdict>] [--profile <name>]
agent-skills-toolkit evaluate [path] [--format text|json|md|html] [--report conformance|release|review|behavioral] [--profile <name>]
agent-skills-toolkit gen-index [path] [--write]
agent-skills-toolkit gen-manifest [path] [--write] [--target=resolved|claude|codex|all]
agent-skills-toolkit --help
agent-skills-toolkit --version
```

`evaluate` is the structured report behind `askit-evaluate`. For a plugin it gives the same result and findings as `check`. It also reads the folder of a single skill and the folder of a marketplace. It can write the report as Markdown or HTML with `--format md` or `--format html`. A script that only needs the answer can run `check --json` and read `result`, which is `pass`, `fail` or `could-not-run`.

If your plugin directory is named `check`, `evaluate`, `gen-index`, `gen-manifest` or `tier-report`, pass an explicit subcommand first (for example `agent-skills-toolkit check ./evaluate`) so the argument is read as a path rather than mistaken for the subcommand of the same name.

There is deliberately no `askit` alias. `askit` is a real, unrelated package already on the npm registry; if this toolkit shipped a second bin under that name, `npx askit` on a machine with nothing of ours installed would fetch and run **their** code, and the resulting failure would look like a bug in this toolkit. One name, no shortcuts.

## Use it in CI

```yaml
- name: Check this plugin against the Advanced Skill Library Standard
  run: npx agent-skills-toolkit .
```

The exit code is the whole contract, and it has three values. **1** means at least one error - the plugin failed. **2** means the RUN was misconfigured and says nothing about the plugin: an unknown flag, an invalid `--profile` or `--mode`, a root that is not a directory, a folder with nothing to check, or a setting in `askit.config.json` that the check cannot use. **0** means neither. Point it at the folder of a plugin - your own repository, a submodule, or a path checked out in an earlier step.

`gen-index` and `gen-manifest` do not check a plugin. They exit with 0 when they wrote their files, so run the check as a step of its own.

## Use it as a library

The check and the evaluator are also importable, for a script that wants the structured result rather than the CLI's text output:

```js
import { runGate } from "agent-skills-toolkit";
import { evaluate } from "agent-skills-toolkit/evaluate";

const gate = runGate("/path/to/your-plugin");
console.log(gate.result, gate.errorCount, gate.warnCount);

const report = evaluate("/path/to/your-plugin");
console.log(report.result, report.verdict);
```

This is intentionally a small surface - the two CLI entry points, not every internal helper under `scripts/lib/`. Treat it as the stable import path; anything not exported here is an internal implementation detail that can change between minor versions.

## What is in the package, and what is not

`agent-skills-toolkit` on npm ships exactly what the gate needs to run standalone: the CLI (`bin/`), the check registry and every check module, the shared library those checks import, the generators behind `gen-index` and `gen-manifest`, and `STANDARD.md` itself. It does **not** ship:

- **`docs/reference/`** and the rest of the Diataxis tree. These describe the `askit-*` skills and subagents that ship with the Claude Code / Codex plugin, none of which are part of this npm package - shipping their reference pages here would document components you do not have. Read them on the [published docs site](https://product-on-purpose.github.io/agent-skills-toolkit/) instead; `STANDARD.md` (which **is** in the package) is the authoritative single-file reference for every check.
- **The maintainer-only tooling**, because it is scoped to this repository's own tree and is not meant to run from inside someone else's install:
  - `scripts/eval-run.mjs` and its aggregator (`scripts/lib/eval-run-aggregate.mjs`) - the pinned-corpus eval-run pipeline this repository uses to check its own reference corpus.
  - `scripts/lib/advisory-score.mjs` - the precision/recall harness for advisory (LLM-judge) findings, whose default scoring key is a path into this repository's own `tests/fixtures/`.
  - `scripts/standards-watch.mjs` (and its library half) - checks whether the pinned upstream agentskills.io spec has moved; a maintainer concern for this repository's own Standard pin, not a consumer's plugin.
  - `skills/`, `agents/`, `commands/`, `templates/`, `evals/`, `site/`, and `tests/` - the Claude Code / Codex plugin itself, its docs site, and its test fixtures. None of it runs standalone; it is installed as a plugin (see the repository README), not via npm.

If you want the full toolkit - the `askit-build-*` authoring skills, the subagents, the eval-run pipeline - install it as a Claude Code or Codex plugin from the `product-on-purpose` marketplace instead; see the repository README's Install section.

## See also

- [Troubleshoot the gate](troubleshoot-the-gate.md) - map a failing `reqId` to its cause and fix.
- [`STANDARD.md`](../../STANDARD.md) - the normative Standard every check enforces.
- [Cut a release](cut-a-release.md) - the maintainer-side release process this package's own version follows.
