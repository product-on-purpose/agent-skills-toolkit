---
title: "askit-release"
description: "Runs a plugin's release (Standard sec 4.3, 7.4, 10.6; ADR 0022)."
audience: engineer
level: intermediate
---

# askit-release (reference)

Runs a plugin's release (Standard sec 4.3, 7.4, 10.6; ADR 0022).

## Modes
- `version`: compute the plugin version as the max component bump since the last release (sec 7.4), and write it into every file that carries it: `library.json`, `package.json`, the native manifests, and the plugin's own `.claude-plugin/marketplace.json`. U9 (package version) and U8 (manifests agree) compare the first three. A native manifest is generated where `gen-manifest` can write it, and changed by hand otherwise.
- `changelog`: promote `[Unreleased]` to a dated `[X.Y.Z]` (Keep a Changelog).
- `notes`: curate `RELEASE-NOTES.md` (user-facing highlights, distinct from the changelog, sec 10.6). The house rule G5 (release notes) checks that the file exists.
- `gate`: run the release-readiness checks (ADR 0022 / `docs/internal/RELEASE.md`); stop with an actionable message on any failure. If the plugin switched off or waived an error of a core rule for itself, name it and let the maintainer decide.

## Notes
`library.json` is the version source of truth; `package.json` follows it. This repository also has `scripts/release-ready.mjs`, which the npm package does not ship. See the [cut-a-release how-to](../how-to/cut-a-release.md) and [release-workflow](../../skills/askit-release/references/release-workflow.md).
