---
title: Architecture internals
description: Read the exact shapes of a check module, the result computation, the load-plugin context, the generators, and the eval set when you are extending or debugging the validation spine
audience: engineer
level: advanced
doc-role: architecture-detailed
---

> **Three depths below.** Stop at whichever one answers your question.

---

## GLANCE (90 seconds)

This page is for someone extending or debugging `scripts/` who wants detail that matches the source rather than a summary. It assumes you have read [the architecture overview](./architecture.md) first.

The **spine** is the 35 checks the toolkit ships, and this is the contributor-level walkthrough of how that spine is actually built. Coined terms like that one are defined in [the glossary](./glossary.md).

It covers six things:

- The literal shape of a check module.
- How the deterministic boundary is enforced by a test rather than by a convention.
- How the result is computed.
- What the loader hands every check.
- How the generators produce the native manifests and `INDEX.md`.
- How drift checks catch a hand-edit.

By the end you should be able to read any check under `scripts/checks/` and write one of your own.

Everything here lives under `scripts/`. There are two entrypoints:

- `scripts/check.mjs` is the gate. Its exit code is load-bearing.
- `scripts/evaluate.mjs` writes the fuller report.

Both run the same checks. Only the framing differs.

---

## FULL (15 minutes)

### A check module's shape

A check is one small file that answers a single question about a plugin, such as "is there a valid `library.json` here". It hands back a list of the problems it found, and an empty list means the plugin passed that question.

That is worth stating plainly, because the gate has no other machinery. It is 35 of these files run in order, and the result depends on the errors they return. If you are adding a requirement to the Standard, a check module is the file you write, and the shape below is the whole contract you have to satisfy.

Concretely, a check is an ES module under `scripts/checks/` with two required exports: a `meta` object and a synchronous `check(ctx)` function. That contract is uniform across all 35 spine checks. A few modules export a constant or a helper as well, and the registry ignores it.

Here is `scripts/checks/library-json.mjs`, the check behind `U1` (library manifest), trimmed to its shape:

```js
import { finding, SEVERITY } from "../lib/findings.mjs";

export const meta = { id: "library-json", reqId: "U1", since: "0.x", provenance: "house" };

export function check(ctx) {
  const out = [];
  // ... inspect ctx, push finding(...) objects ...
  return out;
}
```

The `meta` fields:

- `id` - a stable string name for the check (used in finding output and tests).
- `since` - the Standard edition that introduced the rule.
- `provenance` - `"house"` makes the rule a house rule. `"objective"` and `"vendor-cited"` make it a core rule.
- `reqId` - the Standard requirement the check backs (`U1`-`U9`, `U11`-`U18`, `S1`-`S8`, `G1`-`G10`). This is the single thread that ties a line of code to a clause in `STANDARD.md`.

The `check(ctx)` function MUST be synchronous and MUST return an array of `finding` objects (an empty array means "passes"). A `finding` is built by the helper in `scripts/lib/findings.mjs`:

```js
finding(check, severity, message, { file, reqId })
```

`severity` is `"error"` or `"warn"`. The helper throws on anything else, so a typo cannot produce an unclassified result. `file` and `reqId` are optional metadata, and by convention every finding carries its check's `reqId` so the report can group by requirement.

The severity split is the gate's behavioral contract. An `error` can fail the gate. A `warn` is surfaced but never blocks (Standard sec 4.5). `description-score` (`U5`, description score) emits only warnings for exactly that reason: its judgment should inform without blocking. `manifest-drift` (`U8`, manifests agree) uses both. A version that differs is an error, and a name that differs is a warning.

Checks are fail-safe by design. They read from the already-loaded context described in the next section, not from the filesystem at check time.

A few checks are deliberate exceptions and read auxiliary files directly. `library-regression` reads `evals/` and the chain contract. `self-hosting` reads `.github/workflows/`.

When a check does read a file, it wraps the read so a missing or malformed file becomes a finding rather than a thrown exception. A thrown exception in one check would abort the whole gate. That is why the pattern is "catch and report" rather than "let it throw."

### The deterministic / no-model boundary

The gate never asks a language model anything. Given the same files it returns the same findings, on your machine and in CI, today and in a year.

This is the most important invariant in the system, because it is what lets a result mean anything to a third party. A result that depended on a model's judgment could not be reproduced by the person you showed it to, and could not be defended when they disputed it.

The rule itself is narrow and absolute: no check may call a model. That is not left to reviewer discipline. It is enforced by a test, `tests/unit/registry-sync.test.mjs`:

