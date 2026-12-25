---
title: "v1.24.0 - core rules by default"
---

# v1.24.0 - the packet

**Written 2026-12-25 from `934f010`.** This is a **minor**: release A of [the plan that retires the
tiers](../plan_retire-the-tiers/RELEASE-PLAN.md), ruled in [ADR 0067 (retire the
tiers)](../../decisions/0067-retire-the-tiers-core-rules-for-everyone-house-rules-by-choice.md). It changes
which rules run by default for a plugin without a tier. It adds and removes no rule.

## Numbers, measured on the release branch

| | |
| --- | --- |
| Suite | **2125 tests, 2121 pass, 0 failures, 4 skipped** with `CODEX_REQUIRED=1` (1984 at `v1.23.0`) |
| Gate | Advanced, 0 errors, 0 warnings |
| `release-ready` | seven gates green, with a GitHub token |
| Codex round-trip | `CODEX_REQUIRED=1` suite passed with `codex-cli 0.169.1` |
| Version agreement | `check-version-agreement` reports 6 files agreeing on 1.24.0 |
| Standard | **0.18**, up from 0.17 |
| Spine | **35 checks**, unchanged |
| Skills | **27**, unchanged |
| Docs site build | built on the documentation branch: 0 broken internal links, no route missing |

## What shipped

| Pull request | What it brings |
| --- | --- |
| [#411](https://github.com/product-on-purpose/agent-skills-toolkit/pull/411) | The check, the reports, the Action and the marketplace check for a plugin without a tier |
| [#413](https://github.com/product-on-purpose/agent-skills-toolkit/pull/413) | Standard 0.18, the rules page, the guide for dropping a tier, and scaffolds without a tier |
| [#412](https://github.com/product-on-purpose/agent-skills-toolkit/pull/412) | Vendor claims read again, both probes run again, five action pin labels corrected |
| [#414](https://github.com/product-on-purpose/agent-skills-toolkit/pull/414) | Gaps that an independent check and two reviews found in the three above, and the known limits written down |
| [#415](https://github.com/product-on-purpose/agent-skills-toolkit/pull/415) | The release pull request. It also holds what its own review found: `evaluate` refuses an unknown flag, `tier-report` keeps the folder the command names, a 13th vendor claim, and corrected guides |
| [#406](https://github.com/product-on-purpose/agent-skills-toolkit/pull/406) | `codex.interface` in `library.json` |
| [#410](https://github.com/product-on-purpose/agent-skills-toolkit/pull/410), [#403](https://github.com/product-on-purpose/agent-skills-toolkit/pull/403), [#405](https://github.com/product-on-purpose/agent-skills-toolkit/pull/405) | Records only |

## Blast radius

81 plugins that declare a tier were run through `v1.23.0` and this release with `check --json`,
`check --sarif`, `evaluate --json` and `tier-report --json`: this repository's fixtures and the seven plugins of the family.
**324 comparisons, 0 verdict differences.** Two differences in shape are the intended correction: a rule that
is switched off reads `not-run` in `checks`, where it read `pass` or `not-applicable`.

## On tag day

1. Merge the release pull request alone, then read its state.
2. Tag `v1.24.0` at the merge commit and push the tag. Both vendor probes hold until 2027-01-24.
3. `release.yml` publishes the GitHub release. `publish-npm.yml` waits at the `npm-publish` environment.
4. Verify from an empty folder outside this repository with `npx agent-skills-toolkit@1.24.0`.
5. Only then change the first plugin of the family. An older toolkit fails a plugin without a tier.
