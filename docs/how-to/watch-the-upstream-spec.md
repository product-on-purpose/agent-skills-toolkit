---
title: "Watch the upstream spec"
description: "Run the upstream spec watcher, read what changed and which checks it lands on, and re-pin once the ADR is accepted."
audience: engineer
level: advanced
tags: [governance, standard, upstream, agentskills]
---

# How to watch the upstream spec

Run the upstream spec watcher, read what changed and which checks it lands on, and re-pin once the ADR is accepted.

[`STANDARD.md`](../../STANDARD.md) sec 6 says that Section 3.1 and the core rules that rest on it MUST track agentskills.io as it evolves. `askit-standards-watch` is how that obligation is discharged: it fetches the four watched artifacts, compares their git blob SHA-1 against the committed pin at `foundation/claims/upstream-pin.json`, reports which checks any delta lands on, and stops. The human decides; the tool does not apply anything.

## 1. When to run

In this toolkit's own repository, the workflow `standards-watch.yml` runs the watch once a month. It opens an issue when the upstream moved, or when the watch refused to run. Two moments also deserve a run by hand:

- **Before cutting a Standard MINOR release.** A clean run is evidence that the core rules are still written against the current upstream.
- **When you hear the upstream has moved.** If a commit to `agentskills/agentskills` shows up in your feed, run the watch before doing anything else.

If you are not about to cut a release and have not heard of a change, there is no reason to run.

## 2. Run the watch

```
npm run standards-watch
```

The command fetches the watched artifacts, hashes them, and prints a verdict.

**Outcome `unchanged` (exit 0)** - the most common case. Every watched artifact hashes to its pinned value. Stop; there is nothing to do.

Output captured 2026-12-27:

```
upstream standards watch - agentskills.io
pin verified 2026-08-11 | run 2026-12-27

VERDICT: unchanged

Watched artifacts
  unchanged docs/specification.mdx  (d9a2db099d90)
  unchanged skills-ref/src/skills_ref/validator.py  (22cf6f8ae5f9)
  unchanged skills-ref/src/skills_ref/models.py  (77fa89ed2ccc)
  unchanged skills-ref/src/skills_ref/parser.py  (690c14e27b61)

Limits
  - Detection is deterministic; materiality of a prose change is not. A section-body change is reported, never classified.
  - The reference implementation (skills-ref) is watched by content hash only; its diff is not parsed.
  - This tool proposes. Amending a check or STANDARD.md requires an ADR and the sec 7.7 warn-first burndown.

No proposal to make. Re-run after the next upstream release, or refresh the verified date with --emit-pin.
```

**Outcome `needs-review` or `material-change` (exit 1)** - something changed. The report names what moved and which checks it lands on. Work through it (section 3 below). Both verdicts exit 1; both require a human to read the upstream diff.

**Outcome REFUSED (exit 2)** - the tool encountered an error it cannot reason past and refused to emit a verdict rather than reporting a false clean. A refusal is never a pass. See section 2b.

### 2b. What REFUSED means

Exit 2 prints a single error line to stderr and exits without any report:

```
standards-watch REFUSED: the '### Frontmatter' section was not found in the specification; the extractor cannot locate the field contract
```

The message names one of these causes:

- **Extraction failed** - the upstream restructured the specification's headings or tables so the extractor cannot find its anchors. Nothing about the run is trustworthy, including the parts that appeared to work. Fixing this requires updating the extractor, which is a code change with its own review, not a documentation task.
- **Fetch failed** - a watched file could not be read. The message names the HTTP code. A 404 means that the upstream renamed or removed a normative artifact. A 503 usually means that the server was busy.
- **The pin is wrong** - the pin is missing or is not valid JSON, one of its `touches` lists names a rule that does not exist, or `touches` has the wrong shape. The tool finds this before it fetches anything. The message names the place, so correct it in the pin.
- **The run could not start at all** - a dependency the CLI needs (for example the `yaml` package) was not installed, so Node could not even load the tool before a single line of it ran. This is REFUSED too, printed in the same shape as the other causes: a run that never started proved nothing about the pin.

After a 503, wait a minute and run the watch again. For any other cause, investigate the message, then fix what it names.

## 3. What to do with a change

This is the substantive step. The tool found a change, located where it is, mapped it to the rules it lands on, and deliberately stopped. A `material-change` means that the structure of the specification moved, for example a field or its constraint. A `needs-review` means that only prose moved. In both cases, a person has to read the upstream diff and decide what it means.

### Reproduce the worked example

The examples directory holds an old pin, from 2026-05-15. Running the watcher against it reports everything that the upstream changed since then:

```
node scripts/standards-watch.mjs . --pin skills/askit-standards-watch/examples/pin-historical-2026-05-15.json
```

**The watcher ships with the plugin, not with the npm package**, which carries the check and `STANDARD.md`, but not this watcher. Ask your agent to run `askit-standards-watch` if you installed that way.

Output captured 2026-12-27:

```
upstream standards watch - agentskills.io
pin verified 2026-05-15 | run 2026-12-27

VERDICT: material-change

Watched artifacts
  CHANGED   docs/specification.mdx  (a45ead394920 -> d9a2db099d90)
  unchanged skills-ref/src/skills_ref/validator.py  (22cf6f8ae5f9)
  unchanged skills-ref/src/skills_ref/models.py  (77fa89ed2ccc)
  unchanged skills-ref/src/skills_ref/parser.py  (690c14e27b61)

Material deltas (1) - decided structurally, no judgment applied
  - [field-constraint-changed] metadata
    `metadata` constraints changed
        was: Arbitrary key-value mapping for additional metadata.
        now: Arbitrary key-value mapping for additional metadata (a map from string keys to string values).
    touches: U3

Needs a human read (3) - located, deliberately NOT classified
  - [section-body-changed] ### Frontmatter
    the body of "### Frontmatter" changed (16ac77639d18fae8 -> e07743a7fdf80b0a); read the diff and decide whether it is normative
    touches: U3
  - [section-body-changed] #### `name` field
    the body of "#### `name` field" changed (a1044f25ca27d099 -> 5f781114ba5da147); read the diff and decide whether it is normative
    touches: U3, U4
  - [section-body-changed] ## Optional directories
    the body of "## Optional directories" changed (e3b0c44298fc1c14 -> a1214eb3733c23a2); read the diff and decide whether it is normative
    touches: no check encodes this today

Rules this change lands on
  U3  scripts/checks/frontmatter-valid.mjs
      Every skill's header parses, and has a name, and a description within the length limit. The characters and the length of the name are checked only where it equals the folder name. Where it differs, U4 (name matches folder) reports that instead.
      Standard sec 3.1, 3.8 | core rule | since 0.x | vendor-cited
  U4  scripts/checks/name-matches-dir.mjs
      A skill's name equals its folder name.
      Standard sec 3.1 | core rule | since 0.x | vendor-cited

Deltas no check covers (1) - the gap list, and the most interesting output here
  - [section-body-changed] ## Optional directories
```

The end of the output, with its limits and the next step, is left out here. Your run can show more changes than this one, because it compares the old pin with the upstream of today.

Each entry names one place that changed and the rules it touches. The rest of this section follows one of the four: the change to the `name` field, which the upstream made on 2026-05-16. It touches U3 (valid header) and U4 (name matches folder). The tool names the place and stops there.

### Read the upstream diff

```
gh api "repos/agentskills/agentskills/commits/6868401b64f791e9ff565f29beb6338826b73a2b"
```

The change: one line inside the `#### name field` section:

```
- May only contain unicode lowercase alphanumeric characters (`a-z`) and hyphens (`-`)
+ May only contain unicode lowercase alphanumeric characters (`a-z`, `0-9`) and hyphens (`-`)
```

This commit did not change the frontmatter field table. Its `name` row already read "Lowercase letters, numbers, and hyphens only." A watcher that only compared the table would have seen nothing. The per-section body hash caught it.

This is typical of the job. The change is one line, the table says the same as before, and the tool leaves the judgment to you.

### Apply the materiality questions

Read [`skills/askit-standards-watch/references/materiality-rubric.md`](../../skills/askit-standards-watch/references/materiality-rubric.md) before writing a word of the ADR. In order:

1. **Does it change what a conformant skill may contain or must contain?** Yes. It expands the permitted charset for the `name` field.
2. **Does any existing check encode the sentence that moved?** Open `scripts/checks/frontmatter-valid.mjs` and read the actual expression:
   ```
   const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
   ```
3. **Is our behavior already correct by accident?** Yes. `a-z0-9` already includes digits. The upstream prose caught up to what both the table and our regex had always said.
4. **Is this tightening or clarifying?** Clarifying. No requirement changed.

Outcome: **re-pin only**. No check needs updating. That conclusion is yours, not the tool's, reached by reading two files. Draft an ADR when the reasoning is worth recording (recommended for anything where the answer is not immediately obvious), then proceed to section 4.

## 4. Re-pin after the ADR is accepted

Once you have decided (re-pin only, track it, or defer with a reason), update the pin. The command prints the proposed document to stdout and writes nothing to disk:

```
npm run standards-watch -- --emit-pin --by "Your Name"
```

Save it to a new file, and move that file into place when the command has succeeded:

```
npm run --silent standards-watch -- --emit-pin --by "Your Name" > new-pin.json
mv new-pin.json foundation/claims/upstream-pin.json
git diff foundation/claims/upstream-pin.json
```

Do not send the output straight to `upstream-pin.json`. The shell empties that file first, and the command then cannot read the old pin. The flag `--silent` keeps the two lines out that npm prints before it runs a script.

Commit the new pin in the same PR as the accepted ADR (or on its own when the decision is re-pin only with no ADR). The two move together: the pin records a decision, and the decision explains the pin.

The `--emit-pin` command is write-incapable by construction. A unit test in `tests/unit/standards-watch.test.mjs` fails the build if any filesystem write API or `child_process` import appears in the watcher scripts. Re-pinning is always a reviewed file change, never a side effect of a run.

## 5. What if it says a change touches no check?

The most important output the tool can produce is this line:

```
touches: no check encodes this today
```

It appears when a delta lands in a field, directory, or section whose `touches` map is empty. It means the upstream now requires or names something that no rule here can see. That is not a bug in the tool; it is the gap list.

Example: if the upstream added a required `schema-version` frontmatter field with an empty `touches` array in the pin, the report would say `touches: no check encodes this today` for that delta. No rule checks this field, so a plugin missing it would pass undetected.

The ADR outcome for a gap-list finding is `track it`, not `re-pin only`. The Standard MINOR that introduces the new rule ships it as a `warn` for one release before it becomes an `error` that fails the check. That gives plugins time to adapt (Standard sec 7.7).

## See also

- [`askit-standards-watch` reference](../reference/askit-standards-watch.md) - what it watches, the pin format, and what it can and cannot decide.
- [Record a decision](record-a-decision.md) - the ADR path every behavioral change goes through.
- [Materiality rubric](../../skills/askit-standards-watch/references/materiality-rubric.md) - the four questions, in detail.
- [Worked example](../../skills/askit-standards-watch/examples/golden-2-real-upstream-delta.md) - the complete read on the real 2026-05-16 upstream change.
