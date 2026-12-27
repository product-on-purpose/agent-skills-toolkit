---
title: Start a plugin and pass the check
description: Scaffold a plugin from scratch, add a skill, and pass the check.
audience: both
level: beginner
---

# Start a plugin and pass the check

This is a hands-on tutorial. By the end you will have a real plugin on disk, one or two working skills inside it, and a check that says `Pass` with zero errors.

You do not need to memorize the Standard first. You will meet each rule at the moment it matters, as the tooling brings it up. [The rules](../reference/rules.md) lists all of them, if you want to look ahead.

## What you are building

A folder full of `SKILL.md` files is just **loose components**. The skills may work fine one at a time, but the collection is not yet a plugin: nothing names it, versions it, or lets tooling check it as a whole. The plugin you build here:

- carries a `library.json` manifest, so it is a release unit with a version, not just a directory;
- contains valid, agentskills.io-compliant skills whose descriptions say what they do and when to use them;
- ships a root `AGENTS.md` so an agent knows how to navigate it;
- ships a minimal `.claude-plugin/plugin.json`, so Claude Code (and, since Codex 0.146.0, Codex too) actually recognizes it as an installable plugin;
- runs **unchanged** on Claude Code, Codex, and the broader agentskills.io ecosystem at once.

A note on terminology, kept strict throughout: a *component* (a skill, command, subagent, and so on) is the unit of reuse; a *plugin* is the unit of release that carries the one version. *Core rules* run for every plugin; *house rules* are this toolkit's own conventions, and they run only when you ask for them.

## Before you start

You need:

