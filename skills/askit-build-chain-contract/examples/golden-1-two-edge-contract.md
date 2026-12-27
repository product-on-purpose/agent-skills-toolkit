# Golden example: chain contract with two caller edges

**Demonstrates:** authoring `agents/_chain-permitted.yaml` for a plugin where two skills each chain to subagents, showing the errors for a missing contract, an orphan and a phantom, and the eval case that G3 (chain tests) asks for on each permitted edge.
**Provenance:** authored by `askit-build-chain-contract` create mode on 2026-07-26 during the SP2b metered authoring pass; raw run artifact under the gitignored `_local/audit/eval-runs/2026-07-26/`.

## Input

The user asked:

> My `doc-assistant` plugin has two skills that invoke subagents. `da-draft` chains to `da-writer`, and `da-review` chains to both `da-grader` and `da-writer`. Create the chain contract.

| Interview question | Answer |
|---|---|
| Which components chain to which? | `da-draft -> da-writer`; `da-review -> da-grader` and `da-review -> da-writer` |
| Are all target subagents present on disk? | Yes: `agents/da-writer.md` and `agents/da-grader.md` both exist |
| Does an `agents/` directory already exist? | Yes |

## Output

### Step 1: verify the `metadata.chain` declarations in the skill frontmatter

Each skill must declare its own intent before the contract can grant permission. `metadata.chain` is written as a comma-separated string, the recommended shape (a YAML list under `metadata.chain` gets silently rewritten to a Python list repr by the reference implementation's metadata coercion - see `authoring-chain-contracts.md`). These are the relevant excerpts from the two skill files:

#### `skills/da-draft/SKILL.md` (frontmatter excerpt)

```yaml
---
name: da-draft
description: Drafts a documentation section from a spec. Use when authoring new docs from a component spec or an outline.
metadata:
  version: 0.1.0
  chain: da-writer
---
```

#### `skills/da-review/SKILL.md` (frontmatter excerpt)

```yaml
---
name: da-review
description: Reviews and grades a documentation page for completeness. Use when a docs page needs a quality pass or gap analysis before publishing.
metadata:
  version: 0.1.0
  chain: da-grader, da-writer
---
```

### Step 2: diagnose the broken state before writing the contract

The maintainer switches on the two house rules that look at chains, S4 (agent chains) and G3 (chain tests), in `askit.config.json`:

```json
{ "profile": "core", "rules": { "S4": "error", "G3": "error" } }
```

The outputs in this example are from a run on 2026-12-26 in a copy of the plugin. Before the contract file exists, `npx agent-skills-toolkit check .` reports one error:

```
  [error/house] chain-contract (S4): chaining is used (a component declares a frontmatter `chain:` or _workflows/ is present) but agents/_chain-permitted.yaml is missing (chain contract is REQUIRED when chaining is used; Standard sec 3.6).  -> agents/_chain-permitted.yaml

Fail: 13 core rules, and 2 house rules this plugin chose. 20 house rules not run.
```

With a contract that permits only `da-draft`, S4 reports the two calls of `da-review` as orphans. This block and the one in step 4 show only the lines of S4. G3 already reports its own errors, which step 5 clears:

```
  [error/house] chain-contract (S4): "da-review" declares (frontmatter chain) that it may invoke "da-grader" but agents/_chain-permitted.yaml does not permit "da-review" -> "da-grader" (orphan; Standard sec 3.6).  -> agents/_chain-permitted.yaml
  [error/house] chain-contract (S4): "da-review" declares (frontmatter chain) that it may invoke "da-writer" but agents/_chain-permitted.yaml does not permit "da-review" -> "da-writer" (orphan; Standard sec 3.6).  -> agents/_chain-permitted.yaml
```

An **orphan** is a `chain:` declaration in a skill's frontmatter that the contract does not permit.

### Step 3: author `agents/_chain-permitted.yaml`

```yaml
# Chain contract for doc-assistant.
# One entry per caller; lists every callee that caller may invoke.
# Re-run after editing: npx agent-skills-toolkit check .

da-draft:
  - da-writer

da-review:
  - da-grader
  - da-writer
```

### Step 4: what a phantom looks like (and how to catch it)

If the contract names a component that does not exist on disk, for example `da-ghostwriter` below `da-draft`, the check reports a **phantom**:

```
  [error/house] chain-contract (S4): chain-permitted contract entry "da-draft" -> "da-ghostwriter" points at a missing component (phantom; Standard sec 3.6).  -> agents/_chain-permitted.yaml
```

Fix a phantom by correcting the misspelled name, removing the stale entry, or creating the missing component. A phantom means the contract is ahead of reality.

### Step 5: the eval case that G3 asks for on each edge

G3 wants a file in the root `evals/` for every permitted edge. `covers.chain` holds exactly one caller and one callee, so the three edges above need three files. Until they exist, the check fails with one line for each edge. This is the first:

```
  [error/house] library-regression (G3): chain "da-draft -> da-writer" has no eval/regression case under evals/ (every chained invocation MUST carry at least one eval case - G3). Add evals/<name>.eval.json with "covers": { "chain": ["da-draft", "da-writer"] }.  -> evals/
```

`evals/da-draft-to-writer.eval.json`:

```json
{
  "covers": { "chain": ["da-draft", "da-writer"] },
  "description": "Coverage for the da-draft -> da-writer delegation edge.",
  "cases": [
    {
      "given": "da-draft invokes da-writer to draft a How-To section",
      "expect": "da-writer receives the spec and returns a draft section; da-draft returns the combined output"
    }
  ]
}
```

`evals/da-review-to-grader.eval.json`:

```json
{
  "covers": { "chain": ["da-review", "da-grader"] },
  "description": "Coverage for the da-review -> da-grader delegation edge.",
  "cases": [
    {
      "given": "da-review hands a docs page to da-grader",
      "expect": "da-grader returns the list of gaps, and da-review keeps it for the next call"
    }
  ]
}
```

`evals/da-review-to-writer.eval.json`:

```json
{
  "covers": { "chain": ["da-review", "da-writer"] },
  "description": "Coverage for the da-review -> da-writer delegation edge.",
  "cases": [
    {
      "given": "da-review passes the gaps from da-grader to da-writer",
      "expect": "da-writer revises the gaps, and da-review returns the revised page"
    }
  ]
}
```

### Step 6: confirm that the check passes after the fix

```
$ npx agent-skills-toolkit check .

Pass: 13 core rules, and 2 house rules this plugin chose. 20 house rules not run.

0 error(s), 0 warning(s).
```

S4 is now clean: every `chain:` invocation is permitted (no orphans) and every contract entry names an on-disk component (no phantoms).

## Why this is golden

- **Conditional MUST in action** (sec 3.6, `authoring-chain-contracts.md`): the contract is authored because inter-component invocations exist - this golden does not ship an empty contract for ceremony, and it does not skip the contract when chains do exist.
- **Orphan and phantom both illustrated** (S4): step 2 shows the exact S4 error messages for a missing contract and for an orphan (missing contract permission), and step 4 shows the exact message for a phantom (contract entry naming a missing component), so a reader can recognize both failure modes.
- **Two-caller structure** (sec 3.6): the contract has two top-level entries (`da-draft` and `da-review`), and `da-review` lists two callees (`da-grader` and `da-writer`), exercising the multi-callee case that a single-edge example would miss.
- **One eval case per edge** (G3, sec 8.3): step 5 shows the `covers.chain` pair that G3 looks for on each permitted edge, so the connection between the contract and the eval files is explicit.
- **Format matches the real toolkit contract** (sec 3.6): the YAML shape mirrors `agents/_chain-permitted.yaml` in the toolkit itself (one top-level key per caller, a list of callees), so the example is ground-truthed against a working example.

## Verification

Verify the builder skill exists:

```
$ ls skills/askit-build-chain-contract/SKILL.md
skills/askit-build-chain-contract/SKILL.md
```

Verify the real toolkit contract (ground-truth for format):

```
$ ls agents/_chain-permitted.yaml
agents/_chain-permitted.yaml
```

The chain-permitted.yaml format has no YAML frontmatter (it is a plain mapping, not a SKILL.md); there is no frontmatter to parse. The skill and subagent names used in the example (`da-draft`, `da-review`, `da-writer`, `da-grader`) are fictional components in a hypothetical plugin - they live inside fenced code blocks and are not files in this worktree.
