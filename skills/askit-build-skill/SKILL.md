---
name: askit-build-skill
description: Creates and improves agentskills.io skills to the Advanced Skill Library Standard. Use when you need to author a new SKILL.md, scaffold a skill directory, or raise an existing skill's conformance and description quality.
metadata:
  version: 0.1.5
  audience: beginner
  chain: askit-skill-author, askit-reviewer
---

# askit-build-skill

## Purpose
Author conformant skills. Two modes: `create` scaffolds a new skill that passes the core rules on the first run; `improve` raises an existing skill toward the quality bar. Authoring depth is in [references/authoring-guide.md](references/authoring-guide.md).

## When to use
When the user asks to create, scaffold, write, or improve a skill.

## create mode
1. If the plugin has a `SKILL.md` at its root and no `skills/` folder, stop. Claude Code does not load that skill any more once a `skills/` folder exists, so `askit-migrate` has to move it to `skills/<name>/` first. Otherwise start with a brief interview: ask for the skill name (kebab-case), what it does, when to use it, and a few trigger keywords. Skip the interview if these inputs are already provided in context.
2. Delegate the drafting to the `askit-skill-author` subagent (the declared chain) when running in a harness that can dispatch it; otherwise perform the steps below inline. Either way the procedure is the same: create `skills/<name>/` and copy [`templates/SKILL.md`](../../templates/SKILL.md) into `skills/<name>/SKILL.md`. **A repository's own skill template governs over this toolkit's.** Before copying, look for one: a path the repository's authoring or contributing docs name, or a file such as `docs/internal/skill-template.md`. When one exists, copy it instead, and use the toolkit's template only for what it leaves out. A house template usually encodes rules the repository's own gate enforces, so the generic template would produce a skill that gate rejects.
3. Fill the frontmatter: `name` equal to the directory, and a `description` that states what AND when with concrete keywords (see [references/authoring-guide.md](references/authoring-guide.md) for the bar).
4. Scaffold `references/` if the skill needs depth. Samples in `examples/` are optional - add them only if useful. Do not assume the surrounding plugin anatomy exists - this skill works a la carte.
5. Register the skill in every list that already names the plugin's skills one by one.
   - Look in `library.json` (`components.skills`), in `.claude-plugin/marketplace.json` and in the native manifests. Add the new skill in the form that each list uses. In `library.json` that is `{ name, path, version, status }`, and the `path` is `skills/<name>`.
   - If no file lists the skills, add nothing. A new list with only this skill makes the core rule U13 (skills registered) fail the plugin for every other skill.
   - U13 reads only one of these lists, so a pass does not show that the others are complete.

   A new skill needs no new native manifest. Generate the manifests only if there is a `library.json` with a `name`, and if it has `agent-targets` (for example `["claude", "codex"]`) or the user asks for them now. Without that name the command writes a manifest without a name, so use `askit-migrate` first. The small `.claude-plugin/plugin.json` of a new plugin is enough.
   - The command copies `author`, `homepage` and `repository` from `library.json`, and leaves out each one that is missing. Ask the user for the missing values, and do not make one up.
   - Then print the new text of each manifest: `npx agent-skills-toolkit gen-manifest <plugin-root> --target=claude` or `--target=codex`. Without `--write` the command changes no file. If the new text loses nothing that has to stay and holds no `null`, run the same command with `--write`. It writes `.claude-plugin/plugin.json` or `.codex-plugin/plugin.json` from `library.json`. If there is a `manifest.generated.json`, generate it too: `npx agent-skills-toolkit gen-manifest <plugin-root> --target=resolved --write`. The field `agent-targets` says which agents the plugin supports, and the command does not read it.
   - If the plugin has a `.claude-plugin/plugin.json` now, run `claude plugin validate <plugin-root>`. If that fails, or if `gen-manifest` refuses to write, see "Multi-agent emission" in [references/authoring-guide.md](references/authoring-guide.md) before you go on.
