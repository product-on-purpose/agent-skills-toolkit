---
name: askit-release
description: Builds and validates a plugin's release by computing the version, promoting the changelog, curating the release notes, and running the readiness gate, to the Advanced Skill Library Standard. Use when cutting a release, bumping the plugin version, updating the changelog or release notes, or checking release readiness.
metadata:
  version: 0.1.2
  audience: advanced
---

# askit-release

## Purpose
Cut a conformant release. Four modes: `version` computes the plugin version by the deterministic rule (one plugin version = the max component bump since the last release, sec 7.4); `changelog` promotes the `[Unreleased]` section to a dated version (Keep a Changelog); `notes` curates a user-facing `RELEASE-NOTES.md` distinct from the changelog (sec 10.6); `gate` runs the release-readiness checks (ADR 0022) so docs and version are correct before tagging. Authoring depth is in [references/release-workflow.md](references/release-workflow.md); the committed checklist is [`../../docs/internal/RELEASE.md`](../../docs/internal/RELEASE.md).

## When to use
When the user asks to cut or tag a release, bump the version, update the CHANGELOG or RELEASE-NOTES, or check whether the plugin is ready to release.

## version mode
1. Determine each component's bump since the last release (MAJOR / MINOR / PATCH) from its version, and from its `HISTORY.md` if it has one.
2. The plugin version bump is the MAX of the component bumps (MAJOR beats MINOR beats PATCH, sec 7.4). Write it into every file of the plugin that carries the plugin's version: `library.json` (the source of truth), `package.json`, the native manifests (step 3), and `.claude-plugin/marketplace.json` (the `version` of the plugin's own entry, and `metadata.version` if that is this plugin's version and not the version of a catalogue). Do not add a version to a file that has none. U9 (package version) and U8 (manifests agree) fail the check when `package.json` or a native manifest differs from `library.json`. No rule compares `marketplace.json`, so read that file yourself.
3. Give each native manifest that the plugin has the same version, one manifest at a time.
   - Print the new text first: `npx agent-skills-toolkit gen-manifest . --target=claude` or `--target=codex`. Without `--write` the command changes no file.
   - Compare the new text with the manifest. If it loses nothing that has to stay and holds no `null`, run the same command with `--write`. Otherwise, or if the command refuses to write, the manifest is kept by hand: change only its `version` line.
   - If there is a `manifest.generated.json`, generate it with `--target=resolved --write`.
4. Check the result with `npx agent-skills-toolkit check .` and, if the plugin has a `.claude-plugin/plugin.json` or a `.claude-plugin/marketplace.json`, with `claude plugin validate .`. Each has to pass before you go on. If one of them names a native manifest, compare that file with its last committed version and correct it. The last line of `claude plugin validate` counts. What it says about the plugin directory does not change the result.

## changelog mode
1. Promote `[Unreleased]` to a dated `[X.Y.Z]` section (Keep a Changelog) and leave a fresh empty `[Unreleased]`.

## notes mode
1. Curate `RELEASE-NOTES.md`: a user-facing, highlights-first entry for the version, distinct from the full CHANGELOG (sec 10.6; the house rule G5 (release notes) checks that it exists).

## gate mode
1. Run the release-readiness gate (ADR 0022 / `docs/internal/RELEASE.md`): version consistency (U9), a dated CHANGELOG section, RELEASE-NOTES present, README status current, generated files up to date, `claude plugin validate .` passed if the plugin has a `.claude-plugin/plugin.json` or a `.claude-plugin/marketplace.json`, the conformance check green, and the manual Codex round-trip recorded. Stop with an actionable message on any failure.
2. For the conformance check, run `npx agent-skills-toolkit check .`, which has to pass. Then run `npx agent-skills-toolkit check . --profile core --mode published-verdict`. "Pass" or "Pass with warnings" means that the core rules hold, whatever the plugin switched off, lowered or waived in its own `askit.config.json`. "Fail" names the errors: tell the maintainer each one, and let the maintainer decide about the release. "Could not run" is never a pass. If a `SKILL.md` stands at the root beside `library.json`, stop: neither command reads that skill. It belongs in `skills/<name>/`, and `askit-migrate` moves it.
3. To see whether the generated files are up to date, commit first, then generate them again. Look at the exit code of the command, and then for a change in `git diff`. Without `--write` these commands change no file.
   - The native manifests, without `--write`: `npx agent-skills-toolkit gen-manifest . --target=claude` or `--target=codex` prints the text that `library.json` gives now. Compare it with the manifest. If the manifest is only out of date, stop, and bring it up to date as in version mode, step 3. If it holds something that the new text would lose, it is kept by hand: compare its name and version with `library.json`, and check that each path in it exists.
   - `manifest.generated.json`, if there is one: `npx agent-skills-toolkit gen-manifest . --write --target=resolved`. After any other exit code than 0, stop and tell the maintainer.
   - `INDEX.md`, if its first lines say that `gen-index` wrote it: `npx agent-skills-toolkit gen-index . --write`. G4 (index current) finds a stale one too, if it is switched on. An index that somebody wrote by hand would be replaced, so leave that one alone.
   - A change means that the committed file was stale, or that somebody edited it by hand. Commit the new file, or restore the old one and put the edit into `library.json`.

## Scope
`library.json` is the version source of truth; `package.json` follows (U9). The checks in gate mode are steps for you to carry out; the npm package has no command that runs them all. Register a plugin in a marketplace at its first tagged release, not before (Standard sec 12).
