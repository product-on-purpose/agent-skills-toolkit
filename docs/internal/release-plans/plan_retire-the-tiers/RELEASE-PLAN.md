---
title: "Plan: retire the tiers"
description: "The approved plan to remove the quality tiers from the toolkit and from every plugin: core rules for everyone, house rules by choice, and a plain pass or fail"
status: approved
last-updated: "2026-12-25"
---

# Plan: retire the tiers

**Status: APPROVED by the maintainer, 2026-12-25, with every recommended answer in section 2.** The reasoning lives in
[ADR 0067 (retire the tiers: core rules for everyone, house rules by choice)](../../decisions/0067-retire-the-tiers-core-rules-for-everyone-house-rules-by-choice.md).
This plan sequences the work. The plan was revised on the day it was written, after an advisor review and a
Codex adversarial review, and section 12 says what the reviews changed. The rule list and the per-plugin
keep-lists are in [RULES.md](RULES.md).

## 1. Outcome

When this plan is finished:

1. The toolkit has no tiers. It runs 13 core rules by default and reports pass or fail. Section 3 defines a pass.
2. The 22 house rules still exist. A plugin switches them on by name, or all at once.
3. No plugin declares a tier, and no current page, badge, description or CI message mentions one.
4. The toolkit and every plugin that changes have a release note saying what changed and why. The catalogs and profile pages have no releases, so they do not.
5. Old release notes, changelog entries and accepted decision records stay as they were written.

## 2. Decisions

