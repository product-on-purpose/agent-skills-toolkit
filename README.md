<a id="readme-top"></a>

<div>

# [agent-skills-toolkit](https://github.com/product-on-purpose/agent-skills-toolkit)

**Build, check, improve and maintain a cross-agent plugin over its whole lifecycle. A portable check says whether it passes. For Claude Code and Codex.**

Most skill collections are a flat, single-agent, ungoverned pile. This is a written Standard for cross-agent skill libraries, plus the tooling that writes components, checks a plugin against the Standard and generates each agent's manifest. The repository runs all 35 rules on itself in CI: it is meant to be the proof.

<p>
  <a href="https://github.com/product-on-purpose/agent-skills-toolkit/issues/new?labels=bug">Report a Bug</a>
  &nbsp;&middot;&nbsp;
  <a href="https://github.com/product-on-purpose/agent-skills-toolkit/issues/new?labels=enhancement">Request a Feature</a>
  &nbsp;&middot;&nbsp;
  <a href="https://product-on-purpose.github.io/agent-skills-toolkit/">Read the Docs</a>
</p>

<p>
  <img src="https://img.shields.io/badge/status-active-success?style=flat-square" alt="Status: Active">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-Apache--2.0-blue?style=flat-square" alt="License: Apache-2.0"></a>
  <img src="https://img.shields.io/badge/version-1.24.0-blue?style=flat-square" alt="Version 1.24.0">
  <a href="https://product-on-purpose.github.io/agent-skills-toolkit/badges/result.json"><img src="https://img.shields.io/endpoint?url=https%3A%2F%2Fproduct-on-purpose.github.io%2Fagent-skills-toolkit%2Fbadges%2Fresult.json&style=flat-square" alt="Rule check badge, generated in CI at the checked commit sha - click through for the raw JSON (result, sha, Standard pin, date)"></a>
  <a href="#the-catalog"><img src="https://img.shields.io/badge/skills-27-brightgreen?style=flat-square" alt="Skills: 27"></a>
  <img src="https://img.shields.io/badge/checks-35-brightgreen?style=flat-square" alt="Validation checks: 35">
  <a href="https://agentskills.io/specification"><img src="https://img.shields.io/badge/spec-agentskills.io-orange?style=flat-square" alt="Agent Skills Spec"></a>
</p>

<p>
  <a href="#install"><strong>Install</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="#what-it-is"><strong>What it is</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="#use-it"><strong>Use it</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="#the-rules"><strong>Rules</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="#the-catalog"><strong>Catalog</strong></a>
  &nbsp;&middot;&nbsp;
  <a href="https://product-on-purpose.github.io/agent-skills-toolkit/"><strong>Live docs</strong></a>
</p>


</div>

---

<details>
<summary><strong>Table of Contents</strong></summary>

