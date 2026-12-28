---
title: "What this toolkit cannot do"
description: "The honest boundary. What the deterministic gate does not check, what the advisory layer cannot guarantee, where the Standard is known to be wrong, and which limits are deliberate versus not yet built."
audience: both
level: beginner
tags: [limitations, scope, honesty, boundaries, gate, advisory, standard]
---

# What this toolkit cannot do

Every quality tool is a claim about what it can see. A tool that never states the other half is asking to be trusted further than it has earned.

This page is the other half. It is written to be read **before** you rely on a result, not after a result surprises you. Where a limit is deliberate, it says so and gives the reason. Where a limit is simply not built yet, it says that instead, and links the tracked item.

Nothing on this page is a caveat added to soften a claim. Each entry is a specific, checkable statement about where the tooling stops.

---

## 1. The gate checks structure, never quality

The deterministic gate (`npx agent-skills-toolkit`) answers one question: **does this plugin have the shape the Standard requires?** It does not, and cannot, answer whether the plugin is any good.

A plugin can pass all 35 rules and still be useless. Concretely, a plugin that passes may contain:

- a skill whose instructions are wrong
- a reference document that confidently states a falsehood
- two skills that do the same thing in incompatible ways
- a procedure that contradicts the schema it cites

The gate sees a well-formed `library.json`, a present `AGENTS.md`, resolvable links, valid frontmatter, and a documented hook. It does not read for sense.

**This is deliberate.** The gate is model-free by design (Design Principle 3): same input, same output, every time, on any machine, at zero token cost, in CI. Correctness-of-content is a judgment, and a judgment cannot be made deterministic. The moment the gate started weighing content, its verdict would stop being reproducible and would stop meaning anything precise.

**What to do instead:** the advisory layer (`--report=review`) is the judgment pass, and it is explicitly *beside* the verdict, never inside it. See section 2 for what it can and cannot promise.

**The thing that sits beside the result in a report is the health number (ADR 0063), and it is not a
second result.** A report's `health` field scores five measured, deterministic signals - substance,
instruction budget, portability, security, and Standard currency - and never gates, never averages
across categories, and never changes the result above it. It exists because a result alone cannot
distinguish a real plugin from a structurally sound one with nothing inside it
(`tests/fixtures/audit-corpus/potemkin-gold/` reads Pass with every house rule on, with 0 errors and
0 warnings, and scores 0/100 on substance). Substance and currency are measured only under the
profile `house` or `house-style`, from `--profile` or from `askit.config.json`. Single house rules under
`rules` do not switch them on. See
[`docs/reference/health-score.md`](../reference/health-score.md) for the categories, the pre-registered
cut points, and why every category still reports `uncalibrated` on this ship.

## 2. The model-judgment advisory layer is measured, not guaranteed

**Heading qualified 2026-10-25 (ADR 0063, the advisory layer and health number).** This section is about the MODEL-judgment advisory layer (`--report=review` / `--report=behavioral`) specifically. A second, deterministic advisory layer (`ADV1`-`ADV4`) also exists beside the gate's verdict; it runs no model and is reproducible, so nothing on this page about measurement, confabulation, or unverified claims applies to it. See [evaluation-reports.md](../reference/evaluation-reports.md#the-deterministic--advisory-boundary) for all three layers side by side.

The advisory layer dispatches a model to read a plugin the way a reviewer would. It is genuinely useful, and it is not a guarantee.

**What is measured.** Against a fixture with nine planted defects and three decoys, three model tiers at equal instructed effort produced:

| Cell | Precision | Recall | Confabulations |
|---|---|---|---|
| Haiku 4.5 / high | 0.83 | 0.38 | 0 |
| Sonnet 5 / high | 1.00 | 0.54 | 0 |
| Opus 5 / high | 1.00 | 0.62 | 0 |

Recall is well under 1.00 at every tier. **A clean advisory review is not evidence that a plugin is clean.** It is evidence that a reviewer of that tier, at that effort, on that day, found nothing.

**What is not guaranteed.** Advisory output can be wrong in both directions. The project's own record contains a high-effort run that mis-triaged eleven real link defects as checker false positives, and a cheap-tier run that invented a statute and certified it as verified. That is why the review contract requires every finding to state whether it was verified against a file or inferred, and why the methodology forbids acting on an advisory recommendation about the checker without independent proof.

