# example-catalogue - Collection Evaluation

> Marketplace-scope evaluation of the 5-member catalogue (catalogue v3.4.0). Each member is checked with the core rules and the house rules IT CHOSE, at ITS OWN Standard pin; the collection fails if any member fails, or if the catalogue itself is broken.

## 01 Verdict

**Collection verdict: Fail. Graded 3 of 5 member(s), 1 not graded, 1 unresolvable. 1 collection error(s), 2 collection warning(s). Exit code 1.**

Members that fail: **beta**. A graded member is listed here exactly when its own check, run with the same options, would not pass.

> This run graded the LOCAL CHECKOUT of each member it could resolve, not the tree at the registry pin. Remote fetch-at-sha is deferred (ADR 0039, question 1). The pin, entry version and graded sha below are shown for every member, including the ones where they agree, so agreement is never inferred from silence.

## 02 Member ledger

| Member | Status | Result | Errors | Warns | Standard debt | Entry version | Pin | Graded sha | Divergence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| alpha | OK | Pass with warnings | 0 | 2 | 0 | 1.2.0 | 1111111 | 1111111 | in sync |
| beta | FAILS | Fail | 1 | 1 | 1 | 0.9.0 | 2222222 | 3333333 | DIVERGED |
| gamma | OK | Pass | 0 | 0 | 0 | 2.0.0 | - | - | not comparable |
| delta | NOT GRADED | - | - | - | - | 5.1.0 | 4444444 | - | - |
| epsilon | UNRESOLVABLE | - | - | - | - | 1.0.0 | - | - | - |

**Standard debt** counts the findings held below their severity by that member's own Standard pin - either because the check did not exist at that pin, or because a tightening has not reached it yet. It is what makes a pass that rests on an old pin visible rather than flattering.

### Members not graded, and why

An **unresolvable** entry is a defect in the catalogue and fails the collection: an installer following it receives nothing. A member **not graded** is a gap in this machine, not in the artifact, and never fails it.

- **delta** (NOT GRADED, source kind url): no local checkout found for this member (looked in: delta); the entry is well-formed, so this is a gap in this machine, not in the catalogue.
- **epsilon** (UNRESOLVABLE, source kind local-path): local source "./members/epsilon" does not exist under /repos/example-catalogue; an installer following this entry gets nothing

## 03 Collection findings

These are the defects that exist only BETWEEN members. No member's own gate reports any of them.

| Severity | Class | Finding |
| --- | --- | --- |
| error | marketplace-entry-resolvability | catalogue entry "epsilon" does not resolve to a member: local source "./members/epsilon" does not exist under /repos/example-catalogue; an installer following this entry gets nothing |
| warn | marketplace-skill-collision | 2 members ship the skill directory "review" (alpha, beta); a consumer who installs both cannot use the bare name - Claude Code 2.1.275 refuses it and requires the plugin-qualified name (measured 2026-09-17, ADR 0060). Resolution on Codex is unmeasured |
| warn | marketplace-agent-restricted-fields | beta: agent "runner" declares `hooks`, which Claude Code does not support on a plugin-shipped agent ("For security reasons, plugin subagents don't support the hooks, mcpServers, or permissionMode frontmatter fields." - https://code.claude.com/docs/en/sub-agents (Choose the subagent scope; read 2026-10-23)). The author has configured something the runtime refuses. Supported fields: name, description, model, effort, maxTurns, autoCompactWindow, tools, disallowedTools, skills, memory, background, omitClaudeMd, isolation, color, experimental.cacheTtl. |

## 04 Advisory (never affects the verdict)

Deterministic, but not conformance facts. Nothing in this section can move the collection verdict or the exit code.

- **Cross-member trigger-surface overlap:** alpha/review / beta/review (1)
- **Command-versus-skill divergence:** beta: ship
- **Content lineage between members:** alpha/review = beta/review

## 05 Report metadata

| Field | Value |
| --- | --- |
| Catalogue | example-catalogue |
| Catalogue version | 3.4.0 |
| Owner | Example Org |
| Root | /repos/example-catalogue |
| Member search roots | /repos |
| Grading profile | (default) |
| Verdict mode | (default) |
| Aggregation rule | self-consistency worst-member (ADR 0039) |
| Evaluated | 2026-01-01 |
| Exit code | 1 |

To repeat the run on the same checkouts, run `npx agent-skills-toolkit evaluate .` in the folder of this catalogue.
