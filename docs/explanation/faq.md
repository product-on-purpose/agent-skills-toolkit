---
title: "Frequently asked questions"
description: "Answers common questions about the toolkit, cross-agent support, deterministic checking, and core and house rules."
audience: both
level: beginner
---

# Explanation: frequently asked questions

Short, accurate answers to the questions people ask first. For the normative
detail behind any answer, see [`STANDARD.md`](../../STANDARD.md); for what a
result means, see [core rules and house rules](core-and-house-rules.md).

## Is this Claude-only?

No. The toolkit is cross-agent: it targets **Claude Code and Codex** as
first-class, and stays compatible with the broader agentskills.io ecosystem
through the core rules on skills. You author one canonical `library.json`, and the
native per-agent manifests are generated from it, so the two agents stay in
lockstep rather than drifting into a secretly-Claude-only plugin.

Some components are agent-specific by nature, and the Standard says so plainly:
subagents, slash commands, output styles, and status lines have a Claude form
that Codex either realizes differently or does not have an equivalent for. That
is a property of the agents, not a limit of the toolkit. Skills - the portable
core - run unchanged on both.

## Do I have to run a Node command to check a plugin?

No. The everyday path is the **`askit-evaluate`** skill (or the
`/askit-evaluate` command): invoke it, or just ask your agent to "check this
plugin against the Standard," and it reports the result, the rules that ran, and
what to fix.

Under the hood the same checks are also a portable script
(`npx agent-skills-toolkit`), which is the CI engine. As the README puts it under
"why a script, not only a skill": a model can present the result, but only a
deterministic gate with a real exit code can run in CI and let a plugin prove
itself. The skill is the door; the script is the engine, and both run the same
checks. You only reach for the script directly when you want the check in CI, a
pre-commit hook, or a plain terminal.

## What is the difference between a plugin and a skill library?

They live on two different axes, and the vocabulary keeps them apart on purpose.

- A **plugin** is structure: the unit of release. It packages components, carries
  the one version, and is the thing you install. A *component* (a skill, command,
  subagent, hook, workflow, chain contract, or MCP server) is the unit of reuse
  that sits inside it.
- A **skill library** is quality: the designation for a plugin that conforms to
  the Standard. It is not a separate artifact you install. The *advanced skill
  library* of the Standard's title is a plugin that goes beyond a flat
  collection of standalone skills.

