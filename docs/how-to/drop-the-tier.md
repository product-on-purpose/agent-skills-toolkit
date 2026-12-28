---
title: "Drop the tier"
description: "Move a plugin from a Bronze, Silver or Gold tier to the core rules plus the house rules it needs."
audience: both
level: beginner
---

# How to drop the tier

Tiers are retired. Version 1.24.0 was the last one that chose rules by the `tier` in `library.json`. Version 2.0.0 and later do not choose rules by it: they run the 13 core rules, and the house rules your plugin asks for. This page moves a plugin over in four steps. It takes about ten minutes.

**If your check changed when you updated,** one of these four things happened:

- **It runs fewer rules.** Your tier used to switch house rules on. Steps 1 and 2 keep the ones you want.
- **It fails on a house rule.** Your plugin declared a low tier and also asked for house rules above it. The tier used to turn those errors into notes, and now they count. Fix what the rule found, or set that rule to `"warn"` in `askit.config.json`.
- **It stops with exit code 2.** A setting in `askit.config.json` has a value the check does not know. The message names it. Before, that was only a warning.
- **It warns where it used to fail.** U4 (name matches folder) fails the check only if you ask for that. Step 2 shows how.

After the move, the check runs the 13 core rules, plus the house rules you name. [The rules](../reference/rules.md) lists all of them.

## 1. Choose the house rules to keep

Your tier used to switch on a group of house rules. Most plugins need only a few of them. Keep a rule when all three of these are true:

- Your plugin contains the thing the rule protects.
- Your plugin passes the rule today.
- The rule catches a broken reference or a stale file, and not a matter of style.

[The table in Add house rules](add-house-rules.md#2-choose-the-ones-that-help) names the rules that fit each kind of plugin. For example, a plugin with a generated `INDEX.md` and a component list keeps G4 (index current) and S3 (component list).

To see which house rules your plugin passes today, run `npx agent-skills-toolkit check . --profile house`. A rule without a finding passes, or has nothing to look at. A rule that your `askit.config.json` sets to `off` does not run, even with this flag.

Keeping none is a normal choice too.

## 2. Write `askit.config.json`

Put it at the root of the plugin. If you have the file already and you do not want every house rule, edit it. Set `profile` to `core`, and remove each entry under `rules` that switches on a house rule that you do not want to keep. This example keeps the generated index and the component list:

```json
{
  "profile": "core",
  "rules": { "U4": "error", "G4": "error", "S3": "error" }
}
```

U4 (name matches folder) used to block a plugin with a tier. Under the core rules it only warns. Set it to `error` to keep it blocking.

If a teammate still runs version 1.23.0 or older, write `"profile": "plain-plugin"`. It means the same thing, and older versions do not know the name `core`.

## 3. Remove the tier

- Delete the `tier` line from `library.json`, and from each entry under `components`.
- Delete `tier` from the `metadata` block of your components, if they have it.
- Correct every setting in `askit.config.json` that the check warns about. While the `tier` was there, some mistakes got only a warning, and 1.24.0 says nothing about a few of them, such as a misspelled key. Without it, they stop the run with exit code 2.
- Leave your waivers (`suppressions` in `askit.config.json`) as they are. A waiver that quotes a message from 1.24.0 or older still matches, although some messages no longer name a level. To make that work, the check also compares each message without words such as ` at Gold`. In a rare case this covers one more finding: a waiver for a broken link to `Guide.md` also covers a broken link to a file named `Guide at Gold.md`.
- Leave `standard` as it is, or raise it on purpose. The check does not need a newer edition to work without a tier. An old edition can hold findings back, and then the check prints a line that starts with `Standard debt`. Those findings fail the check once you raise `standard`, so fix them first.
- Regenerate the files that repeat the tier or the edition, if your plugin has them. `gen-index` replaces the whole `INDEX.md`. Run it without `--write` first, which only prints the new text, and compare it with your file. If somebody wrote yours by hand, correct the line about the tier yourself, and leave out that command.

```bash
npx agent-skills-toolkit gen-index . --write                      # INDEX.md
npx agent-skills-toolkit gen-manifest . --write --target=resolved # manifest.generated.json
```

Do this even if the check passes. Version 2.0.0 and later accept an `INDEX.md` that still has the old tier line, so no rule reminds you of it.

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

Check that the number of house rules is the number you chose. If it is higher, an older entry under `rules` or the profile still switches a rule on. If a rule ID or a setting is misspelled, the run stops with exit code 2 and names it.

## In CI

The GitHub Action has a `result` output (`pass`, `fail` or `could-not-run`). It replaces the `tier` output, which version 2.0.0 no longer has. A workflow that still reads `tier` gets an empty text, and GitHub reports no error.

A step that runs `npx agent-skills-toolkit check .` needs no change, because its exit code is still 0 for a pass and 1 for a failure. A step that runs `tier-report` exits with 2 in version 2.0.0 and later. Run `check` in its place. For a plugin with a `tier`, `tier-report` ended with 0 whatever it found. `check` ends with 1 for a failure and with 2 when it could not run, so a step that only makes a report has to allow those codes.

## See also

- [Add house rules](add-house-rules.md) - choosing more rules later, and trying them first.
- [The rules](../reference/rules.md) - every rule, what it looks at and how to fix it.
- [Gate configuration](../reference/gate-config.md) - every setting of `askit.config.json`.
