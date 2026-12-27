# Release workflow (reference)

Cutting a conformant release (Standard sec 4.3, 7.4, 10.6; ADR 0022).

## Deterministic version (sec 7.4)

One plugin version. Its bump is the MAX of the component bumps since the last release:

- any component had a MAJOR change -> plugin MAJOR.
- else any component had a MINOR change -> plugin MINOR.
- else -> plugin PATCH.

`library.json` holds the version (source of truth); `package.json`, if there is one, must equal it, which U9 (package version) checks. Each native manifest carries the same version, which U8 (manifests agree) checks. A plugin that lists itself in its own `.claude-plugin/marketplace.json` may have a version there too. No rule compares that one, and `claude plugin validate` only warns. This makes the public version deterministic, not a judgment call.

## CHANGELOG vs RELEASE-NOTES (sec 10.6)

- `CHANGELOG.md` - the full technical history (Keep a Changelog). `changelog` mode promotes `[Unreleased]` to a dated `[X.Y.Z]`.
- `RELEASE-NOTES.md` - curated, user-facing highlights, distinct from the changelog. The house rule G5 (release notes) checks that the file exists. `notes` mode writes the highlights entry.

## Release-readiness gate (ADR 0022)

Before tagging, all must hold (see `docs/internal/RELEASE.md`):
version consistency (U9), a dated CHANGELOG section, RELEASE-NOTES present, README status current, generated files up to date, conformance gate green, and the manual Codex round-trip recorded. G4 (index current) sees a stale `INDEX.md`, and U8 (manifests agree) sees a wrong name or version in a native manifest. Nothing compares the rest of the manifests, so generate them again with `--write`, look at the exit code, and then at `git diff`. Do this only if `library.json` has `author`, `homepage` and `repository`. The command writes `null` for each one that is missing, and Claude Code rejects such a manifest. If the plugin has a `.claude-plugin/plugin.json`, `claude plugin validate .` shows it, and no rule of the check does. If the command refuses to write, its exit code is not 0 and nothing was written. The manifest that it names is kept by hand: do not generate it, and compare it with `library.json` yourself. Then generate the others one by one, with `--target=claude` or `--target=codex`, and with `--target=resolved` for `manifest.generated.json`. This toolkit's own repository runs these checks with `scripts/release-ready.mjs`, which the npm package does not contain.

## Marketplace timing

Register a plugin in a marketplace at its first tagged release, not before (Standard sec 12).
