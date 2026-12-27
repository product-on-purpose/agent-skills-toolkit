# The Advanced Skill Library Standard

> **Standard version 0.19**, amended 2026-12-26 (promoted to the repository root at v0.8 on 2026-05-26). This is the normative Standard that every tool in `agent-skills-toolkit` enforces; the version-history notes below record how the frozen draft converged.
> v0.19: **the tiers are retired, and a plugin conforms when it meets the core rules. No rule is added, no rule is made stricter, and there are still 35.** Bronze, Silver and Gold (Universal, Convergent and Advanced) leave this Standard. The note on v0.18 said that this would happen "in its next major revision"; per sec 7.7 a change that only relaxes is a MINOR, so the edition is 0.19 and not 1.0. A plugin conforms when it pins an edition and no core rule reports an error at that edition (sec 2). That is less than Bronze asked for: `U1` (library manifest), `U2` (root agent guide), `U5` (description score) and `U16` (header placement) are house rules now, and `U4` (name matches folder) warns under the core rules. The 13 core rules run for every plugin (sec 2.5). The 22 house rules bind only a plugin that switches them on (sec 2 and 2.6). In `library.json`, `agent-targets`, `prefix` and `components` are required only with `S1` (agent targets), `S2` (name prefix) and `S3` (component list). Sec 5 now names `standard` beside `name` and `version`, because conformance rests on it; sec 5.1 required it already. A `tier` that is still in a file has no meaning (sec 5.1), and it is no longer a key of sec 3.7. Sections 2, 4.2, 5, 5.1 and 8.3 are rewritten. Section 3.10 asks for a root `AGENTS.md` only with `U2` (root agent guide), and Section 7.7 says that a plugin switches house rules on in `askit.config.json`. The other sections lose only their words about tiers. Section numbers and rule IDs stay as they were. Sec 5.1 now names the component key `mcpServers`, where it said `mcp`. That is the key that `S3` (component list) reads. A sentence that no rule checks still stands. Only its words about tiers changed, and no result says whether it is met. Per sec 7.7 a relaxation needs no warning window. The stricter rules that ADR 0061 collects for a later edition are not part of this one ([ADR 0067](docs/internal/decisions/0067-retire-the-tiers-core-rules-for-everyone-house-rules-by-choice.md)).
> v0.18: **declaring a tier becomes optional. Nothing is added, nothing is tightened, and the spine stays at 35.** A `library.json` without `tier` is complete (sec 5.1), and so is a component entry without one. Such a plugin claims no level, and tooling names none: it states a result and says which rules ran (sec 2.4). By default those are the core rules, the ones that check a plain defect or a documented limit of a runtime; the rules that are this project's own conventions run when the plugin or whoever runs the check asks for them. That default result is not a claim of conformance to this Standard. A plugin that still declares a tier is held to exactly what it was held to at 0.17. The tiers themselves are retired and leave this Standard in its next major revision ([ADR 0067](docs/internal/decisions/0067-retire-the-tiers-core-rules-for-everyone-house-rules-by-choice.md)). Per sec 7.7 a relaxation needs no warning window and is not tied to a pin. The strengthening set that ADR 0061 had planned for this edition number moves to a later edition, so its warning window stays intact.
> v0.17: **three warning windows close, and two clauses are relaxed to what the tooling can honestly promise. No new check, no tightening, and the spine stays at 35.** The three graduations are `G1` (a hook handler type the agent parses and silently skips), `G2` (CI that credits an EXECUTED gate rather than a mention) and `G8` (a folder README that exists but cannot be read). All three shipped warn-first with `until: "0.17"`, so they become gate-failing errors for a plugin that adopts this revision and change nothing for one that stays below it. **No cap metadata is deleted** - an expired cap is inert, and removing one would red-line every plugin still pinned beneath it. **`U18` is NOT a fourth graduation and never was**: it emits `warn` natively, so its cap capped a warn at warn, which is a no-op. That was measured at both pins with `G2` as a positive control and ruled in [ADR 0061](docs/internal/decisions/0061-u18-is-permanently-warn-and-the-strengthening-set-is-standard-0-18.md); the v0.16 note above is corrected in place rather than rewritten. **`G8`'s graduation carries ADR 0056's condition, and it was met by re-running the census rather than by trusting the date:** every folder README in this repository and across all six reference-family members, **zero unreadable**, re-measured on 2026-09-28 by grading all seven at pin 0.17. (This note first gave a count of 514 files. That was a working-directory figure including gitignored material; the tracked tree holds 116.) **Two relaxations ride this revision because a relaxation has no burndown** (sec 7.7): it can never make a passing plugin fail, so it adds nothing to the window ledger that made "graduations only" worth protecting. First, `G2`'s clause stops promising "CI that passes" - the check reads workflow text offline and cannot observe a run, a trigger firing or a green result, and making it ask a CI provider was refused because two people grading the same commit would get different answers (HC-09, the G2 clause-versus-check gap, ruled here). Second, the co-located `HISTORY.md` requirement drops from MUST to SHOULD: it was a MUST that no check read, and this Standard's own reference implementation violated it **35 times while its gate reported Gold** ([E67](docs/internal/backlog/enhancements.md)). Two sentences claiming "tooling enforces this" are deleted in the same change, because they were false at every revision that carried them.
> v0.16: **one check added and two existing checks tightened, all three warn-first and all three capped until 0.17.** The spine moves from 34 to **35**. **`U18` (`command-size-cap`, sec 3.2, ADR 0058)** is the new one: on a plugin that declares `codex` as an agent-target, a `commands/*.md` over the byte cap Codex applies when it migrates commands into skills is a `warn`. The vendor **SKIPS** an oversized command rather than truncating it - `codex-rs/core-plugins/src/command_migration.rs` does `continue`, so no skill is written and no error is raised - which makes this the only thing the spine grades whose symptom is a component's ABSENCE. The check measures the source file as a **declared proxy** for the rendered skill the vendor actually caps, and that is why it is a `warn` rather than an `error`: an error would assert a measurement it did not take. **`G1` (hook documentation)** now reports a hook handler type Codex parses and silently skips, and **`G2` (self-hosting CI)** now credits a gate that is EXECUTED rather than merely named; both shipped in the same train. **CORRECTED at 0.17 (ADR 0061): only `G1` and `G2` of the three actually graduate.** `U18` emits `warn` natively, so its `until: "0.17"` cap capped a warn at warn - a no-op that changed no severity at any pin, measured against a fixture with `G2` as a positive control. Its cap is removed and it is permanently `warn`, which is what ADR 0058 intended all along. The rest of this note stands. **All three carried `until: "0.17"` and never `until: "0.16"`**, because `scripts/lib/standard-ceiling.mjs` gates on `isAfter(migration.until, pinned)`: a cap expiring at the revision that introduces it is inert for every adopter of that revision, which would give a plugin adopting 0.16 zero migration window. `U18` additionally carries `since: "0.16"`, because `until` alone would leave a plugin pinned below 0.16 exposed to a check that did not exist at its pin. **Blast radius was measured for all three, not argued:** the six reference-family members were graded at the catalogue's pinned shas before and after each change, with zero movement. The `G2` tightening is additionally recorded as having had a WRONG first version - a rule that blanked quoted runs moved a member from passing to failing, and that member's CI was correct - which is why the measurement is the rule and the argument is not.
> v0.15: **two windowed requirements graduate from `warn` to gate-failing `error`, and nothing else changes.** No check is added, no check is removed, and the spine stays at **34**. The **workflow half of the components mirror** (sec 3.4, ADR 0047) and **`U17` (`catalogue-manifest-shape`, sec 12, ADR 0052)** were both introduced at 0.14 carrying a finding-level `migration.until` of `0.15`; that cap now expires, so a plugin pinned at 0.15 takes an `error` where a plugin pinned at 0.14 or below still takes a `warn`. **Per sec 7.7 this is the burndown completing, not a new requirement**: nothing moves red-ward for a consumer who does not re-pin, and no code changed to make it happen, because the graduation is data in the finding's migration metadata rather than a hand-edited constant (ADR 0044). Both graduations were measured before ratification and **neither produces a single finding on any of the six reference-family members at their own pins.** The workflow mirror's graduation is additionally evidenced by its own subject: the member that would have lost a tier to it declared its nine workflows on 2026-08-15, one day after ADR 0047 was ratified and inside the window that ADR created, which is a warn-first migration observed doing its whole job. `U17`'s graduation was taken against a re-run census that still shows **zero mixed and zero malformed manifests**, and ADR 0052's dated addendum records why graduating a preventive check is nevertheless the right call rather than extending a window with no terminating condition.
> v0.14 (amended 2026-08-15): sec 3.2's statement of WHY a command description is not a trigger surface is corrected. It reasoned that a command is not a skill; Claude Code states that *"Custom commands have been merged into skills"* and that the `commands/` directory holds *"skills as flat Markdown files"*. **A command IS a skill** - one whose invocation is user-controlled - and that is the real reason its description does not perform model-facing trigger matching. The RULE is unchanged; only its justification is. ADR 0048 is amended in place and carries the full correction.
> v0.14: **three checks added and one normative MUST demoted**, all from the v1.14.0 ADR pack (ADRs 0046 to 0052), and every one of them measured before it was written.
> `U15` (`agents-dir-registerable`, sec 3.3, ADR 0046): every `.md` under `agents/` MUST be a registered subagent. Claude Code registers **every** file it finds there - a probe registered `README` and `_README` as subagents - so a file excluded from the plugin's own registration is still live, and escapes every check that reads the registration list. The obvious alternative (pointing the four Silver checks at the runtime list) was prototyped and **rejected**: its remediation tells the author to declare `agents/README.md` as a subagent, creating the phantom the `G8` `agents/` exemption exists to prevent. `U16` (`metadata-placement`, sec 3.7, ADR 0050): a sec 3.7 governance key declared at the TOP LEVEL, where nothing reads it. The frontmatter **vocabulary is now stated as OPEN** in sec 3.8 - strictness was rejected because 44.9 percent of 2342 measured skills carry a key this Standard does not name, and sec 3.7 calls the upstream `metadata` map arbitrary. `U17` (`catalogue-manifest-shape`, sec 12, ADR 0052): a `marketplace.json` that is unparseable, has no `plugins` array, or MIXES skill-source and plugin-source entries, so that no scope reads it or only half of it is read. **`U17` is `warn` at both 0.13 and 0.14 and becomes a gate-failing `error` at 0.15**, because a census found zero real instances of either shape: it is preventive, not corrective.
> v0.14 (continued): also at 0.14, with no new check: the **workflow half of the components mirror** (sec 3.4, ADR 0047) - a `_workflows/<name>.md` on disk MUST be declared in `components.workflows` and vice versa, introduced here as a `warn` and gate-failing at **0.15**; **sec 3.2's command-description MUST is DEMOTED to a SHOULD** (ADR 0048), because it was unenforceable as written and 0 of 14 commands in the reference family satisfied it, this toolkit's own two included; and **sec 8.1 is scoped to skills and its scorer now DECLINES rather than fails a language it cannot read** (ADR 0049), after the bar was found unpassable in French by construction. Sec 12 additionally records that a catalogue-level finding is never a numbered requirement laid on an individual plugin (the unilateral-remedy test, ADR 0051), which **closes** the question of graduating cross-member findings. Per sec 7.7 a plugin pinned below 0.14 sees a `warn` for `U15` and `U16` and adopts them by re-pinning; `U17` and the workflow mirror are `warn` for every pin below 0.15. The Universal checks are now `U1-U9`, `U11-U17`; the spine is `U1-U9` + `U11-U17` + `S1-S8` + `G1-G10` = **34**.
>
> v0.13: `U14` (`agent-restricted-fields`) added to the Universal tier (ADR 0045). An agent shipped inside a plugin MUST NOT declare `hooks`, `mcpServers` or `permissionMode`: Claude Code refuses these on plugin-shipped agents **for security reasons**, in the vendor's own words, so an author who writes one has configured something the runtime will not honour and receives no signal that it was refused. Detected across catalogue members since v0.12 as the marketplace `A6` reading; promoted to a numbered requirement here so a plugin graded on its own is told too. Per sec 7.7 a plugin pinned below 0.13 sees a `warn`; adopting 0.13 is what makes it gate. `U13` (`skill-registration`) graduates to a gate-failing `error` at this version, as scheduled by ADR 0035, and the string-shaped `S4` chain-declaration cap lifts, as scheduled by ADR 0041. The Universal checks are now `U1-U9`, `U11-U14`; the spine is `U1-U9` + `U11-U14` + `S1-S8` + `G1-G10` = **31**.
>
> v0.12: `U13` (`skill-registration`) added to the Universal tier (ADR 0035). A plugin whose manifest enumerates skills MUST register every skill it ships on disk, and every registered skill MUST exist on disk - a skill on disk but unregistered ships invisibly to installers, a registered skill with no directory cannot be delivered. This is the first Standard growth since the 0.11 relaxation; per sec 7.7 it ships as a `warn` for the 0.12 minor (the first live use of the burndown) and becomes a gate-failing `error` at 0.13. The Universal checks are now `U1-U9`, `U11-U13`; the spine is `U1-U9` + `U11-U13` + `S1-S8` + `G1-G10` = **30**.
> v0.11: `U10` (`no-dashes`) retired from the conformance spine (ADR 0028, house style is not a portability requirement). The no-em-dash / no-en-dash rule is a stylistic house preference with no portability or vendor basis (agentskills.io, Claude Code, and Codex impose no such rule), so it is no longer a graded requirement of a skill/plugin standard. A plugin MAY still enforce it for itself with an opt-in `PreToolUse` hook (the toolkit ships one in `hooks/`); the gate no longer flags em or en dashes in any plugin it evaluates. The Universal checks are now `U1-U9`, `U11`, `U12`; the spine is `U1-U9` + `U11-U12` + `S1-S8` + `G1-G10` = **29**.
> v0.10: The documentation-depth build-out (ADR 0024). `G7` is reclassified from the tier-inclusion statement (now an unnumbered structural property) to the **`docs-frontmatter`** check; the docs frontmatter taxonomy is pinned in sec 8.4. The build-out adds five checks: `U12` (`mermaid-valid`, Bronze - every fenced mermaid block is structurally valid) and `G8` (`folder-readme`), `G9` (`source-doc`), `G10` (`docs-presence`) at Gold, alongside `G7` (`docs-frontmatter`). The Gold checks are now `G1-G10` and the spine is `U1-U12` + `S1-S8` + `G1-G10` = **30**.
> v0.9: Runner Node baseline raised from EOL Node 20 to >=22.12.0; recommended pin Node 24. See ADR 0025.
> v0.8: Codex contract revised to the native plugin + marketplace model (sec 3.2/3.3/3.9/10.1 + Appendix A), per the 2026-05-27 spike against Codex CLI v0.133. Sec 12 marketplace updated to describe Codex's concrete native marketplace alongside Claude's (in a separate task).
> v0.7: Codex-review judgment calls applied - a minimal `library.json` (name/version/tier) is now REQUIRED at every tier (5/2.1/2.5; "loose components" without it are not a plugin); added component specs for **MCP server** (3.9) and **AGENTS.md** (3.10).
> v0.6: Second Codex review consistency fixes - `library.json` clarified as authored SoT not generated (2.6 G4); component-history rule made coherent (version all tiers; HISTORY required Silver+, recommended Bronze; match-when-present - 3.7/7.3/2.5); Codex emission paths reconciled to one contract (10.1; residual packaging note in Appendix A); chain-contract location pinned to `agents/_chain-permitted.yaml` (3.6/10.1); `_workflows/` added to layout (10.1); command parity note (3.2); 20+ trigger-eval SHOULD (8.3); "one plugin (release) version" wording (0).
> v0.5: Final open items resolved (research-backed). Codex command target = a **skill** (custom prompts deprecated; 3.2); Codex subagents via `config.toml` `[agents.*]` + per-role `.toml` (3.3); **output styles are Claude-only**, statusline differs (2.3); Codex skills agentskills.io-compatible (3.1). **`library.json` field schema pinned** (5.1). **Chain contracts = conditional MUST** - required iff chaining is used (3.6, 2.2). Appendix A: all items resolved or deferred (badges).
> v0.4: **Two-axis terminology** (Section 0) - *structure* (component = unit of reuse, plugin = unit of release that holds the one version, workspace, marketplace) vs *quality* ("skill library" = a plugin conforming to this Standard, graded Bronze/Silver/Gold - a grade, not an artifact). Swept the document so requirement subjects say "plugin"; "library" is reserved for the grade, the Standard's name, and the `library.json` filename. Renamed Section 10 "Library anatomy" -> "Plugin anatomy" (root `library/` -> `<plugin>/`) and Section 5 "Library manifest" -> "Plugin manifest". **Version-propagation pinned** (7.4): one plugin version = max component bump since last release (MUST). Quick-calls resolved in Appendix A (Node >=20 LTS, sample count, description rubric 0.7, tier-reporting format).
> v0.3: Codex-review fixes - `version` now REQUIRED at every tier (3.7, matching 7.3; added to the 2.5 Bronze cell); backlog location unified to `docs/internal/backlog/` (7.1 + Appendix A, matching 10.1); manifest model resolved to canonical `library.json` + generated native manifests (5, 10.1, 10.3, Appendix A); Codex emitter research-gate noted in Appendix A; **Gold criteria frozen as G1-G7 in new Section 2.6** (required-baseline vs deferred-elaboration line drawn), Appendix A Gold item resolved.
> v0.2: added principle 7 (a la carte adoption), tier requirements (2.5), per-component anatomy + dual representation (10.2-10.3), output-contract structure (11), version-required (3.7), Section 12 (distribution and marketplaces + the embedded-marketplace anti-pattern), and `docs/internal/` governance layout.
> Status: normative, decision-complete for v1. Canonical pair with the committed design record [`docs/internal/DESIGN.md`](docs/internal/DESIGN.md). Decision-journey provenance is retained in the project's gitignored working docs.
> This document defines what a best-in-class, advanced, multi-agent skill library is, and is the source of truth every tool in agent-skills-toolkit enforces.

