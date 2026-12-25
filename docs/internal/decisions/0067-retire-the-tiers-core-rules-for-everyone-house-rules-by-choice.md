# 0067 - Retire the tiers: core rules for everyone, and house rules by choice

## TL;DR

- **Decision:** the toolkit stops grading plugins in tiers. It runs 13 core rules by default and reports pass or fail. The other 22 rules become optional house rules, which a plugin switches on by name or all at once. The change ships in two releases. Release A makes the declared tier optional. Release B removes the tiers.
- **Why:** a tier reads as a quality award, and it is not one. A plugin of placeholder files earns Gold today. The levels also mix two different things: rules that a runtime enforces, and conventions that this project prefers. A plain result over a named set of rules says what was checked and claims nothing else.
- **Status:** Accepted (2026-12-25). Ruled by the maintainer when approving [the plan to retire the tiers](../release-plans/plan_retire-the-tiers/RELEASE-PLAN.md).

- **Date:** 2026-12-25
- **Deciders:** maintainer (jprisant), with Claude

## Builds on

- [ADR 0066 (the goal is the builder whose libraries are proven to work, and "best" is measured, not claimed)](0066-the-goal-is-the-builder-whose-libraries-are-proven-and-best-is-measured.md). It moved the goal from grading to building. This record removes the grade that the old goal needed.
- [ADR 0029 (reclassify U2 and U5 as house rules)](0029-reclassify-u2-u5-as-house-provenance.md). It drew the line between a portable rule and a house convention. That line, not the tier, is the split this record keeps.
- [ADR 0044 (one shared configuration path, and who chose each setting)](0044-one-post-resolution-standard-ceiling-and-config-provenance.md). Its trust rule carries over, with one correction described below.

## Context and problem statement

The toolkit has graded plugins as Universal, Convergent or Advanced, shown to people as Bronze, Silver and Gold. Three problems came from that.

**The grade promises more than it checks.** The fixture `tests/fixtures/audit-corpus/potemkin-gold/` contains placeholder files and earns Gold with 0 errors. The toolkit's own scope sentence says that a tier is not a content review, a safety audit or a statement that the skills work. A medal tells a reader the opposite.

**The levels do not separate the two kinds of rule.** Bronze holds 17 rules. Thirteen of them are plain defects or documented limits of Claude Code, Codex or the agentskills.io format. The other four are conventions of this project. So even the lowest level mixes "this plugin is broken" with "this plugin does not follow our house style".

**A plugin that never asked for a level still gets one.** On v1.23.0, six outputs report a level for a plugin that declares none. The reports also count switched-off rules as passed, so a run of 13 rules says "35 of 35".

**This reverses the standing advice.** A plan written on 2026-10-30 proposed keeping all three levels and only renaming the medals. The advice in December 2026 was still to keep three levels. Both assumed that grading was the goal. The goal has changed: the toolkit exists to help an author build, check and improve a plugin, and a level does not help with any of those. The rename plan, [`plan_lead-with-the-gate`](../release-plans/plan_lead-with-the-gate/RELEASE-PLAN.md), had reserved the number 0067 for its own decision record. That record was never written, and this one supersedes the plan.

## Decision drivers

- A result has to say what was checked, and it must never claim more than that.
- A plugin that passes today must not start to fail because the levels went away.
- A published verdict must stay out of reach of the plugin it is about.
- Someone who wants the conventions must still be able to have them, and must later be able to write their own.

## Considered options

1. **Keep three levels and rename the medals.** This was the 2026-10-30 plan. Refused: it changes the words and keeps every problem above.
2. **Remove the tiers and delete the 22 convention rules.** Refused: several plugins rely on them to catch stale indexes, missing files and broken agent chains. Deleting them would also close the way to custom house rules.
3. **Remove the tiers in one release.** Refused: every plugin that declares a tier would need its own fix on the same day. A staged change lets each plugin move once, at its own time.
4. **Remove the tiers in two releases, and keep the convention rules as options.** Adopted.

