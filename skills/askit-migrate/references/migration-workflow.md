# Migration workflow (reference)

Adopt an existing repository into a Standard-conformant plugin. The three modes (`assess`, `plan`, `adopt`) form one arc: see what is there, decide the order, make it gradeable.

## The conformance gap, in two parts

The check runs the core rules for every plugin that declares no tier. The house rules are this toolkit's own conventions, and each one runs only when the plugin switches it on. Close the first part before the second.

### First: what every plugin needs
- A parseable `library.json` at the root. It gives the plugin its name and version.
- Every skill has valid frontmatter: a `name` (1-64 chars, lowercase kebab) and a `description` (1-1024 chars) (U3).
- Each skill's `name` equals its directory (U4, a warning).
- Reference links in a `SKILL.md` body resolve (U6).

### Then: the house rules worth a look
- The four fields of `library.json` (U1), and a root `AGENTS.md` (U2).
- Each skill description scores at the quality bar (U5, a warning): a recognized action verb plus a "use when" clause.
- `agent-targets` declared in `library.json` (S1): `claude`, `codex`, or both.
- A plugin `prefix` (kebab-case ending in a hyphen) carried by every component name (S2).
- A `components` index in `library.json` that matches disk in both directions (S3).
- A chain contract (`agents/_chain-permitted.yaml`) if any component declares a `chain:` (S4).
- Every workflow step names a skill that exists (S5).
- Each declared target has its native manifest on disk (S6): `.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`.

## assess

Inventory first, then map. A foreign repo rarely uses the Standard's directory names, so classify by content:

| Found | Standard type | Canonical home |
|---|---|---|
| `SKILL.md` (frontmatter + body) | skill | `skills/<name>/SKILL.md` |
| slash-command markdown | command | `commands/<name>.md` |
| agent / delegate definition | subagent | `agents/<name>.md` |
| event script + registration | hook | hooks config |
| MCP server config | MCP | `.mcp.json` |
| `AGENTS.md` / `CLAUDE.md` | instructions | root |

If a `library.json` exists, run `node scripts/evaluate.mjs <repo> --json` and read the per-rule findings. If it does not, the conformance core cannot grade the repo yet; report the pre-manifest gaps (no manifest, no prefix, unclassified components) and proceed to `adopt`, then re-run `assess`.

## plan

Stage the work so the repo is shippable after each stage:

1. **The core rules:** write `library.json` + `AGENTS.md` (`adopt`), then fix frontmatter, directory names, and broken links. Re-run `askit-evaluate` until it passes.
2. **The shape for several agents, and the house rules you chose:** declare `agent-targets`; choose and apply the prefix (a deliberate rename, slice by slice); build the `components` index; copy any hand-written `homepage`, `repository`, `license`, `author`, `keywords`, and Codex display fields from the existing native manifests into `library.json` before regenerating (E72, adopting a plugin can wipe its hand-written manifest fields); emit native manifests (`gen-manifest`); add a chain contract only if chaining is used.
3. **Optional tail:** hooks, workflows, a docs site, samples.

For each gap, name the resolver: the `askit-build-<type>` skill authors a missing component; the failing check's message states the fix; `askit-evaluate` re-confirms. Record the plan in the repo (a backlog or a migration note) so it is resumable.

## adopt

The smallest change that makes the repo gradeable:

- A minimal `library.json` with exactly the fields U1 requires (sec 5.1): `name`, `version` 0.1.0, `description`, and `standard` (the Standard version targeted). It carries no `tier`, because the tiers are retired (ADR 0067). The multi-agent fields (`prefix`, `agent-targets`, a `components` index) are added later, where S1/S2/S3 ask for them; writing them now does not help.
- A root `AGENTS.md` if absent.
- Run `askit-evaluate` to confirm that it passes. The default check runs the core rules, which do not look for those four fields or for `AGENTS.md`. The house rules U1 and U2 do, so run it once more with `--profile house` and confirm that no finding names U1 or U2. The native manifests (`gen-manifest --write --target=all`) come with stage 2, once `agent-targets` is declared.

The repo being adopted may already have hand-written native manifests, carrying `homepage`, `repository`, `license`, `author`, `keywords`, or a Codex display name and category. Copy those fields into `library.json` before stage 2's `gen-manifest --write`. The Codex display name and category go into `library.json`'s top-level `displayName` and `category` keys, not into a nested `interface` object; `gen-manifest` reads them from there. An adopt-mode `library.json` is thin by design (see the adopt section above). `gen-manifest` refuses to overwrite a native manifest when the regeneration would drop, empty, or replace a field that `library.json` does not supply. This is E72, adopting a plugin can wipe its hand-written manifest fields. The refusal names each field and its target file, and the `library.json` key to set when that key differs from the field's own name. Add the field and rerun. Copy every other hand-set Codex interface field, such as `shortDescription` or `brandColor`, into `library.json`'s `codex.interface` object; `gen-manifest` passes that object through as written, and the refusal names that key. Use `--allow-field-loss` only for a loss that is deliberate, or for a field with no home in `library.json` at all, such as an inline `mcpServers` object.

Then hand off: `askit-evaluate` drives the findings to zero and the `askit-build-*` skills author what is missing. `adopt` deliberately does not rename components wholesale or rewrite skill bodies; those are slice-by-slice steps in the plan, each separately verifiable.

## Boundary with init

`askit-migrate` adopts an existing repo. Scaffolding a brand-new plugin from an interview is a separate, planned init/onboarding flow (Standard sec 10.7). The split keeps each skill's job legible: migrate reconciles what already exists with the Standard; init starts from nothing.
