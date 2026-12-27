---
title: Architecture overview
description: Map the two halves of the toolkit and how the deterministic gate, the judgment layer, and per-agent emission fit together when you need the big picture
audience: both
level: intermediate
doc-role: architecture-overview
---

# Architecture overview

> **Three depths below.** This page is a conceptual map of how `agent-skills-toolkit` is put together: the two halves it ships, the deterministic gate that checks a plugin, the judgment layer that sits beside that gate, the single source of truth that feeds every agent, and the split between core rules and house rules.
>
> It stays at the level of ideas and relationships. Stop at whichever depth answers your question.
>
> For the file-by-file mechanics - the script entrypoints, the check-module contract, the loader, and the generators - read the detailed companion: [Architecture internals](./architecture-internals.md).

---

## GLANCE (90 seconds)

**The project is two things.** The Standard specifies the bar, and the toolkit is its reference implementation.

**The core is a gate, not an opinion.** A real exit code decides the result, not a model's prose.

**Judgment sits beside the gate.** It is evidence, never a CI result.

**One authored file feeds every agent.** `library.json` is the single source of truth, and the agent-native manifests are generated from it.

**Rules come in two kinds.** The 13 core rules run for every plugin. The 22 house rules run only when a plugin or a run asks for them.

**The repository runs its own gate against itself.** It switches on every house rule in `askit.config.json`, and its build fails when any rule reports an error.

---

## FULL (8 minutes)

### Two halves: the Standard and the toolkit

The project is two things working together.

- **The Advanced Skill Library Standard** is a normative (RFC-2119) definition of what a best-in-class, multi-agent skill library is. It defines its components, its rules, its manifest, its CI and release expectations, and its lifecycle. It is the bar, written down in [`STANDARD.md`](../../STANDARD.md). It does not run; it specifies.

- **The toolkit** is the implementation that lives up to that specification. It ships skills and subagents that author every component type, plus portable, zero-model Node validators that check a plugin against the Standard and emit each component in the right format for each target agent (Claude Code and Codex).

The relationship is deliberate. The toolkit is the Standard's reference implementation, and the repository validates itself against its own Standard in CI.

A specification whose own reference plugin cannot pass its validators is not trustworthy, so the prover has to be the proof. That self-hosting loop, which the house rule `G2` (check in CI) asks for, is the architectural keystone everything else hangs from.

### The deterministic gate

The core is a gate, not an opinion. It is built so that a real exit code, not a model's prose, decides whether a plugin passes.

- **`check.mjs` is the gate runner.** It loads the plugin, runs every check, reads the configuration to decide which rules apply, and exits non-zero if one of those rules reports an error. This is the thing CI invokes.
- **`scripts/checks/` holds the check modules.** Each module is small and single-purpose. It backs exactly one requirement id from the Standard, for example `U5` (description score), and returns a list of findings. Each finding is an `error` or a `warn`, and it names the offending file and how to fix it.
- **`scripts/lib/run-result.mjs` states the result.** It turns the error count into Pass, Fail or Could not run, and it names the rules that ran. A run with warnings and no error reads Pass with warnings.

```mermaid
flowchart LR
  P["plugin on disk<br/>library.json + components"]
  C["scripts/checks/*<br/>one module per reqId<br/>-> findings"]
  S["configuration<br/>which rules apply,<br/>and how severe"]
  G["check.mjs gate<br/>result and exit code<br/>(CI runs this)"]
  P --> C --> S --> G
```

**Why a gate at all, rather than only a skill that presents a result.** A model can describe conformance, but only a deterministic gate with an exit code can run in CI and let a plugin prove itself unattended. The **skill** (`askit-evaluate`, also `/askit-evaluate`) is the door, and the **script** is the engine. Both run the same checks, and only the script is gate-safe.

### The judgment layer, beside the gate

Some questions a deterministic check cannot answer. Does this skill actually trigger on the queries it should, and stay silent on the ones it should not? Is this component well-named, at the right altitude, and warranted at all?

Those are judgment calls, and the toolkit answers them in a separate layer that sits **beside** the gate and never decides pass or fail.

`askit-evaluate` has three modes. The default, **conformance**, is the deterministic core above - it runs the portable scripts and returns the per-rule report and the result. The other two are opt-in, LLM-judged passes:

- **behavioral** runs a skill against its eval-set and judges whether it fires and behaves correctly, delegating to the `askit-quality-grader` subagent.
- **review** forms a qualitative judgment about correctness, altitude, naming, and whether a component is warranted, delegating to the `askit-reviewer` subagent.

The boundary is load-bearing. Conformance is what CI gates on. Behavioral and review produce **evidence**, never a CI result.