| # | Decision | State |
|---|---|---|
| 1 | The toolkit itself is in scope, not only the plugins | Settled, 2026-12-25 |
| 2 | Once this plan is final, the run goes all the way through releases | Settled, 2026-12-25 |
| 3 | Docs work covers current pages plus new release notes, and a review of each plugin's docs limited to tier references | Settled, 2026-12-25 |
| 4 | House rules stay in the toolkit as an optional set | Settled, 2026-12-25: yes, as recommended, because it keeps the way open for people to write their own |
| 5 | Each plugin keeps the house rules listed in RULES.md | Settled, 2026-12-25: yes, as recommended |
| 6 | Custom house rules are the next plan, not part of this one | Settled, 2026-12-25: yes, as recommended, because it is a new feature with its own design questions |
| 7 | Phase 4 runs without a further yes if its checkpoint passes | Settled, 2026-12-25: yes, with the stop described in section 11 |
| 8 | Experiment B2 (the second toolkit-versus-skill-creator trial, draft PR #404) pauses, or pins the toolkit before release A | Settled, 2026-12-25: pin it to `v1.23.0` (commit `eb6bfc3`), the release that experiment B used. Recorded in the experiment B2 design document on the branch of pull request #404 |
| 9 | "Pass" means what section 3 says | Settled, 2026-12-25: yes, as recommended |
| 10 | The run may merge the pull requests named in section 9 when the merge check asks only about deletions or a release | Settled, 2026-12-25: yes, for those named pull requests only |
| 12 | Two rare kinds of plugin that pass release A may fail release B | Settled, 2026-12-25: yes. AC-4.2 names both. The alternative was to keep holding their errors back for another major version, which would have kept the tier code alive |
| 11 | The Standard keeps the name "Advanced Skill Library Standard" | Assumed. "Advanced" is part of the name there, not a tier. Renaming it would touch a required CI check |

This plan replaces two older proposals: the rename plan (`docs/internal/release-plans/plan_lead-with-the-gate/`), and items D4 (consumer profiles) and D9 (medal names) in the November polish plan.

## 3. What a pass means after tiers

ADR 0067 records these rules. Everything else in the plan follows from them.

1. **A pass means that no rule in force reports an unwaived error.** The rules in force are the core rules plus the house rules that the plugin switched on. The four possible results are:

   | Result | When | Exit code |
   |---|---|---|
   | Pass | No errors and no warnings | 0 |
   | Pass with warnings | No errors, but at least one warning. This includes an error that the plugin's older Standard edition holds back to a warning | 0 |
   | Fail | At least one unwaived error | 1 |
   | Could not run | The configuration or the command was invalid | 2 |

   Reports always list waived findings and findings held back by the pinned edition. They are never hidden.
2. **Reports name both parts.** For example: "Pass: 13 core rules, and 3 house rules this plugin chose. 19 house rules not run." A rule that did not run is never counted as passed.
3. **A plugin cannot weaken a core rule in a published result.** This keeps the trust rule in ADR 0044 (one shared configuration path). House rules are the plugin's own choice, so reports label them that way.
4. **Conforming to the Standard means passing the core rules at the edition the plugin pins.** House rules stay in the Standard as an optional part, which binds only the plugins that select them.
5. **`library.json` is optional for running the check, and required for claiming a Standard edition.** Without a pinned edition, the result adds "no Standard edition claimed", and no output says that the plugin conforms to the Standard. The marketplace listing rule keeps requiring it, because a listing needs the pinned edition.

## 4. Evidence behind the plan

Everything below was run on throwaway copies. No repo was changed.

| Test | Result |
|---|---|
| Release A prototype: tier optional, core rules by default, no level reported (29 changed lines in 6 files) | 3 of 2,038 tests fail, all of them about the required manifest rule U1. The builder skills, docs, Standard text and profile names were not prototyped |
| Release B prototype: the tier ceiling removed and core rules the default for everyone | 81 of 2,038 tests fail, in 31 test files. Many fail because their fixtures count on house rules running by default |
| Every output for a plugin without a tier, on today's code | **Six outputs wrongly report a level:** `evaluate`, the JSON report, the marketplace check, the Action's `tier` output, the HTML and Markdown reports ("earns Gold") and the badge generator. The reports also say "35 of 35 checks pass" when 22 did not run. The prototype removes the false level from the first four. It leaves "Tier: None" and "earns none" in the job summary and reports, which reads like a failure, so release A needs a proper result word |
| The plugins' own CI commands against the release A prototype | critique-skills, product-lifecycle-templates and prisant-powertools pass the commands I ran. thinking-framework-skills fails only on the tier wording, the warning count and the generated manifest, which package 2c covers |
| Outside use | GitHub code search finds no public workflow outside the maintainer's own repositories that uses the Action. npm counted 370 downloads in the last month, by unknown users |
| The marketplace check on a scratch catalog of five plugins without tiers | Exit 0, 0 errors |
| Four plugins with their own pinned toolkit version, tier removed | All pass with 0 errors |
| The same four on the changed toolkit, with their kept house rules | All pass with 0 errors and 0 warnings |
| A seeded defect for each kept house rule | Every one is still caught |
| critique-skills, product-lifecycle-templates, prisant-powertools and nonfiction-studio: the CI commands I could run locally, tier removed | All pass, including 2,884 Python tests in critique-skills |
| writing-style-catalog, tier removed | **Fails.** Its own validator requires a tier |
| thinking-framework-skills, tier removed | **Fails.** Its own checks compare 21 pieces of wording with the declared tier, and 2 unit tests do the same |
| pm-skills, tier removed | The two checks that finished pass. The header check is too slow to finish on Windows, and it reads files this plan does not change |
| pm-skills, writing-style-catalog, prisant-powertools and nonfiction-studio under the newest rules | All pass with 0 errors |

**Not tested locally:** docs-site builds, macOS and Linux CI jobs, and the rest of the long prisant-powertools gate job. Each pull request's real CI covers these.

## 5. Order of work

```
Phase 0  Decision record
Phase 1  Toolkit release A: the tier becomes optional (minor version)
Phase 2  Seven plugins, one pull request and one release each
Phase 3  Marketplaces, profile pages and GitHub descriptions
Phase 4  Toolkit release B: the tiers are removed (major version)
Phase 5  Final sweep
```

Release A comes first so that each plugin needs only one pull request. Release B comes after the plugins so that nothing still depends on what it removes. Version numbers are assigned when each release is cut, as ADR 0057 (unshipped work carries a name, never a version number) requires.

## 6. Work packages

Every package also has to meet the shared criteria in section 7.

### Phase 0: decision record

**Files:** a new ADR 0067 (retire the tiers) in `docs/internal/decisions/`; this plan and RULES.md copied to `docs/internal/release-plans/plan_retire-the-tiers/`; a "superseded by ADR 0067" status line on the rename plan.

- **AC-0.1:** ADR 0067 has a `## TL;DR`, records decisions 1 to 6, and says that this reverses the December advice to keep three levels because the goal changed.
- **AC-0.2:** Neither copied file contains a personal path, an email address or any private working note.
- **AC-0.3:** ADR 0067 says, clause by clause, what it replaces and what survives in these records: 0027 (Standard versions), 0034 (profiles for a single skill), 0038 (reports never invent a tier), 0039 (marketplace check), 0043 (new-plugin defaults), 0044 (shared configuration path), 0063 and 0064 (results shown beside the tier), and 0066 (how "best" is measured). For 0066 it restates C2 (the hollow fixture grades Gold) and C3 (a newcomer follows the Bronze tutorial) without tiers. ADR 0062 (marketplace floor) is still only proposed, so its tier wording is edited directly.
- **AC-0.5:** ADR 0067 contains the five rules in section 3, including the four results.
- **AC-0.4:** Release A does not start until decision 8 is recorded. Release A changes the builder skills that experiment B2 measures, so B2 must either be paused or be pinned to toolkit commit `8d0d006` or earlier.

### Phase 1: toolkit release A, the tier becomes optional

| Area | Change |
|---|---|
| `scripts/checks/library-json.mjs` | Stop requiring `tier`. Still accept the three old values |
| `scripts/lib/config.mjs` | When a plugin declares no tier and nobody chose a profile, run the core rules |
| `scripts/lib/resolve-config.mjs` | In published-verdict mode, measure a plugin's own settings against the default that applies to it, so the default's own U4 warning stays a warning |
| `scripts/lib/profiles.mjs` | Add `core` as the name for `plain-plugin`, and `house` as the name for `askit-library`. Keep both old names working |
| `tier-report.mjs`, `evaluate.mjs`, the marketplace check, `report-render.mjs`, `gha-step-summary.mjs`, `sarif-render.mjs`, `gen-tier-badge.mjs`, `gen-site-reports.mjs` | For a plugin with no tier, show "Pass" or "Fail", the core count, the chosen house rules, and the number of rules not run |
| JSON report | Add `result` (`pass` or `fail`) and mark switched-off rules `not-run`. Keep `tier` as `none` for old readers until release B |
| `package.json`, `library.json`, `action.yml` | The new descriptions in Phase 3 |
| `scripts/generators/gen-manifest.mjs` | Leave `tier` out when none is declared. Today it writes `"tier": null` |
| `STANDARD.md` | New minor edition: `tier` becomes optional. Section 7.7 allows a relaxation in a minor edition with no waiting period |
| Builder skills, `templates/`, seed plugin | Remove `tier` from every example, template and scaffold |
| Docs | One generated page, `docs/reference/rules.md`, listing core and house rules. A how-to page on dropping the tier |
| Output | A plugin that still declares a tier gets one informational line saying that tiers are retired. It is not counted as a warning |

- **AC-1.1:** A plugin with no `tier` and no config exits 0 and reports only core rules. The same plugin with a broken link exits 1 and names U6 (links resolve).
- **AC-1.2:** A plugin that still declares a tier gets the same exit code, errors and warnings as on v1.23.0. Prove it by comparing both versions on every test fixture and on the seven plugins.
- **AC-1.13:** Report format version 1 only gains fields in release A. No field is removed or renamed. For a plugin that declares a tier and has no rules switched off, the JSON, SARIF and saved report examples differ only by the new `result` field and the line about retired tiers. For any plugin with rules switched off, those rules change from `pass` to `not-run`, a value that version 1 already allows. The release note calls this a correction.
- **AC-1.3:** `check`, `evaluate`, `tier-report`, the marketplace check and the GitHub Action all pick the same rules for the same plugin. ADR 0044 (one shared configuration path) requires this.
- **AC-1.4:** A plugin made with `askit-init-plugin` contains no `tier` and passes.
- **AC-1.5:** `rules.md` is generated from the code, and a test fails when the two disagree.
- **AC-1.6:** `npm test`, `node scripts/check.mjs` and `npm run release-ready` exit 0.
- **AC-1.7:** After release, `npx agent-skills-toolkit@<version>` run in an empty folder outside the repo grades a plugin without a tier and exits 0.
- **AC-1.8:** For a passing plugin without a tier, every output a person reads says "Pass" and names no level, and never says "None" or "earns". That covers `check`, `evaluate`, the job summary, SARIF text, the HTML and Markdown reports, the marketplace check and the published family registry. A failing plugin says "Fail" in all of them.
- **AC-1.9:** Every rule has exactly one outcome in every report: pass, warn, fail, not applicable, held back by the pinned edition, or not run. The six counts add up to 35, and each is shown when it is not zero.
- **AC-1.10:** On a test plugin from outside this repo, each of the 22 house rules detects a matching defect at its normal severity when `house` is selected. Rules that normally warn, such as U5 (description score), warn and exit 0. When a plugin sets any of the 22 to `error` by name, the same defect exits 1.
- **AC-1.11:** In published-verdict mode, a plugin that turns off, suppresses or lowers to a warning a core rule that normally blocks still fails on it. The test covers all three ways.
- **AC-1.14:** A folder without a `library.json`, and a plugin without a pinned edition, both report "no Standard edition claimed".
- **AC-1.12:** `tier: none` in the Action and JSON is documented as a temporary value that release B removes.

The review of the decision record added four criteria and one clarification to this phase:

- **AC-1.15:** For a plugin without a tier, U4 (name matches folder) warns both in local mode and in published-verdict mode. A plugin that lowers, waives or switches off any other core rule still fails in published-verdict mode (AC-1.11).
- **AC-1.16:** Under the core rules, a `library.json` that contains broken JSON, `null`, a list or a string exits 1 and names U8 (manifests agree).
- **AC-1.17:** `check` on an empty folder, or on a folder that holds a single skill, exits 2 and never says "Pass". The message for a single skill names `evaluate`.
- **AC-1.18:** For a plugin without a tier, an unknown profile, rule ID or severity in `askit.config.json` exits 2 and names the setting. A plugin that declares a tier keeps the warning it gets today.
- **AC-1.7, clarified:** the command runs from an empty folder and is given the path of a plugin. With no path, it would check the empty folder and exit 2 (AC-1.17).

An independent check of this phase, before the release, clarified two more:

- **AC-1.9, clarified:** the six counts are shown in the JSON report of every plugin, and in the Markdown and HTML reports of a plugin without a tier. The older report for a plugin that declares a tier has four statuses and is removed in release B. It says of a switched-off rule that it did not run, and it never counts one as passed.
- **AC-1.13, clarified:** a third difference is expected for a plugin that declares a tier. Its report counts one more Standard edition when it says how far the pin is behind, because release A ships edition 0.18. No verdict, count of findings or exit code depends on that number.

### Phase 2: the seven plugins

Each package does the same five things:

1. Remove the tier from `library.json` and from component headers.
2. Add `askit.config.json` with `plain-plugin`, U4 (name matches folder) set to block, and the plugin's keep-list.
3. Move to toolkit release A and its Standard edition. nonfiction-studio is the exception, described in 2f. pm-skills and writing-style-catalog do not run the toolkit in CI, so only their Standard edition moves.
4. Reword every current page that mentions a tier.
5. Release a patch version with a release note, using that repo's own release process. Then update that plugin's pin in its marketplace catalog before starting the next plugin.

| Repo | How it releases |
|---|---|
| critique-skills, writing-style-catalog, nonfiction-studio, prisant-powertools | Pushing a version tag starts the release workflow |
| thinking-framework-skills, product-lifecycle-templates | Follow `docs/internal/release-process.md`; neither has a release workflow |
| pm-skills | release-please opens a release pull request, and merging it releases |

The replacement wording is one factual sentence: "Checked in CI by agent-skills-toolkit, 0 errors." It names the house rules the plugin keeps, if any.

| Package | Specific edits | Leave alone |
|---|---|---|
| 2a. critique-skills | 10 tier fields in `library.json`, 2 component headers, `INDEX.md`, README badge and status row, `AGENTS.md`, `ROADMAP.md`, `architecture-detail.md`, 2 script comments, the toolkit pin in `ci.yml` and `release.yml` | The `silver-` research names in critique-forms, and model tiers in `bench/` |
| 2b. product-lifecycle-templates | 6 tier fields, `INDEX.md`, README badge and tier row, `STATE.md` current status, `what-the-gate-proves.md`, a comment in `check-version-agreement.py`, the toolkit pin in `ci.yml` | Atlas tiers, source tiers in research logs, and the Bronze/Silver/Gold text in the production-readiness template |
| 2c. thinking-framework-skills | 93 tier fields, both generated manifests, `INDEX.md`, 12 README places, all of `docs/conformance.md`, `AGENTS.md`, 2 docs pages. Rewrite `tier-claim-lib.mjs` to check the new wording. Update `check-registry.mjs`, `check-counts.mjs`, `warning-count-lib.mjs`, the committed warning count (7 becomes 0) and 4 test files | `frameworks/registry.mjs` and every file built from it. Those tiers grade evidence |
| 2d. writing-style-catalog | 4 tier fields, and the tier requirement in `validate-plugin-manifest.mjs` (lines 29, 74, 85, 109) | "Silver" and "gold" in example prose |
| 2e. pm-skills | 1 tier field and a comment in `validate-plugin.yml`. Work in a separate worktree, because the main folder is on another branch | Pricing tiers in samples, and the outside contributor's PR #372 |
| 2f. nonfiction-studio | 1 tier field, 11 agent headers, README badge and status row, `CONTRIBUTING.md`, a comment in `tier-a.yml`. **Exception:** it keeps its own older copy of the toolkit scripts and its Standard 0.12 pin. That copy already runs `plain-plugin` and passes without a tier. Its docs say "checked in CI by its bundled copy of the toolkit's core rules" | Its copied scripts, its existing config, `docs/gates/`, and the Tier A and Tier B job names |
| 2g. prisant-powertools | 19 tier fields, `manifest.generated.json`, `docs/status-skills.md`, README row, the "Report tier" step in `gate.yml`, the Action version | The required check named "Advanced Skill Library Standard". Renaming it would block every pull request |

- **AC-2.1:** `library.json` and component headers contain no `universal`, `convergent` or `advanced` tier value.
- **AC-2.2:** The toolkit check exits 0 with 0 errors at the version the plugin pins.
- **AC-2.3:** For each kept house rule, a seeded defect on a scratch copy exits 1 and names that rule.
- **AC-2.4:** The plugin's full required CI passes on the pull request.
- **AC-2.5:** The wording scan in section 8 finds nothing outside its allowlist.
- **AC-2.6:** The release note says what was removed, what is still checked, and that skills behave the same.
- **AC-2.7:** No skill's instructions changed. In every `SKILL.md`, `git diff` shows only `tier:` header lines.
- **AC-2.9:** The catalog pin points to the commit behind the new release tag, and the catalog's own validation passes, before the next plugin starts.
- **AC-2.8 (thinking-framework-skills only):** The rewritten wording check fails on a page that claims a tier, and fails on a wrong Standard version.

### Phase 3: catalogs and public pages

**Files and settings:** `product-on-purpose/agent-plugins` (`CONTRIBUTING.md` lines 13 and 36 to 38, `README.md`, `standards/GOVERNANCE.md` line 35, and the toolkit description in `marketplace.json`); the `product-on-purpose/.github` profile README; one project page in a private repository, which the maintainer merges; two GitHub descriptions (agent-skills-toolkit and thinking-framework-skills).

- **AC-3.1:** The listing rule asks for "passes the core rules at the Standard edition it pins" and mentions no tier.
- **AC-3.2:** Every public description matches this table exactly.

| Place | New text |
|---|---|
| GitHub, agent-skills-toolkit | Toolkit and Standard for building, checking and maintaining agent skill plugins for Claude Code and Codex. Core rules for everyone, plus house rules you choose. |
| GitHub, thinking-framework-skills | The current text without its last sentence, "Advanced (Gold) tier." |
| npm (`package.json`) | A deterministic, portable check for agent skill plugins (Claude Code and Codex). Runs core rules by default, plus any house rules you switch on, and reports pass or fail. |
| GitHub Action (`action.yml`) | Checks a Claude Code or Codex plugin: core rules, plus house rules you choose. Pass or fail, inline annotations, SARIF. |
| Marketplace entry and `library.json` | The current text, with "to a tiered Bronze/Silver/Gold quality bar" replaced by "with core rules for everyone and house rules you choose" |
| Organisation profile and project page tagline | A standard and toolkit for building and checking skill libraries |
| Organisation profile, "A quality bar you can climb" bullet | **Rules you can choose.** Checks a whole library against core rules, plus the house rules you switch on, and lists exactly what to fix. |

The GitHub, npm and Action texts are true from release A onward, so they do not depend on Phase 4.

- **AC-3.3:** `gh repo view` shows no tier or medal in either description.

### Phase 4: toolkit release B, the tiers are removed

This is the largest part. Tier wording appears on about 700 lines in 88 script files, 586 lines in 77 docs and site files, 323 lines in 88 skill, agent and command files, and 2,060 lines in 365 test files. Most test files are fixtures that can stay, because they prove that old plugins still work. Each pull request fixes the tests that its own change breaks.

| Pull request | Contents |
|---|---|
| 4a. Engine | Remove the tier ceiling. An old `tier` field is ignored. The default is core for every plugin. The toolkit's own repo selects `house`. Rule names such as S3 and G4 stay, because existing configs use them. Fix the 81 tests, mostly by selecting `house` in fixtures that need it. Update the scripts that depend on tiers or on the tier pages: `standards-watch.mjs` and `check-readme-version.mjs` both read `universal-checks.md`, and `gen-standard-coverage.mjs` maps tier clauses |
| 4b. Reports and Action | New report format version 2, pass or fail in every report, and a new pass-or-fail badge. Remove the `tier-report` command (leaving a stub), its npm export and the Action's `tier` output. Retire `evaluate --target-tier` and the tier migration report. Update both places in `ci.yml` that read that output, and the Action's marketplace description, which names the medals |
| 4c. Standard | Rewrite sections 2 (tiers), 4.2 (required checks), 5.1 (manifest fields) and 8.3 (testing) around core and house rules. Fix the tier wording in the other sections. Regenerate the coverage page |
| 4d. Docs and site | Replace the eight tier pages with `rules.md` and rewritten tutorials. Redirect every old address. Update `foundation/` and the living internal pages: `RELEASE.md`, `STATUS.md`, the roadmap and `DESIGN.md` |
| 4e. Skills and agents | Rework `askit-migrate` and `askit-onboard` from climbing tiers to adopting house rules. Update the other skills, agents and their test cases |
| 4f. Release | Changelog, release note, migration page, Standard edition, repo and npm descriptions |

- **AC-4.1:** The toolkit passes its own check with all 35 rules on.
- **AC-4.2:** No plugin that passed under release A fails under release B, with the two exceptions below. Prove it on every fixture and on the seven plugins.
  - **Exception 1 (decision 12):** a plugin that declares a low tier and also asks for house rules above it, by name or by profile. Errors that the tier held back now count.
  - **Exception 2 (decision 12):** a plugin that declares a tier and has a setting in `askit.config.json` that 1.24.0 already warns about. The run now stops with exit code 2. ADR 0067 says that release A tells every such plugin, and that is not so: 1.24.0 ignores some kinds of setting without a word when a tier is declared. Those do not fail in release B. They get a warning there, and stop the run in the major version after it.
  - Every pass-to-fail change found in a comparison must belong to one of these two groups. Any other one stops the work.
- **AC-4.12:** Every removed command, flag, output, export and field has a row in a compatibility table, and a test for what an old caller sees. `tier-report` and `--target-tier` exit 2 with a message that names the replacement. `scripts/tier-report.mjs` stays as a small stub that does the same, because some repos run toolkit scripts by path. The npm export `./tier-report` is removed, which the major version allows and the release note states.
- **AC-4.13:** `standards-watch` still resolves every rule after its source page is replaced. A missing row fails the run.
- **AC-4.3:** A plugin that still declares `"tier": "advanced"` runs the core rules, exits 0 when they pass, and prints no level. It prints one line saying how to keep the house rules (`"profile": "house"`). This fixes today's fault, where a copy marked "advanced" was reported as Advanced although its house rules never ran.
- **AC-4.4:** The profile names `plain-plugin` and `askit-library` still work.
- **AC-4.5:** All eight old page addresses redirect, and the site's route check passes. The addresses are `/tiers/`, `/explanation/conformance-and-tiers/`, `/how-to/climb-from-bronze-to-silver/`, `/reference/universal-checks/`, `/reference/silver-checks/`, `/reference/gold-checks/`, `/tutorials/climb-to-gold/` and `/tutorials/start-a-plugin-and-reach-bronze/`.
- **AC-4.6:** The old badge address returns the new badge, so that existing links do not break.
- **AC-4.7:** A guard in `npm test` fails when a current page or script brings back a retired term. A test shows it failing.
- **AC-4.10:** Every MUST in the new Standard edition maps to a core rule, a house rule or a stated gap, and the coverage page regenerates without a difference.
- **AC-4.11:** Each changed test still fails when the behaviour it covers is broken. No test is deleted unless the feature it covers is gone, and the pull request lists each deletion.
- **AC-4.8:** AC-1.6 and AC-1.7 hold for this release.
- **AC-4.9:** The release note lists every removed command, output, export and field with its replacement.

### Phase 5: final sweep

- **AC-5.1:** The wording scan passes on the current `main` of every repo in this plan.
- **AC-5.2:** Installing each plugin from its catalog in a clean profile gives the new version.
- **AC-5.3:** The maintainer's working notes say that the tiers are gone, and critique-skills E69 (move its check to the npm toolkit) is marked as no longer waiting on this decision.

## 7. Shared acceptance criteria

- **AC-S1:** All work happens in new worktrees made from `origin/main`. No existing checkout, branch or draft pull request is touched.
- **AC-S2:** Every merge goes through the maintainer's pre-merge check, which records an undo point first. The check's flags and limits are never changed.
- **AC-S3:** No accepted decision record, old release note or old changelog entry is edited. The rename plan's status line is the only exception.
- **AC-S4:** Every release is checked from outside its repo before the next phase starts.
- **AC-S6:** A Codex adversarial review runs on ADR 0067 and on each toolkit pull request in phases 1 and 4 before it merges. A run counts only if its log shows local commands that worked. Every blocker and major finding is checked against the code and answered in the pull request.
- **AC-S5:** The final report lists each pull request, tag, release and undo point.

## 8. The wording scan

The scan is a small script that searches current files for the medal words, the three level names used as a grade, and `tier` used as a grade. It skips changelogs, release notes, decision records and `docs/internal/`, except the toolkit's four living pages named in 4d.

It uses an allowlist for each repo, taken from the "leave alone" column above. A plain search and replace would damage real content: thinking-framework-skills grades evidence in tiers, critique-skills names model tiers, and product-lifecycle-templates grades sources.

Before anyone relies on the scan, it must fail on a planted line in each repo.

## 9. What approving this plan authorizes

Approving this plan is the maintainer's yes to the actions below, and to nothing else.

| Action | What approval covers |
|---|---|
| Ordinary merges | Any pull request in this plan when the merge check says to merge |
| Merge check asks about deletions | Only the Phase 4 pull requests, and only for these files: the eight tier pages, `gen-tier-badge.mjs`, `lib/tier.mjs`, `lib/tier-scope.mjs`, and the tests of those three scripts and of the old tier report. Each pull request lists what it deletes. For the same Phase 4 pull requests, approval also covers removing more than 200 net lines without deleting a file |
| Merge check asks about a release | Only the pm-skills release pull request. A simulation of the check's release rule found no other repo that would ask |
| Tags and releases | One patch release for each of the seven plugins, and toolkit releases A and B |
| npm publishing | Toolkit releases A and B. The `npm-publish` environment needs a reviewer. The maintainer has given a standing approval for that step once a release is authorized. If the approval call is blocked, the run stops and asks |
| Public settings | The two GitHub descriptions in Phase 3 |

Phase 4, including release B, is covered only if decision 7 is yes.

**The run still stops and asks** in these cases:

- The merge check asks about anything not listed above, such as a conflict, a failed check or an outside author.
- A required check fails twice for different reasons.
- A file outside this plan would have to be deleted.
- A plugin's skill instructions would have to change.
- A plugin that passed release A would fail release B, outside the two exceptions in AC-4.2.
- Someone else's work conflicts with a change.

## 10. Undoing it

- **A plugin:** revert its pull request and release another patch. The old toolkit versions stay on npm.
- **Release A:** plugins that still declare a tier behave as before, so nothing else needs undoing.
- **Release B:** plugins stay on release A, which keeps working. Phase 4 can stop at any pull request before 4f without affecting a plugin.

## 11. Confidence

| Part | Confidence | Reason |
|---|---|---|
| Phase 1, tier optional | Medium-high | The rule changes are prototyped, with 3 expected test failures. The new pass-or-fail wording, the honest rule counts, the docs and the Standard edits are not |
| Phase 2, six plugins | High once release A ships | Tried on copies. Three of them also passed against the prototype, and every failure has a named fix |
| Phase 2, thinking-framework-skills | Medium-high | The failures are fully listed, but its wording check needs a rewrite |
| Phase 3, catalogs | High | Small text edits and routine new pins |
| Phase 4, tiers removed | Medium | The engine change is prototyped and its 81 failing tests are known. The report, docs, Standard and skill rewrites are measured but not tried |

**Checkpoint after 4a:** stop and report before 4b if AC-4.2 fails, if more than 100 top-level test cases fail under `node --test` after the engine change and before any test is edited (the prototype had 81), or if a test file other than the ones named in section 9 has to be deleted.

## 12. What the reviews changed

The advisor and Codex reviewed this plan separately on 2026-12-25. Every finding was checked against the code and answered.

- **The definition of a pass** (section 3) is new. Both reviewers asked for it.
- **Release A now fixes the reports,** including the false count of passed rules.
- **Three tool dependencies were added to Phase 4.** One of them, `standards-watch.mjs`, was missed by both reviewers and found while checking their findings.
- **The keep-list gained S1** for thinking-framework-skills and prisant-powertools, because S6 does nothing without it.
- **Approvals are now listed one by one** (section 9), and public descriptions have exact text (Phase 3).
- **Two facts were wrong and are fixed:** how prisant-powertools releases, and the status of ADR 0062.

**Round 2** reviewed the revised text and found one blocker and eight major gaps, all in wording. The fixes define the four results, count every rule outcome, protect report format version 1, keep a stub for the old command, and give the checkpoint a countable limit. Codex has not reviewed these last fixes, which is one reason for AC-S6.

## 13. Not in this plan

- Custom house rules written by users. This is the recommended next plan.
- Feature recommendations, which is the separate trial already under way.
- Updating nonfiction-studio's copied toolkit scripts.
- The critique-skills E69 work itself.
