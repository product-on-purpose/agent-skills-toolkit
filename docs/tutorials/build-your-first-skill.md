---
title: Build your first skill
description: Follow a guided lesson that turns an idea into a valid agentskills.io skill with askit-build-skill, and check it at the end
audience: both
level: beginner
---

# Build your first skill

This is a guided lesson with a guaranteed outcome. By the end you will have authored a real agentskills.io skill - a `SKILL.md` with valid frontmatter and a description that says what the skill does and when to use it - and watched it come back clean from the validator. That skill is the first piece of a plugin you can grow.

You do not need to know the Standard to follow along. You will pick up just enough of it as you go. The whole lesson takes about ten minutes.

## What you will build

You will build one skill that turns a rough meeting note into a short, structured summary. The topic does not matter much - it is small on purpose, so the focus stays on the shape of a skill, not the cleverness of its content. If you would rather build something else, swap in your own idea; every step below still applies.

When you finish you will have a directory like this:

```
skills/summarize-meeting-notes/
  SKILL.md
```

That `SKILL.md` is the whole skill. Everything else a skill can carry - reference files, scripts, examples - is optional, and you will add none of it today.

## Before you start

You need two things:

- The toolkit installed, so the `askit-build-skill` skill is available to your agent. If you have not installed it yet, follow [Install](../../README.md#install), then come back.
- A place to work. Any directory will do for this lesson. You do not need a full plugin around the skill - a skill works on its own (that is the toolkit's "a la carte" principle), and the validator can check a lone skill directory.

That second point is worth holding onto. You are building one component. A *plugin* (a release unit with a manifest and a version) comes later, in the next tutorial. Today's job is the atom: a single, well-formed skill.

## Step 1: Have the idea, in three parts

An agent finds a skill by its `description`. In Step 5 you will also measure it, with U5 (description score). U5 is a house rule, which means that it runs only when you ask for it. So before you write anything, get clear on three things. Write them down in plain words:

1. **What it does.** The action and the output. "Summarizes a meeting note into a short structured digest."
2. **When to use it.** The trigger condition - the moment an agent should reach for this skill. "When the user pastes raw meeting notes and wants them condensed."
3. **A few trigger keywords.** The actual words a person would say. "meeting notes, summary, recap, action items."

These three parts are not busywork. They become the description, and the description is the one signal an agent uses to decide whether your skill is relevant. A vague description ("helps with meetings") gets a low score, and a specific one gets a high score. You will see exactly why in Step 4.

## Step 2: Invoke askit-build-skill in create mode

Now hand those three parts to the toolkit. Ask your agent:

> Build a new skill called `summarize-meeting-notes`. It summarizes a raw meeting note into a short structured digest. Use it when the user pastes meeting notes and wants them condensed. Trigger keywords: meeting notes, summary, recap, action items.

That invokes `askit-build-skill` in **create mode**. (You can also run the `/askit-build-skill` command, or just say "create a skill" and answer the short interview it gives you.) Because you supplied the name, the what, the when, and the keywords up front, it can skip the interview and go straight to scaffolding.

What create mode does, concretely:

- Makes the directory `skills/summarize-meeting-notes/`.
- Copies the skill template into `skills/summarize-meeting-notes/SKILL.md`.
- Fills the frontmatter: a `name` equal to the directory, and a `description` built from your three parts.

## Step 3: Read what it produced

Open `skills/summarize-meeting-notes/SKILL.md`. You should see something close to this:

```markdown
---
name: summarize-meeting-notes
description: Summarizes a raw meeting note into a short structured digest. Use when the user pastes meeting notes and wants them condensed into a recap with action items.
metadata:
  version: 0.1.0
---

# summarize-meeting-notes

## Purpose
One paragraph: what this skill does for the agent.

## When to use
The trigger conditions, mirroring the description.

## Steps
1. First step.
2. Second step.

## References
Move deep content into references/ and link it here so this file stays within the instruction budget.
```

Two details in that frontmatter are doing real work, and they map directly to validator rules:

- **`name` equals the directory name.** The skill lives in `skills/summarize-meeting-notes/`, and the frontmatter `name` is `summarize-meeting-notes`. U4 (name matches folder) checks that they match. It warns when they differ, and it fails them under `--profile house`. It is how an agent and the tooling agree on what to call the skill.
- **The `description` states what AND when, with keywords.** This is the line that U5 scores. Notice it leads with an action verb ("Summarizes"), names a trigger ("Use when ..."), and uses words a person would actually say ("meeting notes", "recap", "action items").

Fill in the body - Purpose, When to use, Steps - with your actual instructions to the agent. Keep it short; a skill body should stay well under the instruction budget, and anything long belongs in a `references/` file loaded on demand. For this lesson, a few honest sentences in each section is plenty.

## Step 4: Why the description bar exists

Before you validate, it is worth understanding the one check that trips up most newcomers, because once you see it you will never write a weak description again.

U5 scores your description from 0 to 1 and warns below **0.7**. The score only looks at words, so it cannot tell whether the description is true. It rewards exactly the three parts from Step 1:

- It looks for an **action verb** (creates, summarizes, validates, builds, and so on). "Summarizes ..." gives that signal.
- It looks for a **when clause** (phrases like "use when", "when the user", "when you need"). "Use when the user pastes ..." gives that one.
- It rewards **third-person** phrasing and penalizes vague anti-patterns like "helps with" or "handles".

So "Helps with meetings" scores low - no clear action, no trigger, an anti-pattern verb. "Summarizes a raw meeting note ... Use when the user pastes meeting notes ..." scores high. The bar is not arbitrary; it is protecting the only thing an agent reads when it decides whether to fire your skill.

If your description ever scores below the bar, the fix is mechanical: name the action, name the trigger, add the words a user would say. That is `improve` mode's whole job, which you will meet next.

## Step 5: Validate the skill

Now prove it. From your working directory, run the validator against just this skill:

```bash
npx agent-skills-toolkit evaluate skills/summarize-meeting-notes --profile house
```

(This is the same engine the `askit-evaluate` skill runs for you; you can also just ask your agent to "evaluate this skill.") You get a list of per-rule findings and a result. A lone skill directory is checked on its own, so only the rules that apply to a single skill run. The flag `--profile house` adds this toolkit's own rules. For a single skill, that is U5.

This is what you are looking for:

```
Evaluating (component): skills/summarize-meeting-notes
Pass: 4 core rules for a single skill, and 1 house rule this run chose. No Standard edition claimed.
0 error(s), 0 warning(s).
```

If you see findings, read each one - it names the file and the fix. To see one, shorten the description to "Helps with meetings." and run the command again:

```
Evaluating (component): skills/summarize-meeting-notes
  [warn] U5: description scores 0.00 (< 0.7); state what it does AND when to use it, with concrete trigger keywords (Standard sec 8.1).  -> SKILL.md
Pass with warnings: 4 core rules for a single skill, and 1 house rule this run chose. No Standard edition claimed.
0 error(s), 1 warning(s).
```

A low score is a `warn`: tighten the description per Step 4. A name that differs from the directory is an `error` in this run: make the frontmatter `name` match. Re-run `evaluate` after each change until it is clean. That create -> evaluate -> improve loop is the core rhythm of authoring; you can ask `askit-build-skill` in **improve mode** to read the report and apply the fixes for you.

## What you have now

Your skill now:

- **Parses and self-describes.** It has valid frontmatter, a name that matches its directory, and a description with a good score.
- **Runs unchanged on any compliant agent.** It is a portable agentskills.io skill, so the same `SKILL.md` works on Claude Code, Codex, and the wider agentskills.io ecosystem.
- **Passes the rules that apply to a single skill.** Put it into a plugin, and the check of the plugin runs the core rules on it again.

A pass covers the rules that ran. It does not say that the skill gives good answers, so try it on a real meeting note.

## What you learned

- A skill is a directory whose `name` equals its frontmatter `name`, holding one `SKILL.md`. That is the atom.
- The `description` is what an agent reads to decide whether to use the skill. U5 scores it when you ask for that rule. State **what** it does and **when** to use it, with concrete trigger keywords.
- `askit-build-skill` scaffolds the skill in create mode from a template; the validator (`evaluate`, the engine behind `askit-evaluate`) reports per-rule findings; improve mode fixes what the validator flags. Create, evaluate, improve - repeat until clean.
- A single skill is assessed on its own. A plugin adds a manifest and a version, which is where you are headed next.

## Next: turn this skill into a plugin

A clean skill is a great start, but on its own it is still a loose component. To make it a *plugin*, which is a release unit with a manifest and a version, continue with the next lesson:

- [Start a plugin and pass the check](start-a-plugin.md) - scaffold a plugin around this skill, add the `library.json` manifest and a root `AGENTS.md`, and run the check to see it report Pass.

If you want the terse, reference version of the loop you just learned, see the how-to [Build and evaluate a skill](../how-to/build-and-evaluate-a-skill.md). To see what the check looks for, read [Core rules and house rules](../explanation/core-and-house-rules.md).