6. Assess the new skill with `npx agent-skills-toolkit evaluate skills/<name> --json --profile house` (what the `askit-evaluate` skill runs, plus U5 (description score)), report the result, and iterate until it passes with 0 errors. Then run `npx agent-skills-toolkit check . --profile core --mode published-verdict` once for the whole plugin. "Pass" or "Pass with warnings" means that the core rules hold, whatever the plugin switched off, lowered or waived in its own `askit.config.json`. "Fail" names the errors: fix those that name the new skill, and tell the user about the rest.

## improve mode
1. Run `npx agent-skills-toolkit evaluate <skill> --json --profile house` and read the report. As in create mode, the rewrite work itself may be delegated to `askit-skill-author` or done inline; the steps below are the procedure either way.
2. For each finding: a low description score (U5) -> rewrite the description to clear the bar; a warning about U7 (body length) -> move depth into `references/`. For any other finding, read its message and apply the fix it states.
3. Re-run evaluate to confirm the findings are resolved. That closes phase 1 (conformance).

## improve mode, phase 2: the craft review (optional)
Phase 1 proves the skill obeys the rules. Phase 2 asks whether it is any good as a teacher. It is OPTIONAL, it is OFFERED not assumed, and it never edits meaning. Decision and contract: ADR 0037 (the builder craft pass), `docs/internal/decisions/0037-builder-craft-pass-and-safe-judgment-partition.md`.

1. **Check eligibility.** Phase 2 is offered only when the deterministic gate is already clean. Pass the phase-1 gate result (`{ exitCode, errors, warns }`) to `phaseTwoEligible()` from `scripts/lib/craft-review.mjs`. That file is in this plugin's own folder, not in the user's repository, and not in the npm package. If it returns ineligible, say why and go back to phase 1; the craft pass is never a way around a conformance failure.
2. **Offer it, and stop.** Tell the user what the craft review costs (one advisory subagent run, see `docs/reference/token-usage-estimates.md`) and what it produces. Run it only on an explicit yes.
3. **Dispatch the reviewer.** Delegate to the `askit-reviewer` subagent (the declared chain), briefed with [references/skill-craft-rubric.md](references/skill-craft-rubric.md). It scores five dimensions - description and trigger quality, instruction clarity, example depth including golden and anti-example presence, reference structure, token economy - and returns findings in the rubric's contract. **If the session has no `askit-reviewer` agent type**, as in fallback mode, where the toolkit is a sibling checkout rather than an installed plugin, brief any capable general-purpose agent instead. Give it `agents/askit-reviewer.md` and the rubric, and run its output through `toReviewAdvisory()` as usual.
4. **Render a durable report.** Write the findings through `toReviewAdvisory()` to a JSON file, then render: `npx agent-skills-toolkit evaluate <skill> --report=review --advisory <file.json> --format=md --out <report.md>` (use `--format=html` for the shareable page). The craft review is an artifact, not chat output. It renders BESIDE the verdict and cannot change it.
5. **Partition.** Call `partitionCraftFindings()`. SAFE is a closed allowlist of three mechanical categories (broken link, formatting, missing bookkeeping frontmatter field), each needing a bounded single-line fix. Everything else, including any category the allowlist does not name, is JUDGMENT.
6. **Offer the SAFE subset only, item by item.** Show each SAFE fix as the exact before and after. On explicit consent, call `applySafeFixes(<skill>, safe, { consent: true })`. Without `consent: true` it writes nothing, and it refuses any finding that is not SAFE even if it is handed one.
7. **Report the JUDGMENT findings, do not act on them.** Present each with its recommended change and leave the files untouched. If the user asks for one, that is ordinary improve-mode work (step 2), consciously chosen.
8. **Re-run the gate** (`npx agent-skills-toolkit evaluate <skill> --json --profile house`) to confirm it is still clean after the apply, and say so.

## Scope
Emits for Claude and Codex: `library.json.agent-targets` declares which targets the plugin requires, and `npx agent-skills-toolkit gen-manifest` with `--target=all`, `claude` or `codex` generates the matching native manifests. This skill delegates authoring to the `askit-skill-author` subagent (permitted in `agents/_chain-permitted.yaml`), which in turn delegates assessment to `askit-evaluator`, and delegates the optional phase-2 craft review to `askit-reviewer` (the same subagent `askit-evaluate` uses for its advisory review layer).