The key words MUST, MUST NOT, SHOULD, SHOULD NOT, and MAY are used as defined in RFC 2119.

---

## 0. Scope and intent

This Standard describes how to structure a **plugin** as an advanced skill library that goes beyond a flat collection of standalone skills. It defines components (skills, commands, subagents, hooks, workflows, chain contracts), the rules that keep a plugin portable across agents, and the CI and release expectations that keep a plugin healthy at scale.

It targets two agents as first-class: **Claude Code (CC)** and **OpenAI Codex CLI (CX)**. Its portable components (Section 2.1) remain compatible with the broader agentskills.io ecosystem (~50 agents).

A plugin conforms by meeting the core rules. It MAY switch on any of the house rules as well (Section 2).

### Terminology (two axes)
The vocabulary is strict because two independent axes never mix.

*Structure - what a thing physically IS:*
- **Skill** - one `SKILL.md`. The atomic capability.
- **Component** - any single building block: a skill, command, subagent, hook, workflow, chain contract, or MCP server. The **unit of reuse** (usable standalone in any repo).
- **Plugin** - a package of components with a manifest and a version; the installable artifact. The **unit of release**, and the thing that **carries the version**.
- **Workspace** - a directory holding several plugins developed together (e.g., `product-on-purpose/`). Not installable.
- **Marketplace** - a catalog that lists plugins for discovery and install. Separate from the plugins it lists.

*Quality - whether a plugin conforms to this Standard:*
- **Skill library** - **not a separate artifact.** The designation for a plugin that conforms to this Standard (Section 2). "Library" names that property, not a thing. The *advanced skill library* of the title is a plugin that goes beyond a flat collection of standalone skills.

The path is **loose components -> plugin -> skill library**. There is exactly one **plugin (release) version**, carried on the plugin manifest; components also carry their own local versions, which roll up into it (Section 7.4).

---

## 1. Principles

1. **Composable over monolithic.** Each component MUST do one thing and be usable independently.
2. **Instruction budget.** Frontier models reliably follow on the order of 150 to 200 instructions. A plugin SHOULD treat context as scarce; every instruction MUST earn its place.
3. **Progressive disclosure.** Detail MUST load on demand (references, scripts, assets), not up front.
4. **Agent-native.** Components MUST be written for an agent reader, not as human docs an agent happens to consume.
5. **Portable by default, agent-specific by choice.** The portable components of a plugin (Section 2.1) MUST be usable on any compliant agent, and a plugin MAY add agent-specific components.
6. **Self-evidence.** A plugin SHOULD be able to validate itself against this Standard in CI.
7. **A la carte adoption.** Any single component MUST be usable without adopting the rest of the plugin or the Standard. A skill dropped into an existing plugin works on its own; conformance is a property of the whole plugin, not a precondition for using one piece.

---

## 2. Conformance: core rules and house rules

This Standard has 35 rules, of two kinds.

- **Core rules.** The 13 core rules ask whether a plugin works. Each one finds a plain defect, or something that the documentation of Claude Code, Codex or the agentskills.io format rules out or advises against. They apply to every plugin. Section 2.5 lists them.
- **House rules.** The 22 house rules are conventions of this Standard. No runtime enforces them. A plugin chooses them, one by one or all together. Section 2.6 lists them. A plugin switches them on in its `askit.config.json` (Section 7.7); [the rules](docs/reference/rules.md) shows the settings. A `tier` that is still in `library.json` switches none on (Section 5.1).

**Conformance.** A plugin conforms to this Standard when its `library.json` pins an edition in `standard`, and no core rule reports an error at that edition. A warning does not end conformance. The severities in Section 2.5 decide this, and the pinned edition can hold an error back to a warning (Section 7.7). A waiver (an entry under `suppressions` in `askit.config.json`) does not count here. Neither does another severity that a plugin or a profile sets for a core rule. The profile `house` in `askit.config.json` switches on all house rules, and it also makes `U4` (name matches folder) an error. A check can then fail while the plugin still conforms. Switching a house rule on adds an obligation, and it does not change whether the plugin conforms.