The path is **loose components into a plugin into a skill library**. The plugin
stays the same and nothing new gets created. It conforms when its `library.json`
names an edition of the Standard and no core rule reports an error at that
edition. [What it means to conform](core-and-house-rules.md#what-it-means-to-conform)
explains why that is more than one passing run.

## Why core rules and house rules?

The core rules ask whether a plugin works, whoever wrote it. There are 13 of them. Each finds a plain defect, such as a link that points to nothing, or something that the documentation of Claude Code, Codex or the agentskills.io format rules out or advises against.

The house rules are this toolkit's own conventions, and there are 22 of them. A plugin switches on the ones that protect something it has. Examples are `S3` (component list) for a plugin that keeps a component index, and `G2` (check in CI) for a plugin that wants every change checked.

Because the split is by where a rule comes from, the check can tell a maintainer what is broken without asking them to adopt anything.

## Why a deterministic check instead of an LLM judge?

Trust and CI exit codes. A deterministic Node gate produces the same result every
run and exits non-zero on a real failure, which is what lets a plugin prove itself
in CI (the house rule `G2`, check in CI). An LLM opinion cannot serve as a build gate
because it is not reproducible and has no exit code.

Judgment-based evaluation does exist in the toolkit - the behavioral and
qualitative modes of `askit-evaluate` - but it sits **beside** the gate as opt-in
evidence and never decides a pass or fail. The deterministic gate decides
conformance; the judgment layer adds color. They do not vote together.

## Does the check need the internet or a model?

No. The gate is portable Node with a single runtime dependency: a YAML parser. It
runs anywhere Node 22.12+ does, with no network call and no model invocation. That
is precisely what makes it suitable for CI and a pre-commit hook, where reaching
out to a model would be slow, costly, and non-deterministic.

The judgment-based modes are the exception by design - behavioral and qualitative
evaluation use a model - but they are opt-in and never gate a pass or fail, so the
deterministic core stays offline and model-free.

## How is this different from a per-skill linter?

A linter checks one file at a time. This gate checks the **whole plugin at
once**, and it reports one result for it. The core rules compare the manifests
with each other and with the skills on disk. The house rules can also cover the
calls between components, the CI and the release notes. Such rules only make
sense for a plugin as a whole, and a per-skill linter has no way to express them.

## Can I add house rules later?

Yes. A house rule adds a check, and it does not undo anything you did before.
List a rule under `rules` in `askit.config.json`, or set `"profile": "house"` to
run all of them. The profile also makes one core rule stricter: `U4` (name
matches folder) then fails, where it only warned before.

To see what a house rule would report before you keep it, run
`npx agent-skills-toolkit . --profile house`. [Add house rules](../how-to/add-house-rules.md)
has the steps.

## The gate says my plugin has 0 errors. Is it good?

Not necessarily. It says that no rule that ran reports an error, and a finding that
somebody waived in `askit.config.json` does not count. The gate never reads
for sense, so a plugin can pass every rule and still contain a skill
whose instructions are wrong. That boundary is deliberate and is set out in
[what this toolkit cannot do](limitations.md#1-the-gate-checks-structure-never-quality).
The judgment pass is `--report=review`, and it renders beside the verdict rather
than inside it.

## The gate reported hundreds of errors on someone else's plugin. Did I break it?

Check whether house rules ran. The result line names them. By default only the 13
core rules run, and a plugin that never adopted the Standard is asked nothing
more. House rules run when you pass `--profile house` or when the plugin's own
`askit.config.json` asks for them. Pass `--profile core` to switch off every
house rule that the plugin does not name itself. In an earlier measurement on one
real third-party target, the same tree scored **10 errors** without the house
rules and **1034** with them.

## It printed a clean pass but I do not think it read anything

Read the result line, because it names the rules that ran. When there was nothing
to check, the run does not pass. It says "found nothing to check", the result is
**Could not run**, and the exit code is 2.

A pass covers only the files that the check reads. It looks for skills in
`skills/`, and it does not see one in another folder. [What this toolkit cannot
do](limitations.md#3-known-defects-in-the-standards-own-checks) lists the gaps.
Check the folder you named, too. It stands on its own after the command, without
an option in front: `npx agent-skills-toolkit <folder>`.

## A check fired on something that is deliberately not live. Is that a bug?

Probably not, and the checks have been calibrated for exactly this. Links inside
fenced or inline code are stripped before `U6` (links resolve) scans. Mermaid
blocks that are pure `{{PLACEHOLDER}}` template slots, or commented out in HTML,
are skipped by `U12` (diagrams). If a check fires on genuinely non-live content
outside those cases, that is worth reporting: the principle is that a check
validates live content only.

## Why does the check say that my description was not scored?

Because `U5` (description score) reads English only. It does not score a
description with very few common English words, and it says so:
"1 description(s) NOT SCORED". That is the case for most descriptions in another
language. One that holds short words which English has too can still be scored.
That is not a finding, and it does not change the result. `U5` is a house rule,
so you see this only when the plugin or the run switches it on.

## Does it work on a plugin that is not JavaScript?

Yes. The Standard is about structure, not implementation language, and a plugin
whose scripts are Python is checked the same way. Two practical notes: the gate
itself needs Node to run. And `G8` (folder READMEs), a house rule, asks for a
README in the folders that it looks at. It skips tool folders such as
`__pycache__`.

## How do I check a whole marketplace at once?

Point `npx agent-skills-toolkit evaluate` at the folder that holds
`.claude-plugin/marketplace.json`. It checks each member that it can find, and
it reports what no single member can show, such as an entry that leads nowhere.
Use `evaluate` and not `check`, because `check` looks at one plugin.
[Manage several plugins](../how-to/manage-multiple-plugins.md) has the workflow.

## The Standard added a check. Does my plugin fail now?

Not if it pins an edition of the Standard, with `"standard": "<version>"` in
`library.json`. A rule that came in after that edition only warns, and so does a
rule that became stricter after it. You pick up the new requirements when you
raise the pin. To see what that would cost first, run with `--strict`, which
checks against the newest edition whatever the pin says.

A plugin without a pin has no such protection, and a new rule applies to it at
once.

## Should a brand-new plugin pin an older Standard?

No. The pin exists to protect an existing plugin from retroactive tightening, and
a new plugin has no legacy to protect. Start on the current edition. An older pin
would only turn errors that you can fix today into warnings that you meet later.

## Where do I go next?

- [what this toolkit cannot do](limitations.md) - the honest boundary, in full.
- [core rules and house rules](core-and-house-rules.md) - which rules run, and what a
  result says.
- [`STANDARD.md`](../../STANDARD.md) - the normative (RFC-2119) Standard every tool
  here enforces.
- [`docs/how-to/`](../how-to/) - task guides for building components and choosing
  what gets checked.
- [`docs/reference/`](../reference/) - the per-component and per-check reference.
