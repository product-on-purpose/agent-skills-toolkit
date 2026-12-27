---
title: "v2.0.0 - core rules for everyone"
---

# v2.0.0 - the packet

**Written 2026-12-27 from `50992a0`.** This is a **major**: release B of [the plan that retires the
tiers](../plan_retire-the-tiers/RELEASE-PLAN.md), ruled in [ADR 0067 (retire the
tiers)](../../decisions/0067-retire-the-tiers-core-rules-for-everyone-house-rules-by-choice.md). Every plugin is
checked against the same 13 core rules, and a `tier` in `library.json` chooses nothing. It adds and removes no
rule.

## Numbers, measured on the release branch

| | |
| --- | --- |
| Suite | **2267 tests, 2263 pass, 0 failures, 4 skipped** with `CODEX_REQUIRED=1` (2125 at `v1.24.0`) |
| Own check | all 35 rules, 0 errors, 0 warnings |
| `release-ready` | seven gates green, with a GitHub token |
| Codex round-trip | `CODEX_REQUIRED=1` suite passed with `codex-cli 0.180.0` |
| Version agreement | `check-version-agreement` reports 6 files agreeing on 2.0.0 |
| Standard | **0.19**, up from 0.18 |
| Spine | **35 checks**, unchanged |
| Skills | **27**, unchanged |
| Docs site build | 0 broken internal links, no route missing, all eight old addresses lead to their page |

## What shipped

| Pull request | What it brings |
| --- | --- |
| [#417](https://github.com/product-on-purpose/agent-skills-toolkit/pull/417) | Every plugin runs the core rules, and a `tier` chooses nothing |
| [#418](https://github.com/product-on-purpose/agent-skills-toolkit/pull/418) | Reports, the badge and the Action state a result, in report format 2 |
| [#419](https://github.com/product-on-purpose/agent-skills-toolkit/pull/419) | Standard 0.19 describes core rules and house rules |
| [#420](https://github.com/product-on-purpose/agent-skills-toolkit/pull/420) | Each of the 35 rules is explained, and `standards-watch` takes its rules from the code |
| [#421](https://github.com/product-on-purpose/agent-skills-toolkit/pull/421) | Documentation, skills and website without tiers, and the test that keeps the retired words out |
| [#416](https://github.com/product-on-purpose/agent-skills-toolkit/pull/416) | Records only |

## Blast radius

91 plugin folders were run through `v1.24.0` and this release: this repository's fixtures, the seven plugins of
the family, and older copies of those seven. **728 comparisons of the exit code: 27 went from pass to fail.**
Each of them is a plugin that declares a low tier and also asks for house rules above it. That is the first of
the two exceptions that the plan allows (AC-4.2). The second one, a setting that the check cannot use beside a
`tier`, was tried in 144 runs, and each run ended as decided. None of the seven released plugins changed its
result.

## On tag day

1. Merge the release pull request alone, then read its state and compare the trees.
2. Tag `v2.0.0` at the merge commit and push the tag at once, because the website already names it. Do not push a
   tag `v2`: it would start both release workflows, and both refuse it.
3. `release.yml` publishes the GitHub release. `publish-npm.yml` waits at the `npm-publish` environment. This is
   the last point at which everything can be undone.
4. Verify from an empty folder outside this repository with `npx agent-skills-toolkit@2.0.0`, and run the Action
   by its tag.
5. Only then move the entry in the `agent-plugins` marketplace.