**Whom an obligation binds.** This document states obligations for plugins, components and tools. The rule that checks an obligation decides whom it binds.

- If a core rule checks it, it binds every plugin.
- If only a house rule checks it, it binds a plugin that switches that rule on, and no other plugin. Section 5 is the exception: its required fields are asked of every plugin that pins an edition. Only `U1` (library manifest) checks all of them, so a run without `U1` can pass a plugin that lacks one. A missing `name`, `version` or `description` does not by itself end conformance. It does so where a core rule reports an error for it, as `U8` (manifests agree) does when a native manifest has a `version` and `library.json` has none.
- If no rule checks it, it stands as it is written, and no result says whether it is met.
- If its subject is a tool, it binds the tool.

Where a rule checks only a part of a sentence, the rest of that sentence binds the same plugins as the part that is checked, and no result says whether the rest is met. Where a core rule and a house rule each check a part, each part follows its own rule. The [coverage page](docs/reference/standard-coverage.md) lists every sentence of Sections 1 to 12 that has a "must" in capitals, with the rule that checks it or the reason why none does. Sections 2.5 and 2.6 say it for each rule.

Sections 2.1 to 2.3 sort the components by how portable they are. Claude Code and Codex support the same *concepts*, but often in different *file formats*. The three groups put no plugin above another, and a plugin may use components from any of them.

### 2.1 Components with the same files on every agent
Components whose **identical files** work across all agentskills.io-compliant agents.
- agentskills.io skills (`SKILL.md` + `references/`, `scripts/`, `assets/`)
- `AGENTS.md` project instructions
- MCP server definitions (the server is portable; only its registration location differs)

These obligations are for every plugin, and core rules check all of them except item 2. Section 5 covers `library.json`, and Section 3.10 covers the root `AGENTS.md`.

1. Every skill in the plugin MUST be agentskills.io-compliant (Section 3.1). `U3` (valid header) and `U4` (name matches folder) check it.
2. A skill that has environment requirements MUST declare them in `compatibility`. No rule checks this.
3. Every fenced `mermaid` block MUST be structurally well-formed: a recognized diagram keyword, balanced brackets and no tabs. Otherwise it shows a broken box instead of a diagram (`U12`, `mermaid-valid`; only where the plugin has diagrams).
4. Where a manifest of the plugin lists the skills, every skill directory on disk MUST be registered there, and every registered skill MUST exist on disk (`U13`, `skill-registration`). Such a manifest is `library.json` with `components.skills`, or a `.claude-plugin/marketplace.json` whose `plugins[]` entries point under `skills/`. A skill on disk but unregistered ships invisibly to installers; a registered skill with no directory cannot be delivered. Introduced at Standard 0.12 as a `warn`, and an `error` from 0.13.
5. An agent under the plugin's `agents/` directory MUST NOT declare `hooks`, `mcpServers` or `permissionMode` (`U14`, `agent-restricted-fields`). Claude Code's subagents documentation states, verbatim (read 2026-09-28): "For security reasons, plugin subagents don't support the `hooks`, `mcpServers`, or `permissionMode` frontmatter fields." The runtime ignores the field when it loads the agent, and nothing tells the author, so what they believe they configured is simply not in effect. Introduced at Standard 0.13; a plugin pinned below 0.13 sees a `warn` until it adopts 0.13. Applies to every agent the plugin ships, independent of its declared `agent-targets`, because a consumer can install any plugin into Claude Code and `agent-targets` is a declaration of intent rather than an installation constraint (ADR 0045).

### 2.2 Components that need one format per agent
Concepts both CC and CX support, but in **different formats**, so they MUST be emitted per agent target, for each agent that takes them from a plugin.
- Subagents, slash commands, plugin packaging, workflows, chain contracts.

House rules check these obligations. Each one binds a plugin that switches on the rule it names:

1. The plugin MUST declare its **agent targets** (`claude`, `codex`, or both) in `library.json` (Section 5). The rule is `S1` (agent targets).
2. Each of these components that the plugin ships MUST be present in the correct format for every declared target that takes it from a plugin (Section 3). Codex takes no subagents from a plugin (Section 3.3). The rule is `S6` (manifest per agent), which checks the native manifests only.
3. A chain contract MUST cover every skill or subagent that invokes another (Section 3.6). This is conditional: required when chaining is used, not otherwise. The rule is `S4` (agent chains).

### 2.3 Lifecycle and agent-specific capabilities
Deep, lifecycle, and often agent-specific capability.
- Hooks (session lifecycle, tool-use guards), output styles, statusline, and full self-hosting CI.

Some of these exist on only one agent. **Output styles are Claude-only** (Codex has no equivalent), and the **statusline differs** (Claude uses a custom script; Codex configures a built-in picker via `config.toml` `tui.status_line`). A plugin claims these only for the agents that support them; their absence on an agent is not a conformance failure.

Each of these obligations binds a plugin that switches on the rule it names:

1. Every hook MUST be documented, with its event and its scope (Section 3.5). The rule is `G1` (hook write-ups), which does not read the scope.
2. The plugin MUST provide CI that validates it against this Standard (Section 4). The rule is `G2` (check in CI).
3. The plugin MUST pass that validation (self-hosting). This binds a plugin that switches on `G2` (check in CI), but no rule checks it: `G2` reads the workflow file and does not see whether a run passed.

### 2.4 Results and reports
A skill declares its portability with the agentskills.io `compatibility` field. A plugin declares its agent targets in its manifest, where Section 5.1 requires them.

A check of a plugin has one of four results.

| Result | When |
|---|---|
| Pass | No errors and no warnings. |
| Pass with warnings | No errors, and at least one warning. An error that the pinned edition holds back to a warning counts as a warning. |
| Fail | At least one error. |
| Could not run | The command, the folder or the configuration has to be corrected first. |

A finding that is waived does not change the result. So a plugin can pass and still not conform, when it waives an error of a core rule, switches a core rule off or lowers it (Section 2). A result states which rules ran. A rule that did not run is never counted as passed. A report also lists the findings that are waived, and those that the pinned edition holds back. A result for a plugin that pins no edition says that no edition is claimed.

**Report format.** Tooling MUST emit both a machine-readable and a human-readable form. The machine form names the result, says how many rules ran and with which configuration, and lists the findings keyed to their requirement IDs. A full evaluation report also names each rule and its outcome. This is an extract of one:
```json
{ "schemaVersion": 2,
  "result": "fail",
  "verdict": "Fail: 13 core rules, and 1 house rule this plugin chose. 21 house rules not run.",
  "summary": { "errors": 1, "warns": 0 },
  "checks": [
    { "reqId": "U6", "kind": "core", "outcome": "fail" },
    { "reqId": "S3", "kind": "house", "outcome": "pass" },
    { "reqId": "G4", "kind": "house", "outcome": "not-run" } ] }
```
The human form is a one-line summary, such as the `verdict` above. The list of findings is the actionable payload: it is a to-do list. A result covers the rules that ran and nothing else. It is not a review of the content, a safety audit, or a statement that the skills work.

### 2.5 The core rules
These rules run for every plugin. A finding of a rule that warns does not fail a plugin, unless the plugin or its profile raises that rule to `error`. The profile `house` does so for `U4` (name matches folder). Where the third column says "here", the row itself is the only statement of the rule.

| Rule | What it checks | Stated in | A finding is |
|---|---|---|---|
| `U3` (valid header) | A skill's header parses, and has a name, and a description within the length limit. The characters and the length of the name are checked only where it equals the folder name. Where it differs, `U4` (name matches folder) reports that instead. | 3.1, 3.8 | an error |
| `U4` (name matches folder) | A skill's name equals its folder name. | 3.1 | a warning |
| `U6` (links resolve) | Every relative link of the form `[text](path)` in a `SKILL.md`, and in the Markdown files directly in its `references/`, leads to something that exists. | here | an error |
| `U7` (body length) | A skill's body stays within 500 lines. | 1, 3.1 | a warning |
| `U8` (manifests agree) | `library.json` and the native manifests can be read, and carry the same name and version. | 5 | an error; a name that differs is a warning |
| `U9` (package version) | `package.json`, where it has a version, carries the version of `library.json`. | here | an error |
| `U11` (MCP servers) | Every MCP server definition is well-formed, and has no recognizable secret in its `env`, its `bearer_token` or its URL. | 3.9, 9 | an error; an HTTP server with no address is a warning |
| `U12` (diagrams) | Every Mermaid diagram is structurally valid. | 2.1 | an error |
| `U13` (skills registered) | Where a manifest lists the skills, the list and the disk agree. | 2.1 | an error |
| `U14` (refused agent fields) | No agent declares a field that Claude Code refuses. | 2.1 | an error |
| `U15` (agents folder) | No `README.md` and no Markdown file with a leading underscore lies under `agents/`, because Claude Code loads each one as a subagent. | 3.3 | an error |
| `U17` (marketplace file) | A marketplace file can be read and does not mix two kinds of source. | 12 | an error |
| `U18` (command size) | A command stays under the size at which Codex skips it. Only for a plugin that names `codex` in `agent-targets`. | 3.2 | a warning |

The letter in an ID is historical. It does not say whether a rule is a core rule or a house rule. `U10` (no dashes) was retired at Standard 0.11.

### 2.6 The house rules
A plugin that switches on a house rule MUST meet the obligation in the row of that rule, and tooling MUST verify it. The last column says what the check does not see. "Here" in the third column has the same meaning as in Section 2.5.