This is the architectural expression of "deterministic, not vibes". Judgment-based evaluation is genuinely useful and the toolkit ships it, but it is opt-in evidence alongside the gate, not a hidden input to the pass/fail decision.

### One source of truth, emitted per agent

The toolkit is cross-agent by construction, and the mechanism is a single authored manifest.

`library.json` is the **single source of truth** for a plugin's cross-agent metadata: its name, version, agent targets, component prefix, and component index. It is authored, not generated.

From it, the toolkit generates the agent-native manifests, Claude Code's `.claude-plugin/plugin.json` and Codex's `.codex-plugin/plugin.json`, rather than hand-maintaining the same facts in parallel across schemas the Standard does not own.

```mermaid
flowchart LR
  L["library.json<br/>authored single source of truth"]
  CC[".claude-plugin/plugin.json<br/>(generated)"]
  CX[".codex-plugin/plugin.json<br/>(generated)"]
  H["INDEX.md<br/>human map (generated)"]
  L --> CC
  L --> CX
  L --> H
```

Two consequences follow.

**Claude and Codex stay in lockstep.** The same intent is emitted in each agent's own format, so a plugin is genuinely cross-agent instead of secretly single-agent.

**The generated artifacts are drift-checked** against their authored source. `U8` (manifests agree) reports a generated manifest whose name or version was edited by hand, and `G4` (index current) reports a hand-edited `INDEX.md`, because the agent view and the human view must never silently diverge. `G4` is a house rule.

### Core rules and house rules

The toolkit has 35 rules in two kinds.

- The **13 core rules** run for every plugin. Each finds a plain defect, such as a link that points to nothing, or something that the documentation of Claude Code, Codex or the agentskills.io format rules out or advises against.
- The **22 house rules** are this toolkit's own conventions. They run only when the plugin's `askit.config.json` or the run switches them on, one at a time or all at once with the `house` profile.

A run states one result: Pass, Pass with warnings, Fail or Could not run. A rule that did not run is listed as not run and is never counted as passed. See [the rules](../reference/rules.md).

### Self-hosting CI

The pieces close into a loop. The repository's `askit.config.json` selects the `house` profile, the gate ships as portable scripts, and CI runs that gate against the repository itself. A run with no error prints `Pass: 13 core rules, and all 22 house rules this plugin chose.`

Local and CI runs are identical by design. The CI configuration contains no validation logic of its own and only shells out to the portable scripts, so any failure a contributor sees in CI reproduces locally with the same command.

This is the architecture justifying the README's central claim, a portable gate, not an LLM opinion, and it is why "self-proving" is a structural property of the repository rather than a marketing line.

---

## EXPERT (reference detail)

### Runtime surface

The validators run anywhere Node 22.12+ runs, with a YAML parser as their only runtime dependency.

### The check-module contract, at the conceptual level

The modules are synchronous functions over a loaded plugin. Most read only what the loader already gathered. Some also read a file of the plugin that the loader does not load, such as the chain contract. None of them writes a file, uses the network or calls a model.

### The spine, and what is not in it

The spine is **35 checks** total - `U1-U9`, `U11-U18`, `S1-S8`, and `G1-G10`. Of these, 13 are core rules and 22 are house rules.

Most of them are older than edition 0.10 of the Standard. These came later:

- **Edition 0.10:** `U12` (diagrams), `G7` (docs headers), `G8` (folder READMEs), `G9` (source headers) and `G10` (docs sections).
- **Edition 0.12:** `U13` (skills registered).
- **Edition 0.13:** `U14` (refused agent fields).
- **Edition 0.14:** `U15` (agents folder), `U16` (header placement) and `U17` (marketplace file).
- **Edition 0.16:** `U18` (command size).

[The rules](../reference/rules.md#each-rule-in-detail) gives the edition for every rule.

### One computation, two output forms

Both a machine-readable form (`npx agent-skills-toolkit check . --json`) and a short text summary come out of the same computation, so tooling and a person read the same result.

### Declared agent asymmetry

Some components are agent-specific by nature. Subagents, output styles, and the statusline are Claude-only under the current Codex plugin model, and that asymmetry is declared, not hidden.

### Where the Standard stops short on purpose

The Standard's rule `G3` (chain tests) asks only for the deterministic baseline, which is eval cases present and executed in CI, and explicitly defers the richer judging engine to roadmap. That is why the judgment layer is structured as evidence rather than as a second gate.

---

## See also

- For the concrete file-by-file mechanics - the script entrypoints, the check-module contract, the plugin loader, and the generators - read [Architecture internals](./architecture-internals.md).
- For the two kinds of rule, see [Core rules and house rules](./core-and-house-rules.md), and for the normative text [`STANDARD.md`](../../STANDARD.md).