- The toolkit installed (see [Install](https://product-on-purpose.github.io/agent-skills-toolkit/)), so the `askit-` skills are available to your agent.
- **Node 22.12 or newer** to run the gate directly. Check with `node --version`. The validators have a single runtime dependency (a YAML parser); they run anywhere Node does.

You can do all of this by talking to your agent. The direct `npx agent-skills-toolkit .` commands are shown so you can see the same gate the skill runs and, later, wire it into CI.

## Step 1 - Scaffold the plugin

Start a new plugin from scratch by invoking the **`askit-init-plugin`** skill. Just ask your agent something like "start a new plugin with askit-init-plugin." It onboards you in one of three modes:

- **interview** - it asks you a few questions live (theme and scope, target agents, first components, and an optional author), then scaffolds.
- **questionnaire** - it hands you a structured template to fill in async, then processes your answers. (It does not yet ask for an author; see the note below.)
- **hybrid** - it pre-fills that questionnaire with suggestions drawn from your conversation, leaving you to correct it. (Same author gap as questionnaire mode.)

Pick **interview** for your first plugin; it is the fastest when you can answer on the spot. Tell it a name and a one-line purpose. If it asks for an author, answering it now (a name is enough; url/email are optional) is what gets you a fully clean `claude plugin validate --strict`, not just an installable plugin - see Step 2.

What you get is a **seed** copied from the toolkit's `templates/seed-plugin/`: a `library.json` with its four required fields, a root `AGENTS.md`, a minimal `.claude-plugin/plugin.json` (`name`, `version`, `description` only, plus `author` if you supplied one), and README and CHANGELOG starters. It passes the check, and it installs, from the very first commit, by design.

> If you have an **existing** skills repo instead of a blank slate, use `askit-migrate`, not `askit-init-plugin`. It assesses what you already have, plans the work in order, and writes the few files that adoption needs.

Check it right away, from the new folder:

```bash
npx agent-skills-toolkit .
```

The last lines say `Pass` and `0 error(s), 0 warning(s).` From here on, you know that a finding comes from something you changed.

## Step 2 - Look at `library.json`, the file that makes it a plugin

Open the `library.json` the scaffold wrote. The seed looks like this:

```json
{
  "name": "replace-with-plugin-name",
  "version": "0.1.0",
  "description": "REPLACE - what this plugin does and when to use it, with concrete trigger keywords.",
  "standard": "0.19"
}
```

This single file is the difference between a reusable folder and a plugin. It has four required fields:

- **`name`** - kebab-case, and it equals the plugin's directory name.
- **`version`** - the one plugin version, as semver (`0.1.0` is a fine starting point). This is the version the whole plugin carries.
- **`description`** - what the plugin is and when to use it. Step 4 shows how to write a good one.
- **`standard`** - which edition of the Standard you are targeting. A rule that is newer than this edition only warns.

Replace the placeholder `name` and `description` with your real ones. `name` must match your plugin folder. The `interview` mode usually fills `name` and `description` for you. Confirm that they are real, because the check does not notice a placeholder.

You may see a `tier` field in older plugins. The tiers are retired, so leave it out. [Drop the tier](../how-to/drop-the-tier.md) explains what replaced it.

`library.json` is the **single source of truth** for the plugin's cross-agent metadata. The scaffold also wrote a minimal `.claude-plugin/plugin.json` next to it (`name`, `version`, `description` only) - just enough for Claude Code, and Codex since 0.146.0, to recognize the folder as an installable plugin. When you fill in `library.json`'s `name`/`description`, fill the same values into `.claude-plugin/plugin.json`. U8 (manifests agree) reports a `name` or a `version` that differs.

When you want the plugin on more than one agent, both native manifests are generated from `library.json`. That is a later step, and [Emit for multiple agents](../how-to/emit-for-multiple-agents.md) shows it. The one small file you have now is enough here.

**Claude Code has a check of its own.** Run `claude plugin validate .` to see whether it accepts the plugin.

- Without an author, it passes with one warning: `No author information provided`. With `--strict`, that warning makes it fail. The warning is right, because the toolkit never writes a made-up author.
- With an author in `.claude-plugin/plugin.json`, it passes with `--strict` too.

The command also lists what the plugin directory would ask for, such as a license. That list does not change its result. The toolkit's own check does not read the author.

## Step 3 - Look at the root `AGENTS.md`

The scaffold also wrote an `AGENTS.md` at the plugin root. Open it. U2 (root agent guide), a house rule, asks for this file, and it is useful without the rule too.

`AGENTS.md` is the agent navigation entrypoint - the first thing an agent reads. It is the agent-facing counterpart to the human-facing `INDEX.md`. The seed version has placeholder sections for what the plugin is and a Components list. You do not have to perfect it now; you will point it at your first skill in Step 5. Both Claude Code and Codex read the same root `AGENTS.md`, which is part of what keeps a plugin portable.

## Step 4 - Add your first skill

Now add a real capability. Invoke **`askit-build-skill`** (or run the `/askit-build-skill` command) and tell it what the skill should do. Ask for **create** mode to scaffold a new skill directory.

A skill is one `SKILL.md` inside a directory named for the skill, optionally with `references/`, `scripts/`, and `assets/`. As you author it, keep three rules in mind:

- **U3 (valid header).** The `SKILL.md` frontmatter must parse and carry a `name` and a `description`. A name has 1 to 64 characters: lowercase letters, digits, and single hyphens between them. A description has 1 to 1024 characters.
- **U4 (name matches folder).** The frontmatter `name` must equal the skill's directory name. For `skills/format-invoice/SKILL.md`, that is `name: format-invoice`. A mismatch is a warning.
- **U5 (description score).** An agent reads the description to decide whether your skill is relevant. State **what** the skill does **and when** to use it, with words a user would actually say. Avoid vague verbs like "helps with" or "handles." U5 scores the description from 0 to 1 and warns below 0.7. It is a house rule, so it runs only when you switch it on.

A description that passes reads like an action plus a trigger, for example: "Converts a CSV of invoices into a formatted summary table. Use when the user pastes raw invoice rows and asks for a clean total or breakdown." It says what, says when, and names words a real request would contain.

Run `npx agent-skills-toolkit .` again. It still says `Pass`, and it has now read your skill.

You can also have the check fail on a wrong name, and score your descriptions on every run. For that, put this in `askit.config.json` next to `library.json`:

```json
{
  "profile": "core",
  "rules": { "U4": "error", "U5": "warn" }
}
```

You can leave this file out. The output shown in Step 6 is for a plugin without it. With it, the result line reads `Pass: 13 core rules, and 1 house rule this plugin chose. 21 house rules not run.`

Add a second skill the same way if you like. Two small, focused skills make a better plugin than one sprawling one - and "each component does one thing" is the first principle of the Standard.

## Step 5 - Point `AGENTS.md` at what you built

Go back to `AGENTS.md` and replace the placeholder "what this is" line with a real sentence, and list your new skill(s) under Components. If you would rather not hand-edit it, ask the **`askit-build-agents-md`** skill to author or sync it against the components now on disk.

Nothing checks the text of `AGENTS.md`, so read it through once. Two more rules look at the skill itself:

- **U6 (links resolve).** Any relative markdown link in a `SKILL.md` body or its `references/` files must point at a file that actually exists. External `http(s)` links and `#anchors` are not checked.
- **U7 (body length).** An agent loads the whole body of a skill when it uses the skill. If a `SKILL.md` body has more than 500 lines, the check warns you to move detail into `references/`, where the agent reads it only when it needs it.

## Step 6 - Run the check and read the result

Now prove it. You can do this two ways, and they run the **same checks**:

- Ask your agent to check the plugin - invoke **`askit-evaluate`**, run the **`/askit-evaluate`** command, or just say "check this plugin against the Standard." This is the friendly door.
- Run the portable script yourself from the plugin root - this is the engine, the same one that runs in CI:

```bash
npx agent-skills-toolkit .
```

When everything passes, the last lines read:

```
Pass: 13 core rules. 22 house rules not run.

0 error(s), 0 warning(s).
```

`Pass` means that no rule that ran reports an error or a warning. A finding that you waived in `askit.config.json` does not count ([Suppressions](../reference/gate-config.md#suppressions) explains how to waive one). The rest of the line says which rules ran, so you always know what the result covers. The script also exits with code `0`, which is what lets it gate a commit or a CI run later.

If you want the same result as structured data for tooling, ask for JSON:

```bash
npx agent-skills-toolkit evaluate . --json
```

In it, `result` is `"pass"`, `"fail"` or `"could-not-run"`, and `verdict` is the line you just read. The list `findings` also holds findings that do not count. A finding of a house rule that did not run has `"effectiveSeverity": "off"`. A waived finding has `"suppressed": true`.

## Step 7 - Read and clear any findings

If the check is not clean yet, it tells you precisely what to fix. Each finding names its severity, the check, the rule ID, the message, and the file. This one appears when a skill links to a file that you have not written yet:

```
  [error/objective] reference-links (U6): reference link "references/layout.md" does not resolve (resolves relative to the containing file).  -> skills/format-invoice/SKILL.md
```

Two rules make this easy to triage:

- An **error** must be fixed to pass. The check fails on any error and exits with code `1`.
- A **warning** does not block. The result then reads `Pass with warnings`. U7 (body length) is one of these: you can pass with it, but a shorter skill is usually a better one.

Work the list top to bottom. Other rules you might meet here:

- **U8 (manifests agree)** compares the `name` and the `version` in `library.json` and `.claude-plugin/plugin.json`. A different version is an error, and a different name is a warning. It also reports a file that is not valid JSON, such as one with a missing comma.
- **U9 (package version)** wants the version in `package.json` to equal the one in `library.json`, if you have such a file.
- **U11 (MCP servers)** checks the entries in `.mcp.json`, and reports a committed secret. Without that file, it has nothing to check.

Re-run the check after each fix. When it prints `Pass` with `0 error(s)`, you have a sound plugin.

## Look further, if you want to

The house rules are this toolkit's own conventions. U5, the score for your skill descriptions, is one of them, and it is worth a look before you publish. Run them all once:

```bash
npx agent-skills-toolkit . --profile house
```

Expect a `Fail`: many of these rules ask for things a new plugin does not have, such as a component list. Your plugin is still the one that passed in Step 6. Treat the list as ideas. If it has no U5 finding, your descriptions have a good score. The exception is a line with `NOT SCORED`: it counts the descriptions that U5 could not read as English.

When you want some of the rules to run every time, follow [Add house rules](../how-to/add-house-rules.md).

## What you built

You scaffolded a plugin, gave it the `library.json` manifest that makes it a release unit, added at least one valid skill with a description that says what it does and when to use it, described it in `AGENTS.md`, and checked all of it with a command that any CI can run. The skill uses the open agentskills.io format, so Claude Code, Codex and other agents that support the format can read it.

## Where to go next

- **Work on more than one agent** - declare `agent-targets`, and generate the manifest each agent needs. Start with [Emit for multiple agents](../how-to/emit-for-multiple-agents.md).
- **Keep more things checked** - switch on the house rules that fit your plugin. See [Add house rules](../how-to/add-house-rules.md).
- **Check every change automatically** - see [Run the gate in GitHub Actions](../how-to/run-the-gate-in-github-actions.md).
- **Keep building components** - the `askit-build-*` family scaffolds every component type to the Standard; `askit-evaluate` (or `npx agent-skills-toolkit .`) tells you, at any point, whether the plugin passes and exactly what to fix.
