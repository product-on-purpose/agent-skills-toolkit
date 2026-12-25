---
title: Start a plugin and pass the check
description: Scaffold a plugin from scratch, add a skill, and pass the core rules with the deterministic check.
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

> If you have an **existing** skills repo instead of a blank slate, use `askit-migrate`, not `askit-init-plugin`. It assesses what you already have, writes the minimal manifest, and produces a staged plan to conformance.

## Step 2 - Look at `library.json`, the file that makes it a plugin

Open the `library.json` the scaffold wrote. The seed looks like this:

```json
{
  "name": "replace-with-plugin-name",
  "version": "0.1.0",
  "description": "REPLACE - what this plugin does and when to use it, with concrete trigger keywords.",
  "standard": "0.18"
}
```

This single file is the difference between a reusable folder and a plugin. The Standard requires four fields:

- **`name`** - kebab-case, and it equals the plugin's directory name.
- **`version`** - the one plugin version, as semver (`0.1.0` is a fine starting point). This is the version the whole plugin carries.
- **`description`** - what the plugin is and when to use it. Same quality bar a skill description must meet (you will meet that bar again in Step 4).
- **`standard`** - which version of the Standard you are targeting, so tooling validates you against the right ruleset.

Replace the placeholder `name` and `description` with your real ones. `name` must match your plugin folder. The `interview` mode usually fills `name` and `description` for you; confirm they are real and not still placeholders.

You may see a `tier` field in older plugins. The tiers are retired, so leave it out. [Drop the tier](../how-to/drop-the-tier.md) explains what replaced it.

`library.json` is the **single source of truth** for the plugin's cross-agent metadata. The scaffold also wrote a minimal `.claude-plugin/plugin.json` next to it (`name`, `version`, `description` only) - just enough for Claude Code, and Codex since 0.146.0, to recognize the folder as an installable plugin. When you fill in `library.json`'s `name`/`description`, fill the same values into `.claude-plugin/plugin.json`, or `U8` (manifest-drift) flags the mismatch. When you want the plugin on more than one agent, you declare `agent-targets`, and BOTH agent-native manifests (Claude's `.claude-plugin/plugin.json`, Codex's `.codex-plugin/plugin.json`) are fully *regenerated* from `library.json` - carrying `author`, `homepage`, `keywords`, and a component-path pointer per target. That is a later step; the one minimal file you have now is enough here.

**Two honest, different states of `claude plugin validate --strict`, not a bug.** If you answered `interview` mode's author question, `.claude-plugin/plugin.json` also carries a real `author` object, and `--strict` passes with zero warnings. If you skipped it (or used `questionnaire`/`hybrid` mode, which do not ask yet), the manifest stays exactly as minimal as the raw template, and `--strict` warns: `No author information provided`. That warning is correct, not a defect - a manifest with no author genuinely has none to declare, and the toolkit will never write a placeholder one just to silence the warning (the same reasoning `U5`'s description-quality check already applies to a description that just says "TODO"). Plain `claude plugin validate` (no `--strict`) passes either way; the gate (`npx agent-skills-toolkit .`) is unaffected either way too, since it does not read `author` at all.

## Step 3 - Look at the root `AGENTS.md`

The scaffold also wrote an `AGENTS.md` at the plugin root. Open it. The Standard asks every plugin for one.

`AGENTS.md` is the agent navigation entrypoint - the first thing an agent reads. It is the agent-facing counterpart to the human-facing `INDEX.md`. The seed version has placeholder sections for what the plugin is and a Components list. You do not have to perfect it now; you will point it at your first skill in Step 5. Both Claude Code and Codex read the same root `AGENTS.md`, which is part of what keeps a plugin portable.

## Step 4 - Add your first skill

Now add a real capability. Invoke **`askit-build-skill`** (or run the `/askit-build-skill` command) and tell it what the skill should do. Ask for **create** mode to scaffold a new skill directory.

A skill is one `SKILL.md` inside a directory named for the skill, optionally with `references/`, `scripts/`, and `assets/`. As you author it, keep three rules in mind:

- **`U3` - frontmatter is valid.** The `SKILL.md` frontmatter must parse and carry a `name` (1-64 chars, lowercase `a-z`/`0-9`/`-`, no leading, trailing, or consecutive hyphens) and a `description` (1-1024 chars).
- **`U4` - name equals directory.** The frontmatter `name` must equal the skill's directory name. If you put `name: format-invoice` in `skills/format-invoice/SKILL.md`, you are good; a mismatch is a warning.
- **`U5` - the description clears the quality bar.** This is the one signal an agent uses to decide whether your skill is relevant, so it has its own rule. It is a house rule, so it runs only when you switch it on. State **what** the skill does (an action) **and when** to use it (the trigger condition), with concrete keywords a user would actually say. Avoid vague verbs like "helps with" or "handles." Once it is switched on, the check scores the description from 0 to 1 and emits a **warning** below 0.7, because description quality is a judgment call. A good description is the difference between a skill that fires and one that sits unused. `askit-build-skill` is built to clear this bar; let it help.