| # | Obligation | Stated in | What the check does not see |
|---|---|---|---|
| U1 | **Library manifest.** `library.json` exists and has `name`, a semver `version`, `description` and `standard`. | 5, 5.1 | the value of `name`, `description` and `standard`, such as whether the name is kebab-case and equals the directory name |
| U2 | **Root agent guide.** A root `AGENTS.md` exists. | 3.10 | its links and its counts |
| U5 | **Description score.** A skill's description says what the skill does and when to use it. This rule only warns, unless the plugin sets it to `error`. | 3.1, 8.1 | a description that is not in English, and whether a description that scores well really says what the skill does |
| U16 | **Header placement.** The keys of Section 3.7 sit under `metadata` in a skill's header. | 3.7 | the headers of commands and subagents, and the key `verified-against` |
| S1 | **Agent targets.** `library.json` names the agents that the plugin supports. | 2.2, 5.1 | a missing `library.json`, which `U1` reports |
| S2 | **Name prefix.** `library.json` declares a prefix, and every skill, command and subagent carries it. | 5.1, 8.2 | other component types, and a missing `library.json` |
| S3 | **Component list.** The component index in `library.json` and the disk list the same skills, subagents, commands, workflows and MCP servers. | 3.4, 5.1 | hooks and chain contracts, the `path` and `version` of an entry, and a missing `library.json` |
| S4 | **Agent chains.** Every call that a component declares is permitted, and the contract names only components that exist. | 3.6 | a call that is not declared, and whether the contract permits the steps of a workflow |
| S5 | **Workflow steps.** Every step names a skill that exists. | 3.4 | steps that are only in the text of the workflow |
| S6 | **Manifest per agent.** Every declared target has its native manifest, which points to the MCP servers where there are any. | 2.2, 3.9 | the format of any other component |
| S7 | **Command mapping.** Every command has a description and names the one skill or workflow that it runs. | 3.2 | what the description says, and whether a skill and a workflow have the same name |
| S8 | **Status agrees.** A status in a component's header equals the status of its entry in `library.json`. | 5.1 | workflows, hooks and MCP servers |
| G1 | **Hooks documented.** Every hook present documents its event, trigger, matcher (if applicable), scope, and failure behavior. | 3.5 | scope and failure behavior |
| G2 | **Self-hosting CI that invokes the gate.** The plugin ships a CI workflow that runs the core rules and the house rules it chose, via the portable scripts. This row does not say "and passes", because an offline reader of workflow text cannot see that (HC-09, the G2 clause-versus-check gap). | 4 | which command, folder or rules the workflow names, whether a trigger fires, whether a run happens, and whether CI is green |
| G3 | **Eval/regression coverage for chains and hooks.** Each chain contract and each hook has at least one eval/regression case; CI executes them; a regression check confirms that changing one component does not silently break a chained consumer or a hook. The bar is structural + behavioral *presence and execution*. | 8.3 | whether an eval set holds a case, and whether CI executes one (HC-07, the CI promise of `G3`, is open) |
| G4 | **Generated index and manifests.** `INDEX.md`, the native plugin manifests (`.claude-plugin/plugin.json`, Codex `plugin.json`), and `manifest.generated.json` are generated from the **authored** `library.json` + component frontmatter (`gen-index`, `gen-manifest`) and drift-checked; a hand-edited generated file is an `error`. (`library.json` itself is authored, NOT generated - see Section 5; its `components` index MAY be synced from on-disk frontmatter and is drift-checked the same way.) | 5, 10.3 | everything but `INDEX.md`. `U8` (manifests agree) compares the name and version of the native manifests |
| G5 | **Release notes.** The plugin maintains `RELEASE-NOTES.md` (curated, user-facing), distinct from `CHANGELOG.md`. | 10.6 | whether the text is curated |
| G6 | **Deprecation policy.** The plugin defines and follows a deprecation policy: `status: deprecated` + `deprecated-by` + `remove-in` handling, and tooling recognizes deprecated components. | 7.5 | whether a removal lands in a MAJOR and in the changelog |
| G7 | **Docs frontmatter taxonomy.** Every published `docs/**` page (excluding `docs/internal/`) carries the Section 8.4 taxonomy. Conditional on a published docs tree. | 8.4 | whether a description follows the shape of Section 8.1, the form of `doc-role`, and pages that are not `.md` files |
| G8 | **Folder-README inventory.** Each of the folders below, where it exists, carries a `README.md` with a frontmatter `title` and an inventory whose listed immediate children set-equal the folder's actual immediate children (ADR 0024 D1.1). The folders are `scripts` with its `checks`, `generators` and `lib`, `templates`, `evals`, `.github/workflows`, `site/scripts`, `hooks`, each folder directly in `skills/`, and each folder directly in `docs/` except `internal`. | here | any other folder |
| G9 | **Source docblocks.** Every hand-authored `*.mjs` / `*.js` / `*.py` in the folders that the check looks at (`scripts/`, `site/scripts/` and `hooks/`) carries a four-field header docblock (what it is / what it does / why / what uses it) in its first lines (ADR 0024 D1.2). Presence of the four fields, never prose quality. Conditional on such a file existing. | here | the quality of the text |
| G10 | **Docs presence.** The four Diataxis quadrants (`docs/{tutorials,how-to,reference,explanation}`) are non-empty, every ADR (`docs/internal/decisions/NNNN-*.md`) carries a `## TL;DR`, and the `doc-role: architecture-overview` page resolvably links the `architecture-detailed` page (ADR 0024 D4 / sec 10.4). Conditional on a published docs tree. | here | whether the link to the detailed page stands outside a code block |

Two things are not required by any house rule: an eval **engine** that judges the results (Static / LLM-Judge / Monte-Carlo), which goes beyond `G3` (chain tests), and a `deprecate` **automation skill**, which goes beyond `G6` (retirement details).

The repository of this toolkit switches on all 22 house rules for itself. It MUST pass all 35 rules before a release.

---

## 3. Component specifications

Each component spec gives: purpose, required structure, fields, per-agent format, validation rules.

### 3.1 Skill
- **Purpose:** package procedural knowledge an agent loads on demand.
- **Structure:** a directory whose name equals the skill `name`, containing `SKILL.md`; OPTIONAL `references/`, `scripts/`, `assets/`.
- **Frontmatter (agentskills.io):**
  - `name` (REQUIRED): 1-64 chars, lowercase `a-z`/`0-9`/`-`, no leading/trailing/consecutive hyphen, MUST equal parent directory name.
  - `description` (REQUIRED): 1-1024 chars; MUST state what the skill does AND when to use it, with trigger keywords.
  - `license` (OPTIONAL).
  - `compatibility` (OPTIONAL): 1-500 chars; environment/product requirements; this is how a skill states its portability (Section 2.4).
  - `metadata` (OPTIONAL): arbitrary string map; this Standard's conventional keys are defined in Section 3.7.
  - `allowed-tools` (OPTIONAL, experimental).
- **Validation rules:** frontmatter MUST validate; `SKILL.md` SHOULD be < 500 lines and instructions < ~5000 tokens; deep content MUST move to `references/` (one level deep).
- **Per-agent format:** identical across agents. Both Claude Code and Codex consume agentskills.io-compatible skills (Codex reads them from `.agents/skills/` in-repo and `$HOME/.agents/skills` globally), so the same `SKILL.md` runs on both unchanged - this is what makes skills the portable base of a plugin (Section 2.1).

### 3.2 Slash command / invocation
- **Purpose:** give a skill an explicit, user-invocable entry point.
- **CC format:** `commands/<name>.md` with command frontmatter and `$ARGUMENTS`/named args.
- **CX format:** the Codex target is a **skill packaged inside a Codex plugin** (`.codex-plugin/plugin.json` plus the skill at `skills/<name>/SKILL.md` within the plugin), explicitly invocable. Standalone custom prompts (`~/.codex/prompts/*.md`) remain deprecated in favor of skills; tooling MAY emit the legacy prompt behind an explicit flag with a deprecation warning, but the default Codex target is a skill within a plugin.
- **Rules:** a command MUST map to exactly one skill or workflow. Its `description` MUST be non-empty and state what invoking the command does, and it SHOULD agree with the backing skill's intent. For multi-target plugins, a command MUST be emitted in each target's format (CC: `commands/<name>.md`; CX: the backing skill, explicitly invocable).
- **A command's `description` is a LABEL, not a trigger surface, and is not held to the sec 8.1 discoverability bar.** The reason is INVOCATION CONTROL, not component type. Claude Code states that *"Custom commands have been merged into skills"* and that a `commands/*.md` file and a `skills/<name>/SKILL.md` *"both create `/deploy` and work the same way"*; the `commands/` directory holds *"skills as flat Markdown files"* (read 2026-08-15). **A command is therefore a skill** - one whose invocation is user-controlled. What distinguishes it is that a model does not load it automatically, so its description is not performing model-facing trigger matching, and applying a trigger-quality bar measures a property the artifact does not exercise. The same runtime exposes `disable-model-invocation` and `user-invocable` frontmatter to declare that control explicitly. On Codex there is no command artifact at all (see the parity note below), so the backing skill's description does the triggering. Measured before this was written: **0 of 14 commands across the reference family satisfy the sec 8.1 bar, including this toolkit's own two - whose backing skills, of identical name and intent, score 1.00** (ADR 0048, as amended 2026-08-15). The agreement obligation above is therefore a SHOULD: it is real, and it is not machine-checkable.
- **A command a target's migration would DROP is a defect of the plugin, not of the target.** On a plugin that declares `codex` as an agent-target, every `commands/*.md` SHOULD stay under the byte cap at which Codex's command migration refuses it (`U18`, `command-size-cap`). Codex migrates a plugin's commands into skills and **skips** any whose rendered skill exceeds `MAX_MIGRATED_COMMAND_SKILL_BYTES` (4000 bytes, read 2026-09-05 from `openai/codex` at `52e73e3a`): the loop moves on, no `SKILL.md` is written, and no error is raised anywhere. The command therefore does not exist on Codex, and absence has no symptom - which is why this is the requirement rather than a note. The cap applies to the RENDERED skill, so the check measures the source file as a declared proxy and reports at `warn`; asserting an exact rendered size would be claiming a measurement it did not take. Introduced at Standard 0.16 and **permanently `warn`** (ADR 0058, corrected by ADR 0061). It does **not** graduate, and no revision is scheduled to make it gate: the check measures the source file as a declared proxy for a rendered skill it never sees, and an error would assert a measurement it did not take. **This clause previously read "it gates from 0.17", which was false** - the check emits `warn` natively, so its `until: "0.17"` cap was a no-op that would have changed nothing when the window closed.
- **Parity note:** on Codex a "command" is realized as an explicitly-invocable skill, not a distinct command artifact. This is **functional parity, not identical UX** - the same intent is invocable on both agents, but Codex users invoke a skill rather than a `/command`. Tooling and docs MUST set this expectation rather than implying byte-for-byte command equivalence.

### 3.3 Subagent
- **Purpose:** a bounded delegate with its own tools and prompt.
- **CC format:** `agents/<name>.md` (markdown + frontmatter; auto-discovered, @-mentionable).
- **CX format:** Codex custom agents are declared in a `config.toml` `[agents.<name>]` table (`description`, `config_file`, optional `nickname_candidates`) with the role defined in a per-agent TOML (e.g., `agents/<name>.toml`). **As of Codex CLI rust-v0.153.3 (re-verified 2026-09-04) these are a USER/PROJECT `config.toml` concern, NOT a plugin-distributable component:** the Codex plugin manifest (`plugin.json`) has no `agents` field (its component pointers are `skills`/`hooks`/`mcpServers`/`apps`), and `[agents.*].config_file` resolves relative to the `config.toml` that defines it, with no plugin-to-config merge path. A distributed plugin therefore CANNOT ship Codex-ingested subagents; subagents are effectively a Claude-only component for plugin distribution until Codex adds an `agents` manifest field. Built-in Codex roles include default/worker/explorer.
- **Rules:** a subagent MUST declare its purpose and the narrowest tool set it needs. A subagent that may be invoked by skills MUST appear in a chain contract (3.6). A subagent declares its target agents via `agent-targets` (3.7); because Codex does not ingest plugin-shipped subagents (above), a subagent distributed in a plugin targets Claude (`agent-targets: [claude]`). The "emit both formats" rule applies to components Codex CAN ingest as a plugin (skills, hooks, MCP); it does NOT apply to subagents under the current Codex plugin model.
- **Every `.md` file under `agents/` MUST be a subagent** (`U15`, `agents-dir-registerable`). Claude Code discovers subagents by scanning `agents/` for `*.md` and registers **every file it finds**: a directory holding `real-agent.md`, `README.md`, `_README.md` and `README.txt` registers three subagents, `real-agent`, `README` and `_README`. The underscore prefix protects nothing; only the non-`.md` extension is skipped. A file the plugin excludes from its own registration is therefore still a live subagent, with whatever name and frontmatter it happens to carry, and it escapes every check that reads the registration list. There are exactly two conformant resolutions and neither is "register the folder guide": **make it a real subagent** (rename a `README.md` or a file with a leading underscore; with `S2` (name prefix) switched on it also carries the prefix, and with `S3` (component list) switched on it is also declared in `library.json` `components.subagents`), or **move it out of `agents/`**. Folder documentation for `agents/` belongs in `AGENTS.md` or the root README's component table; for the same reason, `agents/` is excluded from the meaningful-folder README requirement (`G8`, sec 2.6). Introduced at Standard 0.14; a plugin pinned below 0.14 sees a `warn` until it adopts 0.14 (ADR 0046).