```js
test("every registered check returns an array synchronously (deterministic gate)", () => {
  const ctx = loadPlugin(REPO_ROOT);
  for (const m of CHECKS) {
    const r = m.check(ctx);
    assert.ok(Array.isArray(r), `check ${m.meta?.id} must return an array synchronously`);
  }
  assert.ok(Array.isArray(runAllChecks(ctx)));
});
```

A check that called a model would return a `Promise` rather than an array, and this assertion would fail. The same is true of any async work. Because the test runs in CI, a future check that crosses the line cannot reach a green build.

That makes a design principle mechanical. The gate is a portable, reproducible function of files on disk: the same input always yields the same findings, locally or in CI (Standard sec 4.4).

Judgment-based evaluation does exist, but it lives somewhere else. It is `askit-evaluate`'s behavioral and review modes, backed by the `askit-quality-grader` subagent. It sits beside the gate as opt-in evidence and never decides a pass or fail. The synchronous-array test is the wall between the two.

### The check registry

The registry is the single place that knows which checks exist. Nothing scans `scripts/checks/` looking for modules, so a check file that is not listed in the registry simply does not run.

That is deliberate. Turning a check on becomes a visible, reviewable edit rather than a side effect of creating a file, and the size of the spine is something you can read off one array instead of counting files.

`scripts/lib/registry.mjs` holds that list. It imports each module namespace, assembles them into a `CHECKS` array, then exposes `runAllChecks(ctx)`:

```js
export const CHECKS = [
  libraryJson, anatomy, frontmatterValid, nameMatchesDir,
  descriptionScore, referenceLinks, instructionBudget, manifestDrift,
  // ... abridged; see scripts/lib/registry.mjs for the full ordered 35-check list
];

export function runAllChecks(ctx) {
  const findings = CHECKS.flatMap((m) => m.check(ctx));
  // ... abridged: one step that lets waivers from older versions still match
  return findings;
}
```

Adding a check is three edits, and four for a house rule. Write the module under `scripts/checks/`, register it here, and describe the rule in `scripts/lib/rule-text.mjs`, from which [the rules](../reference/rules.md) page is generated. For a house rule, also add its ID to `HOUSE_REQIDS` in `scripts/lib/profiles.mjs`. Without that, the rule runs for every plugin, and `house-provenance.test.mjs` fails. `registry-sync.test.mjs` then validates that the new module satisfies the synchronous-array contract.

The registry order is the order findings appear in output. It has no effect on pass or fail, because every check runs and the results are flattened.

### How the result is computed

`runGate` in `scripts/check.mjs` works in four steps.

1. It runs every check and collects the findings.
2. It reads the configuration. When nobody chose a profile, the 13 core rules run, and a house rule runs only when it is switched on.
3. It sets the severity of each finding: the profile, then the per-rule settings and suppressions, then the trust step, then the Standard ceiling.
4. It counts the errors that are left and states the result.

```js
export function gateExitFromFindings(findings) {
  const errorCount = findings.filter((f) => f.severity === "error").length;
  return { errorCount, exitCode: errorCount > 0 ? 1 : 0 };
}
```

```js
export function resultOf({ errors = 0, couldNotRun = false } = {}) {
  if (couldNotRun) return RESULT.COULD_NOT_RUN;
  return errors > 0 ? RESULT.FAIL : RESULT.PASS;
}
```

A run states one of four results. Pass and Pass with warnings exit 0. Fail exits 1. Could not run exits 2, and it means that nothing could be checked or that a setting has to be corrected.

Whether a rule is a core rule or a house rule comes from its `provenance`. `ruleKind(reqId)` in `scripts/lib/registry.mjs` answers that question for the whole toolkit.

`scripts/evaluate.mjs` uses the same `gateExitFromFindings`, so the two commands agree.

#### The Standard ceiling, and why checks stopped knowing their own history

A finding can come from a rule that is newer than the edition the plugin pins. The **Standard ceiling** answers whether the finding applies at that edition.

Since Standard 0.13 there is exactly one Standard ceiling. `scripts/lib/standard-ceiling.mjs` computes it, and `resolveFindings` applies it **last**.

The inversion underneath is the part worth reading twice. **A check now emits its TARGET severity, always, and the ceiling lowers it per pin.**

Checks used to encode their own migration state instead. A check emitted `warn` while a tightening was pending, then `error` once it landed. That quietly made scheduled tightenings impossible.

Here is the case that proved it. `chain-contract.mjs` emitted `warn` on both string-derived branches under a `warn` cap. Lifting the cap therefore still produced a warning, because **removing a ceiling cannot promote anything.** A graduation scheduled that way was incapable of firing, and one had been sitting scheduled.