## Decision outcome

### 1. What the maintainer decided

| # | Decision |
|---|---|
| 1 | The toolkit itself is in scope, not only the plugins that use it |
| 2 | The work goes all the way through published releases |
| 3 | Docs work covers current pages and new release notes. History stays as it was written |
| 4 | House rules stay in the toolkit as an optional set |
| 5 | Each plugin keeps the house rules listed for it in [the rule list](../release-plans/plan_retire-the-tiers/RULES.md) |
| 6 | Custom house rules, written by a plugin's own author, are the next plan and not part of this one |

### 2. The two kinds of rule

**Core rules (13):** U3, U4, U6, U7, U8, U9, U11, U12, U13, U14, U15, U17 and U18. Each one is a plain defect or a documented limit of a runtime. The existing `plain-plugin` profile already runs exactly these. It reports U4 (name matches folder) as a warning, following [ADR 0031 (display-label skill names)](0031-calibrate-u3-u4-display-label-names.md).

**House rules (22):** U1, U2, U5, U16, S1 to S8 and G1 to G10. No runtime enforces them. A plugin switches on one of them by name in `askit.config.json`, as an error or as a warning, or selects all of them with the profile name `house`.

`core` becomes another name for `plain-plugin`, and `house` becomes another name for `askit-library`. The old names keep working. Selecting `house` runs all 35 rules at the severity each one declares, so U4 is an error there. Switching on house rules one by one does not change U4. A plugin that wants U4 to block sets it by name.

### 3. What a pass means

1. **A pass means that no rule in force reports an unwaived error.** The rules in force are the core rules plus the house rules that the plugin switched on. There are four possible results.

   | Result | When | Exit code |
   |---|---|---|
   | Pass | No errors and no warnings | 0 |
   | Pass with warnings | No errors, but at least one warning. This includes an error that the plugin's older Standard edition holds back to a warning | 0 |
   | Fail | At least one unwaived error | 1 |
   | Could not run | The configuration or the command was invalid | 2 |

   Reports always list waived findings and findings held back by the pinned edition. They are never hidden.
2. **Reports name both parts.** For example: "Pass: 13 core rules, and 3 house rules this plugin chose. 19 house rules not run." A rule that did not run is never counted as passed.
3. **A plugin cannot weaken a core rule in a published result.** This keeps the trust rule in ADR 0044. House rules are the plugin's own choice, so reports label them that way.
4. **Conforming to the Standard means passing the core rules at the edition the plugin pins.** House rules stay in the Standard as an optional part, which binds only the plugins that select them.
5. **`library.json` is optional for running the check, and required for claiming a Standard edition.** Without a pinned edition, the result adds "no Standard edition claimed", and no output says that the plugin conforms to the Standard. The marketplace listing rule keeps requiring it, because a listing needs the pinned edition.

### 4. What the default must not hide

Today one house rule, U1 (library manifest), is the only rule that notices the first two situations below. The third is harmless today, because the default is the strictest set. With core rules as the default, all three would pass without a word. Release A closes them.

- **An unreadable `library.json` is an error under the core rules.** Unreadable means that the file does not parse, or that it parses to something other than an object, such as `null`, a list or a string. Such a file cannot agree with the native manifests, so U8 (manifests agree) reports it. U8 already does this for a native manifest that does not parse. An unreadable `library.json` is also never read as "declares no tier".
- **A folder in which the tool finds nothing to check is "could not run", never a pass.** An empty folder, or the wrong folder, is a mistake in the command. A folder that holds a single skill gets the same result from `check`, with a message that points at `evaluate`, which does check a single skill. A folder that holds only a manifest does have something to check, because a plugin may ship no component this tool knows about.
- **A setting the tool rejects is "could not run" when no tier is declared.** An unknown profile name, rule ID or severity in `askit.config.json` is a warning today, and the run carries on without it. That was safe while the default was every rule. It is not safe when a plugin switches house rules on by naming them, because a mistyped name would silently drop a check that the plugin asked for. A plugin that still declares a tier keeps today's warning in release A.

