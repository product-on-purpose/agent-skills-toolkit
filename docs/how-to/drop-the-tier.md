---
title: "Drop the tier"
description: "Move a plugin from a Bronze, Silver or Gold tier to the core rules plus the house rules it needs."
audience: both
level: beginner
---

# How to drop the tier

Tiers are retired. A plugin that still declares one keeps its result in this version, apart from rare cases that the [release notes](../../RELEASE-NOTES.md) list, and the next major version ignores the declaration. This page moves a plugin over in four steps. It takes about ten minutes.

After the move, the check runs the 13 core rules, plus the house rules you name. [The rules](../reference/rules.md) lists all of them.

## 1. Choose the house rules to keep

Your tier switched on a group of house rules. Most plugins need only a few of them. Keep a rule when all three of these are true:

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

`U4` (a component's name equals its folder name) blocks a plugin that declares a tier, and only warns under the core rules. Set it to `error` to keep it blocking.

If a teammate still runs version 1.23.0 or older, write `"profile": "plain-plugin"`. It means the same thing, and older versions do not know the name `core`.

## 3. Remove the tier

- Delete the `tier` line from `library.json`, and from each entry under `components`.
- Delete `tier` from the `metadata` block of your components, if they have it.
- Set `standard` to `"0.18"` or later. In that edition of the Standard, `tier` is optional.
- Regenerate the files that repeat the tier or the edition, if your plugin has them:

```bash
npx agent-skills-toolkit gen-index . --write                      # INDEX.md
npx agent-skills-toolkit gen-manifest . --write --target=resolved # manifest.generated.json
```

The Claude and Codex manifests contain neither, so they stay as they are.

Then replace the badge or sentence in your README that names a level. One factual sentence is enough: "Checked in CI by agent-skills-toolkit, 0 errors."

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

The GitHub Action has a `result` output (`pass`, `fail` or `could-not-run`). Use it instead of `tier`, which reads `none` for a plugin without a tier and goes away in the next major version. A step that runs `npx agent-skills-toolkit check .` needs no change, because its exit code is still 0 for a pass and 1 for a failure.
