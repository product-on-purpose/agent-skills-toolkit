---
title: "v2.0.1 release plan - fewer false alarms"
---

# v2.0.1 - release plan

**Class: patch.** Every change makes a rule or a command accept something that is right, or gives a result where a
command stopped. The version number was assigned here, at cut time, as [ADR 0057 (unshipped work carries a name,
never a version number)](../../decisions/0057-unshipped-work-carries-a-name-never-a-version-number.md) asks.

## Criteria

1. No plugin that passes with v2.0.0 fails, and none gets a new error or warning ([ADR 0027 (versioning and
   compatibility policy)](../../decisions/0027-versioning-and-compatibility-policy.md)).
2. A finding that stays keeps its text, because waivers quote it.
3. Each repair has a test that fails without it.
4. The number of findings that disappear on real plugins is predicted before the change and met exactly.
5. Input that is broken and failed before does not start to pass, unless the changelog says so.
6. The package from npm gives the same results from an empty folder.

## Not in this release

The backlog keeps what the work turned up and this patch leaves alone: E96 (odd JSON values stop a command), E97
(the headline of a failed check), E98 (newer Mermaid types), E99 (a link title in G10, docs sections), E100 (what
U11 still does not see), E101 (ways to run the check in CI that G2 does not know) and E102 (what `gen-manifest`
writes without a word). Each one is in
[`enhancements.md`](../../backlog/enhancements.md).
