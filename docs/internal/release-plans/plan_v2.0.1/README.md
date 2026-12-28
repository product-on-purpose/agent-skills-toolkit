---
title: "v2.0.1 - fewer false alarms"
---

# v2.0.1 - the packet

**Written 2026-12-27.** This is a **patch** on v2.0.0. It repairs faults in five rules, in `gen-manifest`, in the
GitHub Action and in the way the commands read a folder. It adds no rule and makes no rule stricter.

## Numbers, measured on the release branch

| | |
| --- | --- |
| Suite | **2380 tests, 2376 pass, 0 failures, 4 skipped** with `CODEX_REQUIRED=1` (2267 at `v2.0.0`) |
| Own check | all 35 rules, 0 errors, 0 warnings |
| `release-ready` | seven gates green, with a GitHub token |
| Version agreement | `check-version-agreement` reports 6 files agreeing on 2.0.1 |
| Standard | **0.19**, unchanged |
| Spine | **35 checks**, unchanged |
| Skills | **27**, unchanged |

## What shipped

| Pull request | What it brings |
| --- | --- |
| [#425](https://github.com/product-on-purpose/agent-skills-toolkit/pull/425) | A link in `skills/` or `hooks/` whose target is gone no longer stops a command |
| [#426](https://github.com/product-on-purpose/agent-skills-toolkit/pull/426) | U11 (MCP servers) accepts three kinds of `.mcp.json` that Claude Code loads |
| [#427](https://github.com/product-on-purpose/agent-skills-toolkit/pull/427) | `gen-manifest` no longer writes `null` for a field that `library.json` does not have |
| [#428](https://github.com/product-on-purpose/agent-skills-toolkit/pull/428) | Four false alarms in U6 (broken links), S4 (agent chains), G2 (check in CI) and U12 (Mermaid diagrams) |
| [#429](https://github.com/product-on-purpose/agent-skills-toolkit/pull/429) | The GitHub Action sets its outputs when the check cannot start |

## Blast radius

213 plugin folders were run through `v2.0.0` and this release: 122 installed plugins, this repository's fixtures,
and clones of the plugins of this family. **852 runs: no folder went from pass to fail, and none got a new error or
warning.** 68 findings disappear, all of U11, and 22 folders go from fail to pass on the core rules. The number 68
was written down before the first change.

Beside that, random input went through both versions while the fixes were written: several hundred thousand MCP
files, about 180,000 pairs of a workflow and a `package.json`, 12,000 chain contracts and about 150,000 links. In
none of them did a pass become a failure, and no finding that stays changed its text.

## What is no longer found

- S4 is silent about a contract that names a deleted skill or subagent, while a command or a workflow with the same
  name remains.
- A dead link is skipped without a message.
- A file that U11 used to fail for its form can pass with a plain secret in `headers` or `args`, where U11 has
  never looked.

## On tag day

1. Merge the release pull request alone, then read its state and compare the trees.
2. Tag `v2.0.1` at the merge commit and push the tag at once, because the website already names it.
3. `release.yml` publishes the GitHub release. `publish-npm.yml` waits at the `npm-publish` environment. This is
   the last point at which everything can be undone.
4. Verify from an empty folder outside this repository with `npx agent-skills-toolkit@2.0.1`, and run the Action
   by its tag.
5. Only then move the entry in the `agent-plugins` marketplace.