Two inputs produce that one ceiling.

- `since` governs an INTRODUCTION. A check that did not exist at the pinned Standard cannot fail a plugin that adopted an earlier one.
- `migration.until` governs a TIGHTENING. It is a rule whose severity rises at a named version.

They are separate questions and they produce a single cap. The two are compared **by rank, never lexically**, because `min("error", "warn")` is `"error"` in string order and would invert the whole mechanism.

The ceiling is a ceiling and never a floor. A severity already at or below a cap is left as resolved, so `off` and suppression still win.

It is also recorded only when it BINDS. A version condition that changes no outcome is not debt, and recording it anyway would print a due date for a finding that was never held.

#### The newer-Standard notice (E77)

This notice came from E77 (a plugin that declares a newer edition than the toolkit ships). `standardDebtLine` states one direction. A plugin pinned BELOW this toolkit's own edition holds findings that are already being capped. The other direction states nothing by default. A plugin can declare a `standard` edition ABOVE this toolkit's own. A clean result then reads as full conformance. It really only means the plugin conforms to every rule this toolkit's older edition knows to check.

`newerStandardNotice(declared, shipped)` in `scripts/check.mjs` prints one line for exactly that case. `declared` is the graded plugin's own `library.json.standard`, read directly. It is never read through the `pinned` value `runGate()` passes into `resolveFindings`, because `--strict` nulls that one out and must not silence this notice. `shipped` is `shippedStandardEdition()` from `scripts/lib/shipped-standard.mjs`, which reads THIS repository's own `STANDARD.md` header. It is resolved relative to that module's own file, never relative to the plugin being graded. This mirrors how `sarif-render.mjs`'s `toolVersion()` resolves this repo's own `package.json`.

It is a hint and nothing more, the same promise `gate-config.md` makes for the hint that nobody chose any rules. It changes no finding, no severity, and no result. It changes neither the error nor the warning counts, the exit code, nor the SARIF document. It returns `""` for every case but one: a real, parseable declared edition strictly newer than a real, parseable shipped edition. Four cases print nothing instead. There is no declaration at all, or an equal or older one (`standardDebtLine`'s case, not this one's). There is a malformed declaration. Or this toolkit's own shipped edition failed to resolve.

The same text is carried in `check.mjs --json`'s `standardEditionNotice` field, `null` when it does not apply. It is carried, for parity, in `evaluate.mjs`'s plugin-scope report object too. Both surfaces read the one function in `scripts/check.mjs`; neither duplicates it.

#### The published-verdict trust step

`resolveFindings` runs four ordered steps: the profile, then per-rule override and suppression, then the trust step, then the ceiling.

The trust step exists because a report published ABOUT a subject cannot be configured BY that subject. In `published-verdict` mode it re-resolves each finding with every subject-owned setting absent, and it **raises only**. So a subject being stricter about itself survives, and a subject-owned reduction of an objective or vendor-cited finding does not.

Suppression is cleared **independently of severity**, and that is not a detail. A gate needs `error` AND `not suppressed`. A step that restored severity alone would still publish green behind a subject-owned waiver.

This deliberately REVERSES a guarantee the resolver used to make, which was that enabling the mode could never flip a passing gate to failing. It now can.

[ADR 0044 (one Standard ceiling, and the deliberate published-verdict reversal)](../internal/decisions/0044-one-post-resolution-standard-ceiling-and-config-provenance.md) records that as a decision rather than as a consequence. A guarantee that protects the subject is the wrong guarantee in the one mode built to publish a verdict about the subject. Local mode is untouched, and a subject's own config remains authoritative about its own repository.

### The load-plugin context (`ctx`)

`scripts/lib/load-plugin.mjs` reads the plugin once and hands every check the same immutable `ctx`. A check never re-reads what the loader already parsed. The returned object:

- `ctx.root` - the absolute plugin root.
- `ctx.library` - `{ path, data, parseError }` for `library.json` (the authored source of truth). `data` is `null` on a missing or malformed manifest; `parseError` carries the JSON error message. This is why `U1` (library manifest) can report "missing" and "not valid JSON" distinctly.
- `ctx.skills` - an array of `SkillInfo`, one per `skills/<name>/`, each `{ name, dir, skillMdPath, raw, frontmatter, body, parseError }`. `name` is the directory basename (so the `name`-equals-directory check is just a frontmatter-vs-basename comparison). A read failure becomes `parseError` rather than a throw.
- `ctx.subagents` - parallel `SubagentInfo` array from `agents/<name>.md`.
- `ctx.commands` - parallel `CommandInfo` array from `commands/<name>.md`.
- `ctx.claudeManifest` / `ctx.codexManifest` - the parsed native manifests (`.claude-plugin/plugin.json`, `.codex-plugin/plugin.json`) or `null`. These are the *generated* artifacts; drift checks compare them against `library.json`.
- `ctx.mcpServers` - the portable `.mcp.json` flattened to a list of `{ name, def }`, plus `ctx.mcpPath`, `ctx.mcpParseError`, and `ctx.mcpMalformed` so `mcp-valid` (`U11`, MCP servers) can fail closed on a present-but-malformed file. `ctx.mcpFlatServers` holds the servers of a file without the `mcpServers` wrapper. They stay out of `ctx.mcpServers`, because `S3` (component list) and `S6` (manifest per agent) do not look at them.
- `ctx.agentsMdPath` - the path to root `AGENTS.md` when present, else `null`.

Frontmatter parsing runs once in the loader, via `scripts/lib/frontmatter.mjs`. The YAML parser it uses is the toolkit's single runtime dependency.

For the common case, the loader is the only place that touches component files. That keeps the checks pure, and it makes the whole run a single pass over the tree.

### The generators and the drift checks

Four files are generated, never hand-authored, from the canonical `library.json` plus on-disk component frontmatter. The generators live in `scripts/generators/`; each exports a pure `render*(ctx)` function and has a small CLI wrapper.

`scripts/generators/gen-manifest.mjs` produces three files:

- `.claude-plugin/plugin.json` is the Claude native manifest, rendered by `renderClaudeNativeManifest`. It carries the shared spine sourced from `library.json`: name, version, description, license, author, homepage, repository and keywords. When an MCP config is present, it also carries an `mcpServers` pointer to `./.mcp.json`.
- `.codex-plugin/plugin.json` is the Codex native manifest, rendered by `renderCodexNativeManifest`. It carries the same spine, plus a `skills: "./skills/"` pointer and an `interface` block of `displayName` and `category` derived from `library.json`. That skills pointer is load-bearing: it is how Codex actually ingests the bundled skills.
- `manifest.generated.json` is the resolved agent index, rendered by `renderManifest`. It carries name, version and standard, plus expanded skill and command entries of name, path and description. When present, it also carries an MCP server summary.

Run it with `node scripts/generators/gen-manifest.mjs . --write --target=all` (the `all` target requires `--write` because it writes multiple files).

