---
title: "Marketplace scope (checking a catalogue)"
description: "The third evaluation scope - check a whole marketplace catalogue at once, including the defects that exist only between its members."
audience: both
level: intermediate
tags: [marketplace, scope, collection, conformance, adr-0039]
---

# Reference: marketplace scope

The check covers **one plugin** (plugin scope) or **one skill** (component scope). Marketplace
scope checks a **catalogue**: a directory whose `.claude-plugin/marketplace.json` lists member plugins.

**Why it exists, in one sentence for each audience.** For an engineer: three classes of defect are
structurally invisible to a loop over members, because they exist only in the union - two members
shipping the same skill name, a catalogue entry that resolves to nothing, and a registry version that
disagrees with the member's own manifest. For everyone else: a catalogue of six plugins can report six
passes while being broken as a catalogue, and until this scope nothing looked at the catalogue itself.

Introduced in v1.12.0 under [ADR 0039 (marketplace-scope evaluation)](https://github.com/product-on-purpose/agent-skills-toolkit/blob/main/docs/internal/decisions/0039-marketplace-scope-evaluation.md).

## Running it

```bash
npx agent-skills-toolkit evaluate <catalogue-root>                    # terminal
npx agent-skills-toolkit evaluate <catalogue-root> --format md        # the collection report, Markdown
npx agent-skills-toolkit evaluate <catalogue-root> --format html      # the collection report, one self-contained page
npx agent-skills-toolkit evaluate <catalogue-root> --format json      # the collection report object
```

The scope is detected, not selected: a directory carrying a `marketplace.json` whose entries catalogue
member **plugins** is checked as a collection. A `marketplace.json` whose entries point under `skills/`
is the *marketplace-of-skills* shape, which `U13` (skills registered) already owns, and marketplace
scope declines it. The two are disjoint by construction, not by convention. A folder that is a plugin
itself, for example because it also has skills or a `library.json`, is checked as a plugin and not as a
collection.

### Finding the members

A run checks the **local checkout** of every member it can resolve. Members are found in this order:

1. An explicit mapping in an `askit.marketplace.json` sidecar at the catalogue root:
   `{ "members": { "some-plugin": "../some-plugin" } }`. This is also the only way a source kind that
   cannot be discovered locally (`npm`, `archive`) is ever graded.
2. `--members <dir>` (repeatable), searched for a directory named after the source's repository or
   after the catalogue entry.
3. The directory the catalogue itself sits in, by the same name rules.

## The rules, stated exactly

### The collection fails when one member fails

Every member is checked exactly as it would be alone: with the core rules, the house rules it chose, and
the Standard edition it pins. The collection reads **Fail** if any member fails, or if the catalogue
itself has an error. It reads **Pass with warnings** when the catalogue itself has a warning. A member's
own warnings stand in that member's entry.

No member is held to a rule that another member chose, and there is no threshold to tune until the
collection passes.

| Result | Exit code |
|---|---|
| Pass, Pass with warnings | 0 |
| Fail | 1 |
| Could not run | 2 |

### Two failures wear the word "unresolved", and only one fails the run

| Case | What it means | Verdict |
|---|---|---|
| **Unresolvable entry** | the catalogue entry is broken: no source, a malformed source, or an **explicitly named** location (a local-path source, or a mapping you supplied) that does not exist or is not a plugin | **Fail** - the catalogue is undeliverable |
| **Absent locally** | the entry is well-formed and names a real member, but no checkout of it could be found or confirmed on this machine, or its source kind is remote-only | **not a failure** - reported `not-graded`, and the verdict line states coverage |

The distinction is the difference between a defect in the artifact and a gap in the environment reading
it. A maintainer with three of five members cloned has a working catalogue and an incomplete
workstation; failing that run would teach them to ignore failures.

**Explicitly named locations and guessed ones are treated differently, deliberately.** A local path in
the catalogue, or a path you supplied in the mapping file, is a *claim*: if it does not resolve to a
plugin, that is a defect and it fails. A directory this scope *guessed* from a repository basename is a
*hypothesis*: if it turns out not to be a plugin, or to be a different repository, it is passed over and
the search continues, and if nothing matches the member is `not-graded` rather than the catalogue being
blamed. The report names every candidate it passed over and why.

### How a discovered member's identity is checked

Discovery matches on a directory name, which is not proof. So a discovered candidate's git remote is
compared against the source the entry declares, read from the repository root (which for a `git-subdir`
member is above the plugin directory). Three outcomes:

| Outcome | What happens |
|---|---|
| Remote **matches** the declared source | checked, identity confirmed |
| Remote is a **different** repository | passed over; the search continues |
| **No readable remote** (a vendored copy, an extracted tarball) | checked, but the collection raises a **warning** saying identity could not be confirmed |

A candidate whose identity is confirmed always wins over one that cannot be confirmed, whatever order
they were found in. An explicit mapping skips this check entirely: that is you asserting identity, and
it is the way to check a mirror or a checkout with no git metadata without the warning.

### A collection with nothing to check is "Could not run", never a pass

If a catalogue lists members, **none** of them could be checked and the catalogue itself has no error,
the result is **Could not run** and the run exits 2. A member that was found and could not run still
fails the collection with exit code 1. A pass there would rest on no evidence, on a catalogue that may
be entirely undeliverable. A partially covered run still passes on the members it saw.

An **empty** catalogue (no entries at all) reads Pass. Listing nothing is not the same as listing things
that cannot be found.

### Malformed and mixed manifests

This scope declines a `marketplace.json` that it cannot read, and one that **mixes** skill entries and
plugin entries. The members are then not checked, and the core rule `U17` (marketplace file) reports the
file as an error instead. `check` shows that finding in both cases. `evaluate` shows it only when the
folder also has a `library.json`, an `AGENTS.md` or a `skills/` folder. Without one of them, `evaluate`
reads **Could not run**.

To fix a mixed file, keep the two kinds of entry in separate catalogues. [ADR 0052 (a marketplace file that no scope can read is a defect)](https://github.com/product-on-purpose/agent-skills-toolkit/blob/main/docs/internal/decisions/0052-a-catalogue-manifest-no-scope-can-read-is-a-defect.md)
records why this is a defect and not a third kind of catalogue.

### What a run does not tell you

A run checks local checkouts, **not** the trees at the registry pins. It answers "what would the next
re-pin give", not "what do installers get today". Remote fetch-at-sha is deliberately deferred.

Because of that, every member row carries the registry **pin sha**, the registry **entry version**, the
**graded sha** and a **divergence marker** - unconditionally, including when they agree. A report that
showed them only on disagreement would teach a reader to assume agreement from silence.

## What the collection report contains

| Section | What it carries |
|---|---|
| Verdict | the result, the coverage count (graded N of M), collection error and warning counts, exit code |
| Member ledger | one row per entry: status, result, errors, warns, Standard debt, entry version, pin, graded sha, divergence |
| Not graded, and why | the unresolvable-versus-absent split, per member, with the reason |
| Collection findings | the defects of the catalogue and between its members. One class repeats what a member's own check says: `marketplace-agent-restricted-fields` reports the same fields as `U14` (refused agent fields) |
| Advisory | deterministic analyses that can never move the verdict |
| Metadata | catalogue identity, member search roots, grading profile, verdict mode, aggregation rule, date, exit code |

**Standard debt** is the count of findings held below their resolved severity by that member's own
Standard pin - whether because the check POSTDATES the pin (an introduction) or because a TIGHTENING
has not reached it yet. Both are one ceiling since Standard 0.13, so both count. It is what makes
"a pass that rests on an old pin" visible rather than flattering.

## The finding classes

All of these are **scope-local**: they carry no `U`/`S`/`G` number, and the 35 rules do not change.
Graduating any of them to a numbered check is a separate decision with its own migration window.

| Class | What it compares |
|---|---|
| `marketplace-manifest` | the catalogue parses and carries the required fields |
| `marketplace-entry-resolvability` | every entry resolves to a member, or is honestly reported |
| `marketplace-duplicate-name` | two entries claiming one name |
| `marketplace-skill-collision` | the union of member `skills/<name>/` directories |
| `marketplace-command-collision` | the union of member command names |
| `marketplace-version-agreement` | the entry's `version` against the version in the member's `library.json` |
| `marketplace-rename-collision` | a `renames` value colliding with a live name or another entry's renames |
| `marketplace-agent-restricted-fields` | a plugin-shipped agent declaring `hooks`, `mcpServers`, or `permissionMode`, which Claude Code does not support (warn) |

Three further analyses are **advisory** and are namespaced away from the findings the verdict reads, so
they can never move it: cross-member trigger-surface overlap, command-versus-skill divergence, and
content lineage between members.

## Source kinds

| Kind | Shape | Locally resolvable? |
|---|---|---|
| bare string | `"./members/foo"` | yes, directly |
| `url` / `git` | `{ "source": "url", "url": "...", "sha": "..." }` | by repository name |
| `github` | `{ "source": "github", "repo": "owner/name", "sha": "..." }` | by repository name |
| `npm` | `{ "source": "npm", "package": "...", "version": "..." }` | only via an explicit mapping |
| `archive` | `{ "source": "archive", "url": "...", "sha256": "..." }` | only via an explicit mapping |
| `git-subdir` | `{ "source": "git-subdir", "url": "...", "path": "...", "sha": "..." }` | by repository name, then the subdirectory |

An `archive` without a `sha256` is rejected as a broken entry rather than accepted as unpinned: an
archive with no digest is an unverifiable download, and accepting it would let a catalogue advertise
integrity it does not have.

## Related

- [The family registry](family-registry.md) - a dated collection report over the catalogue this scope was built for.
- [Evaluation reports](evaluation-reports.md) - the four report types of a single plugin.
- [The rules](rules.md#u13-skills-registered) - `U13` (skills registered), which owns the marketplace-of-skills shape this scope declines.
