# Release checklist

> The committed, one-to-one mirror of the automated release-readiness gate (ADR 0022). An agent or maintainer cuts a release by following this; CI enforces every item so nothing here depends on anyone remembering it. `askit-release` performs the doing; the gate proves it.

## How releases work here

A public `0.x` tag ships at every wave boundary (RELEASE-PLAN v0.2 Section 5); `v1.0.0` is the first release that passed every rule of the Standard of that time. Each tag is a real, gate-green release. The release-readiness gate (`scripts/release-ready.mjs`, landed in v1.14.0; `scripts/checks/` is reserved for Standard spine checks) is a hard precondition: a release cannot be tagged until it passes.

**The version number is assigned HERE, at cut time, and nowhere earlier** ([ADR 0057](decisions/0057-unshipped-work-carries-a-name-never-a-version-number.md)). Unshipped work carries a phase NAME and its workstream or backlog IDs; a semver class (patch, minor, major) is fine, because that describes the change rather than its place in a queue. Before tagging, the number appears in exactly one place: the release packet being cut. Three consecutive forward assignments were falsified before this became a rule, the last of them promising one number to three different bodies of work.

## Checklist (each item is a gated check, not a reminder)

- [ ] **Version consistent** across `library.json`, `package.json`, the git tag, and the CHANGELOG section. (version-equality check, Wave A.)
- [ ] **CHANGELOG** has a dated section for this version (the `[Unreleased]` content promoted), Keep a Changelog format.
- [ ] **RELEASE-NOTES.md** has a curated, user-facing entry for this version, distinct from the CHANGELOG (sec 10.6; G5, release notes).
- [ ] **README "Status"** matches the version, the Standard edition and the rules that this repository runs (drift = error).
- [ ] **[Audit intake](audit-intake.md)** - if this release resolves any audit-origin row, that row is updated in THIS change rather than afterwards. Not a gated check; a one-line read that exists because six recommendations went zero-trace between two audit generations.
- [ ] **INDEX.md + native manifests** regenerated and drift-free; no hand-edits (G4, index current).
- [ ] **Architecture docs** (`docs/explanation/architecture.md` and `architecture-internals.md`, the two pages that G10 (docs sections) finds by their `doc-role`) present and current.
- [ ] **Decisions** recorded: any decision made this release is an ADR carrying its `## TL;DR` (ADR 0021 convention).
- [ ] **Docs site** builds cleanly (Astro Starlight) and the Diataxis quadrants are non-empty.
- [ ] **All 35 rules pass with no error** (`node scripts/check.mjs .`; `askit.config.json` selects the profile `house`).
- [ ] **No em-dashes / en-dashes** in committed text (author-time hook; house style, retired as a gate check in Standard v0.11).
- [ ] **`npm run release-ready` exits 0.** One command, seven release-blocking gates: the conformance gate, the
  README drift guard, the release-count guard, `vendor-watch`, `action-pin-watch`, the RELEASE-NOTES section
  gate, and the version-agreement preflight (E85). **It runs automatically in `release.yml` on
  the pushed tag and in `publish-npm.yml` on the candidate tree**, so ticking this box locally is a convenience,
  not the enforcement - which is the point.

  **Running it locally needs a GitHub token.** Use:

  ```
  GITHUB_TOKEN="$(gh auth token)" node scripts/release-ready.mjs
  ```

  Without one, `action-pin-watch` resolves roughly eight actions against GitHub's **60-requests-per-hour
  per-IP** unauthenticated limit, hits a 403, and prints **NOT releasable** for a reason CI will never show
  you - both release workflows pass a token. **The remedy is the token, not `--allow-vendor-unreachable`.**
  Reaching for the override here would excuse a refusal that a token makes disappear, and because one
  reason excuses every overridable gate at once, it would also silently waive any unrelated refusal in the
  same run. The report says when one reason covered more than one, so read that line if you ever use it. Until review wave 2 of v1.14.0 these were four checklist lines a
  human ticked, and the vendor-watch line in particular had never been run by any workflow.

  Every vendor claim this repository asserts as fact - the refused-field sentence of `U14` (refused agent
  fields), the discovery behaviour of `U15` (agents folder), sec 3.2's commands-into-skills premise, ADR 0051's namespacing condition - is pinned in
  [`vendor-claims.json`](../../foundation/claims/vendor-claims.json) and re-checked against the live page by that run.
  **Exit 1 means a claim is gone or stale; exit 2 is a REFUSAL (a page could not be read) and is never a pass.**
  **Freshness is scoped to what age can actually prove.** A QUOTE is re-confirmed against the live page on
  every run, so it never blocks while it holds; if nobody has READ that page in 30 days the run says so and
  carries on, because the watch checks the sentence and only a person checks whether the section around it
  still means the same thing. A PROBE has no page to check, so its age IS the verification and past 30 days it
  blocks until someone re-runs the reproduction.

  The earlier design blocked on a stale quote too, which was a release-blocker with a calendar date on it:
  every quote's recorded reading would have aged out on 2026-09-14 and no tag could have been cut from that
  morning, while every run kept proving the sentences were still there. Its only remedy was hand-editing the
  dates - the thing the next sentence forbids. Caught before the v1.14.0 tag.

  Do not re-pin a claim to make the run green - decide what the change means for
  each dependant first, and a Standard revision needs an ADR with a migration window.

  **The one override, and its limit.** `--allow-vendor-unreachable "<reason>"` excuses exit 2 only, on the two
  gates that declare it overridable (`vendor-watch` and `action-pin-watch`), because somebody else's outage is
  not a fact about this repository and a release with no remedy for their downtime is a trap. It does **not**
  excuse exit 1 on any gate and no reason string makes it: for `vendor-watch` exit 1 means a claim is gone or
  stale, and for `action-pin-watch` it means a pin's label disagrees with what its ref resolves to. Overriding
  either publishes the falsehood the gate exists to catch. If you use it, put the reason in the release notes.

  **`action-pin-watch` also reports a pin that is merely BEHIND its action's current release, and that never
  blocks** (ADR 0053). A wrong label is a defect in this repository; a behind pin is news about somebody else's
  release cadence, and a gate that fires on an upstream release would stop a tag here for a fact that is only
  worth knowing.

  This line exists because on 2026-08-15 a ratified ADR (0048) was found to rest on a premise the vendor's own
  docs contradict, five days after an internal audit had already found it, because nothing was re-reading the page.
