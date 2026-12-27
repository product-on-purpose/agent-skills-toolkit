---
title: "Core rules and house rules"
description: "Why 13 rules run for every plugin and 22 only on request, and what a result does and does not say."
audience: both
level: beginner
tags: [rules, core-rules, house-rules, result, conformance]
---

# Core rules and house rules

> **Three depths below.** Stop at whichever one answers your question.

---

## GLANCE (60 seconds)

This page is for anyone who has just read a result of the check, or who is about to run it. It explains which rules ran, why those rules, and what the answer is worth.

The check reads a Claude Code or Codex plugin and compares it with a written list of 35 rules. The list is part of [the Standard](../../STANDARD.md), and the rules come in two kinds.

- **The 13 core rules ask whether the plugin works.** They run for every plugin.
- **The 22 house rules are this toolkit's own conventions.** No runtime enforces them, so they run only when somebody asks for them.

Every run states one result and names the rules behind it. This one comes from a small plugin with one skill:

```text
Pass: 13 core rules. 22 house rules not run.
```

Read that line literally. The 13 core rules ran and found nothing, neither an error nor a warning. The 22 house rules did not run, so the check says nothing about them. The line also does not say that the skills are good, because no rule can see that.

---

## FULL (5 minutes)

### What makes a rule a core rule

A core rule finds something that is a problem in any plugin, whoever wrote it. Each core rule rests on one of two grounds:

- **A plain defect.** A link to a file that does not exist is broken, whatever you think of the plugin. `U6` (links resolve) finds it.
- **The documentation of a runtime.** Claude Code, Codex or the agentskills.io format rules something out or advises against it. For example, Claude Code refuses three settings on an agent that a plugin ships. `U14` (refused agent fields) finds them.

Most of these problems are silent. The agent works on without the file it needed, or the setting has no effect, and nobody tells the author. That is why the core rules run by default.

It is also why you can run them on a plugin that is not yours. Its maintainer can look at the finding and see the problem, without adopting anything from this project.

Some core rules only warn. `U7` (body length) is one of them, because a long skill still loads. [The rules](../reference/rules.md) lists every rule with its ground, its effect and its fix.

### Why the house rules are a choice

A house rule asks for something that this project finds useful, such as release notes or a README in each folder. A plugin without them still works.

If the check asked every plugin for all 35 rules, one broken link could hide among dozens of requests for files that nobody needs. The author could no longer see what is wrong and what is only different.

So you choose. A house rule is worth having when it protects something your plugin contains. `G4` (index current) is an example. It reports an `INDEX.md` that no longer matches the plugin. That helps a plugin with a generated index, and it gives every other plugin one more file to maintain.

You can switch on one house rule, a few, or all of them. The result then says how many ran:

```text
Pass: 13 core rules, and 2 house rules this plugin chose. 20 house rules not run.
```

Choosing none is a normal answer. [Add house rules](../how-to/add-house-rules.md) shows how to pick them and where to write them down.

### What a result says