A description that passes reads like an action plus a trigger, for example: "Converts a CSV of invoices into a formatted summary table. Use when the user pastes raw invoice rows and asks for a clean total or breakdown." It says what, says when, and names words a real request would contain.

To have the check stop on a wrong name, and score your descriptions on every run, put this in `askit.config.json` next to `library.json`:

```json
{
  "profile": "core",
  "rules": { "U4": "error", "U5": "warn" }
}
```

You can leave this file out. The output shown in Step 6 is for a plugin without it.

Add a second skill the same way if you like. Two small, focused skills make a better plugin than one sprawling one - and "each component does one thing" is the first principle of the Standard.

## Step 5 - Point `AGENTS.md` at what you built

Go back to `AGENTS.md` and replace the placeholder "what this is" line with a real sentence, and list your new skill(s) under Components. If you would rather not hand-edit it, ask the **`askit-build-agents-md`** skill to author or sync it against the components now on disk.

Two more rules look at what you just wrote:

- **`U6` - reference links resolve.** Any relative markdown link in a `SKILL.md` body or its `references/` files must point at a file that actually exists. A copied `../../` prefix that no longer resolves is an error. (External `http(s)` links and `#anchors` are not checked.)
- **`U7` - instruction budget.** Frontier models reliably follow on the order of 150 to 200 instructions, so context is scarce. If a `SKILL.md` body runs past about 500 lines, the gate warns you to move deep content into `references/` (progressive disclosure - load detail on demand, not up front).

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

`Pass` means that no rule that ran found anything. The rest of the line says which rules ran, so you always know what the result covers. The script also exits with code `0`, which is what lets it gate a commit or a CI run later.

If you want the same result as structured data for tooling, ask for JSON:

```bash
npx agent-skills-toolkit evaluate . --json
```

In it, `result` is `"pass"`, `"fail"` or `"could-not-run"`, and `verdict` is the line you just read. Every finding is listed under `findings`.

## Step 7 - Read and clear any findings

If the check is not clean yet, it tells you precisely what to fix. Each finding names its severity, the check, the requirement ID, the message, and the offending file:

```
  [error/objective] reference-links (U6): reference link "references/layout.md" does not resolve (resolves relative to the containing file).  -> skills/format-invoice/SKILL.md
```

Two rules make this easy to triage:

- An **error** must be fixed to pass; the check fails on any error and exits non-zero.
- A **warning** is surfaced but does not block. The result then reads `Pass with warnings`. The `U7` budget is one of these: you can pass with it present, but clearing it makes a genuinely better plugin.

Work the list top to bottom. Other rules you might meet here:

- **`U8`** flags a plugin with no skills yet (a warning - a check is only meaningful once skills exist) and native-manifest drift: the `name`/`version` you typed into `library.json` and `.claude-plugin/plugin.json` must agree word for word, or U8 warns (name drift) or errors (version drift).
- **`U9`** wants any `package.json` version to agree with `library.json` - they must not disagree about the most basic fact of the plugin.
- **`U11`** validates MCP server entries if you ship any, and refuses committed secrets. No MCP server, nothing to check.

Re-run the check after each fix. When it prints `Pass` with `0 error(s)`, you have a sound plugin.

## Look further, if you want to

The house rules are this toolkit's own conventions. `U5`, the score for your skill descriptions, is one of them, and it is worth a look before you publish. Run them all once:

```bash
npx agent-skills-toolkit . --profile house
```

Expect findings: many of these rules ask for things a new plugin does not have. Treat the list as ideas. When you want one of the rules to run every time, name it in `askit.config.json`, as [the rules](../reference/rules.md#switch-on-house-rules) shows.

## What you built

You scaffolded a plugin, gave it the `library.json` manifest that makes it a release unit, added at least one valid skill with a description that earns its keep, kept the `AGENTS.md` entrypoint honest, and checked the whole thing with a deterministic gate that any CI can run. The same files install and behave the same way on Claude Code, Codex, and the wider agentskills.io ecosystem. Write once, run anywhere.

## Where to go next

- **Work on more than one agent** - declare `agent-targets`, and generate the manifest each agent needs. Start with [Emit for multiple agents](../how-to/emit-for-multiple-agents.md).
- **Check every change automatically** - see [Run the gate in GitHub Actions](../how-to/run-the-gate-in-github-actions.md).
- **Keep building components** - the `askit-build-*` family scaffolds every component type to the Standard; `askit-evaluate` (or `npx agent-skills-toolkit .`) tells you, at any point, whether the plugin passes and exactly what to fix.
