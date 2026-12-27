---
title: Getting started
description: Check an existing plugin, or scaffold a new one, with the toolkit.
---

The toolkit is a Claude Code and Codex plugin. Its validation spine is plain Node (the only runtime dependency is a YAML parser), so the gate runs anywhere Node 22.12+ does.

## Install

The toolkit installs from the `product-on-purpose` marketplace:

```bash
# Add the marketplace once (by repo path)
/plugin marketplace add product-on-purpose/agent-plugins

# Install the toolkit (by marketplace identity)
/plugin install agent-skills-toolkit@product-on-purpose
```

You add the marketplace by its repo path and install the plugin by the marketplace identity (`@product-on-purpose`): the path is the address, the identity is the brand. The same package is a Codex plugin, so Codex discovers the skills from its `.codex-plugin/plugin.json`.

## Check what you have

From a plugin repo, run the conformance gate:

```bash
npx agent-skills-toolkit check .
```

It prints one result and the rules that ran. On a new copy of the toolkit's seed plugin (`templates/seed-plugin` in its repository), the end of the output reads:

```text
Pass: 13 core rules. 22 house rules not run.

0 error(s), 0 warning(s).
```

Pass and Pass with warnings exit 0, Fail exits 1, and Could not run exits 2. To run every house rule as well, add `--profile house`. To keep some of them on, see [Add house rules](../how-to/add-house-rules/). For a richer report (per-rule findings, remediation), use the `askit-evaluate` skill, which runs the same deterministic core and presents it.

## Adopt an existing repo

Point `askit-migrate` at a foreign or ad-hoc skills repo. Its `assess` mode inventories the components, runs the core rules, and lists the house rules that fit the repo. Its `plan` mode puts the steps in order, with the core rules first, and names what closes each step. Its `adopt` mode writes `library.json`. It also writes `askit.config.json` for the house rules you chose, and a root `AGENTS.md` if you want one.

## Start a new plugin

Run `askit-init-plugin` to onboard and scaffold a starting plugin that passes the core rules (interview, questionnaire, or hybrid mode), then add components with the `askit-build-*` skills and switch on house rules as you need them.

## Where the full docs live

This site is the overview. The complete reference and how-to documentation lives with the source in the [repository's `docs/` tree](https://github.com/product-on-purpose/agent-skills-toolkit/tree/main/docs), and the normative spec is [`STANDARD.md`](https://github.com/product-on-purpose/agent-skills-toolkit/blob/main/STANDARD.md).
