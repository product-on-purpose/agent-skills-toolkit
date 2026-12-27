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
first-class, and stays compatible with the broader agentskills.io ecosystem at
first-class, and stays compatible with the broader agentskills.io ecosystem through the core rules on skills. You author one canonical `library.json`, and the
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
a fix for each finding.

Under the hood the same checks are also a portable script
(`npx agent-skills-toolkit`), which is the CI engine. As the README puts it under
"why a script, not only a skill": a model can present the result, but only a
deterministic gate with a real exit code can run in CI and let a plugin prove
itself. The skill is the door; the script is the engine, and both run the same
checks. You only reach for the script directly when you want grading in CI, a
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

The path is **loose components into a plugin into a skill library**. The same
plugin becomes a skill library by passing the check; nothing new gets created.

## Why core rules and house rules?

The core rules are what every plugin needs, whoever wrote it. There are 13 of them. Each rests on what a vendor documents or on a plain defect, such as a link that points to nothing.

The house rules are conventions of this Standard, and there are 22 of them. A plugin switches on the ones that protect something it has. Examples are `S3` (component list) for a plugin that keeps a component index, and `G2` (check in CI) for a plugin that wants every change checked.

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

## Does grading need the internet or a model?

No. The gate is portable Node with a single runtime dependency: a YAML parser. It
runs anywhere Node 22.12+ does, with no network call and no model invocation. That
is precisely what makes it suitable for CI and a pre-commit hook, where reaching
out to a model would be slow, costly, and non-deterministic.

The judgment-based modes are the exception by design - behavioral and qualitative
evaluation use a model - but they are opt-in and never gate a pass or fail, so the
deterministic core stays offline and model-free.

## How is this different from a per-skill linter?

A linter checks one file at a time. This gate grades the **whole library at
once** - the manifest, every component, cross-agent emission, CI, and lifecycle -
and reports one result for the plugin. The unit of governance is the
library, not the skill. Rules like manifest-matches-disk, chain-contract
integrity, and self-hosting CI only make sense at the library level; a per-skill
linter has no way to express them.

## Can I add house rules later?

Yes. A house rule only adds a check. It never changes what the core rules ask, so nothing you did before is redone. List a rule under `rules` in `askit.config.json`, or set `"profile": "house"` to run all of them.

To see what a house rule would report before you keep it, run
`npx agent-skills-toolkit . --profile house`.

## The gate says my plugin has 0 errors. Is it good?

No. It says the plugin has the shape the Standard requires. The gate never reads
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

On Windows, check your path separators. A backslash path makes `check.mjs`
silently grade an empty directory and report a clean pass. Use forward slashes.
The target is also **positional**, not a flag: `npx agent-skills-toolkit .`

## A check fired on something that is deliberately not live. Is that a bug?

Probably not, and the checks have been calibrated for exactly this. Links inside
fenced or inline code are stripped before `U6` scans. Mermaid blocks that are
pure `{{PLACEHOLDER}}` template slots, or commented out in HTML, are skipped by
`U12`. If a check fires on genuinely non-live content outside those cases, that
## Why does the check say that my description was not scored?

Because `U5` (description score) reads English only. It does not score a
description in another language, and it says so: "1 description(s) NOT SCORED".
That is not a finding, and it does not change the result. `U5` is a house rule,
so you see this only when the plugin or the run switches it on.

## Does it work on a plugin that is not JavaScript?

Yes. The Standard is about structure, not implementation language, and a plugin
whose scripts are Python is checked the same way. Two practical notes: the gate
itself needs Node to run, and `G8` (folder READMEs), a house rule, asks you to document every
folder, which is how build-artifact directories such as `__pycache__` tend to
surface. Gitignore those rather than documenting them.

## How do I grade a whole marketplace at once?

You cannot yet. The gate has plugin and component scopes only, so a catalogue is
graded by looping over its members, and anything that exists only *between*
members stays invisible. The workflow that does work, and what it misses, is in
[manage several plugins](../how-to/manage-multiple-plugins.md).

## The Standard added a check. Does my plugin fail now?

No. Your plugin declares `"standard": "<version>"` and the gate downgrades to a
warning any check introduced after that pin, so you are graded against the ruleset
you adopted rather than silently retightened under. You pick up new requirements
when you bump the pin. To see what a bump would cost first, run with `--strict`,
which grades against the newest spine regardless of pin.

## Should a brand-new plugin pin an older Standard?

No. The pin exists to protect an existing plugin from retroactive tightening, and
a new plugin has no legacy to protect. Start on the current Standard; starting
behind means inheriting warnings you never earned.

## Where do I go next?

- [what this toolkit cannot do](limitations.md) - the honest boundary, in full.
- [core rules and house rules](core-and-house-rules.md) - which rules run, and what a
  result says.
- [`STANDARD.md`](../../STANDARD.md) - the normative (RFC-2119) Standard every tool
  here enforces.
- [`docs/how-to/`](../how-to/) - task guides for building components and choosing
  what gets checked.
- [`docs/reference/`](../reference/) - the per-component and per-check reference.