"Declares no tier" means that the field is absent. A `tier` field that is present but empty, null or unknown is a declaration the tool cannot read, and release A keeps reporting it as it does today.

### 5. The Standard's edition number

Making `tier` optional is a relaxation, and section 7.7 of the Standard ships a relaxation as the next minor edition, with no waiting period. The next minor edition after 0.17 is 0.18.

[ADR 0061 (U18 is permanently a warning, and the strengthening set is Standard 0.18)](0061-u18-is-permanently-warn-and-the-strengthening-set-is-standard-0-18.md) had named 0.18 for a set of stricter rules, and had put no date on it. That set keeps its contents, its warn-first rule and the 2026-10-04 ruling that stricter rule changes travel together. **It loses the number.** It takes the first free edition when it is scheduled. Adding stricter rules to an edition that plugins have already pinned would remove the warning period that section 7.7 promises them.

### 6. What this replaces, record by record

Accepted records are not edited. This table says how to read them from now on. "Release A" and "release B" name the point at which a replaced clause stops being true.

| Record | Replaced | Survives |
|---|---|---|
| [0027 (how the Standard is versioned)](0027-standard-versioning-and-compatibility-policy.md) | The tier label and the list of blocked requirements as the place where the pinned edition shows (release B) | The whole compatibility promise. A new or stricter rule warns for one edition first, and a plugin is never failed by a rule newer than the edition it pins. This covers core rules and any house rule a plugin switches on. The toolkit still checks itself at full strength, so its own repository selects `house` in release B |
| [0034 (profiles for a single skill)](0034-resolve-profiles-in-component-scope.md) | A single skill is checked against all rules when nobody chose a profile. A skill folder declares no tier, so from release A it gets the core rules: U5 (description score) is not run and U4 warns | One configuration path for a skill and a plugin, the order of precedence, and the rule that a flag is honoured or rejected and never ignored. The builder skills ask for `house` when they want the description score |
| [0038 (reports never invent a tier)](0038-report-never-invents-a-declared-tier.md) | The sentence "no tier declared" at each place that printed a tier. From release A, a plugin without a tier sees a result and no mention of levels. U1 as the rule that reports a missing `library.json` | The reason behind it: a false pass is the worst thing a checking tool can print. Reports now say which rules did not run instead of leaving them out |
| [0039 (marketplace check)](0039-marketplace-scope-evaluation.md) | The spread of members across tiers, and a member's "own claim" as a tier (release B) | Each member is checked exactly as it would be alone, at the edition it pins and with the house rules it chose. One failing member fails the collection. Coverage, version agreement and edition debt are reported as before |
| [0043 (new-plugin defaults)](0043-bronze-scaffold-defaults-a-minimal-native-manifest.md) | The scaffold's declared tier, and the recorded output that names one (release A) | A new plugin installs in Claude Code and Codex from its first commit, with a minimal native manifest and no invented author. Its open question becomes "should a core rule require a native manifest", and this record does not answer it |
| [0044 (one shared configuration path)](0044-one-post-resolution-standard-ceiling-and-config-provenance.md) | One premise: "a default lowers nothing". From release A the default can be the core rules, which switch 22 rules off and set U4 to a warning. The default is nobody's attempt to weaken a rule, so a published verdict keeps it and measures the plugin's own settings against it | Everything else. A plugin cannot switch off, waive or lower a core rule in a published verdict. A stricter setting always stands. The pinned edition is applied last and never raises a finding |
| [0063 (advisory layer and health number)](0063-an-advisory-layer-beside-the-tier-and-a-health-number-that-never-enters-it.md) | The comparison with findings above the declared tier, the refused fourth rung, and the tier fields in report format 1 (release B, which publishes format 2) | Advisory findings and the health number sit beside the result and never change it. The four advisory signals keep their names. A profile that switches off house signals still does, so a run on core rules alone does not measure substance or edition currency, and its report says so |
| [0064 (the vendor's plugin evaluation)](0064-the-vendors-plugin-eval-is-beside-askits-tier-not-versus.md) | "Climbable" as a description of the Standard (release B) | The two tools answer different questions, and users should run both. This toolkit checks structure without a model, and it never claims that a plugin works |
| [0066 (how "best" is measured)](0066-the-goal-is-the-builder-whose-libraries-are-proven-and-best-is-measured.md) | The medals in the method and baseline of criteria C2 and C3, restated below. The question of a new rung for behaviour evidence, which no longer exists | The goal, criteria C1 and C4, and the rule that behaviour evidence is reported beside the result and never inside it |

**Criteria C2 and C3 of ADR 0066, restated without tiers.** The criteria sentences do not change. Only the method and the baseline do.

- **C2, the placeholder fixture's report shows it is hollow.** With the house rules on, the report on `tests/fixtures/audit-corpus/potemkin-gold/` shows a substance score below the lowest pre-registered cut point. The result itself may still read "Pass". Baseline, 2026-10-30: the fixture passed all 35 rules with 0 errors and 0 warnings, and nothing in its report said otherwise.
- **C3, a newcomer reaches a first green gate quickly.** A scripted run in an empty directory follows the getting-started tutorial to a gate that exits 0 with 0 errors. It records the commands, the elapsed time and every step that failed. The run then repeats the gate with U1, U2, U5 and U16 switched on and U4 set to an error. Those are the rules the old Bronze gate ran. The second gate also has to reach 0 errors, and the run records the time to each gate separately, so retiring the tiers does not make the criterion easier. Baseline: not measured. No target is set before the first measurement.

**Smaller effects on other accepted records.**

| Record | Reading from now on |
|---|---|
| [0021 (documentation strategy)](0021-documentation-examples-and-docs-site-strategy.md) | The learning path is no longer a climb through levels, and the architecture overview describes core and house rules (release B) |
| [0024 (documentation depth)](0024-documentation-depth-and-discoverability.md) | U12 is a core rule. G7 to G10 are house rules, so they still place no burden on an ordinary plugin. The statement that a higher tier includes the lower ones lapses (release B) |
| [0029 (U2 and U5 as house rules)](0029-reclassify-u2-u5-as-house-provenance.md) | U2 and U5 no longer run by default when no tier is declared (release A), and then for every plugin (release B) |
| [0031 (display-label skill names)](0031-calibrate-u3-u4-display-label-names.md) | A name that differs from its folder warns by default. It is an error under `house`, or when a plugin sets U4 to an error |
| [0036 (findings above the declared tier)](0036-calibrate-u12-diagram-grammar-and-u6-template-slots.md) | The separate section for findings above the declared tier goes when declared tiers do (release B) |
| [0055 (the evidence behind the Standard)](0055-the-evidence-gets-an-address-and-gate-readership-is-recorded-not-inferred.md) | The evidence file keyed by tier boundary is keyed by rule instead. A missing fact still gets a row that says "unverified" (release B) |
| [0061 (the strengthening set)](0061-u18-is-permanently-warn-and-the-strengthening-set-is-standard-0-18.md) | Decision one stands. Decision two loses its edition number, as section 5 above says |

[ADR 0062 (a marketplace's Standard floor)](0062-a-marketplaces-standard-floor-lives-in-its-own-sidecar-and-reds-below-it.md) is still proposed, so its own text is edited where it uses tier wording.

### 7. How it was tested before it was ruled

Both releases were prototyped on throwaway copies. With the tier optional and core rules as the default, 3 of 2,038 tests failed, all about U1's required fields. With the tier ceiling removed for every plugin, 81 of 2,038 failed, mostly because their fixtures count on house rules running by default. Four plugins had their tier removed and kept their chosen house rules, and all four passed with 0 errors and 0 warnings. A defect was then planted for every kept house rule, and each one was caught.

## Consequences

**Positive.**

- A result says which rules ran, which the plugin chose, and which did not run. It stops implying a judgment that nobody made.
- An ordinary plugin gets a useful answer from the first run, without a manifest and without choosing a level.
- The 22 house rules stop being a ladder and become one example of a house rule set. That is the shape custom house rules will need.

**Negative, and what follows from it.**

- A plugin that drops its tier stops being held to any house rule it does not name. Folder READMEs, source headers, docs headers and the description score are the main ones. The files stay, and CI no longer notices when they go stale.
- A run on core rules alone does not measure substance, so its report cannot show that a placeholder plugin is hollow. The report says that substance was not measured. C2 therefore needs the house rules on.
- A plugin can move U4 from an error to a warning by dropping its tier, and a published verdict accepts that. U4 is a warning for every plugin that uses the default, so this gives no plugin a better result than another.
- Two kinds of plugin can pass release A and fail release B, although neither changed. The first declares a low tier and also asks for house rules above it, by name or by profile. Its tier holds those errors back today, and release B has no tier to do that. The second has a setting in `askit.config.json` that the tool rejects. No plugin in the family and no test fixture was known to be in either group when this was written. Release A tells both: the first in its notice about retired tiers, with the number of errors that will start to count, and the second in the warning it already prints.
- Release B breaks anyone who reads the tier from the command line, the Action or the JSON report. It is a major version, and it ships a table naming the replacement for everything it removes.
- Older records name functions that release B deletes, and accepted records are not edited. The test that resolves those names needs a list of the names this record retired.

## What was considered and refused

**Keeping a hidden level for tools that read it.** Refused: a value that nobody is meant to see still gets shown. Release A reports `none` in the fields that need a value, says that it is temporary, and release B removes the fields.

**Making U4 an error in the core rules.** Refused: ADR 0031 measured real plugins that use the skill name as a display label on purpose. A plugin that wants U4 to block can say so in one line.

**Reporting an unreadable `library.json` through U1 only.** Refused: U1 is a house rule, so a corrupted manifest would pass silently in every plugin that runs the core rules.

## Implementation sites

Release A:

- `scripts/lib/config.mjs`: one function gives every entry point its configuration. It picks the core rules when no tier is declared and nobody chose a profile, records that this was the default, and rejects a setting it cannot honour.
- `scripts/lib/profiles.mjs` - `PROFILES`: keeps its names, and `core` and `house` are accepted as other names for two of them.
- `scripts/lib/resolve-config.mjs` - `resolveFindings()`: measures a plugin's own settings against the default, so a published verdict keeps the default and refuses a reduction.
- `scripts/check.mjs` - `runGate()`: reports a folder with nothing to check as "could not run".
- `scripts/checks/library-json.mjs` and `scripts/checks/manifest-drift.mjs`: U1 stops requiring a tier, and U8 reports an unreadable `library.json`.
- `scripts/evaluate.mjs`, `scripts/lib/report-render.mjs`, `scripts/lib/sarif-render.mjs`, `scripts/gha-step-summary.mjs`, `scripts/gen-tier-badge.mjs`, `scripts/gen-site-reports.mjs` and `scripts/lib/marketplace/evaluate-marketplace.mjs`: print a result and honest rule counts for a plugin without a tier.
- `STANDARD.md` sections 2.1, 2.4, 2.5, 5 and 5.1: the declared tier becomes optional.

Release B removes the tier engine in `scripts/lib/tier.mjs` and `scripts/lib/tier-scope.mjs`, the tier report, and the tier wording in the Standard, the docs and the skills. The plan lists each pull request.