A `--write` of `.claude-plugin/plugin.json` or `.codex-plugin/plugin.json` can refuse to write. This happens when the regenerated object would drop, empty, or replace any non-empty field the existing file carries, not only a fixed list such as homepage, repository, license, author, or keywords. The check walks every field on the existing file, including a Codex `interface` field the renderer never emits at all, such as `shortDescription` or `brandColor`. This is [E72, adopting a plugin can wipe its hand-written manifest fields](https://github.com/product-on-purpose/agent-skills-toolkit/blob/main/docs/internal/backlog/enhancements.md). The refusal names each field and its target file. For a field whose `library.json` key differs from its own name, such as `interface.displayName`, it also names that key; add the field and rerun. A field with no `library.json` home at all can only be waved through with `--allow-field-loss`. A field that `library.json` does supply, even with a different value, is a deliberate regeneration and is never refused. So is one relative path spelled two ways, such as a Codex `skills` pointer of `./skills` where the renderer writes `./skills/`. Any other change to a field with no `library.json` home, such as an inline `mcpServers` object or a custom `skills` directory, is refused. See [emit-for-multiple-agents](../how-to/emit-for-multiple-agents.md) for the adopt-mode walkthrough.

`scripts/generators/gen-index.mjs` produces `INDEX.md`, the human navigation map: a name-sorted, click-through list of skills, subagents, and commands rendered from `library.json` and component frontmatter, with a generated banner that tells a reader to edit the source, not the file. Descriptions are whitespace-collapsed to one line so a multi-line frontmatter description renders as a stable single bullet (which keeps the drift comparison from flapping).

The generators do not enforce anything on their own. Two checks close the loop and report a hand-edit:

- **`U8` (manifests agree), the `manifest-drift` check** (`scripts/checks/manifest-drift.mjs`) compares each native manifest's `name` and `version` against `library.json`. A `version` that differs is an `error`, and a `name` that differs is a `warn`. The message hands back the exact regenerate command. The other fields are not compared.
- **`G4` (index current), the `index-drift` check** (`scripts/checks/index-drift.mjs`) re-renders `INDEX.md` in memory via `renderIndex(ctx)` and compares it to the file on disk, normalizing line endings and trailing whitespace first. When `G4` is switched on, a mismatch is an `error`, and so is a missing `INDEX.md`. Because the check imports the generator and renders fresh, the on-disk file is correct only if it equals what the generator would produce right now. There is no way to hand-edit `INDEX.md` and still pass `G4`. The only fix is to edit the source and regenerate.

This is the dual-representation rule from the Standard (sec 10.3) made executable. Structured facts live in exactly one canonical place, which is `library.json` plus component frontmatter. Every other view is generated. When CI runs these rules, drift between the two shows up there and does not rot slowly.

The manifest entries are mirrored against frontmatter as well.

- `S3` (component list), the `components-index` check, checks that the `library.json` index and the components on disk agree in both directions.
- `S8` (status agrees), the `components-mirror` check, checks that an entry's `status` equals the component's `metadata.status`, whenever the frontmatter declares it.

That second one is what stops a frontmatter-only deprecation slipping past `G6` (retirement details). All three are house rules.

---

## EXPERT (reference detail)

### The eval set format and `G3` library-regression

`G3` (chain tests), a house rule, requires that every chain edge and every hook carry at least one eval or regression case that CI executes, so changing one component cannot silently break a chained consumer or a hook (Standard sec 2.6 G3). The format is one JSON file per set under `evals/`, named `*.eval.json`. The shape (see `templates/eval-set.json`):

```json
{
  "covers": { "chain": ["caller-component", "callee-component"] },
  "description": "one line: the chained behavior this eval set exercises",
  "cases": [ { "given": "...", "expect": "..." } ]
}
```

The `covers` object is the contract. It declares exactly one of:

- `"chain": ["caller", "callee"]` - a `[caller, callee]` pair of strings naming a permitted chain edge.
- `"hook": "<event>"` - a hook event name registered in `hooks/hooks.json`.
- `"skill": "<name>"` - a triggering eval set (a SHOULD in sec 8.3; present but not gated by the `G3` baseline).

`scripts/checks/library-regression.mjs` (`G3`) reads three sources and cross-checks them:

1. The chain edges from `agents/_chain-permitted.yaml` (parsed into `[caller, callee]` pairs).
2. The hook events that have at least one registered hook in `hooks/hooks.json`.
3. Every `evals/*.eval.json` set.

It then enforces coverage in both directions.

Going one way, every permitted chain edge and every registered hook event MUST be covered by some eval set. If one is not, the gate fails with a "no eval/regression case" error naming exactly what to add.

Going the other way catches a *stale* case. An eval that `covers` a chain the contract no longer permits, or a hook that is no longer registered, is the regression signal itself: a component or an edge changed, and a consumer's eval now dangles.

Malformed eval JSON is always reported, whether or not a contract or hooks exist, so eval hygiene is never silently suppressed by an absent contract.

`G3` is a house rule. It runs only when the plugin or the run switches it on.

The baseline `G3` requires *presence and execution* of cases, not a particular judging engine. The multi-tier eval engine (static, LLM-judge, Monte-Carlo) is roadmap; the structural coverage check is what ships and gates.

### The Codex round-trip

Cross-agent emission is only credible if the emitted Codex manifest actually loads in Codex. `tests/integration/codex-roundtrip.test.mjs` proves it end to end against the real `codex` CLI. The test:

1. Wraps the toolkit's emitted `.codex-plugin/plugin.json` in a throwaway local marketplace (`.agents/plugins/marketplace.json`) in a temp directory, alongside a probe skill.
2. `codex plugin marketplace add <path>`, then `codex plugin list --marketplace <name>` to confirm the plugin appears.
3. The critical assertion: **listing is not ingestion.** It runs `codex plugin add <plugin>@<marketplace>`, parses the install root from the output, and asserts `skills/probe/SKILL.md` exists under that install root. That file only resolves if the manifest's `skills` pointer is correct, so this verifies Codex genuinely ingested the skill rather than merely cataloging the plugin.
4. Cleans up the install and marketplace in a `finally` block.

The test skips gracefully when the `codex` CLI is not on `PATH`, unless `CODEX_REQUIRED=1` is set (in which case its absence is a failure). On Windows it sets `shell: true` so `spawnSync` can resolve the `.cmd` wrapper. This is the guard behind the claim that one canonical `library.json` emits a Codex manifest that actually works on Codex, not just one that validates against a schema.

---

## See also

- [The architecture overview](./architecture.md) - the same system from one level up.
- [`STANDARD.md`](../../STANDARD.md) - the normative requirements each `reqId` backs.
- `scripts/lib/registry.mjs` - the canonical list of every check; start here to read or add one.