- [ ] **Codex round-trip** run manually for this tag (Q-E gate): `CODEX_REQUIRED=1 npm test`; record the result in the release notes.
- [ ] **npm publish**, for any release that changes shipped code. The gate is a published package (`agent-skills-toolkit` on npm) as of v1.11.0, and until v1.12.0 this checklist did not mention it at all - so a release could be tagged, GitHub-released and marketplace re-pinned while npm consumers silently stayed on the previous version. **That silence is now machine-checked at both ends.** A pushed tag reaches `publish-npm.yml` by itself and waits at the reviewer gate, so the publish cannot be forgotten; and the last step of the publish job runs `scripts/verify-published-version.mjs`, which asks the registry whether the version the TAG names is actually there and fails the run when it is not. Tick this line when that step is green, not when `npm publish` printed something.
- [x] **GitHub Marketplace listing - DONE 2026-09-03, and it does not need doing again.** The Action is listed at [agent-skills-toolkit-grader](https://github.com/marketplace/actions/agent-skills-toolkit-grader) under **Code quality** (primary) and **Continuous integration**. **The first opt-in was manual and could not have been otherwise:** it is a checkbox plus a terms acceptance on the GitHub Release edit screen, and the REST release API exposes no marketplace, category or listing field - verified 2026-09-03 against the live release object. Every release after the first is added to the listing automatically, so there is nothing to do here per release. Recorded because the absence of an API is not discoverable from this repository, and the next person to look will otherwise go hunting for the automation. **Two constraints learned by being refused:** the Marketplace validator requires `action.yml`'s `description` to be under 125 characters (ours was 350; a test now asserts this), and it validates against the default branch rather than the release tag, so a fix on `main` cleared the block on an already-published release without moving its tag.

  **Publishing is fully automated and uses no stored credential.** Pushing the `v*` tag is normally enough: `publish-npm.yml` fires on it and stops at the `npm-publish` environment's required reviewer, which is where a human approves or rejects the deployment. Dispatching it by hand with the tag and `dry_run: false` remains available and reaches the same gate. Either way it re-runs the suite and the gate from the trust root, proves the tag is an ancestor of `main`, and publishes via **npm trusted publishing (OIDC)**: the runner mints a short-lived identity token that npm verifies against a publisher registered once on npmjs.com. Provenance attestations are generated automatically; `--provenance` is deliberately not passed and its absence is not an omission. Afterwards it asks the registry whether the tag's version actually arrived, because `npm publish` exiting 0 is the publisher grading its own homework.

  **Do a `dry_run: true` pass first.** It exercises every step except the publish itself.

  **The one-time setup, if it is ever lost or the package moves:** npmjs.com, package Settings, Trusted Publisher, GitHub Actions, bound to organization `product-on-purpose`, repository `agent-skills-toolkit`, workflow `publish-npm.yml`, environment `npm-publish`. Bind the environment, not just the repository, or any workflow in the repository could publish.

  **There is no token fallback, on purpose.** npm is restricting 2FA-bypassing tokens for direct publishing, and a fallback that silently succeeds by a different mechanism is how a release gets published without the provenance everyone assumes it has. An unregistered publisher fails loudly with an auth error instead.

  Verify from the consumer position afterwards - install from the live registry into a clean directory outside this repository and check a plugin with `npx` - because a published manifest is a claim until someone installs it.
- [ ] **`npm run release-counts`** green. Runs the suite and fails on any test count in the newest `CHANGELOG.md` section, in `docs/internal/STATUS.md`, or in the current release packet that disagrees with what the suite actually reports. Compares totals and failures only, never pass counts, because the argv coverage skips its platform-specific halves on opposite platforms. **Write volatile counts LAST**, after the final suite run, then run this. It exists because v1.10.1 got this wrong four times in a single release: the changelog published `647` when the truth was `667`, `STATUS.md` carried the pre-release `613`, and the release packet claimed `673` against `682` one paragraph after saying it had been rebaselined. Three of those were corrected by hand and the defect recurred anyway. Skill count and spine size are separately checked by `scripts/check-readme-version.mjs`, which runs inside `npm test`.

## One-command release (target)

`scripts/release.mjs` is not written. The `askit-release` skill computes the version by the deterministic `max(component bump)` rule (sec 7.4), promotes the CHANGELOG, curates RELEASE-NOTES and names the steps of the release-readiness gate. `npm run release-ready` runs the gates.

## Status of enforcement (incremental, per ADR 0022)

- **Wave A:** version-equality + CHANGELOG-section-presence checks live (the no-dashes check that was part of Wave A was retired in Standard v0.11; the dash preference is now the opt-in author-time hook).
- **Wave B+:** README-status drift + INDEX/manifest drift (exists) + ADR TL;DR-presence wired into the release gate.
- **Wave E:** RELEASE-NOTES + architecture-presence + docs-site build + docs-presence flip to error; `release-ready.mjs` becomes the full release gate.
