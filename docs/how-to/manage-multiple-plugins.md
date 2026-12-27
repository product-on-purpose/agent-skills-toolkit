---
title: "Manage several plugins and a marketplace"
description: "The working practice for more than one plugin - where the Standard is authoritative, how to check a whole catalogue today, how a re-pin works end to end, and which parts are still manual."
audience: engineer
level: intermediate
tags: [marketplace, multi-plugin, multi-repo, registry, re-pin, versions, catalogue]
---

# Manage several plugins and a marketplace

One plugin is a repository. Several plugins are a **portfolio**, and a portfolio has problems a single repo never has: two plugins that ship a colliding skill name, a registry pinning a version that no longer exists, a Standard bump that half your plugins have adopted.

This page is the practice that works today. It says which steps are manual, because **some of them still are**. `evaluate` can check a whole catalogue in one run, and the section below shows what that run does not see. See also [what this toolkit cannot do](../explanation/limitations.md#4-marketplace-scope-grades-the-collection-but-not-everything-about-it).

## The shape

```mermaid
flowchart TD
  subgraph portfolio["Your portfolio"]
    P1["plugin-a<br/>own repo, own version"]
    P2["plugin-b<br/>own repo, own version"]
    P3["plugin-c<br/>own repo, own version"]
  end
  R["marketplace registry repo<br/>.claude-plugin/marketplace.json"]
  U["installer<br/>/plugin install name@owner"]

  P1 -- "pinned by sha + version" --> R
  P2 -- "pinned by sha + version" --> R
  P3 -- "pinned by sha + version" --> R
  R --> U

  G["check<br/>one plugin at a time"]
  E["evaluate<br/>the whole catalogue"]
  G -.-> P1
  G -.-> P2
  G -.-> P3
  E -.-> R
```

Three rules follow from that shape, and they are the whole discipline:

1. **A plugin owns its version. The registry only points at it.** The registry never invents a version; it records a sha and the version that sha carries.
2. **The plugin repo is authoritative for conformance.** A plugin is checked in its own tree, with its own choice of house rules and its own pinned Standard.
3. **The registry is authoritative for delivery.** If the registry points at an old sha, that is what installs, no matter what the plugin repo says.

Nearly every multi-plugin failure is one of those three getting confused.

## Check the whole catalogue today

Point `evaluate` at the folder that holds `.claude-plugin/marketplace.json`:

```bash
npx agent-skills-toolkit evaluate ../my-marketplace
```

It checks every member that it can find on this machine, and then the catalogue itself. This run found two members with the same skill and command names, and one entry that leads nowhere:

```text
  [ok] plugin-a: Pass: 13 core rules. 22 house rules not run; 0 error(s), 0 warning(s), Standard debt 0 | pin - entry 0.1.0 graded -
  [ok] plugin-b: Pass: 13 core rules. 22 house rules not run; 0 error(s), 0 warning(s), Standard debt 0 | pin - entry 0.1.0 graded -
  [unresolvable] plugin-c (local-path): local source "./plugins/plugin-c" does not exist under /path/to/my-marketplace; an installer following this entry gets nothing
```

```text
Collection verdict: Fail - graded 2 of 3 member(s), 1 unresolvable entry.
1 collection error(s), 2 collection warning(s).
```

The entry that leads nowhere is an error, and the two shared names are warnings. Use `evaluate` for this and not `check`, because `check` looks at one plugin and says nothing about the entries. If the members live in other folders, name the folder that contains them with `--members <folder>`.

A loop over the members is still useful when you want a separate result for each one:

```bash
for p in ../plugin-a ../plugin-b ../plugin-c; do
  echo "=== $p ==="
  npx agent-skills-toolkit "$p"
done
```

Two things to get right:

- **Use version 1.10.1 or newer on Windows.** Before that version, a path with backslashes made the check read an empty directory and print a clean pass.
- **Pick the profile deliberately.** By default a plugin runs the 13 core rules, plus the house rules in its own `askit.config.json`. Add `--profile house` to run this toolkit's 22 house rules as well. A rule that a member sets to `off` under `rules` stays off. For a plugin that you do not own, keep the default. The same tree can show few errors under the core rules and very many under `house`.

For a report in a file, use `evaluate`:

```bash
npx agent-skills-toolkit evaluate "../plugin-a" --report=conformance --format=html --out ../plugin-a/report.html
```

### What each way can tell you

A loop checks each member **in isolation**, so it is blind to everything that only exists *between* members:

| Problem | The loop | `evaluate` on the catalogue |
|---|---|---|
| Two members ship the same skill directory name | sees nothing | warns |
| Two members ship the same command name | sees nothing | warns |
| A local entry points at a folder that does not exist | sees nothing | fails |
| Two skills in different members answer the same request | sees nothing | lists pairs with similar descriptions, only in a report made with `--format=md`, `html` or `json`; the result does not change |

The last row stays partly manual, because the report compares only the words of the descriptions. Read the descriptions of all skills side by side, and ask which skill a user's sentence would start. Keeping the pinned version of each member up to date is manual too.

## The prefix rule exists for exactly this

S2 (name prefix) requires a `prefix` in `library.json` that ends in a hyphen, and every skill, command and subagent name must start with it. It is a house rule, so it runs only when you [switch it on](add-house-rules.md).

In a portfolio it is the most useful rule to adopt early. Claude Code namespaces plugin skills automatically as `plugin-name:skill`; Codex and the wider ecosystem do not. Two plugins that each ship an unprefixed `review` skill will collide on any agent without namespacing, and the fix after publication is a rename that breaks every existing install.

Choose the prefix at scaffold time. Changing it later is a breaking change for your users.

## Re-pin a plugin in the registry

A release is not delivered until the registry points at it. The sequence, and each step is verifiable:

```mermaid
sequenceDiagram
  participant P as plugin repo
  participant T as tag + release
  participant R as registry repo
  participant I as installer

  P->>P: bump version across every manifest
  P->>P: gate green, tests green
  P->>T: tag vX.Y.Z at the merge commit
  T->>T: release workflow mints the GitHub release
  P->>R: PR - entry sha + entry version + registry metadata bump
  R->>I: install now resolves to the new sha
  I->>I: smoke-verify marketplace.json -> sha -> plugin.json version
```

The smoke verification at the end is not ceremony. It is the only step that proves the three artifacts agree: the registry entry, the commit it names, and the version that commit actually carries. Skipping it is how a registry ends up pinning a sha whose `plugin.json` says something else.

**Keep the registry's own version moving too.** The registry has a `metadata.version`; bump it on every entry change so the catalogue itself has a history. A missing entry in the registry changelog is easy to backfill and easy to never notice.

## Rolling a Standard bump across a portfolio

When the Standard gains a rule, plugins do not fail immediately. Each plugin declares `"standard": "<version>"`, and a rule that came in after that edition only warns. That is deliberate: it checks a plugin against the ruleset it adopted rather than silently retightening under it.

The practical consequence for a portfolio:

- **A plugin only picks up new requirements when you bump its pin.** Nothing is automatic.
- **Bump the pin deliberately, one plugin at a time**, and read the new warnings before promoting them to errors.
- **A new plugin should be born on the current Standard.** There is no legacy to protect, and starting behind means meeting warnings that the plugin did nothing to cause.
- **`--strict` checks against the newest rules regardless of pin.** Use it to see what a bump would cost before committing to it.

```bash
npx agent-skills-toolkit ../plugin-a --strict   # what a pin bump would surface
```

## One repo or many

Both work. The tradeoffs are real and mostly about release coupling.

| | Separate repos | One repo, several plugins |
|---|---|---|
| Versioning | each plugin versions independently | a change to one plugin moves one plugin's version; the repo still needs a convention for which |
| CI | per repo, simple | one pipeline must check every plugin and report per-plugin |
| Registry | one entry per repo, one sha each | entries point at paths within one sha, so any commit re-pins everything |
| Cross-plugin checks | hardest: nothing sees across repos | easier: a loop over sibling directories is trivial |
| Blast radius | contained | a bad commit can affect every member at once |

The Standard does not mandate either. It does mandate that a plugin is the **unit of release** and carries exactly one version, which is what makes the registry entry meaningful in both layouts.

If you are choosing today: separate repos for plugins with genuinely independent release cadences, one repo when the plugins ship together and you want cross-plugin checks to be cheap.

## Standing up a registry

Scaffolding a marketplace of your own is a separate, shorter task: see [stand up a marketplace](stand-up-a-marketplace.md) and the `askit-init-marketplace` skill.

## See also

- [Marketplace scope](../reference/marketplace-scope.md) - what `evaluate` reports about a catalogue
- [What this toolkit cannot do](../explanation/limitations.md) - what stays manual
- [Cut a release](cut-a-release.md) - the per-plugin release sequence this page assumes
- [Stand up a marketplace](stand-up-a-marketplace.md) - creating the registry
- [The rules](../reference/rules.md#s2-name-prefix) - S2 (name prefix) and the other house rules
