---
title: "Drop the tier"
description: "Move a plugin from a Bronze, Silver or Gold tier to the core rules plus the house rules it needs."
audience: both
level: beginner
---

# How to drop the tier

> **The version that ignores the `tier` is not released yet.** The newest release, 1.24.0, still reads it. You can take all four steps now, with 1.24.0.

Tiers are retired. Version 1.24.0 was the last one that read the `tier` in `library.json`. Later versions do not choose rules by it: they run the 13 core rules, and the house rules your plugin asks for. This page moves a plugin over in four steps. It takes about ten minutes.

**If your check changed when you updated,** one of these four things happened:

- **It runs fewer rules.** Your tier used to switch house rules on. Steps 1 and 2 keep the ones you want.
- **It fails on a house rule.** Your plugin declared a low tier and also asked for house rules above it. The tier used to turn those errors into notes, and now they count. Fix what the rule found, or set that rule to `"warn"` in `askit.config.json`.
- **It stops with exit code 2.** A setting in `askit.config.json` has a value the check does not know. The message names it. Before, that was only a warning.
- **It warns where it used to fail.** A skill whose name differs from its folder name (`U4`) fails the check only if you ask for that. Step 2 shows how.

After the move, the check runs the 13 core rules, plus the house rules you name. [The rules](../reference/rules.md) lists all of them.

## 1. Choose the house rules to keep

Your tier used to switch on a group of house rules. Most plugins need only a few of them. Keep a rule when all three of these are true:

- Your plugin contains the thing the rule protects.
- Your plugin passes the rule today.
- The rule catches a broken reference or a stale file, and not a matter of style.

These are common choices:

| If your plugin has | Keep |
| --- | --- |
| A generated `INDEX.md` | `G4` |
| A component list in `library.json` | `S3`, and `S8` if your headers carry a status |
| Subagents that call other components | `S4` |
| Workflows | `S5` |
| A Codex manifest beside the Claude one | `S1` and `S6`, together |
| Commands | `S7` |

Keeping none is a normal choice too.

## 2. Write `askit.config.json`

Put it at the root of the plugin. This example keeps the generated index and the component list:

```json
{
  "profile": "core",
  "rules": { "U4": "error", "G4": "error", "S3": "error" }
}
```

`U4` (a skill's name equals its folder name) used to block a plugin with a tier. Under the core rules it only warns. Set it to `error` to keep it blocking.

If a teammate still runs version 1.23.0 or older, write `"profile": "plain-plugin"`. It means the same thing, and older versions do not know the name `core`.

## 3. Remove the tier

- Delete the `tier` line from `library.json`, and from each entry under `components`.
- Delete `tier` from the `metadata` block of your components, if they have it.
- Correct every setting in `askit.config.json` that the check warns about. While the `tier` was there, some mistakes got only a warning, and 1.24.0 says nothing about a few of them, such as a misspelled key. Without it, they stop the run with exit code 2.
- Leave `standard` as it is, or raise it on purpose. The check does not need a newer edition to work without a tier. An old edition can hold findings back, and then the check prints a line that starts with `Standard debt`. Those findings fail the check once you raise `standard`, so fix them first.
- Regenerate the files that repeat the tier or the edition, if your plugin has them:

```bash
npx agent-skills-toolkit gen-index . --write                      # INDEX.md
npx agent-skills-toolkit gen-manifest . --write --target=resolved # manifest.generated.json
```

The Claude and Codex manifests contain neither, so they stay as they are.

Then replace the badge or sentence in your README that names a level. One factual sentence is enough: "Checked in CI by agent-skills-toolkit, 0 errors."

Search your other docs as well, for a level name and for sentences that say a rule blocks a pull request. A house rule you did not keep no longer runs, so such a sentence is not true any more.

## 4. Run the check

```bash
npx agent-skills-toolkit check .
```

The last lines name the rules that ran:

```text
Pass: 13 core rules, and 2 house rules this plugin chose. 20 house rules not run.

0 error(s), 0 warning(s).
```

Check that the number of house rules is the number you chose. If a rule ID or a setting is misspelled, the run stops with exit code 2 and names it.

## In CI

The GitHub Action has a `result` output (`pass`, `fail` or `could-not-run`). Use it instead of `tier`, which now reads `none` for every plugin. A step that runs `npx agent-skills-toolkit check .` needs no change, because its exit code is still 0 for a pass and 1 for a failure.
