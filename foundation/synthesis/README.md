---
title: "foundation/synthesis - what this project concluded from layer 1"
---

# foundation/synthesis

**Layer 2.** What this project concluded from the first-party sources in [`../sources/`](../sources/README.md). Nothing here is a vendor's statement; everything here is a reading of several of them, held together.

**Which is why it is the layer most able to be quietly wrong.** A source record is either accurate to the page or not. A synthesis can be internally consistent, well written, and out of date, and nothing about reading it says which.

## Why the capability matrix stopped being one skill's private reference

It used to live at `skills/askit-capability-advisor/references/capability-matrix.md`. Three problems, and only the third is about tidiness:

1. **Section 2 of the Standard depends on it.** `STANDARD.md` sec 2.2 and 2.3 group components by what each agent supports. This file is where that is written down.
2. **The ownership was inverted.** `askit-capability-gap-analysis` declared that it *owned* a file inside `askit-capability-advisor`'s `references/` folder - a cross-skill reach no other skill in this repository makes, introduced in v1.15.0. A shared address resolves it; a second cross-reach would not have.
3. **Five things read it** - two skills' `SKILL.md`, a golden example, and two public documentation pages - and **nothing checks it.** A hand-maintained rendering beside a machine-readable truth with no guard between them is the exact shape of the drift defects found on 2026-08-18 and 2026-08-19.

Point 3 is not fixed by this move. It is the reason W4 of v1.16.0 adds a guard.

## `tier-basis.md`, and what it found

The artifact that records, per rule or group of components, which vendor fact it rests on and where that fact is pinned. The file keeps the name it was given, which is older than this wording. **Written 2026-08-20 (v1.16.0 W3).** Until then nothing connected "a vendor shipped a new component type" to "a rule may need review."

**What it found, on its first pass: 9 rows pinned, 11 `unverified`, 3 house conventions - and every one of the 8 pinned CLAIMS was a Claude Code fact.** **The tally is the same on 2026-12-26**: 9 pinned, 11 not pinned, 3 house. For four months this page said 10 and 10, because it counted the hooks row as pinned by three Codex claims, and those were removed on the day they landed. The ledger has one Codex claim today, `cx-hook-handler-support`, and no row rests on it. Cowork has none. (Nine rows, eight claims: **seven** rows are backed by `vendor-claims.json` and cover all eight because the commands row cites two, and **two** rows rest on `upstream-pin.json` instead. No claim is cited twice.) No row about a Codex or a Cowork fact is pinned, which means the group in `STANDARD.md` sec 2.2, *defined* as what both agents support in different formats, has pinned evidence for one of them.

Its contract is fixed by [ADR 0055](../../docs/internal/decisions/0055-the-evidence-gets-an-address-and-gate-readership-is-recorded-not-inferred.md) D3 and one line of it matters more than the rest: **a fact with no evidence gets a row reading `unverified`, never an omitted row.** An absent row reads as "nothing here rests on a vendor"; an `unverified` row reads as "something nobody has grounded", which is the finding this release exists to surface.

**It exposed real gaps rather than confirming the rules, as predicted.** The hook obligation rests on an event list, and the matrix said that Codex supports "a subset" of Claude Code's events. **That subset was pinned nowhere and its confirmation date was unknown** - a row, and no longer an absence. None of the eleven is a defect to fix here: a fact resting on nothing is a finding to file, and changing a rule is its own ADR with a migration window.

## Inventory

- `capability-matrix.md` - per component type, what Claude Code and Codex each support for plugin distribution, and the differences between agents that section 2 of the Standard is written against.
- `tier-basis.md` - one row per vendor fact that a rule or a group of components rests on: whether that fact is pinned, and where. The file name is older than this wording. `unverified` where nothing grounds it.
