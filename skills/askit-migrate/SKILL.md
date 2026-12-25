---
name: askit-migrate
description: Assesses an existing skills repository against the Advanced Skill Library Standard, produces a staged bring-to-conformance plan, and writes the minimal canonical manifest so the repo becomes gradeable. Use when adopting a foreign or ad-hoc skills repo, migrating a Claude-only plugin toward cross-agent conformance, or planning a Bronze-to-Silver upgrade path.
metadata:
  version: 0.2.1
  tier: universal
  audience: advanced
---

# askit-migrate

## Purpose
Adopt an existing skills repository into a Standard-conformant plugin. Three modes: `assess` surveys the repo's components and structure, maps them to the Standard's component types, and reports the conformance gap (what the core rules need, then the house rules the maintainer wants), handling the pre-`library.json` state the conformance core cannot yet grade; `plan` produces an ordered bring-to-conformance roadmap in the same order and names the `askit-build-*` skill or check that closes each gap; `adopt` performs the first structural step by writing a minimal canonical `library.json` and a root `AGENTS.md` if absent, so the repo becomes gradeable and the rest of the plan can run through `askit-evaluate` and the builders. Authoring depth is in [references/migration-workflow.md](references/migration-workflow.md).

## When to use
When adopting a foreign or ad-hoc skills repo, migrating a Claude-only plugin toward cross-agent conformance, or planning a Bronze-to-Silver upgrade path for an existing repository.

## assess mode
1. Discover what exists: skills, commands, subagents, hooks, MCP config, instructions (`AGENTS.md` / `CLAUDE.md`), and any manifest. Map each to a Standard component type (sec 3).
2. Report the gap in two parts. First what every plugin needs: a parseable `library.json`, and what the core rules check (valid skill frontmatter, name-equals-directory, resolvable reference links). Then the house rules, which run only when the maintainer switches them on: a root `AGENTS.md`, `agent-targets`, the plugin prefix, a `components` index, native manifests.
3. Where a `library.json` already exists, delegate the per-rule grading to `askit-evaluate`; otherwise report the pre-manifest gaps the conformance core cannot yet see and run `assess` again after `adopt`.

## plan mode
1. Order the gaps into a staged roadmap: the core rules first (make it parse and self-describe), then the house rules the maintainer chose (cross-agent shape and the prefix), then the optional tail (hooks, workflows, docs site).
2. For each step name the resolver: the `askit-build-*` skill that authors the component, the check whose message states the fix, or `askit-evaluate` to re-confirm.
3. Record the plan so the migration is legible and resumable across sessions.

## adopt mode
1. Write the minimal canonical `library.json` (sec 5.1, check U1): `name`, `version` 0.1.0, `description`, and `standard` (the Standard version targeted). That is the smallest manifest that satisfies U1. Do not add a `tier`: the tiers are retired (ADR 0067), and without one the repo is checked against the core rules. If the repo already declares a tier, leave it and point the maintainer to `docs/how-to/drop-the-tier.md`.
2. Add a root `AGENTS.md` if absent (Standard sec 3.10), then run `askit-evaluate` to confirm that the repo passes the core rules. Those do not check what this mode wrote, so run it once more with `--profile house` and confirm that no finding names U1 (the manifest's fields) or U2 (`AGENTS.md`).
3. When the plugin should work on more than one agent, add the fields that the house rules for it check: `agent-targets` (S1), a kebab-case `prefix` ending in a hyphen carried by every component name (S2), and a `components` index (S3). Before running `gen-manifest`, copy any hand-written `homepage`, `repository`, `license`, `author`, and `keywords` from the existing native manifests into `library.json`. Also copy the existing Codex manifest's `interface.displayName` and `interface.category` values into `library.json`'s own top-level `displayName` and `category` keys. `gen-manifest` reads those two fields from the top level, not from a nested `interface` object. A thin adopt-mode `library.json` does not carry any of these fields yet. `gen-manifest --write` now refuses to drop a field it cannot see in `library.json` (E72, adopting a plugin can wipe its hand-written manifest fields). Then emit native manifests with `node scripts/generators/gen-manifest.mjs . --write --target=all` (S6). A refusal names each missing field and its target file. For `interface.displayName` or `interface.category`, it also names the `library.json` key to set; add that field and rerun. Copy every other hand-set Codex interface field, such as `shortDescription`, `websiteURL` or `brandColor`, into `library.json`'s `codex.interface` object, which `gen-manifest` passes through as written; its refusal names that key too. A hand-written inline `mcpServers` object or a custom `skills` directory has no `library.json` home at all, and `--allow-field-loss` is the only way through for it. Hand off to the `askit-build-*` skills and `askit-evaluate`.

## Scope
`askit-migrate` adopts an existing repo; greenfield scaffolding from an interview is a separate, planned init/onboarding flow (Standard sec 10.7). It makes the repo gradeable and produces the plan, then the `askit-build-*` skills and `askit-evaluate` execute the plan slice by slice; it does not rename components to add the prefix wholesale or rewrite skills on its own. The why-gate applies before adding any new component (see `askit-backlog`).