**The numbers above are provisional.** The scorer currently credits nothing when one finding engages two planted defects, which penalises thorough reviews. See [E16 in the enhancement backlog](https://github.com/product-on-purpose/agent-skills-toolkit/blob/main/docs/internal/backlog/enhancements.md).

## 3. Known defects in the Standard's own checks

These are current, tracked, and stated here rather than discovered by you.

**`U5` (description score) reads English only.** It scores a description by the words in it, and its patterns are English. A description that it does not recognise as English is not scored at all, and the check says how many it left out: "1 description(s) NOT SCORED". So most skills in another language get no warning, and no measurement either. A description that holds short words which English has too, such as `a` or `in`, can still be scored, and that score says nothing about its quality.

`U5` is one rule of 35. It is a house rule, so it runs only when the plugin or the run switches it on, and it warns rather than errors. Before version 1.14.0 it capped such a description below the bar. [ADR 0049 (`U5` abstains rather than failing what it cannot read)](../internal/decisions/0049-u5-abstains-rather-than-failing-what-it-cannot-read.md) records the change.

**`G3` (chain tests) asks for no tests of a skill.** The house rule `G3` checks that every chain and every hook has a case in an eval file. It accepts an eval file that covers a skill, and it never reports a skill without one. A plugin cannot rely on `G3` to show that its skills are tested.

**`U6` (links resolve) does not scan commands or subagents.** The link-rot check iterates skills only. A broken reference in a command body or a subagent body passes clean. Demonstrated: a command linking a nonexistent file, with the gate reporting 0 errors. Tracked as [E18, U6 scans skills only so link rot in a command or subagent is invisible](https://github.com/product-on-purpose/agent-skills-toolkit/blob/main/docs/internal/backlog/enhancements.md).

**Nothing resolves `.claude-plugin/plugin.json` component paths.** A Claude plugin manifest can declare `agents: ["./agents/does-not-exist.md"]` and the gate will pass. `U13` (skills registered) covers the catalogued-but-undeliverable case for **skills only**, and only via `library.json` or `marketplace.json`. Tracked as [E19, nothing resolves the component paths declared in .claude-plugin/plugin.json](https://github.com/product-on-purpose/agent-skills-toolkit/blob/main/docs/internal/backlog/enhancements.md).

**A pass covers only the files the check reads.** Three gaps matter more since the core rules became the default:

- A skill, an agent, a command or an MCP file in a folder that only the manifest names is not read. The check says nothing about it. This is the other half of E19 above.
- No core rule reads `hooks/hooks.json`. When that file is not valid JSON, Claude Code reports that the plugin failed to load, and the check passes. Run `claude plugin validate` to catch it. Tracked as [E92, no core rule reads hooks.json](https://github.com/product-on-purpose/agent-skills-toolkit/blob/main/docs/internal/backlog/enhancements.md).
- `U11` (MCP servers) looks for a secret in `env`, in `bearer_token` and in the address of a server. It does not see a plain secret in `headers` or `args`. It sees a secret that is the default of a variable, such as `${API_TOKEN:-0123456789abcdef}`, in some servers only. Check these places yourself. `U11` also does not check the other fields of a server, such as `oauth`, and `claude plugin validate` does.

`U11` also goes too far in one case. It fails an address in which a variable without a default stands at the beginning or in the port, such as `http://localhost:${PORT}/mcp`, and Claude Code loads it. Give the variable a default, such as `${PORT:-8080}`, and the address passes.

## 4. Marketplace scope grades the collection, but not everything about it

**Corrected 2026-09-09.** This section previously said there was no marketplace scope at all. There is: the gate has three scopes - **plugin**, **component** and **marketplace** - and pointing `evaluate.mjs` at a catalogue reports `"scope": "marketplace"` and grades every member it can resolve. The section had been false since marketplace scope shipped, on the page whose whole purpose is to be accurate about limits. That is worse than an ordinary stale page and is recorded rather than quietly overwritten.

What marketplace scope does today: resolves every member a catalogue lists, grades each one, and reports the collection together. What it still does **not** do:

- **Two members colliding on a skill or command name is reported against the CATALOGUE, never as a requirement on either plugin.** Neither member can fix it alone, and a requirement a plugin cannot discharge by editing its own repository is not a requirement (the unilateral-remedy test).
- **Whether a runtime actually shares one namespace across plugins is a dated experiment, not a certainty.** If a runtime namespaces components per plugin, a collision stops being a defect at all.
- **Keeping each member's pinned version in step with the registry is still manual.** The published family registry measures members at the sha the catalogue pins, which makes drift visible; it does not close it.

See [managing several plugins](../how-to/manage-multiple-plugins.md) for the workflow, and for the steps that stay manual.

## 5. Cross-agent support is uneven, by necessity

The toolkit emits for Claude Code and Codex. Support is not symmetric, because the platforms are not symmetric:

- **Output styles are Claude-only.** Codex has no equivalent.
- **Codex plugins cannot carry subagents.** The Codex plugin format ships skills, hooks, MCP servers and apps, but has no `agents` field, so Codex subagents are `config.toml`-only and cannot travel inside a plugin.
- **Statuslines differ** between the two.
- **There is no Gemini emitter.** It is referenced in a forward-looking code comment and nowhere else.

A plugin declaring `agent-targets: ["claude", "codex"]` is asserting that its components exist in a form each agent can ingest. It is not asserting that both agents get an identical feature set.

## 6. Checking a plugin you do not own

The default profile is `core`, also called `plain-plugin`. It runs the 13 core rules, which hold for any plugin. The profile `house`, also called `askit-library`, adds the 22 house rules, and a plugin that never adopted the Standard has no reason to satisfy them.

Do not pass `--profile house` for someone else's plugin unless its maintainer asks for it. A plugin's own `askit.config.json` can switch house rules on, and `--profile core` leaves on only the ones it names under `rules`. In an earlier measurement on one third-party target, the same tree scored **10 errors** without the house rules and **1034** with them. A report produced with the wrong profile is not a finding about the plugin; it is a finding about the profile.

## 7. What the tooling will not decide for you

Deliberate boundaries, not gaps:

- **It never edits a target it is grading.** Advisory findings are reports; applying them is yours.
- **It cannot tell you whether a rule is worth having.** Adding, tightening, or retiring a check is an ADR decision by a person.
- **It does not publish or re-pin anything.** Marketplace registry updates are staged as instructions and executed by a human.
- **A pass is not an endorsement.** A pass says that the rules that ran found no error. It is not a safety review, a security audit, or a statement that the skills work.

## 8. The vendor CLI runs directory-readiness checks this gate does not

**Added 2026-10-25.** `claude plugin validate` runs checks for the plugin directory - the catalog a plugin is submitted to - that this toolkit's gate never evaluates, because they are about submission to that catalog, not conformance to this Standard. Nothing on this page claims coverage of them, and nothing in the spine grades a plugin against them.

Three surfaces, found reading `marketplace-reference.md` and `manifest-reference.md` on 2026-10-23. None of nine previously fetched vendor pages, and no page in this repository's `docs/`, had stated any of them before:

- **A name-impersonation rule set for plugins and marketplaces**, checking reserved and official names. The vendor's own error reads: `Plugin name "x" is reserved: it passes as one of Anthropic's own`.
- **README, LICENSE, and ICON directory checks**, including an `ICON_MISSING` warning. Running `claude plugin validate templates/seed-plugin` (Claude Code 2.1.310) reproduces it verbatim: *"Plugin directory checks for \<path\>. The plugin directory is the catalog that plugins are submitted to; this is a subset of what it runs."*, followed by *".claude-plugin/plugin.json icon: No icon (ICON_MISSING). No icon found in the plugin. The validator looked for `icon` in plugin.json and for a file at .claude-plugin/icon.png or .svg, assets/icon.png or .svg, or a similar path."*
- **Five `plugin.json` fields that are listing-only**: `icon`, `documentationUrl`, `supportUrl`, `privacyPolicyUrl`, and `termsOfServiceUrl`. Placed in a marketplace entry instead of `plugin.json`, the vendor reports each as an unknown field.

**This toolkit does not grade any of the three.** `templates/seed-plugin` stays deliberately author-less and icon-less under [ADR 0043](../internal/decisions/0043-bronze-scaffold-defaults-a-minimal-native-manifest.md) (a placeholder icon is the same kind of value that ADR already rejected for a placeholder author), so it reproduces the `ICON_MISSING` warning on every run rather than suppressing it. Tracked as [E89, plugin directory readiness checks no page here documents](https://github.com/product-on-purpose/agent-skills-toolkit/blob/main/docs/internal/backlog/enhancements.md).

## 9. How to read a limit on this page

| Kind | Meaning | Example |
|---|---|---|
| **Deliberate** | Built this way on purpose; the reason is stated and the tradeoff is accepted | The gate not judging content (section 1) |
| **Tracked** | A real defect with a backlog item; will change | `U6` skills-only |
| **Not built** | Absent capability, planned or not | Gemini emitter |

If you find a limit that is on none of these lists, that is worth reporting: an unstated limit is the failure this page exists to prevent.

## See also

- [Core rules and house rules](core-and-house-rules.md) - what a result does say
- [Validation and improvement](validation-and-improvement.md) - how the deterministic and judgment layers divide the work
- [FAQ](faq.md) - shorter operational answers
- [Managing several plugins](../how-to/manage-multiple-plugins.md) - the multi-plugin workflow as it stands