A run ends in Pass, Pass with warnings, Fail or Could not run. Only an error makes a run fail. "Could not run" is no verdict about the plugin: there was nothing to check, or a setting has to be corrected first. [What a result means](../reference/rules.md#what-a-result-means) defines all four and their exit codes.

A result covers the rules that ran and nothing else. A rule that did not run is never counted as passed, so two passes can mean different things. Read the numbers behind the word.

A result is also not a review of the content. A skill can pass every rule and still give wrong instructions. [What this toolkit cannot do](limitations.md) lists the limits.

### What it means to conform

A pass describes one run, with the settings of that run. To **conform** describes the plugin itself, whatever the settings are. Without that difference, a plugin could switch off the rule it breaks and still call itself conforming.

A plugin conforms to the Standard when both of these are true:

- Its `library.json` names an edition of the Standard, in the field `standard`.
- No core rule reports an error at that edition.

Four things follow from this:

- **A warning does not end conformance.** Only an error does.
- **House rules do not count.** A plugin conforms or not, whether it switches on all of them or none.
- **A setting that hides an error does not count.** If you waive a core rule or lower it to a warning, the run can pass. The plugin still does not conform.
- **A plugin can conform and still fail a run.** It fails when a house rule that it chose reports an error. The `house` profile, which switches on every house rule, also makes one core rule stricter. `U4` (name matches folder) is an error there, and otherwise it only warns.

A plugin that names no edition can pass, and it claims nothing more. The result says so:

```text
Pass: 13 core rules. 22 house rules not run. No Standard edition claimed.
```

The Standard calls a plugin that conforms a **skill library**. That is a name for a property of the plugin, and not a separate thing you build.

### How a pinned edition works

The Standard changes over time, and each version of it is called an **edition**. The number in the field `standard` is the edition your plugin **pins**, which means the one it agreed to.

Without a pin, a new rule could fail a plugin that nobody has touched. With a pin, a rule that came later only warns. The same holds for a rule that became stricter later.

Here is a plugin that pins edition 0.12. It breaks `U14` (refused agent fields), and that rule came in with edition 0.13:

```text
Pass with warnings: 13 core rules. 22 house rules not run.

0 error(s), 1 warning(s).
Standard debt: 1 finding(s) held back by your pinned Standard 0.12; they become gate-failing errors at Standard 0.13.
```

The last line counts what is waiting. Those findings become errors on the day you raise the pin, and not on the day you update the toolkit. To see the effect before you decide, run the check with `--strict`, which ignores the pin.

A plugin with no pin has no such protection. Every rule that runs applies to it in full. A new plugin should pin the current edition, because it has no older work to protect.

### Where judgment stops

The check uses no AI model. The same files give the same result on every computer, which is what makes a result worth showing to somebody else. The price is that the check cannot understand what it reads.

`U5` (description score) shows where the line is. It looks for signs that a description says what a skill does and when to use it. A score made from words cannot decide whether a description is good. So `U5` is a house rule, and it only warns.

For an opinion, ask the `askit-evaluate` skill for a review. A model then reads the plugin and gives advice. The advice stands beside the result and never changes it.

---

## EXPERT (reference detail)

### Which setting wins

The settings of a run apply in a fixed order:

1. The profile chooses the rules. A setting for one rule, under `rules` in `askit.config.json`, comes on top of it.
2. The waivers apply. A **waiver** is an entry under `suppressions` that hides findings of one rule and gives the reason. It hides the findings that fit its `file` and its `message`. With neither a `file` nor a `message`, it hides every finding of that rule, also a later one.
3. In `published-verdict` mode, some of these settings are taken back, as the next section describes.
4. The pinned edition comes last.

Because the pin comes last, no setting can make a rule stricter than your edition allows. [Gate configuration](../reference/gate-config.md) describes every setting.

### When the result is about somebody else's plugin

A maintainer may waive a core rule for their own build. That is fair, because the result is for them. It is not fair in a result that others will read, because a plugin could then hide its own defects.

The mode `published-verdict` closes that gap. It ignores every setting in the plugin's own `askit.config.json` that lowers or waives a core rule. The pinned edition in `library.json` still counts, and the output names the findings that it holds back. The plugin's house rules stay its own choice. The same plugin with one waived link reads Pass in its own run and Fail in this mode. To ask only whether the core rules hold, run `npx agent-skills-toolkit check <path> --profile core --mode published-verdict`.

See [Published-verdict mode](../reference/gate-config.md#published-verdict-mode) for the details.

### Who may change a rule

Each rule states its ground in the code, as `objective`, `vendor-cited` or `house`. The first two make it a core rule. To add a rule, to make one stricter or to move it from one kind to the other, the project needs a recorded decision and a new edition of the Standard. No setting in a plugin can turn a core rule into a house rule.

### What this repository asks of itself

The toolkit is a plugin too, and it switches on every rule. Its own build runs the check on each change and stops on an error:

```text
Pass: 13 core rules, and all 22 house rules this plugin chose.
```

### What was there before

Up to version 1.24.0, the toolkit sorted its rules into three tiers, and a plugin declared the one it wanted. A tier read like a quality award, and it mixed plain defects with conventions of this project. [ADR 0067 (retire the tiers)](../internal/decisions/0067-retire-the-tiers-core-rules-for-everyone-house-rules-by-choice.md) records why they went.

If your `library.json` still has a `tier`, it chooses no rules any more. [Drop the tier](../how-to/drop-the-tier.md) shows what to put in its place. The first letter of a rule ID comes from that time. It does not tell you the kind of the rule.

---

## See also

- [The rules](../reference/rules.md) - every rule, with its ground, its effect and its fix.
- [Add house rules](../how-to/add-house-rules.md) - choose the ones that fit your plugin.
- [Gate configuration](../reference/gate-config.md) - every setting of the check.
- [What this toolkit cannot do](limitations.md) - what a result does not cover.
- [Glossary](glossary.md) - the words this page uses.
- [`STANDARD.md`](../../STANDARD.md) - the exact wording, in sections 2 and 7.7.
