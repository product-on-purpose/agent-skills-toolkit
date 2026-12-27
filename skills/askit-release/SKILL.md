---
name: askit-release
description: Builds and validates a plugin's release by computing the version, promoting the changelog, curating the release notes, and running the readiness gate, to the Advanced Skill Library Standard. Use when cutting a release, bumping the plugin version, updating the changelog or release notes, or checking release readiness.
metadata:
  version: 0.1.1
  audience: advanced
---

# askit-release

## Purpose
Cut a conformant release. Four modes: `version` computes the plugin version by the deterministic rule (one plugin version = the max component bump since the last release, sec 7.4); `changelog` promotes the `[Unreleased]` section to a dated version (Keep a Changelog); `notes` curates a user-facing `RELEASE-NOTES.md` distinct from the changelog (sec 10.6); `gate` runs the release-readiness checks (ADR 0022) so docs and version are correct before tagging. Authoring depth is in [references/release-workflow.md](references/release-workflow.md); the committed checklist is [`../../docs/internal/RELEASE.md`](../../docs/internal/RELEASE.md).

## When to use
When the user asks to cut or tag a release, bump the version, update the CHANGELOG or RELEASE-NOTES, or check whether the plugin is ready to release.

## version mode
1. Determine each component's bump since the last release (MAJOR / MINOR / PATCH) from its version, and from its `HISTORY.md` if it has one.
2. The plugin version bump is the MAX of the component bumps (MAJOR beats MINOR beats PATCH, sec 7.4). Apply it to `library.json` (the version source of truth) and to `package.json` if there is one. U9 (package version) fails the check when the two differ. If the plugin has no `library.json`, its version stands in the native manifest.
3. Give each native manifest that the plugin has the same version, because U8 (manifests agree) fails the check when one differs.
   - If `library.json` has `author`, `homepage` and `repository`, generate them: `npx agent-skills-toolkit gen-manifest . --write --target=all`, or `--target=claude` or `--target=codex` if the plugin has only that one.
   - If one of the three fields is missing, or if the command refuses to write, change only the `version` line in each native manifest by hand. The command writes `null` for a missing field, and Claude Code rejects a manifest with that `null`. The small manifest of a new plugin would stop working this way.
4. Check the result with `npx agent-skills-toolkit check .` and `claude plugin validate .`. Both have to pass before you go on. If one of them names a native manifest, compare that file with its last committed version and correct it. The last line of `claude plugin validate` counts. What it says about the plugin directory does not change the result.

## changelog mode
1. Promote `[Unreleased]` to a dated `[X.Y.Z]` section (Keep a Changelog) and leave a fresh empty `[Unreleased]`.

## notes mode
1. Curate `RELEASE-NOTES.md`: a user-facing, highlights-first entry for the version, distinct from the full CHANGELOG (sec 10.6; the house rule G5 (release notes) checks that it exists).

## gate mode
1. Run the release-readiness gate (ADR 0022 / `docs/internal/RELEASE.md`): version consistency (U9), a dated CHANGELOG section, RELEASE-NOTES present, README status current, generated files up to date, the Claude Code manifest accepted by `claude plugin validate .`, no `null` in the Codex manifest (that command does not read it), the conformance check green, and the manual Codex round-trip recorded. Stop with an actionable message on any failure.
2. For the conformance check, run `npx agent-skills-toolkit check . --mode published-verdict`. It also shows the errors of core rules that the plugin switched off or waived for itself. If it fails where `npx agent-skills-toolkit check .` passes, name each of these errors, and let the maintainer decide about the release.
3. To see whether the generated files are up to date, commit first, then generate them again and look for a change in `git diff`. Without `--write` these commands change no file.
   - The native manifests, if `library.json` has `author`, `homepage` and `repository`: `npx agent-skills-toolkit gen-manifest . --write --target=all` (`--target=claude` or `--target=codex` for one agent). Without those fields the manifests are kept by hand, so read them yourself.
   - `INDEX.md`, if its first lines say that `gen-index` wrote it: `npx agent-skills-toolkit gen-index . --write`. G4 (index current) finds a stale one too, if it is switched on. An index that somebody wrote by hand would be replaced, so leave that one alone.
   - A change means that the committed file was stale, or that somebody edited it by hand. Commit the new file, or restore the old one and put the edit into `library.json`.

## Scope
`library.json` is the version source of truth; `package.json` follows (U9). The checks in gate mode are steps for you to carry out; the npm package has no command that runs them all. Register a plugin in a marketplace at its first tagged release, not before (Standard sec 12).