### 3.4 Workflow
- **Purpose:** an ordered arc chaining multiple skills toward an outcome.
- **Format:** `_workflows/<name>.md` defining ordered steps, the skill invoked at each step, inputs/outputs handed between steps, and exit criteria.
- **Rules:** every skill referenced MUST exist; every chaining step MUST be permitted by a chain contract (3.6); a workflow SHOULD declare which agent targets it supports. A workflow file MUST be mirrored in the components index: every `_workflows/<name>.md` on disk MUST be declared in `library.json` `components.workflows`, and every declared workflow MUST exist on disk (`S3`, `components-index`; the same bidirectional mirror sec 5.1 requires of skills, subagents and commands). A workflow on disk but undeclared ships invisibly to installers; a declared workflow with no file cannot be delivered. **Introduced at Standard 0.14 and, per sec 7.7, held at `warn` through 0.14; the window closed and it is a gate-failing `error` from 0.15** (ADR 0047, and the graduation decision in ADR 0047's 2026-08-18 correction). A folder `README.md` and `_`-prefixed control files under `_workflows/` are not workflows and are excluded from the mirror.

### 3.5 Hook
- **Purpose:** event-driven enforcement or context injection.
- **CC:** 31 events (session lifecycle, tool loop, subagents, file/config, notifications). Registered in `settings.json`, plugin `hooks/hooks.json` (using `${CLAUDE_PLUGIN_ROOT}`), or component frontmatter. Types: `command`, `http`, `mcp_tool`, `prompt`, `agent`.
- **CX:** a smaller event set of **12** (read 2026-09-04): `SessionStart`, `SessionEnd`, `SubagentStart`, `PreToolUse`, `PermissionRequest`, `PostToolUse`, `PreCompact`, `PostCompact`, `UserPromptSubmit`, `SubagentStop`, `Stop`, `Interrupt`. Handler types are **not** the Claude set: only `command` and `mcp_tool` execute. The vendor's words are *"`command` and `mcp_tool` handlers are supported. `prompt` and `agent` handlers are parsed but skipped"* - so a `prompt`- or `agent`-type hook shipped to Codex is a silent no-op, not an error.
- **Rules:** each hook MUST document its event, trigger, scope, and failure behavior. A blocking hook (e.g., PreToolUse deny) MUST emit an actionable message. Hooks MUST be idempotent where the event can repeat.

### 3.6 Chain contract
- **Purpose:** make safe inter-component invocation explicit rather than implicit.
- **Format:** an `agents/_chain-permitted.yaml` declaring, per skill/subagent, which other components it MAY invoke; and an OPTIONAL `agents/_pairing.yaml` declaring recommended skill+subagent pairings.
- **Rules:** chain contracts are a **conditional MUST** - required if and only if chaining is used. Any component that invokes another MUST be listed in a chain contract; a plugin that contains **no** inter-component invocation is NOT required to ship a `_chain-permitted.yaml` (no empty governance files for plugins that do not chain). Tooling MUST flag invocations not covered by a contract (orphans) and contract entries pointing at missing components (phantoms). This conditional rule is what makes the contract a safety mechanism rather than ceremony: it binds exactly when there is an invocation to make safe.

### 3.7 Conventional `metadata` keys
Within the agentskills.io arbitrary `metadata` map, this Standard defines these keys. `version` is REQUIRED on every component. A `HISTORY.md` SHOULD be maintained (Section 7.3); **when a `HISTORY.md` is present, `version` SHOULD equal its latest entry.** **No tooling checks this**, and an earlier revision of this line said it did (v0.17). The rest are RECOMMENDED for governance:
- `version` (string, semver), `updated` (date), `audience` (`beginner`|`intermediate`|`advanced`), `category` (string), `agent-targets` (list), `status` (`active`|`deprecated`|`experimental`), `deprecated-by` (component name, when status is deprecated), `remove-in` (target plugin version), `verified-against` (map of agent name to the agent version this component was last CHECKED against, ADR 0054).

**`verified-against` records a READING, not a correctness claim**, and it is OPTIONAL. It means a human checked the component against that agent version; it asserts nothing about versions since, and a component whose recorded version predates a platform change is a prompt to look rather than a defect. It is deliberately unchecked: the useful assertion - that somebody actually read the component - is not machine-checkable, and a check for a field nobody populates would measure adoption of the check rather than quality (ADR 0054).

**These keys live under `metadata` and are not read at the top level.** A key named above, declared at the top level of a component's frontmatter instead of inside the `metadata` map, MUST be reported (`U16`, `metadata-placement`). Nothing reads it there, so an author who wrote a `version` at the top level has not recorded one and receives no signal either way - the same silent no-op class as `U14`. Where the key appears in both places the nested one is read and the top-level copy is dead weight that can drift from it. Introduced at Standard 0.14; a plugin pinned below 0.14 sees a `warn` until it adopts 0.14 (ADR 0050).

### 3.8 Frontmatter contract (all component types)
Only skills are governed by agentskills.io frontmatter (3.1). This Standard extends a consistent frontmatter contract to every other component type so tooling can validate them uniformly.
- **Common to all components:** `name` (kebab-case, matches file/dir), a non-empty `description`, plus applicable Section 3.7 metadata keys. **What that description must ACHIEVE differs by component type, and Section 8.1 is not universal:** a SKILL is selected by a model matching its description against a request, so a skill description MUST satisfy the Section 8.1 discoverability bar (what + when + trigger keywords). A COMMAND is invoked by name, so its description is a caller-facing label and is explicitly NOT held to that bar (sec 3.2). For every other component type the requirement is the non-empty statement of what the component does; no trigger-quality bar applies.
- **Command:** `args` (declared arguments), `maps-to` (the skill or workflow it invokes).
- **Subagent:** `tools` (narrowest set; see Section 9), `model` (OPTIONAL), `chain` (components it may invoke; see 3.6).
- **Hook:** `event`, `matcher` (when applicable), `type` (`command`|`http`|`mcp_tool`|`prompt`|`agent`), `on-failure` (block behavior).
- **Workflow:** `steps` (ordered skill references), `agent-targets`, `exit-criteria`.
- **Rules:** frontmatter MUST be valid YAML; required keys MUST be present; `description` MUST be non-empty, and a SKILL's description MUST additionally satisfy the discoverability bar (8.1). **The bar is scoped, not universal.** An earlier draft of this section made 8.1 mandatory for every component while sec 3.2 and sec 8.1 both excluded commands, which let a command simultaneously conform to and violate this document. A component-wide requirement that a component-specific section contradicts is a defect in this Standard, not a choice for a reader to resolve.
- **The vocabulary is OPEN.** A key beyond those named here is PERMITTED, and is neither validated nor interpreted by this Standard. A plugin MAY carry its own keys at the top level or inside `metadata` without penalty. This is stated as a rule rather than left as silence, because silence reads as an unfinished thought: strictness was considered and rejected on measurement (44.9 percent of 2342 skills across thirteen sources carry a top-level key this Standard does not name, and 58.2 percent carry an unnamed `metadata.*` key), and because sec 3.7's own opening calls the agentskills.io `metadata` map **arbitrary** - a rule rejecting unknown keys inside it would put this Standard in contradiction with the spec it profiles. What IS constrained is PLACEMENT of the keys this Standard does define (sec 3.7, `U16`). See ADR 0050.

### 3.9 MCP server
- **Purpose:** connect the plugin to external tools, data, or prompts via the Model Context Protocol. The server definition is portable; only its registration location differs per agent.
- **Structure:** a server entry declaring `name`, `transport` (`stdio` | `http`), the `command`/`args` (or URL) that launches/reaches it, optional `env`, and the `tools`/`resources`/`prompts` it exposes.
- **Per-agent format:** the server definition is the same; **registration differs in mechanism, not location.** A distributed plugin registers MCP via a bundled `.mcp.json` at the plugin root (the standard portable `{ "mcpServers": { ... } }` format, holding all of the plugin's servers) that each native manifest references through its `mcpServers` pointer. This is the path for both Claude and Codex. The user-level `config.toml` `mcp_servers` table is a separate, non-plugin path (managed by `codex mcp add|list`) and is NOT how a distributed plugin registers its servers. Multi-target plugins MUST emit the `mcpServers` pointer for each declared target.
- **Validation rules:** the server entry MUST be present and well-formed; secrets MUST NOT be committed (use `env` indirection, Section 9); a referenced `command` SHOULD be resolvable.
- **Portability:** the server is portable; only its registration location varies.

### 3.10 AGENTS.md
- **Purpose:** the project-level agent instructions + navigation entrypoint - the first thing an agent reads.
- **Structure:** `AGENTS.md` at the repository root (OPTIONAL nested `AGENTS.md` for directory-specific overrides); markdown.
- **Content:** conventions, build/test/lint commands, review expectations, and a pointer into the plugin's components (it is the agent-facing counterpart to the human `INDEX.md`).
- **Per-agent format:** identical - both Claude Code and Codex read root `AGENTS.md`.
- **Validation rules:** REQUIRED at the repository root for a plugin that switches on `U2` (root agent guide); internal links MUST resolve; its component/count references MUST stay in sync with the manifest and on-disk components (drift is an `error`, Section 10.3).
- **Portability:** the same file on every agent.

---

## 4. CI and release expectations

### 4.1 CI-agnostic runner
All checks MUST be implemented as portable scripts (single runtime) runnable locally, in any CI, or invoked by a skill. The runner targets **Node, baseline Node >= 22.12.0**; the recommended pinned runtime is **Node 24** (Active LTS), declared via a committed `.nvmrc` / `.node-version`, and CI SHOULD run on that pinned version. A validator/generator has no need for bleeding-edge APIs, but the baseline MUST NOT recommend an end-of-life runtime: Node 20 reached EOL on 2026-04-30 and is below the `>=22.12.0` floor that Astro 6 (the basis of every family documentation site) requires. A co-located plugin core's runtime floor follows this clause, not its documentation site (ADR 0025). A CI configuration (e.g., GitHub Actions) MUST only shell out to those scripts; the plugin MUST NOT depend on a specific CI provider for correctness.

### 4.2 Required checks
- **Core rules, on every run:** skill header validity (`U3`); `name`/directory match (`U4`, which warns under the core rules); reference-link validity (`U6`); body length (`U7`, a warning); manifest agreement (`U8`); package version (`U9`); MCP server validity (`U11`); mermaid-block validity (`U12`); skill registration (`U13`); refused agent fields (`U14`); no stray Markdown files in `agents/` (`U15`); marketplace file shape (`U17`); command size (`U18`, a warning, and only for a plugin that targets Codex).
- **House rules, for a plugin that switches them on:** library manifest (`U1`); root agent guide (`U2`); description quality (`U5`, a warning); header placement (`U16`); agent targets (`S1`); name prefix (`S2`); component index (`S3`); chain-contract integrity, no orphans or phantoms (`S4`); workflow skill-existence (`S5`); per-target manifest presence (`S6`); command mapping (`S7`); status agreement (`S8`); hook documentation (`G1`); self-hosting CI (`G2`); eval coverage of chains and hooks (`G3`); generated index (`G4`); release notes (`G5`); deprecation details (`G6`); docs frontmatter taxonomy (`G7`); folder-README inventory (`G8`); source-docblock presence (`G9`); docs presence - Diataxis non-empty, ADR TL;DRs, architecture overview-to-detailed link (`G10`).
- **No rule checks this:** count and cross-reference consistency across README, `AGENTS.md` and the manifest.

Sections 2.5 and 2.6 say what each rule asks for.

### 4.3 Release gates
A release SHOULD pass an aggregate gate (every core rule, and the house rules that the plugin switched on) before tagging. Versioning MUST be semver. A changelog SHOULD describe what changed, in user-facing terms.

### 4.4 Local / CI parity
Every check MUST produce identical results run locally or in CI. The CI configuration MUST contain no validation logic of its own; it MUST only invoke the portable scripts. This guarantees a contributor can reproduce any CI failure locally with the same command.

### 4.5 Check results and severity
Checks MUST emit machine-readable results with a severity of `error` or `warn`. The aggregate gate MUST fail on any `error` and MUST NOT fail on `warn` alone (warnings are surfaced, not blocking). Each finding SHOULD name the offending file and the remediation.

---

## 5. Plugin manifest (`library.json`)

**Every plugin that claims an edition of this Standard MUST carry a `library.json`** with at least `name`, `version` and `standard` (Section 5.1 gives the full required set) - this is the artifact that makes a directory a *plugin* (a release unit with a version), per Section 0. A bare folder of agentskills.io skills without a `library.json` is **loose components**, not a conformant plugin; the individual skills remain usable a la carte (Principle 7), but the collection only becomes a conformant plugin once it carries the manifest. A check can run without the file. Its result then claims no edition (Section 2.4).

Three more fields belong to house rules. A plugin that switches on one of these rules MUST declare its field: `agent-targets` for `S1` (agent targets), the component name `prefix` for `S2` (name prefix, Section 8.2), and `components`, the component index, for `S3` (component list).

`library.json` is the **single source of truth** for the plugin's cross-agent metadata. (The filename follows the `package.json` precedent: a manifest is named for what it *describes* - the plugin's library-conformance metadata - not for an artifact it creates.) The agent-native manifests - Claude's `.claude-plugin/plugin.json` and Codex's `plugin.json` - MUST be **generated from `library.json`**, not hand-maintained in parallel, so the same facts are never duplicated across schemas this Standard does not own (consistent with the single-source-of-truth rule in Section 10.3). All manifests MUST be consistent with what is actually present on disk and with each other (tooling enforces this).

### 5.1 `library.json` field schema
| Field | Type | Required | Notes |
|---|---|---|---|
| `name` | string | REQUIRED | kebab-case; equals the plugin directory name. |
| `version` | string (semver) | REQUIRED | The single plugin version (Section 7.4); the manifest's version is authoritative. |
| `description` | string | REQUIRED | What the plugin is and when to use it; meets the 8.1 bar. |
| `standard` | string | REQUIRED | The version of THIS Standard the plugin targets (e.g. `"0.19"`, the current version), so tooling can validate against the right ruleset. The gate honors this pin per sec 7.7: a requirement introduced after the pinned version is surfaced as a `warn`, never a gate-failing `error`, until the plugin re-pins. |
| `agent-targets` | array of `"claude"` \| `"codex"` | OPTIONAL; REQUIRED with `S1` | Agents this plugin emits for. `S6` (manifest per agent) and `U18` (command size) read it and check nothing without it. A plugin that ships only skills, and does not switch on `S1`, can leave it out (skills are agent-agnostic). |
| `prefix` | string | OPTIONAL; REQUIRED with `S2` | The multi-agent component name prefix (Section 8.2). |
| `components` | object | OPTIONAL; REQUIRED with `S3` | Component index, keyed by type (`skills`, `commands`, `subagents`, `hooks`, `workflows`, `chain-contracts`, `mcpServers`); each value an array of component entries (below). |
| `selfValidation` | `"vendored"` \| `"npx"` | OPTIONAL | Which self-validation command a generated `INDEX.md` names. **Absent means `"npx"`**, which is correct for every plugin that consumes a conformance toolkit rather than vendoring one; `"vendored"` declares that the plugin ships the gate itself. A CLOSED enum, not a command string: the generator owns the command text for each case and the manifest only selects between them, so a plugin cannot write arbitrary text into its own generated index. A present-but-unrecognised value is a finding and is not honoured - generation falls back to `"npx"`. Introduced at Standard 0.13. |
| `engines` | object | OPTIONAL | Runner constraints, e.g. `{ "node": ">=20" }` (Section 4.1). |
| `license` | string (SPDX id) | OPTIONAL | - |
| `repository` | string (URL) | OPTIONAL | Source location; used by marketplaces, never embedded as one (Section 12). |
| `homepage` | string (URL) | OPTIONAL | - |

A **component entry** (within `components.<type>[]`):
| Field | Type | Required | Notes |
|---|---|---|---|
| `name` | string | REQUIRED | Unique within the plugin; carries the `prefix`. |
| `path` | string | REQUIRED | Repo-relative path to the component. |
| `version` | string (semver) | REQUIRED | Matches the component's frontmatter `version` and `HISTORY.md` (Section 7.3). |
| `status` | `"active"` \| `"deprecated"` \| `"experimental"` | REQUIRED | Mirrors frontmatter (Section 3.7). |
| `agent-targets` | array | OPTIONAL | Per-component override of the plugin default (e.g. a Claude-only `output-style`). |

**A leftover `tier`.** Up to Standard 0.18, this file, a component entry and a component's header could have a `tier`. Tiers are retired (ADR 0067, retire the tiers). The field has no meaning for conformance: it switches no rule on, it holds no error of a rule back, and it is not a finding. Tooling may say once per run that it can go.

`library.json` MUST NOT contain a marketplace listing (Section 12). Tooling MUST validate `library.json` against this schema, and MUST flag any component entry whose `path`, `version`, or `status` disagrees with the component on disk.

---

## 6. agentskills.io conformance mapping

For the components in Section 2.1, this Standard is a strict superset of the agentskills.io specification:
- Every skill is, by definition, an agentskills.io-compliant skill and MUST pass `skills-ref`-equivalent validation.
- Sections 2.2 and 2.3 add structure (subagents, workflows, hooks, chain contracts, CI) that agentskills.io does not specify, without violating it.
- Where agentskills.io evolves, Section 3.1 and the core rules that rest on it MUST track it; the rest remains this Standard's domain.

---

## 7. Component lifecycle and governance

A plugin is not a snapshot; it evolves. This section governs that evolution. (The whole plugin is our unit of governance; this is the heart of the wedge.)

### 7.1 Intake and backlog
A plugin SHOULD maintain two distinct backlogs, stored as **structured markdown in-repo** under `docs/internal/backlog/` (one file for new-component proposals and one for enhancements). Local-first and version-controlled; no external tracker dependency.
- **New-component backlog:** proposals to add a skill, command, subagent, hook, workflow, etc. Each item MUST record: proposed `name`, component type, `agent-targets`, rationale, and status.
- **Enhancement backlog:** features, fixes, and refinements to *existing* components. Each item MUST reference the target component and describe the change.

A new-component proposal SHOULD pass a "why gate" before entering the backlog: it MUST justify why it is warranted and confirm it does not duplicate an existing component.

### 7.2 Samples and examples
Each skill SHOULD ship representative samples (RECOMMENDED: at least 3 golden examples plus at least 1 anti-example) showing realistic inputs and outputs. The anti-example demonstrates a case the skill should NOT handle (teaching when not to fire). The count is a SHOULD, not a MUST - a trivial skill is not blocked from conformance over example count - but any sample that IS present MUST remain consistent with the current skill behavior and MUST be validated in CI (a drifted sample is an `error`). Samples are part of the best-in-class quality bar, not optional decoration.

### 7.3 Per-component history
Each component MUST carry its current `version` (semver) in frontmatter (`metadata.version`), and SHOULD maintain dated change notes in a **co-located history file** (`HISTORY.md` beside the component). **Demoted to SHOULD at v0.17** (E67): it had been a requirement nothing checked, and one this Standard's own reference implementation broke 35 times while its own gate passed. The frontmatter version is the machine-readable pointer; the history file is the human-readable record. When both exist, the frontmatter version SHOULD equal the latest `HISTORY.md` entry (Section 3.7). **Demoted alongside the clause above at v0.17**, and it is recorded that the first pass of that demotion missed this sentence - the coverage generator refused to build with a stale mapping, which is what caught it. The plugin-level CHANGELOG aggregates component histories; the frontmatter version, history file, and CHANGELOG SHOULD NOT contradict each other. **No tooling checks this**, and an earlier revision of this line said it did (v0.17).

### 7.4 Versioning policy
Components and the plugin MUST use semver. There is exactly one plugin version, carried in the plugin manifest (`library.json`); a component's version is local to that component.

**Propagation (deterministic, MUST).** The plugin's version bump for a release MUST equal the **largest component bump since the last release**, mapped one-to-one:
- any component MAJOR (breaking its interface or breaking a chain contract) -> plugin MAJOR;
- otherwise any component MINOR -> plugin MINOR;
- otherwise (PATCH-only changes) -> plugin PATCH.

This is a MUST, not a SHOULD, so tooling can *compute* the correct plugin version from component histories and verify the release version rather than merely suggesting it. (The previous SHOULD left the bump unverifiable - the change to a deterministic `max()` is what makes versioning a CI-gateable check, which a self-hosting plugin requires.)

### 7.5 Deprecation and retirement
A component MAY be marked `status: deprecated` with `deprecated-by` (its replacement) and `remove-in` (the target plugin version for removal). Deprecated components MUST still validate and function until removed. Removal MUST be a plugin MAJOR and MUST be announced in the CHANGELOG.

### 7.6 Contribution
A plugin SHOULD document how proposals enter the backlog, the gates they pass, and who decides. This keeps "best-in-class" reproducible by contributors, not just the original author.

### 7.7 Standard versioning and compatibility
This section governs how the Standard ITSELF evolves, distinct from sec 7.4, which governs a plugin's own version.

**Versioning.** The Standard is versioned `MAJOR.MINOR`. Adding a new rule (a new `U#`/`S#`/`G#`), core or house, or tightening an existing one (a stricter rule, or a `warn` promoted to `error`) is an additive change that bumps the MINOR. Removing or relaxing a requirement is also a MINOR (the always-safe direction). A breaking redefinition of an existing requirement is reserved for a MAJOR.

**Burndown (warn-then-error, MUST for tightenings).** A newly introduced or tightened rule, core or house, SHOULD ship as a `warn` for the one Standard MINOR that introduces it, then become a gate-failing `error` in the next MINOR. This gives a downstream library a one-version migration window before a tightening can fail its build. A requirement MAY instead be introduced directly as an `error` only in a MAJOR bump.

**Pinned-version grading (MUST).** Every check declares the Standard version it was introduced at (its `since`). Tooling MUST read `library.json.standard` and grade a plugin against the requirement set of the version it pins: a requirement introduced AFTER the pinned version is reported as a `warn` (surfaced, never gate-failing) for that run, not an `error`. A plugin opts into newer requirements by raising its pinned `standard`. This keeps the sec 5.1 promise that `standard` lets "tooling validate against the right ruleset."

**Tightenings are pin-driven too, and the ceiling is ONE mechanism (MUST).** A requirement that already existed but is being made stricter - a `warn` promoted to `error`, or a rule newly reading a shape it previously ignored - carries a per-finding migration declaring the version at which the tightening takes effect. Until a plugin pins that version, the finding is held at the declared cap. Introduction (`since`) and tightening (`until`) are two INPUTS TO ONE CEILING, applied after all consumer configuration resolves; they are not two mechanisms, and a tightening is never applied on a calendar. **A graduation therefore happens when a plugin ADOPTS the version, not when the tooling ships it.**

**A tightened SUBRULE needs its own migration (MUST).** A rule added under an existing requirement inherits that requirement's `since`, which describes when the CHECK appeared and says nothing about when the rule inside it did. Without finding-level migration metadata such a rule would take effect immediately for every plugin, whatever it pinned - the exact failure this section exists to prevent.

**Consumer configuration cannot outrank the pin (MUST).** The ceiling is applied AFTER a consumer's profile, per-rule overrides and suppressions resolve, so a local override cannot raise a finding above what the pinned version permits. A grader MUST report why, rather than letting the override appear silently ignored.

**Relaxations are always safe.** Removing a requirement cannot make a previously passing plugin newly fail, so a relaxation ships as a MINOR with no burndown (the v0.11 retirement of the no-dashes rule, ADR 0028, is the precedent).

**Determinism.** This policy is enforced by pure version comparison (a `MAJOR.MINOR` ordering where a pre-policy baseline sentinel sorts below every real version), so the gate that applies it stays synchronous and model-free.

**Consumer-side configuration (non-normative for conformance).** A grader MAY accept consumer-side configuration (a local `askit.config.json` that selects a named profile, sets per-rule severities, and lists a suppressions baseline) to scope HOW it grades. For conformance, this configuration does not count: a plugin is conformant or not independent of how any grader is configured. A plugin also uses this file to switch house rules on, under `rules` or with the profile `house` (Section 2). That adds obligations, and it does not change whether the plugin conforms. A PUBLISHED conformance verdict MUST NOT let the graded SUBJECT weaken an objective or vendor-cited finding to dodge it. **This is stated in terms of WHO chose the setting, and it changed at Standard 0.13.** Through 0.12 a published verdict merely clamped a subject's `off` up to a `warn`, which meant turning the mode on could never fail a passing gate; from 0.13 a subject-owned reduction is discarded entirely and the finding returns to the severity a grader-selected rubric would give it, so a published verdict CAN now fail where it passed. A subject may still be STRICTER about itself, and settings the GRADER supplied are honoured in full. A subject-owned suppression is likewise cleared rather than merely surfaced, because a waiver and a lowered severity are two independent ways to dodge the same finding. This profile and suppression mechanism is also the opt-in home for house preferences that no rule should impose on everyone (the home ADR 0028 named for the retired no-dashes rule). Advisory findings are likewise non-normative for conformance (ADR 0063, the advisory layer): a plugin is conformant or not regardless of what the separate, deterministic advisory layer (`ADV1` through `ADV4`) reports beside the verdict.

---

## 8. Quality and discoverability

### 8.1 Description and triggering bar
A component's `description` is its primary discovery signal; the agent decides relevance from it alone. A description MUST state what the component does AND when to use it, and SHOULD include specific trigger keywords. Anti-patterns (e.g., "Helps with X") MUST be avoided.

**SCOPE: this bar applies to a SKILL's description.** It is the bar `U5` scores, and `U5` scores skills only. A skill is selected by a model matching its description against a request, so the description IS its trigger surface and trigger quality is the right thing to measure. A **command** description is a label beside `/<name>` typed by a person and is explicitly out of scope (sec 3.2). Whether the bar extends to any other component type is an open question and this section does not assume it does.

**The scorer reads English and DECLINES rather than fails outside it.** Tooling implementing this rubric MUST NOT report a description as failing the bar when it cannot read the description's language: a low score would be a claim about the description, and only "not scored" is a claim the tool has evidence for. The reference implementation measures English function-word density and emits nothing below a floor, reporting the count of declined descriptions separately so a decline is never mistaken for a pass. The measurement behind this: the reference scorer's English trigger-phrase pattern fired on **0 of 346** parseable descriptions in a French corpus in which **341 carried an explicit French trigger clause**, and because that pattern is worth 0.35 of a 1.00 score against a 0.70 threshold, the bar was **unpassable in French by construction, at any quality** (ADR 0049).

Tooling SHOULD score descriptions against this rubric, producing a 0-1 score and emitting a `warn` below **0.7**. Description quality is judgment, so a heuristic score blocks a plugin only when that plugin sets `U5` (description score) to `error` for itself:
- **States what** the component does (action/output) - required signal.
- **States when** to use it / the trigger condition - required signal.
- **Concrete trigger keywords** present (words a user would actually say) - weighted.
- **Third-person** phrasing (not "I"/"you") - check.
- **No anti-patterns** (vague verbs like "helps with", "handles") - penalty.
- **No angle brackets, no ALL-CAPS**; within 1024 chars and not trivially short - check. `U5` does not look for ALL-CAPS.

### 8.2 Naming and taxonomy
Beyond the agentskills.io `name` rules, a plugin SHOULD adopt consistent, documented naming: kebab-case, optional family/phase prefixes (e.g., `verb-noun`), and bundle naming. Names MUST be unique within the plugin. Tooling MUST flag collisions and SHOULD flag taxonomy drift.

**Multi-agent namespace prefix.** Generic names (`init`, `skill`, `plugin`, `subagent`) collide across plugins. Claude Code namespaces plugin skills automatically (`plugin-name:skill`), but Codex and the wider ecosystem do not all do so. Therefore a plugin that targets several agents SHOULD carry a **short, unique name prefix** on every component (e.g., `<prefix>-init`), so names disambiguate on every agent, not only where plugin namespacing exists. The prefix is declared once in the plugin manifest (`library.json`).

### 8.3 Testing and eval coverage
No core rule asks for tests. `G3` (chain tests) is the only house rule that does.

- **Every skill:** a plugin SHOULD provide samples (7.2), and SHOULD provide a **triggering eval set of >= 20 `{query, should_trigger}` cases** per skill that verify the description fires when it should and stays silent when it should not.
- **Chains:** a plugin whose components invoke each other SHOULD provide eval prompts exercising chained behavior across components.
- **Chains and hooks, with `G3` switched on:** the plugin MUST provide regression coverage for chains and hooks (does changing one component break another?).

---

### 8.4 Documentation frontmatter taxonomy
Every published documentation page under `docs/**` (excluding `docs/internal/`, which is committed maintainer governance and never published) MUST carry a YAML frontmatter block with: `title` (non-empty string); `description` (a non-empty string following the 8.1 shape, with no colon-space); `audience` (one of `non-engineer`, `engineer`, `both`); `level` (one of `beginner`, `intermediate`, `advanced`); and the OPTIONAL `tags` (array of strings) and `doc-role` (a path-independent structural marker, e.g. `architecture-overview` / `architecture-detailed`). The `docs-frontmatter` check (G7) enforces this and is conditional on a published `docs/` tree (a plugin with none passes vacuously). The taxonomy makes the docs tree audience-aware and lets the documentation site generate each page.

## 9. Security and least privilege

- A component MUST request the narrowest tool set it needs. Subagents and hooks MUST document why each granted capability is required.
- A hook that can block (e.g., a PreToolUse deny) MUST fail safe and MUST emit an actionable message.
- Permissions and settings SHOULD follow least privilege.
- Secrets MUST NOT appear in frontmatter, samples, or committed files; hooks needing credentials MUST use environment indirection.

---

## 10. Plugin anatomy and internal structure

### 10.1 Repository layout
A conformant plugin SHOULD follow this layout (only the parts that the plugin uses):
```
<plugin>/
  library.json                   canonical cross-agent manifest (authored SoT)  [agent]
  .claude-plugin/plugin.json     Claude manifest (generated from library.json)  [agent]
  .codex-plugin/plugin.json      Codex native manifest (generated from library.json)  [agent]
  .mcp.json                      portable MCP server definitions (all servers in one file), referenced by each native manifest's mcpServers pointer (3.9). NOTE: Codex subagents ([agents.*]) are NOT plugin-shipped (3.3) - they are user/project config.toml only.  [agent]
  AGENTS.md                      agent navigation entrypoint           [agent]
  INDEX.md                       human map of all skills               [human]
  README.md                      overview / pitch                      [human]
  CHANGELOG.md                   full release history                  [both]
  RELEASE-NOTES.md               curated user-facing highlights        [human]
  manifest.generated.json        structured skill index (CI-built)     [agent]
  STANDARD.md                    Standard edition targeted
  skills/<skill>/                per-skill layout (10.2)
  agents/ commands/ hooks/ _workflows/   components, where the plugin has them (subagents/commands/hooks/workflows)
  agents/_chain-permitted.yaml   chain contract (3.6), when chaining is used
  templates/                     global templates (SKILL.md, ADR, eval-set)
  docs/
    internal/                    committed maintainer governance       [maintainer]
      decisions/                 ADRs (MADR)
      rfcs/                      cross-cutting proposals
      backlog/                   new + enhancement backlogs (local-first)
    {tutorials,how-to,reference,explanation}/   Diataxis public docs  [human]
  scripts/ (or tools/)           CI-agnostic validators/generators
  .github/workflows/ci.yml       invokes scripts only
  _LOCAL/                        working scratch (gitignored)          [both]
```

### 10.2 Per-component layout
Every component follows the same sub-structure (shown for a skill; adapted per type):
```
skills/<skill>/
  SKILL.md       agent-canonical instructions + frontmatter   [agent]
  HISTORY.md     version + change notes (matches frontmatter) [both]
  README.md      OPTIONAL human overview                       [human]
  references/    lazy-loaded knowledge (agentskills)           [agent]
  examples/      >= 3 golden/ + anti/ samples                  [both]
  output/        output contract (11) + sample outputs         [both]
  evals/         trigger + behavior eval sets (8.3)            [agent]
  assets/        templates, schemas, data (agentskills)
  decisions/     OPTIONAL per-component ADRs
```
**Two forms per component type.** Non-skill components MAY use a *simple* single-file form (`agents/<name>.md`, `commands/<name>.md`, `hooks/hooks.json`) for trivial cases, or a *rich co-located directory* (`agents/<name>/` containing the definition plus its own `HISTORY.md`, `examples/`, `evals/`). The rich form is RECOMMENDED for a plugin that keeps a history, examples, and evals for every component.

### 10.3 Dual representation: agent-facing vs human-facing (single source of truth)
Every level of the plugin has an **agent view** and a **human view**, and structured facts MUST live in exactly one canonical place; the other view is generated from or linked to it, never duplicated.

| Level | Agent view (canonical) | Human view (generated / linked) |
|---|---|---|
| Plugin | `library.json` (manifest SoT), `AGENTS.md`, frontmatter; `manifest.generated.json` + native plugin manifests are generated | `INDEX.md`, `docs/`, `README.md` |
| Component | `SKILL.md` / `<component>.md` + frontmatter | `README.md`, rendered `examples/` |

This realizes dual-layer navigability: both a human and an agent can traverse the plugin without the two views drifting. Tooling MUST flag drift (e.g., an `INDEX.md` entry whose description no longer matches the skill's frontmatter).

### 10.4 Internal and working documentation
Two independent axes govern documents: **committed vs gitignored** (does it persist in version control?) and **internal-audience vs public-audience** (who is it for?). These are not the same; ADRs are internal-audience but MUST be committed.
- **Committed, maintainer-facing governance:** grouped under **`docs/internal/`** - `decisions/` (ADRs in MADR format, numbered, immutable once accepted), `rfcs/` (cross-cutting proposals), and `backlog/` (new + enhancement, local-first). Maintainer-audience but committed - transparency means committing the durable decision record.
- **Public docs:** `docs/{tutorials,how-to,reference,explanation}/` (Diataxis).
- **Gitignored, ephemeral working scratch:** design drafts, session logs, agent-context material live in a gitignored **`_LOCAL/`** directory (the portfolio convention) and MUST NOT pollute the entry surface.
- **Promotion flow:** scratch in `_LOCAL/` -> accepted decision -> committed ADR in `docs/internal/decisions/`. The gitignored area holds only what has not (yet) earned a durable home.

### 10.5 Templates
A plugin SHOULD provide a `templates/` directory holding global templates (SKILL.md skeleton, ADR template, eval-set template, etc.) that scaffolders consume, so generated components are consistent by construction.

### 10.6 Release notes vs changelog
`CHANGELOG.md` is the full technical history (Keep a Changelog style). `RELEASE-NOTES.md` is curated, user-facing highlights per release. They are distinct artifacts and MUST NOT be conflated.

### 10.7 Onboarding
A plugin SHOULD provide an onboarding entrypoint (an `init`/onboarding skill) that interviews a new user (target agent, house rules, domain, first components) and scaffolds a starting point. This is RECOMMENDED, not required.

---

## 11. Output contracts

Skills that generate artifacts SHOULD declare an **output contract** - a co-located declaration (an `output/output-contract.md`, or an `output:` block in the skill's frontmatter) specifying:
- `format`: `md` | `json` | `yaml` | ...
- `frontmatter`: required keys on the produced artifact
- `structure`: required sections + order (for markdown) or a JSON schema (for json)
- `naming`: output filename pattern
- `location`: where the output is written

Sample outputs live in `output/` (or `examples/`). For component-producing skills (the meta case), the output contract IS the relevant component spec in Section 3, so the plugin produces exactly what it specifies. Tooling SHOULD validate generated outputs against their declared contract.

---

## 12. Distribution and marketplaces

A **marketplace** is a catalog that lists plugins for discovery and install. It is a **separate concern from any plugin**.

- A plugin MUST NOT embed a marketplace that lists itself. Coupling distribution into the artifact forces a painful later decoupling (a real, observed failure mode).
- **One manifest, one kind.** A `.claude-plugin/marketplace.json` that is present MUST be readable: it MUST parse, it MUST carry a `plugins` array, and its entries MUST NOT mix kinds - either every entry's `source` resolves under `skills/` (a catalogue OF SKILLS) or none does (a catalogue OF PLUGINS). The two shapes are read by different tooling paths and a mixed manifest is claimed entirely by the first, so its plugin entries are examined by nothing; an unparseable one is examined by nothing at all. In every case the author declared entries and no tool looks at them (`U17`, `catalogue-manifest-shape`). Introduced at Standard 0.14 and, per sec 7.7, held at `warn` through 0.14; the window closed and it is a gate-failing `error` from 0.15 (ADR 0052, and its 2026-08-18 graduation decision).
- **A catalogue-level finding is not a plugin requirement.** Findings about a catalogue - its manifest shape, its entries, collisions between the members it lists, or a disagreement between its pin and a member's own manifest - are reported against the CATALOGUE and are never numbered requirements laid on an individual plugin. A requirement a plugin cannot discharge by editing its own repository alone, without reference to any other member and without editing the catalogue, is not a requirement (the unilateral-remedy test, ADR 0051). Two of these - collisions on a skill directory or a command name between two members - depend on runtimes sharing one component namespace; if a runtime namespaces components by plugin they cease to be defects at all.
- A marketplace SHOULD be its own repository (or a workspace-level catalog) that lists many plugins by source/version.
- Versioning: when both a marketplace entry and a plugin manifest declare a version, the plugin manifest wins; an omitted version may fall back to the git commit SHA for git sources.
- A plugin SHOULD be registered in a marketplace at its first tagged release, not before.

**Concrete marketplace formats.**
- **Claude Code:** `.claude-plugin/marketplace.json` at the marketplace repository root catalogs plugins by source/version.
- **Codex (v0.133+):** `.agents/plugins/marketplace.json` at the marketplace repository root. Example schema:
  ```json
  {
    "name": "<marketplace-id>",
    "interface": { "displayName": "<Display Name>" },
    "plugins": [
      { "name": "<plugin>",
        "source": { "source": "local" | "git", "path": "./plugins/<plugin>" },
        "policy": { "installation": "AVAILABLE", "authentication": "ON_INSTALL" },
        "category": "<Engineering|Productivity|Research|...>" }
    ]
  }
  ```
  Codex installs via `codex plugin marketplace add <name> <local-path|git-url>` then `codex plugin add <plugin>@<marketplace>`.

The separation rule applies to BOTH formats: a plugin MUST NOT embed a marketplace that lists itself, regardless of which agent's marketplace format is used.

**Anti-pattern (named):** a plugin repository that also serves as its own marketplace. Tooling MUST warn when it detects a plugin embedding a self-listing marketplace, and SHOULD offer a decoupling path.

---

## Appendix A: Open items for this draft
- RESOLVED (2026-05-25): Gold (Advanced) requirement set frozen as G1-G7 in Section 2.6 (later expanded to G1-G10 at Standard v0.10, ADR 0024), with the required-baseline-vs-deferred-elaboration line drawn (eval engine, `deprecate` skill, and badges are deferred; their baselines are required). Resolves the prover-vs-proof circularity (design D2a). Remaining build-time work is implementing the checks, not deciding the criteria. SUPERSEDED (2026-12-26, ADR 0067, Standard v0.19): the tiers are retired, and Section 2.6 lists the house rules.
- RESOLVED (2026-05-25, per OpenAI Codex docs): Codex custom prompts are **deprecated in favor of skills**, so the command spec's Codex target is a **skill with explicit invocation** (3.2), not the legacy prompt. Codex has **no output-style** feature, so `build-output-style` is **Claude-only**. Codex skills are agentskills.io-compatible (repo `.agents/skills/`, user `$HOME/.agents/skills`); subagents declared in `config.toml` `[agents.*]` + per-role `.toml` (3.3). No emitter remains gated.
- BUILD-TIME CONFIRM (small residual): the canonical Codex emission *contract* is fixed (skills, `config.toml [agents.*]` + `agents/*.toml`, native `plugin.json`), but the exact on-disk layout a *distributed Codex plugin* uses to surface its bundled skills to `.agents/skills` discovery should be verified against current Codex plugin-packaging docs when the emitter is built. Does not block the design; affects only generator file placement.
- RESOLVED (2026-05-25): chain contracts are a **conditional MUST** - required if and only if chaining is used (Section 3.6); a plugin with no inter-component invocation ships none. Chosen over a blanket Convergent MUST to avoid empty governance files and honor a la carte minimalism.
- RESOLVED (2026-05-25): manifest model = canonical `library.json` (cross-agent SoT) + native manifests generated from it (Section 5); field schema pinned in Section 5.1 (top-level fields + component-entry shape).
- RESOLVED (2026-05-25): tier-reporting format pinned (Section 2.4) - machine (JSON) + human one-liner, with a `blocked` list keyed to the requirement IDs. Conformance **badges/branding** remain deferred (v1 reports the tier, does not brand it). SUPERSEDED (2026-12-26, ADR 0067, Standard v0.19): a report states a result and which rules ran, and no tier.
- RESOLVED (2026-05-25): Node baseline = Node >= 20 (LTS); CI also exercises current Active LTS (Section 4.1). SUPERSEDED (2026-06-01, ADR 0025, Standard v0.9): baseline raised to Node >= 22.12.0, recommended pin Node 24 (Node 20 EOL plus the Astro 6 floor).
- RESOLVED (2026-05-25): sample count = SHOULD >= 3 golden + >= 1 anti-example (Section 7.2).
- RESOLVED (2026-05-25): version-propagation pinned (Section 7.4) - one plugin version; plugin bump = the largest component bump since last release (MAJOR>MINOR>PATCH), as a MUST so tooling can compute and verify it.
- RESOLVED (2026-05-25): description-scoring rubric pinned with a 0.7 warn threshold (Section 8.1).
- RESOLVED (2026-05-24): per-component history = frontmatter `version` + co-located `HISTORY.md` (Section 7.3).
- RESOLVED (2026-05-25): backlog = structured markdown in-repo under `docs/internal/backlog/` (Sections 7.1 + 10.1).
- RESOLVED (2026-05-27, via spike): Codex CLI v0.133 ships a native plugin + marketplace system. A Codex plugin is a directory with `.codex-plugin/plugin.json` (native manifest, parallel to Claude's `.claude-plugin/plugin.json`) plus `skills/<name>/SKILL.md` within it. A Codex marketplace is `.agents/plugins/marketplace.json` (`{name, interface.displayName, plugins:[{name, source:{source,path}, policy, category}]}`). Round-trip locally testable via `codex plugin marketplace add --local <path>` + `codex plugin add <plugin>@<mp>`. F-04 closed. Build-time confirm remaining: exact distribution semantics for subagent + MCP `config.toml` augmentation when a plugin is loaded - to be verified by the 3B emitter against current Codex docs.