- [Install](#install)
- [What it is](#what-it-is)
- [Use it](#use-it)
- [What makes it different](#what-makes-it-different)
- [The rules](#the-rules)
- [The catalog](#the-catalog)
- [Find your way in](#find-your-way-in)
- [Documentation](#documentation)
- [Status](#status)
- [Terminology](#terminology)
- [Repository map](#repository-map)

</details>

---

## Install

Two install paths, for two different things: the full plugin (skills, subagents, commands) for an agent to run, or just the gate as an ordinary command-line tool with no agent involved.

**As a Claude Code / Codex plugin** - skills, subagents, and commands, driven by an agent:

```bash
# Add the marketplace once (by repo path)
/plugin marketplace add product-on-purpose/agent-plugins

# Install the toolkit (by marketplace identity)
/plugin install agent-skills-toolkit@product-on-purpose
```

You **add** the marketplace by its repo path and **install** by the marketplace identity (`@product-on-purpose`): the path is the address, the identity is the brand. The toolkit installs on Claude Code and Codex (it ships both native manifests). New here? Read [What it is](#what-it-is) first, then [Use it](#use-it).

**As a standalone gate** - the deterministic CLI only, via npm, with no agent runtime required:

```bash
npx agent-skills-toolkit /path/to/your-plugin   # one-shot, checks the given path and exits with its code
npm install --save-dev agent-skills-toolkit     # or add it to your own toolchain / CI
```

`npx agent-skills-toolkit` (or `agent-skills-toolkit` once installed) runs `check` by default, so a bare path is enough to get a result back. `evaluate` is also available as a subcommand.

There is no `askit` bin alias. That name belongs to an unrelated package already on the npm registry.

**The npm package ships the gate, the two generators (`gen-index`, `gen-manifest`), the report schemas and `STANDARD.md`** - not the `askit-*` authoring skills, and not the maintainer-only eval-run tooling. [Install and run via npm](docs/how-to/install-and-run-via-npm.md) has the full command reference and exactly what is and is not included.

<div align="right">(<a href="#readme-top">back to top</a>)</div>

## What it is

`agent-skills-toolkit` is two things working together, built for the **whole life of a plugin** - not just the moment you write a skill.

- **The [Advanced Skill Library Standard](STANDARD.md)** - a normative (RFC-2119) definition of what a multi-agent skill library is: components, core rules and house rules, manifest, CI and lifecycle.
- **The toolkit** - skills, subagents, and portable Node validators that author every component type, check a plugin against the Standard, and emit each component in the right format for each target agent (Claude Code and Codex). The validators run anywhere Node 22.12+ does, with a YAML parser as their only runtime dependency.

This is more than a skill builder. A single skill is where you start. The real work is **starting**, **growing**, **governing** and **improving** a coherent, versioned plugin that works across more than one agent and holds together as it scales.

- **Start** - write your first skill, or scaffold a plugin from scratch: `askit-build-skill`, `askit-init-plugin`, `askit-init-marketplace`, or `askit-migrate` for an existing repo.
- **Grow** - add subagents, slash commands, MCP servers, hooks, workflows, chain contracts, output styles, status lines, and settings, through the `askit-build-*` family (emitted per agent).
- **Govern** - run the plugin over its lifetime: backlog with a why-gate, MADR decision records, releases, deprecations, templates, docs, and eval samples.
- **Improve** - fix what the check names, with the improve mode of the `askit-build-*` skills. If you want more held in place, switch on house rules, one by one or all together.

The path is a flat pile of skills becoming a coherent, versioned **plugin** that passes its check and works on more than one agent: **loose components into a plugin into a skill library.**

What it is, and is not:

- A **lifecycle toolkit** (start, grow, govern and improve a plugin), not a one-shot skill scaffolder.
- A **deterministic gate** that checks a whole library at once and says whether it passes, not a per-skill linter or style guide.
- **Cross-agent** from one canonical `library.json` emitted per agent (Claude Code and Codex), not a single-agent or Claude-only format.
- **Self-proving** (the repository validates itself against the Standard in CI), not an aspirational spec with no reference implementation.
- A **check with a result** (Pass, Pass with warnings, Fail or Could not run), not a score and not a separate artifact you install.

```mermaid
flowchart LR
    L["Loose components<br/>flat, single-agent, ungoverned"]
    P["Plugin<br/>components, a manifest, one version"]
    S["Skill library<br/>a plugin that conforms:<br/>no error from the core rules"]
    H["House rules<br/>only the ones you choose"]
    L --> P --> S
    H -. optional .-> P
```

### Two ways in

- **A first plugin.** Build your first agentskills.io skill, then scaffold a plugin around it. A new plugin passes the core rules from its first commit.
- **A plugin you maintain.** Run the check on it and fix what it names. If you want more held in place, such as a generated index or a component list, switch on the house rule for it.

## Use it

No setup. Install the plugin and drive it through skills:

- **Check a plugin** - invoke **`askit-evaluate`** (or `/askit-evaluate`, or just ask "check this plugin against the Standard"). You get a result, the rules that ran, and what to fix.
- **Start, build, adopt, govern** - `askit-init-plugin` scaffolds a new plugin, the `askit-build-*` family adds any component conformant by construction, `askit-migrate` brings an existing repo into line with the Standard, and `askit-backlog` / `askit-decision` / `askit-release` / `askit-deprecate` run it over its lifetime.

The result can be trusted because it is deterministic: it comes from the same model-free gate that also runs in CI, so a plugin proves itself instead of taking an agent's word for it (see [What makes it different](#what-makes-it-different)).

The loop the skills drive is always the same: create a component conformant by construction, check it against the Standard, fix what the findings name, and check again.

```mermaid
flowchart LR
  C["Create<br/>askit-build-* (conformant by construction)"]
  E["Evaluate<br/>npx agent-skills-toolkit check, or askit-evaluate"]
  I["Improve<br/>fix what the findings name"]
  C --> E --> I
  I --> E
```

<div align="right">(<a href="#readme-top">back to top</a>)</div>

## Run it in CI

The gate ships as a **GitHub Action**. Add it to a workflow and every push checks your library,
reports the result, and marks each finding on the file that caused it.

```yaml
- uses: actions/checkout@v7

- uses: product-on-purpose/agent-skills-toolkit@v1.24.0   # pin a tag or a sha
  with:
    path: .
```

That is the whole thing. The job fails if the check finds an error or cannot run, and passes
otherwise. Set `fail-on-error: false` to report without blocking, and `sarif: true`
to write a SARIF file, which an upload step (`github/codeql-action/upload-sarif`) publishes to your repository's **Security tab** - every rule links to a page that explains it.

The Action does **not** install this package from npm. `uses:` checks out this repository at the ref
you pinned and runs the scripts committed there, so the version you pin is exactly the version that
checks you.

Full inputs, outputs and troubleshooting: **[run the gate in GitHub Actions](docs/how-to/run-the-gate-in-github-actions.md)**.
Not on GitHub Actions? See [install and run via npm](docs/how-to/install-and-run-via-npm.md).

<div align="right">(<a href="#readme-top">back to top</a>)</div>

## What makes it different

Cross-agent emission is increasingly common. The defensible, less-occupied position is **checking a whole library at once, with a deterministic check whose result anyone can repeat**. The gate is a portable pipeline: the plugin on disk feeds one check module per rule, each emits findings, and they add up to one result.

```mermaid
flowchart LR
  P["Plugin on disk<br/>library.json plus components"]
  C["Check modules<br/>one per reqId (U, S, G)"]
  F["Findings<br/>error or warn"]
  T["Result<br/>Pass, Pass with warnings,<br/>Fail or Could not run"]
  P --> C --> F --> T
```

The differentiators:

- **Library-level, not per-unit.** The gate checks the entire plugin - manifest, components, cross-agent emission, CI and lifecycle - not one skill in isolation. The unit of governance is the library.
- **Deterministic, not vibes.** A portable Node gate with real exit codes, not an LLM opinion. Judgment-based evaluation (behavioral and qualitative) exists too, but it sits **beside** the gate as opt-in evidence and never decides a pass or fail.
- **Rules you choose.** The core rules run for every plugin. A house rule runs only when the plugin, or whoever runs the check, asks for it.
- **Cross-agent by construction.** One authored `library.json` is the single source of truth; the native per-agent manifests are generated from it, so Claude Code and Codex stay in lockstep.
- **Self-proving.** The repository is a reference implementation of its own Standard, and it runs all 35 rules against itself in CI.

The deterministic boundary is the load-bearing idea: a plugin's **structure** runs through the model-free gate, which decides pass or fail; its **quality** (does a skill trigger, is the output good) runs through `askit-evaluate`, which sits beside the gate as opt-in evidence and never changes the result.

```mermaid
flowchart TD
  S["Structure<br/>manifest, anatomy, emission, CI"]
  G["Deterministic gate<br/>npx agent-skills-toolkit check"]
  V["Pass or fail<br/>real exit code, runs in CI"]
  Q["Quality<br/>triggering and output"]
  E["askit-evaluate<br/>behavioral plus review, opt-in"]
  N["Evidence beside the gate<br/>never changes the result"]
  S --> G --> V
  Q --> E --> N
```

### How it compares

Most tools check one skill or plugin in isolation; the less-occupied position is checking a whole **library** with a deterministic gate. A dated snapshot of the differentiators (verified 2026-06-10 against each tool's primary sources; full table, all ten tools, and per-cell citations in [the comparison](docs/explanation/comparison.md)):

| Tool | Unit | Verdict | Cross-agent | Self-proving |
|---|---|---|---|---|
| **agent-skills-toolkit** | whole-library | deterministic | multi-format | yes (in CI) |
| ccpi | per-plugin | hybrid (advisory LLM) | Claude only | yes |
| plugin-eval | per-skill | hybrid (LLM judge) | multi-format | partial |
| skill-check | per-skill | deterministic | none | no |
| vercel skills CLI | per-skill | n/a (installer) | multi-format | no |

No single dimension is uniquely ours; the unoccupied position is the **combination** (whole-library, deterministic, cross-agent, self-proving, plus a split between rules with an outside source and house conventions). See [the full comparison](docs/explanation/comparison.md) and [how it was verified](docs/internal/research/METHODOLOGY.md).

<div align="right">(<a href="#readme-top">back to top</a>)</div>

## The rules

The check has 35 rules of two kinds. The 13 **core rules** ask whether a plugin works. They run for every plugin. The 22 **house rules** are this toolkit's own conventions. No runtime enforces them, and they run only when you ask for them. [The rules](docs/reference/rules.md) lists each one.

The core rules are these:

- **Components.** U3 (valid header), U4 (name matches folder), U6 (links resolve) and U7 (body length).
- **Manifests.** U8 (manifests agree), U9 (package version), U13 (skills registered) and U17 (marketplace file).
- **Runtime limits.** U11 (MCP servers), U12 (diagrams), U14 (refused agent fields), U15 (agents folder) and U18 (command size).

The house rules cover the manifest and the root agent guide, names and skill descriptions, per-agent files, chains and hooks, generated files, CI, release notes and docs.

To switch house rules on, name them in `askit.config.json` at the root of the plugin. This keeps the core rules and adds G4 (index current) and S3 (component list):

```json
{
  "profile": "core",
  "rules": { "G4": "error", "S3": "error" }
}
```

To run all of them, write `"profile": "house"` there, or add `--profile house` to one run.

A check answers Pass, Pass with warnings, Fail or Could not run. A result covers the rules that ran and nothing else.

Does your `library.json` still have a `tier`? It chooses no rules any more. [Drop the tier](docs/how-to/drop-the-tier.md) shows how to move.

<div align="right">(<a href="#readme-top">back to top</a>)</div>

## The catalog

**27 skills, 7 subagents, 2 commands** on disk. Skills carry the `askit-` prefix and emit for both agents unless a one-liner notes a Claude-only output; subagents and commands are Claude-only. Full per-component reference lives in [`docs/reference/`](docs/reference/) and on the [live docs site](https://product-on-purpose.github.io/agent-skills-toolkit/); [`INDEX.md`](INDEX.md) is the generated map.

### Authoring (11)

The `askit-build-*` family scaffolds and improves each component type to the Standard.

- **askit-build-skill** - author or improve an agentskills.io `SKILL.md`, scaffold a skill directory, and fix what the check finds in an existing one.
- **askit-build-subagent** - create or improve a Claude subagent in `agents/<name>.md`, declaring tools and chain (Claude-only).
- **askit-build-command** - create or improve a Claude slash command that maps to a skill, giving it an explicit `/command` entry point.
- **askit-build-mcp** - author or extend a portable `.mcp.json` server definition and wire the per-target `mcpServers` manifest pointer.
- **askit-build-hook** - add event-driven hooks that guard tool or session events, inject context, and document failure behavior.
- **askit-build-chain-contract** - declare permitted inter-component invocations in `agents/_chain-permitted.yaml`; resolves the orphan and phantom findings of `S4` (agent chains).
- **askit-build-agents-md** - author or sync `AGENTS.md`, the agent navigation entrypoint, aligning it with the component index.
- **askit-build-output-style** - author or improve a Claude Code output style defining a response mode (Claude-only).
- **askit-build-workflow** - formalize a recurring multi-skill sequence as a `_workflows` file with ordered steps and exit criteria; resolves the findings of `S5` (workflow steps).
- **askit-build-statusline** - author a Claude Code status line script and wire its settings registration (Claude-only).
- **askit-build-settings** - author per-target settings and permissions, scope least-privilege allowlists, wire env vars, and register hooks.

### Assessment (1)

Evaluating a skill or plugin against the Standard for conformance, behavior, and quality.

- **askit-evaluate** - audit a skill or plugin against the Standard in three modes: deterministic conformance, behavioral pass, and qualitative review.

### Docs and samples (2)

Authoring documentation and the sample/eval sets that prove a skill behaves and triggers correctly.

- **askit-build-docs** - author or refresh docs across modes (readme, tutorial, reference, faq, and more) and stand up an Astro Starlight docs site.
- **askit-build-samples** - create and validate a skill's golden examples, anti-examples, and triggering cases, and detect drift against current behavior.

### Governance and lifecycle (8)

Managing backlogs, decisions, releases, deprecations, templates, the upstream spec this Standard tracks, and what the agent platforms ship, over a plugin's lifetime.

- **askit-backlog** - capture new-component proposals through the why-gate, prioritize backlog items, and prune stale or completed enhancements.
- **askit-decision** - record MADR architecture decision records and RFCs in `docs/internal`, plus the TL;DR companion for long decision docs.
- **askit-release** - cut a release: compute the version, promote the changelog, curate release notes, and run the readiness gate.
- **askit-deprecate** - record a component's deprecation (status, replacement, removal target) and keep it validating until removal.
- **askit-template-manager** - add or update the global templates directory and keep templates in sync with the shapes the scaffolders produce.
- **askit-capability-whats-new** - survey what the agent platforms shipped since this repository last looked, and write a dated record without deciding anything.
- **askit-capability-gap-analysis** - assess a new agent capability against the capability matrix, the Standard and the components, and propose a matrix update, a backlog entry or an ADR draft.
- **askit-standards-watch** - check whether the pinned agentskills.io upstream spec has moved, map each change to the rules it lands on, and draft the proposal ADR (it proposes; it never amends a check or the Standard).

### Onboarding and adoption (5)

Starting new plugins and marketplaces, migrating existing repos, advising on targets and components, and sequencing a person's adoption of this toolkit over time.

- **askit-init-plugin** - scaffold a new plugin from scratch and onboard the maintainer via interview, questionnaire, or hybrid mode.
- **askit-init-marketplace** - stand up or validate a marketplace index that catalogs plugins, checking each entry, plugin reference, and version.
- **askit-migrate** - assess an existing skills repo against the Standard, plan the work in order (the core rules first, then the house rules you choose), and write the few files that adoption needs.
- **askit-capability-advisor** - report which component types a target agent can run and recommend what to build first before a plugin is built.
- **askit-onboard** - assess where an adopter stands, plan a personalized roadmap through a short interview, and name the next step on a return visit; routes into the skills and docs pages above and never scaffolds or fixes anything itself.

### Subagents (7, Claude-only)

The bounded delegate roles the toolkit's skills invoke; each is Claude-only and cannot ship to Codex.

- **askit-skill-author** - author and improve agentskills.io skills to the Standard; the bounded delegate behind `askit-build-skill`.
- **askit-evaluator** - assess a skill or plugin against the Standard and report findings with remediation; the read-only role behind `askit-evaluate`.
- **askit-reviewer** - review a component or change for correctness, conformance, and quality, reporting findings with severity.
- **askit-quality-grader** - run a skill against its eval-set and grade the outputs; the opt-in LLM-judge behind `askit-evaluate`'s behavioral mode.
- **askit-explorer** - survey a repository broadly and report a structural map of its components and layout.
- **askit-file-search** - locate specific files, symbols, or text and report matching paths and lines.
- **askit-file-ops** - apply a specified set of file create and edit operations precisely; the bounded mutation role for authoring.

### Commands (2, Claude-only)

The Claude slash commands that give the core flows an explicit `/command` entry point.

- **/askit-evaluate** - invoke the `askit-evaluate` skill to report the result, per-rule findings, and remediation for a path.
- **/askit-build-skill** - invoke the `askit-build-skill` skill to scaffold a new `SKILL.md` or improve an existing skill.

<div align="right">(<a href="#readme-top">back to top</a>)</div>

## Find your way in

- **Not sure any of this is worth it** - [Why a standard, and what it delivers](docs/explanation/why-a-standard.md). The case, the outcomes, and what it deliberately does not do.
- **Not sure what to read** - [Reading paths](docs/explanation/reading-paths.md). Six guided routes, one per kind of reader.
- **Understand what the Standard asks of a library** - [`STANDARD.md`](STANDARD.md) and [The rules](#the-rules).
- **Check a plugin you already have** - the `askit-evaluate` skill, or `npx agent-skills-toolkit check <folder>`.
- **Build your first skill** - `askit-build-skill` (or the `/askit-build-skill` command).
- **Start a brand-new plugin** - `askit-init-plugin`.
- **Bring an existing skills repo into line with the Standard** - `askit-migrate`.
- **See whether your agent supports a component type** - `askit-capability-advisor`.
- **Read the full reference** - [`docs/`](docs/) and the [live docs site](https://product-on-purpose.github.io/agent-skills-toolkit/).

<div align="right">(<a href="#readme-top">back to top</a>)</div>

## Documentation

- [Why a standard, and what it delivers](docs/explanation/why-a-standard.md) - the case for checking against a written standard, the outcomes it produces, and who benefits. Written for technical and non-technical readers alike; start here if you have not already bought the premise.
- [Reading paths](docs/explanation/reading-paths.md) - six guided routes through these docs, one per kind of reader, with what each resource is and why it matters.
- [`STANDARD.md`](STANDARD.md) - the normative Standard that every tool here enforces (component model, rules, manifest schema, CI and release expectations, lifecycle).
- [Live docs site](https://product-on-purpose.github.io/agent-skills-toolkit/) - the published Diataxis docs (Astro Starlight, deployed to GitHub Pages).
- [`docs/`](docs/) - tutorials, how-to guides, per-component reference, and explanation in-repo.
- [`INDEX.md`](INDEX.md) - the generated human map of every component.
- [`AGENTS.md`](AGENTS.md) - the agent navigation entrypoint.

<div align="right">(<a href="#readme-top">back to top</a>)</div>

## Status

**Installable, and checked by its own rules.** CI runs all 35 rules on this repository. [`askit.config.json`](askit.config.json) asks for them with the profile `house`.

Two house rules are worth naming. G1 (hook write-ups) reads the toolkit's own demonstrative no-dash `PreToolUse` hook. G6 (retirement details) passes without having anything to read, because the toolkit ships no deprecated components yet.

Install from the `product-on-purpose` marketplace (see [Install](#install)).

- **Version** - `1.24.0` (Standard `v0.19`).
- **Rules** - all 35: 13 core rules and 22 house rules. *A result covers the rules that ran and nothing else. It is deterministic and reproducible. It is not a content review, a safety audit, or a statement that the skills work.* The full evaluation report also carries a health number (ADR 0063, the advisory layer and health number). It is informational and never changes the result. See [what a result does not cover](docs/explanation/limitations.md).
- **Install** - `product-on-purpose` marketplace (`agent-plugins`).
- **Components** - 27 skills, 7 subagents, 2 commands.
- **Validation spine** - 35 checks, one for each rule (`U1-U9`, `U11-U18`, `S1-S8`, `G1-G10`), read against the Standard edition that a plugin pins. A requirement that was introduced or tightened after your pin is surfaced as Standard debt. It never fails your check until you adopt it.
- **Evaluation scopes** - 3: one plugin, one component, or a whole `marketplace.json` catalogue ([marketplace scope](docs/reference/marketplace-scope.md)).
- **Agents** - Claude Code and Codex; the skills follow the agentskills.io format.
- **License** - Apache-2.0.
- **Docs site** - [product-on-purpose.github.io/agent-skills-toolkit](https://product-on-purpose.github.io/agent-skills-toolkit/).

The one-time bootstrap of this repository is historical context (see [`docs/internal/BOOTSTRAP.md`](docs/internal/BOOTSTRAP.md)).

<div align="right">(<a href="#readme-top">back to top</a>)</div>

## Terminology

Each word has one meaning.

- **Structure:** a *component* (the unit of reuse) sits inside a *plugin* (the unit of release, which carries the one version), which sits inside a *workspace*; a *marketplace* catalogs plugins for discovery and install.
- **Skill library:** a plugin that conforms to the Standard. Its `library.json` pins an edition, and no core rule reports an error at that edition. It is not a separate artifact.

The path is **loose components into a plugin into a skill library**.

## Repository map

- [`STANDARD.md`](STANDARD.md) - the normative Standard.
- [`INDEX.md`](INDEX.md) - the generated map of the repository.
- [`AGENTS.md`](AGENTS.md) - the agent navigation entrypoint.
- [`scripts/`](scripts/) - the portable validation spine (`check.mjs`, `evaluate.mjs`; one runtime dependency, a YAML parser), the per-check modules, and the manifest and index generators.
- [`skills/`](skills/), [`agents/`](agents/), [`commands/`](commands/) - the components.
- [`docs/`](docs/) - tutorials, how-to, reference, and explanation; [`docs/internal/`](docs/internal/) holds the design record, decisions, and backlog.
- [`CHANGELOG.md`](CHANGELOG.md) - release history.

## License

Apache-2.0. See [`LICENSE`](LICENSE).

<div align="center">

Built with purpose by [Product on Purpose](https://github.com/product-on-purpose).

</div>

<div align="right">(<a href="#readme-top">back to top</a>)</div>
