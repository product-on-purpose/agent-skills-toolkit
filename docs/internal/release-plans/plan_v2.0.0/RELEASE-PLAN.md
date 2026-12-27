---
title: "v2.0.0 release plan - core rules for everyone"
---

# v2.0.0 - release plan

**Class: major.** Commands, options, report fields and exports are gone, and a few plugins that passed can fail.
The criteria for this release were written and approved before any code, as AC-4.1 to AC-4.13 in [the plan that
retires the tiers](../plan_retire-the-tiers/RELEASE-PLAN.md). This page does not repeat them. The version number
was assigned here, at cut time, as [ADR 0057 (unshipped work carries a name, never a version
number)](../../decisions/0057-unshipped-work-carries-a-name-never-a-version-number.md) asks.

## Not in this release

- The stricter rules of [ADR 0061](../../decisions/0061-u18-is-permanently-warn-and-the-strengthening-set-is-standard-0-18.md). They move to a later edition.
- Stopping the run for a setting that 1.24.0 ignored without a word beside a `tier`. This release warns, and the next major version stops.
- `gen-manifest` still writes `null` for an author, a homepage or a repository that `library.json` does not name.
