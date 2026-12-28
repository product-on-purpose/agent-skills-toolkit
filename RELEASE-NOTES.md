# Release notes

Curated, user-facing highlights. For the full technical history see [`CHANGELOG.md`](CHANGELOG.md).

Every result covers less than it may seem to. *A result covers the rules that ran and nothing else. It is deterministic and reproducible. It is not a content review, a safety audit, or a statement that the skills work.* See [what a result does not cover](docs/explanation/limitations.md). Entries for 1.24.0 and earlier speak of tiers, which are retired. This note stays in the header so that no release body picks it up.

## 2.0.1 - 2026-12-27

[![npm](https://img.shields.io/npm/v/agent-skills-toolkit?label=npm&color=cb3837)](https://www.npmjs.com/package/agent-skills-toolkit)
[![standard](https://img.shields.io/badge/Standard-0.19-6b4fa8)](https://product-on-purpose.github.io/agent-skills-toolkit/reference/rules/)

**Fewer false alarms.** This patch repairs faults in five rules, in `gen-manifest` and in the GitHub Action. No rule was added, and no rule became stricter. We ran 2.0.0 and this version on 213 plugin folders. No folder went from pass to fail, none got a new error or warning, and 22 folders that failed the core rules pass now.

### Do you have to do anything?

- **Your check passes with 2.0.0.** No. It passes with 2.0.1 too.
- **Your check failed on U11 (MCP servers), U6 (broken links), S4 (agent chains), G2 (check in CI) or U12 (Mermaid diagrams), and you thought that the check was wrong.** Run it again. If you switched the rule off or waived the finding for that reason, take that out of `askit.config.json`, so that the rule protects you again.
- **Your `library.json` has no `author`, `homepage` or `repository`, and you use `gen-manifest`.** Generate the manifests once more. Print the new text first with `npx agent-skills-toolkit@2.0.1 gen-manifest . --target=claude`, or `--target=codex`, and compare it with your manifest. If a `null` is left, it stands in `library.json`, so take it out there. If nothing is lost that has to stay, run the command with `--write` and commit the result. A CI step that generates the manifests again and compares them reports a difference until you do.
- **You use the GitHub Action by its tag.** Change the line to `product-on-purpose/agent-skills-toolkit@v2.0.1`.

### What was wrong, and what works now

- **U11 (MCP servers) failed working plugins.** Claude Code loads an `.mcp.json` whose servers stand at the top level of the file, and U11 demanded the `mcpServers` wrapper. U11 also refused a WebSocket server, and an address with a variable that has a default, such as `http://127.0.0.1:${PORT:-8080}/mcp`. All three pass now. Ten plugins in Anthropic's own marketplace failed the core rules only because of this, among them `github` and `playwright`.
- **`gen-manifest` wrote manifests that Claude Code refuses.** It wrote `null` for an `author`, `homepage` or `repository` that `library.json` does not have. It leaves the field out now.
- **U6 (broken links) reported links that work.** A link with a title, with angle brackets, with `%20`, with parentheses or with a `?query` counted as broken although the file is there.
- **A link in the file system whose target is gone stopped the commands with a stack trace.** `check`, `evaluate`, `gen-index` and `gen-manifest` skip such an entry in `skills/` or `hooks/` now, and go on.
- **S4 (agent chains)** did not know commands and workflows, and reported them as missing. **G2 (check in CI)** did not see the installed command inside an npm script. **U12 (Mermaid diagrams)** did not know `xychart` and `sankey` without `-beta`.
- **The GitHub Action** left every output empty when the `profile` does not exist or the `path` is not a folder. `result` is `could-not-run` now. The step still fails, also with `fail-on-error: false`.

### What to know before you rely on it

- **A pass of U11 says nothing about secrets in `headers` or `args`.** It does not see a plain secret there, and it never did. It sees a secret that is the default of a variable, such as `${API_TOKEN:-0123456789abcdef}`, in some servers only. Some files used to fail for another reason, and they pass now, so look at those two fields yourself.
- **S3 (component list) and S6 (manifest per agent) do not look at servers without the `mcpServers` wrapper.** Use the wrapper if you want those two rules to protect your servers. Move all servers of the file at once, because Claude Code loads only the servers under `mcpServers` when a file has both forms. S3 reads them from then on, so name each one in `components.mcpServers` of `library.json`.
- **A dead link under `skills/` is skipped without a message.** If a skill is missing in the result, look for such a link.
- **S4 no longer finds one case:** the chain contract names a skill or a subagent that you deleted, and a command or a workflow with the same name is still there. S7 (command mapping) reports such a command when its `maps-to` still names the deleted skill.
- **Read `result` in your workflows, not only `errors`.** `errors` is `0` when nothing was checked.

### Not repaired yet

U11 still fails an address in which a variable without a default stands at the beginning or in the port, such as `http://localhost:${PORT}/mcp`. Give the variable a default. U12 does not know some of the newest Mermaid diagram types. [What a result does not cover](docs/explanation/limitations.md) lists more limits, and the [backlog](docs/internal/backlog/enhancements.md) lists the open faults.

## 2.0.0 - 2026-12-27

[![npm](https://img.shields.io/npm/v/agent-skills-toolkit?label=npm&color=cb3837)](https://www.npmjs.com/package/agent-skills-toolkit)
[![standard](https://img.shields.io/badge/Standard-0.19-6b4fa8)](https://product-on-purpose.github.io/agent-skills-toolkit/reference/rules/)

**The tiers are gone.** This is a major version. Every plugin is now checked against the same 13 core rules. You choose which of the 22 house rules run as well. A `tier` in `library.json` no longer chooses anything. No rule was added, and no rule became stricter.

### What you have to do

Find the lines that fit your plugin.

- **Nothing changes for you if all three of these are true.** Your `library.json` has no `tier`. You do not check a marketplace. No script or workflow of yours reads a report of this toolkit, runs one of its commands about tiers (`tier-report`, `evaluate --target-tier`, `evaluate --report=migration`), or gives `--mode` or `--profile` more than once. The same rules run as in 1.24.0, and you have nothing to do. One of them reports less: U16 (header placement), if you switched it on, no longer asks you to move a `tier` in the header of a skill.
- **Your `library.json` has a `tier`.** The house rules of that tier do not run any more. Do these four things, in this order:
  1. Run `npx agent-skills-toolkit@2.0.0 check .` and read the warnings about `askit.config.json`. Correct each setting that it names.
  2. Decide which house rules you want to keep, and name them in `askit.config.json`. If your tier was the highest one, `advanced`, you can write `"profile": "house"` to keep all of them. With a lower tier, name the rules one by one. That profile switches on all 22 house rules, also those that your tier never asked for, and their errors count.
  3. Take the `tier` out of `library.json`.
  4. If your plugin has a `manifest.generated.json`, or an `INDEX.md` that says at its top that `gen-index` generated it, generate the file again. The command replaces the whole file. So run `npx agent-skills-toolkit gen-index .` without `--write` first, which only prints the new text, and compare it with yours. Correct an `INDEX.md` that you wrote yourself by hand.

  [Drop the tier](docs/how-to/drop-the-tier.md) shows each step. You can also do all of this before you update.
- **You check a marketplace.** The result has new words, a member can make a marketplace fail that passed before, and one exit code changed. The next section and the tables below say how.
- **Your check failed with 1.24.0 and passes now.** That does not mean that the plugin was repaired. The rule that failed it may be a house rule that no longer runs. Step 2 above brings it back. Or it may be U4 (a skill's name equals the name of its folder). U4 is a core rule and still runs, but it only warns now, also for a plugin with a `tier`. Only the profile `house` makes it an error. To let it fail the check as before, write `"U4": "error"` under `rules` in `askit.config.json`.
- **A workflow of yours reads the output `tier` of the GitHub Action.** Read `result` in its place. GitHub does not report an error for an output that is gone. It gives you an empty text, so search your workflows for `outputs.tier`.
- **A script of yours runs `tier-report`, or reads a JSON report.** Look up each name under "What was removed" below.
- **Your CI generates `INDEX.md` or `manifest.generated.json` again and compares it with the committed file.** If the file names a tier, generate it once with this version. Commit it in the same change that moves to this version.

### A check that passed with 1.24.0 can fail now

This can happen to two kinds of plugin. Both have a `tier` in `library.json`.

1. **The plugin has a low tier and also asks for house rules above it.** An example is a plugin with the lowest tier that switches on G5 (release notes) as an error. Another example is such a plugin with `"profile": "house"`. Version 1.24.0 did not count those errors, and it said how many would start to count. They count now, and the check exits with 1. Repair what the rule found, or set the rule to `"warn"` or `"off"`.
2. **The plugin has a setting in `askit.config.json` that the check cannot use.** Examples are a rule ID or a severity that does not exist, an unknown profile, and a waiver that names no rule. Version 1.24.0 printed a warning and went on. This version stops with exit code 2 and names the setting. Correct or remove it.

**The same two cases reach a marketplace through its members.** When you run `evaluate` on the folder of a marketplace, one member of either kind makes the whole marketplace fail with exit code 1. The marketplace report of version 1.24.0 showed neither the warning about a member's setting nor the number of errors that would start to count. So you may see both cases now for the first time. A marketplace also exits with 2, and no longer with 1, when none of its members could be found on your machine and its catalogue has no error. An entry whose local folder does not exist is such an error, and still gives 1.

**A CI step can also fail for a reason that is not in the plugin:**

- It runs `tier-report`, `evaluate --target-tier` or `evaluate --report=migration`. All three exit with 2 and name the command to use.
- It runs the check with `--profile house` or `--profile askit-library`, or the GitHub Action with such a `profile`, on a plugin with a low `tier`. This is the first case above, asked for on the command line. The errors above the tier count now, and the check exits with 1.
- It generates `INDEX.md` or `manifest.generated.json` again and compares, as described above. This happens once.
- It gives `--mode` or `--profile` more than once. If one of the values is missing or wrong, the check stops with exit code 2. It used to run with other options than you meant. If all values are right, `evaluate` now uses the last one, as `check` does. So other rules can run, and the result can change **in both directions**: a check that failed before can pass. Give each option once.

### Settings that 1.24.0 ignored without a word

If your plugin has a `tier`, 1.24.0 skipped some mistakes in `askit.config.json` and said nothing about them:

- a file that contains only `null`
- a key that the check does not know, such as `profil`, or a key that is written twice
- an empty list as `rules`, or an extra key inside one rule
- a waiver for a rule that does not exist, or with a key that the check does not know
- a waiver whose `file` or `message` is not text

This version prints a warning for each of them and goes on. The next major version will stop the run. **Correct them before you take the `tier` out.** Without a `tier`, every one of them stops the run at once with exit code 2, as it did in 1.24.0.

**A correction.** [ADR 0067 (retire the tiers)](docs/internal/decisions/0067-retire-the-tiers-core-rules-for-everyone-house-rules-by-choice.md) is the decision behind this change. It says that 1.24.0 tells you in advance about both kinds of plugin named above. That is true for house rules above a tier, and for the settings that 1.24.0 warned about. It is not true for the settings in this list, because 1.24.0 said nothing about them. An accepted decision record is not edited, so the correction stands here.

### When you get this version

| How you use the toolkit | What happens |
|---|---|
| `npx agent-skills-toolkit` without a version | You get 2.0.0 the next time you run it. There is one exception: if the package is installed in that folder or globally, `npx` uses the installed copy. |
| `npx agent-skills-toolkit@1.24.0`, or `@1` | You stay on 1.24.0. |
| `"agent-skills-toolkit": "^1.24.0"` in a `package.json` | You stay on 1.24.0 until you change that line. |
| The GitHub Action at `@v1.24.0` or at a commit | You stay on it until you change the line. There is no moving tag such as `v1` or `v2`. |
| The GitHub Action at `@main` | You already run this code. |
| The plugin for Claude Code, from the `product-on-purpose` marketplace | You get 2.0.0 when you update the marketplace and the plugin. |

Version 1.24.0 stays available and keeps working. If a check runs in more than one place, move all places at the same time. While the plugin has a `tier`, 1.24.0 calls an `INDEX.md` from this version out of date (rule G4, index current).

### What was removed, and what to use in its place

The [table under Compatibility in the changelog](CHANGELOG.md#compatibility) also says what an old script sees in each case.

**Commands and options**

For a plugin with a `tier`, `tier-report` ended with exit code 0 whatever it found. `check` ends with 1 for a failure and with 2 when it could not run. A step that only makes a report has to allow that, or it stops before the report is used.

| Removed | Use this |
|---|---|
| `agent-skills-toolkit tier-report` | `agent-skills-toolkit check`, or `check --json` for a script |
| `node scripts/tier-report.mjs` | `node scripts/check.mjs` |
| `npm run tier-report`, in a clone of this repository | `npm run check` |
| `evaluate --target-tier` | `evaluate --profile house` |
| `evaluate --report=migration` | `evaluate --profile house` |

**The GitHub Action**

| Removed | Use this |
|---|---|
| The output `tier` | The output `result`: `pass`, `fail` or `could-not-run` |

**JSON reports.** The new format has `"schemaVersion": 2`. [`schemas/report.v2.json`](schemas/report.v2.json) describes it. The first four rows are about plugins and single skills. The next three are about marketplaces.

| Removed | Use this |
|---|---|
| `tierReport` in `check --json`, with everything in it | `result` and `verdict` |
| `tier`, `satisfies` and `blocked` in `evaluate --json` | `result` and `verdict` |
| `blockedFindings` in `evaluate --json` | The errors in `findings` of `evaluate --profile house --json` |
| `checks[].tier` in `evaluate --json` | `checks[].kind`: `core` or `house` |
| The words `green`, `red` and `unknown` as the `verdict` of a marketplace | `result`. The field `verdict` is a sentence now |
| `members[].declaredTier`, `members[].earnedTier` and `members[].noTier` of a marketplace | `members[].result` |
| `summary.tierDistribution` of a marketplace | Count the values of `members[].result` |
| `gate.tier` in the records of `scripts/eval-run.mjs` | The counts of errors and warnings in the same record |
| `impacts[].tier` in the JSON of `scripts/standards-watch.mjs` | `impacts[].kind` |

One field kept its name and changed its meaning. `summary.errors` in `evaluate --json` counts only what is wrong with the plugin. What is wrong with the run is in `summary.operatorErrors`. So a run that stopped can have `summary.errors: 0`. Read `result` or `exitCode` to learn whether the plugin passed.

**Lines in the text output.** A script should read the JSON report, because these lines can change in any version.

| Removed | Use this |
|---|---|
| The line that starts with "Tier:" in `check` and `evaluate` | The line that starts with "Pass", "Fail" or "Could not run" |
| "Real issues" and "Profile conformance" in `evaluate` | The line that starts with "Errors from core rules:" |
| "Collection verdict: GREEN", "RED" or "UNKNOWN" for a marketplace | "Collection verdict: Pass", "Pass with warnings", "Fail" or "Could not run" |

**SARIF, the format for code scanning**

| Removed | Use this |
|---|---|
| `askit/aboveDeclaredTier` on a result | Nothing. A rule that runs now reports an error or a warning. A rule that does not run reports nothing |
| `declaredTier` on a run | `result` and `verdict` on the same run |
| `tier` on a rule | `provenance` on the same rule. The value `house` marks a house rule. Leave out the entries with `advisory: true`, which are no rules |

GitHub may show some alerts as closed after the update, because their house rules no longer run. Some alerts of a plugin with a `tier` may appear once as closed and once as new.

**The npm package, used as a library**

| Removed | Use this |
|---|---|
| The export `agent-skills-toolkit/tier-report`, with `computeTierReport` and `humanLine` | `evaluate()` from `agent-skills-toolkit/evaluate`, and there `result` and `verdict` |
| `sectionFindings` | `printableFindings`, which returns one list |
| The tier as the second argument of `gateExitFromFindings` | The `exitCode` that `runGate()` or `evaluate()` returns, called with the same options as before, for example `runGate(<path>, undefined, { profile: "house" }).exitCode`. Do not give raw findings to `gateExitFromFindings`: it counts the errors of every rule, also of those that are not switched on |
| The tier as the second argument of `standardDebtLine` and `format` | Call them with the findings only |
| `heldBackByTier` in what `runGate()` returns | Nothing. No error is held back by a tier any more |

**Files that some scripts use by their path.** Files below `scripts/lib/` are internal, and any version may change them.

| Removed | Use this |
|---|---|
| `scripts/lib/tier.mjs` | Nothing. To learn whether a rule is a core rule or a house rule, read `checks[].kind` in the report |
| `scripts/lib/tier-scope.mjs` | `RESULT_SCOPE_SENTENCE` and `LIMITATIONS_URL` in `scripts/lib/run-result.mjs` |
| `scripts/lib/migrate-report.mjs` | `evaluate --profile house` |
| `scripts/gen-tier-badge.mjs`, in a clone of this repository | `scripts/gen-result-badge.mjs` |
| `meta.tier` in the files below `scripts/checks/` | `meta.provenance`. The value `house` marks a house rule |

**Generated files**

| Removed | Use this |
|---|---|
| The level in a generated `INDEX.md` | Nothing. An older file that names one stays valid |
| `tier` in `manifest.generated.json` | Nothing. An older file that has it stays valid |

**This project's website**

| Removed or replaced | Use this |
|---|---|
| The field `tier` in the badge file | `result`. The address `badges/tier.json` still works, and `badges/result.json` is the new one |
| `tier`, `satisfies`, `blocked`, `declaredTier` and `declaredTierValid` in the public result file | `result`, `verdict`, `errors` and `warnings`. The address `reports/tier-report.json` still works, and `reports/result.json` is the new one |
| The pages `/reference/universal-checks/`, `/reference/silver-checks/`, `/reference/gold-checks/` and `/tiers/` | [The rules](docs/reference/rules.md). The old addresses lead there |
| The page `/explanation/conformance-and-tiers/` | [Core rules and house rules](docs/explanation/core-and-house-rules.md). The old address leads there |
| The pages `/how-to/climb-from-bronze-to-silver/` and `/tutorials/climb-to-gold/` | [Add house rules](docs/how-to/add-house-rules.md). The old addresses lead there |
| The page `/tutorials/start-a-plugin-and-reach-bronze/` | [Start a plugin](docs/tutorials/start-a-plugin.md). The old address leads there |

### Also in this version

- **Every rule is explained.** [The rules](docs/reference/rules.md) says for each of the 35 rules what it looks at, what it does not see, and how to repair a finding.
- **The skills run commands that work in your plugin.** They use `npx agent-skills-toolkit`. Before, some of them named a script that only this repository has.
- **`askit-migrate` and `askit-onboard` work in one order:** first the core rules, then the house rules that you choose. Choosing none is a normal answer.
- **Standard edition 0.19** describes core rules and house rules. You do not have to raise the edition that your plugin names. Edition 0.19 itself adds no finding. An older edition can hold findings back, and those count once you raise it.
- **Several crashes are gone.** An odd value in `askit.config.json` now gets a message that names it.

### How this was checked

We ran 91 plugin folders through 1.24.0 and this version, with the same commands: 728 comparisons. The folders are the test plugins of this project, its seven released plugins, and older copies of those seven. In 27 comparisons a pass became a fail, and each of them belongs to the first case above. We also tried each kind of wrong setting with and without a `tier`, in 144 runs. None of the seven released plugins changed its result.

## 1.24.0 - 2026-12-25

[![npm](https://img.shields.io/npm/v/agent-skills-toolkit?label=npm&color=cb3837)](https://www.npmjs.com/package/agent-skills-toolkit)
[![standard](https://img.shields.io/badge/Standard-0.18-6b4fa8)](https://product-on-purpose.github.io/agent-skills-toolkit/reference/rules/)

**Core rules by default.** This is a minor. A plugin no longer needs a tier. The check runs 13 core rules for every plugin that declares none, and it answers in plain words: Pass, Pass with warnings, Fail or Could not run. The other 22 rules are this project's own conventions, and you now switch them on by name. No rule was added or removed.

### Why

Bronze, Silver and Gold mixed two kinds of rules. Some find real defects: a broken link, a header that does not parse, two manifests that disagree. Others are habits of this project, such as a README in every folder. A plugin that worked perfectly could still be graded low for not sharing our habits. [ADR 0067 (retire the tiers)](docs/internal/decisions/0067-retire-the-tiers-core-rules-for-everyone-house-rules-by-choice.md) separates the two.

### If your plugin declares a tier

**Your result stays the same in this version, apart from the rare cases below.** We ran 81 plugin folders through this version and 1.23.0, with four commands each: this project's test fixtures and its seven own plugins. No verdict, finding or exit code differed. You will see one new line that says tiers are retired.

None of those folders had one of these:

- **A manifest that cannot be read**, such as a `.claude-plugin/plugin.json` with a trailing comma. That now fails. Before, the check missed it. A `library.json` that cannot be read now fails under `--profile plain-plugin` too.
- **A Claude manifest that starts with a byte order mark.** Claude Code reads it, so the check now reads it too, and its name, version and MCP pointer count.
- **A `profile` in `askit.config.json` that is not text**, such as a list with one name. The check now warns and runs the default profile.
- **A `check` or `evaluate` command that ends in `--profile` or `--mode` without a value.** It now stops with exit code 2. So does an `evaluate` command with a flag it does not know, such as `--proflie`.

**If you check your skills one by one, read this.** `evaluate skills/<name>` now runs the core rules, even when the plugin declares a tier, because a skill folder cannot name one. A name that differs from its folder now warns where it failed before, and the description score does not run. Add `--profile house` to keep the stricter check.

**The next major version ignores the tier.** [Drop the tier](docs/how-to/drop-the-tier.md) takes four short steps and lets you keep the house rules you rely on.

### If your plugin declares no tier

- **It can pass now.** Before, the missing field was an error and the result was "None".
- **The result says what it covers**, for example "Pass: 13 core rules. 22 house rules not run."
- **A setting the check cannot use stops the run** with exit code 2 and names the setting: a misspelled rule, an unknown key, a key written twice, a waiver without a rule. Before, it was skipped with a warning at most, and the run could still pass without the rule you asked for.
- **A folder with nothing to check gets "Could not run"** and exit code 2. So does a folder without a `library.json` whose only skill is a `SKILL.md` at its root; check that one with `evaluate`. Before, such a folder failed with exit code 1, and it passed under `--profile plain-plugin`.
- **A pass covers the files the check reads, and no more.** It does not read folders that only a manifest names, and no core rule reads `hooks/hooks.json`. [What this toolkit cannot do](docs/explanation/limitations.md) lists such gaps. Run `claude plugin validate` as well.

### For CI and scripts

- JSON reports and the GitHub Action have a new `result`: `pass`, `fail` or `could-not-run`.
- For a plugin without a tier, the older `tier` value reads `none`. **That value is temporary.** The next major version removes it, so read `result` instead.
- **One correction in JSON reports:** a rule that is switched off now reads `not-run` in `checks`. It used to read `pass` or `not-applicable`, although it had not run.
- **An empty variable no longer picks the rules for you.** `check . --profile $PROFILE` with an empty `PROFILE` used to run as if no profile was given. It now stops with exit code 2.
- `core` and `house` are short names for the profiles `plain-plugin` and `askit-library`. Version 1.23.0 and older know only the longer names.

### Also in this version

- [The rules](docs/reference/rules.md): one page with every rule, what it checks and what a result means. The code generates it.
- Standard edition 0.18, which makes `tier` optional and tightens nothing.
- New plugins, the templates, and everything the builder skills write have no tier.
- `library.json` can carry a `codex.interface` block, which `gen-manifest` copies into the Codex manifest.
- For a plugin without a tier, `tier-report` now follows `--mode` and `--profile`. Before, it ignored them.

## 1.23.0 - 2026-11-01

[![npm](https://img.shields.io/npm/v/agent-skills-toolkit?label=npm&color=cb3837)](https://www.npmjs.com/package/agent-skills-toolkit)
[![tier](https://img.shields.io/endpoint?url=https://product-on-purpose.github.io/agent-skills-toolkit/badges/tier.json)](https://product-on-purpose.github.io/agent-skills-toolkit/reports/report.html)
[![checks](https://img.shields.io/badge/checks-35-6b4fa8)](https://product-on-purpose.github.io/agent-skills-toolkit/reference/gold-checks/)
[![standard](https://img.shields.io/badge/Standard-0.17-6b4fa8)](https://product-on-purpose.github.io/agent-skills-toolkit/explanation/conformance-and-tiers/)

**The health number beside the tier.** This is a minor. The evaluation report gains a health number beside the tier, a fourth advisory screen that looks for substance, and a versioned report object with a JSON Schema. Two builder instructions are also fixed. No check was added or removed, the spine stays 35, and the Standard stays 0.17.

### Your grade does not move

The health number is reported beside the tier and never enters it. It cannot change a tier, an error or warning count, an exit code, or the badge. This was measured, not only argued. Every plugin in this project's own marketplace, both at its pinned release and at its latest `main`, and every fixture tree in this repository was graded with v1.22.0 and with this release: 92 trees, and none of their tiers, counts, exit codes or findings moved.

### New: a health number beside the tier

A tier says a plugin has the right files in the right places. It does not say whether those files hold anything. A plugin of placeholder files can earn Gold today, and this repository keeps one as a test fixture to prove it. The health number is the reading beside the tier that such a plugin cannot score well on.

It has five categories: **substance**, **budget**, **portability**, **security** and **Standard currency**. Each category reports its own state, its raw measurement and how many components it looked at. There is deliberately no overall average, so a strong category cannot hide a weak one.

**Every category reports `uncalibrated` in this release, so no band (such as "healthy" or "weak") is shown yet.** A category shows a band only after it has been checked against at least five labelled example plugins that have its defect and five that do not, and has passed two further bars set in advance. No category has five labelled examples of its defect yet. The cut points were written down before anything was measured and have not moved since. They, the labelled examples and the measured counts are in [`docs/reference/health-score.md`](docs/reference/health-score.md).

You see the health number in the `health` field of `evaluate.mjs`'s report object and in a new Health section of the Markdown and HTML reports. `check.mjs --json` does not change. Under `--profile plain-plugin`, substance and currency report `off-by-profile`, because both measure this project's own conventions.

### New: ADV4, a screen for substance

The fourth advisory screen flags three things in a plugin's skills:

- a skill body of 20 words or fewer,
- two sibling skills whose descriptions are at least 70 percent similar, so an agent choosing by description cannot tell them apart, and
- a skill body that is a known placeholder phrase.

Like the first three screens, ADV4 reports beside the tier and never changes it. It is turned off under `--profile plain-plugin`.

**If you see a new notice on a plugin that graded clean before, nothing regressed.** One plugin in this project's own marketplace will see one: pm-skills, where two sprint-readiness skills have descriptions that are 75 percent similar. It is a note about routing, not a failure.

### If you read the report as JSON

`evaluate.mjs`'s report object is now versioned and additive. It gains `schemaVersion: 1`, a `run` block (toolkit version, Node version, duration and invocation), `checks[]` (one entry per spine check with its outcome), `components[]` (each component's size, instruction-budget use and emission targets) and `blockedFindings[]` (what blocks the next tier, as finding objects). No existing field was removed or renamed. A JSON Schema at `schemas/report.v1.json` describes the shape.

A component's size counts every CRLF line ending as LF, so the same file reports the same size on a Windows checkout and a Linux one.

### If you build skills with `askit-build-skill`

- **Your repository's own skill template now governs.** If your plugin keeps a house skill template, `askit-build-skill` starts a new skill from it instead of from this toolkit's generic template. The `askit-skill-author` subagent and the builder pattern say the same.
- **The craft review works when the toolkit is not installed.** When the toolkit is a sibling checkout rather than an installed plugin, there is no `askit-reviewer` agent to delegate to. The review step now says to brief a general-purpose agent with the reviewer definition and the rubric instead.

### Looking ahead

Bands will appear one category at a time, as each category gains enough labelled examples and passes the bars set in advance. Six more labelled example plugins from the 2026-09-04 external audit have been measured but are not yet stored in this repository; tracking them is [E91 (six labelled audit-corpus trees are measured but not tracked)](docs/internal/backlog/enhancements.md). Five of the six are labelled as not defective, yet the substance screen flags them, because the audit gave their skills placeholder bodies. That result is recorded rather than tuned away, because the cut points were fixed before anything was measured.

## 1.22.0 - 2026-10-29

[![npm](https://img.shields.io/npm/v/agent-skills-toolkit?label=npm&color=cb3837)](https://www.npmjs.com/package/agent-skills-toolkit)
[![tier](https://img.shields.io/endpoint?url=https://product-on-purpose.github.io/agent-skills-toolkit/badges/tier.json)](https://product-on-purpose.github.io/agent-skills-toolkit/reports/report.html)
[![checks](https://img.shields.io/badge/checks-35-6b4fa8)](https://product-on-purpose.github.io/agent-skills-toolkit/reference/gold-checks/)
[![standard](https://img.shields.io/badge/Standard-0.17-6b4fa8)](https://product-on-purpose.github.io/agent-skills-toolkit/explanation/conformance-and-tiers/)

**The advisory layer, and the on-ramp.** This is a minor: a new skill, a new advisory layer with three screens, a seventh release gate, and additive fields in the JSON, SARIF and GitHub Actions outputs. No check was added or removed, the spine stays 35, and the Standard stays 0.17.

### Your grade does not move

The new advisory layer reports beside the tier, never inside it. An advisory finding cannot change a tier, an error or warning count, or an exit code, and a partition test runs every verdict path with an error-severity stub to prove it. This was also measured. Every plugin in this project's own marketplace and every fixture tree in this repository was graded before and after the layer landed, and none of their tiers, counts, exit codes or findings moved.

### New: advisory findings beside the tier

`check.mjs` and `evaluate.mjs` now report a separate `advisoryFindings` list, with an `advisoryLayer` marker of `on` or `off`. Three screens ship:

- **ADV1 (portability)** notes every top-level `SKILL.md` key outside the six fields that claude.ai and the Skills API accept. Claude Code itself accepts those keys, so the note says where the skill would fail, not that it is wrong.
- **ADV2 (preload cap)** notes a subagent whose `skills:` list names more than the 32 distinct skills Claude Code preloads, and names the ones past the cap.
- **ADV3 (security screen)** looks for pipe-to-shell installers, dangerous commands and prompt-injection phrases in the content a runtime loads or executes. Each pattern cites the open-source scanner it came from. Documentation that quotes an attack to explain it is out of scope. Each finding says plainly that it is a screen, not a safety review.

ADV1 and ADV2 each derive their constant from a pinned quote of the vendor's documentation, so a vendor change fails a test instead of leaving a stale number. Every output shows the layer: a text section, `::notice` lines under `--gha`, SARIF results at level `note`, and sections in the Markdown and HTML reports. `--no-advisory` switches it off, and the `plain-plugin` profile turns off the house-provenance screens.

**If you see new notices on a plugin that graded clean before, nothing regressed.** Two plugins in this project's own marketplace will show ADV1 notes when they next run this release: seven in critique-skills and three in writing-style-catalog. They are notes about portability to claude.ai, not failures.

### New: `askit-onboard`, a guided start for a new adopter

A new skill, `askit-onboard`, onboards a person into this toolkit over weeks. `assess` surveys your plugin read-only. `plan` interviews you briefly and writes a roadmap only after you confirm it. `next` reads the roadmap back and names one step. It routes to the existing skills and to real how-to and tutorial pages, and it never scaffolds or fixes anything itself. The catalogue is now 27 skills.

### If you run the GitHub Action

- **A job summary.** A new `summary` input, on by default, writes the tier, its counts, what blocks the next tier, and the top findings to the run's summary page, even when the gate fails.
- **Advisory controls.** A new `advisory` input switches the layer, and a new `advisory-count` output reports how many advisory findings the run produced.
- **Stable SARIF identities.** Every SARIF result now carries a `partialFingerprints` identity, so GitHub code scanning tracks one finding across runs instead of re-matching on position or message text. Rewording a check's message changes its fingerprint once, which is a documented limit.

### If you grade a plugin other than this toolkit

`check-readme-version` no longer compares your plugin's own description of a check count against this toolkit's 35-check spine. It reported a false disagreement on a family plugin that describes a gate of its own. For any repository other than this toolkit, the spine-size comparison is now skipped, and the OK line says so.

### Also in this release

- **A seventh release gate, version agreement.** `release-ready` now refuses a release whose version disagrees across `library.json`, both native manifests, `package.json` and both halves of `package-lock.json`.
- **Every spine check has a firing test that is proven able to fail.** A check added without one now fails CI.
- **The eval scorer applies the multi-entry credit rule from [ADR 0065](docs/internal/decisions/0065-a-multi-entry-finding-earns-credit-only-where-its-own-correct-clause-verifies.md)**, the scoring key moved outside the tree an evaluating agent reads, and three runner defects are fixed. No eval figure is published in this release, because the cells stay provisional until a human signs the adjudication.
- `docs/explanation/limitations.md` now names the plugin-directory readiness checks this gate does not grade.

### Looking ahead

[ADR 0063](docs/internal/decisions/0063-an-advisory-layer-beside-the-tier-and-a-health-number-that-never-enters-it.md) also rules that reports will gain a health number beside the tier, with substance signals as a fourth screen. That work is not in this release. The tier and the badge will stay unchanged when it lands.

## 1.21.0 - 2026-10-23

[![npm](https://img.shields.io/npm/v/agent-skills-toolkit?label=npm&color=cb3837)](https://www.npmjs.com/package/agent-skills-toolkit)
[![tier](https://img.shields.io/endpoint?url=https://product-on-purpose.github.io/agent-skills-toolkit/badges/tier.json)](https://product-on-purpose.github.io/agent-skills-toolkit/reports/report.html)
[![checks](https://img.shields.io/badge/checks-35-6b4fa8)](https://product-on-purpose.github.io/agent-skills-toolkit/reference/gold-checks/)
[![standard](https://img.shields.io/badge/Standard-0.17-6b4fa8)](https://product-on-purpose.github.io/agent-skills-toolkit/explanation/conformance-and-tiers/)

**Vendor currency, and the adoption guard.** This is a minor: a new refusal behaviour in `gen-manifest`, a new JSON field on two report surfaces, and a lister fix that follows a vendor correction. No check was added or removed, the spine stays 35, and Standard stays 0.17.

### If you adopt a plugin into this Standard, read this first

`gen-manifest --write` now refuses to write a native manifest when the regeneration would drop, empty, or replace a non-empty field your `library.json` does not supply. It names each field and the file it would have changed, and, when the `library.json` key differs from the field's own name (Codex `interface.displayName` is set as `displayName`), the key to set instead. Nothing is written on a refusal. This closes [E72 (adopting a plugin can wipe its hand-written manifest fields)](docs/internal/backlog/enhancements.md): adopting a real plugin with a thin `library.json` used to silently drop its `homepage`, `repository`, `license`, `author`, and `keywords`, and replace its Codex `interface` block. **If you have never adopted this Standard into a plugin that already ships a hand-written `.claude-plugin/plugin.json` or `.codex-plugin/plugin.json`, this changes nothing you will notice.** If you have, and a future regeneration would have dropped a field, `gen-manifest` now tells you and stops instead of doing it quietly. `--allow-field-loss` is there for when you mean it. `askit-migrate`'s adopt mode (now `0.2.0`) tells you to copy those fields into `library.json` first, so the refusal should be rare.

### If you grade a plugin that pins a newer Standard than this toolkit ships

`check.mjs` now prints a line naming both editions, and carries the same fact as a `standardEditionNotice` field in `check.mjs --json` and in `evaluate.mjs`'s plugin-scope report ([E77 (a toolkit grades a plugin that declares a newer Standard than it ships, and does not say so)](docs/internal/backlog/enhancements.md)). This is informational only: it changes no tier, no error or warning count, no exit code, and no SARIF result. It exists so a reader of a clean grade knows the grader may be older than the edition the plugin claims, rather than finding out by surprise.

### If you grade a plugin agent whose filename contains a colon

`U14` and `U15`, and every registration check that reads their result, used to skip a plugin agent `.md` file whose filename contained a colon. Claude Code 2.1.309 does not skip it. The toolkit no longer does either. This was found and fixed by re-reading the vendor's own sub-agents page, which now says the rule is about the frontmatter `name` field, not the filename, and that its skip list covers only a project, user, or managed `agents` directory, never a plugin's ([E81 (the vendor's colon rule now names the frontmatter name, not the filename)](docs/internal/backlog/enhancements.md)). No plugin in this project's own marketplace has a colon in an agent filename, measured: the fix reaches zero files across all six members.

### Also in this release

- The plugin-agent supported-fields list gained `autoCompactWindow`, matching Claude Code's own documentation ([E83 (the supported-fields list gained autoCompactWindow)](docs/internal/backlog/enhancements.md)). This field only shapes a finding's remediation text, so no grade moves.
- A publish that actually lands no longer reports red. The post-publish registry check now waits up to about four minutes typically, ten minutes worst case, instead of giving up after about 25 seconds - which is exactly what happened to the v1.20.0 publish, a real release reported as a failed run ([E82 (the publish verify step gives up before the registry finishes processing)](docs/internal/backlog/enhancements.md)).
- `claude plugin validate --strict`'s newer "Plugin directory checks" block no longer confuses this toolkit's own vendor-parity harness, the same fix the earlier Advice-section block needed.

### What does not change

No tier, error count, warning count, or exit code moves for any of the six plugins in this project's own marketplace. The colon fix touches zero files across all of them, measured. The `gen-manifest` refusal fires only when a regeneration would lose a field your `library.json` cannot replace; a plugin whose manifests already agree with `library.json` regenerates exactly as before. The newer-Standard notice is informational everywhere it appears.

### Looking ahead

A first-party provider survey run 2026-10-23 across Claude Code, Codex, and the Agent Plugins docs filed six backlog entries for later decisions: Claude Code "mods" as an unnamed plugin kind ([E84](docs/internal/backlog/enhancements.md)), a version-agreement preflight worth adopting from `claude plugin tag` ([E85](docs/internal/backlog/enhancements.md)), a Skills API frontmatter whitelist narrower than this Standard allows ([E86](docs/internal/backlog/enhancements.md)), further plugin-agent loading asymmetries beyond the colon rule ([E87](docs/internal/backlog/enhancements.md)), a root-level `SKILL.md` plugin shape this toolkit has not measured ([E88](docs/internal/backlog/enhancements.md)), and plugin directory readiness checks no page here documented ([E89](docs/internal/backlog/enhancements.md)). None of the six changes anything in this release; each is open, with a recommendation recorded.

## 1.20.0 - 2026-10-04

[![npm](https://img.shields.io/npm/v/agent-skills-toolkit?label=npm&color=cb3837)](https://www.npmjs.com/package/agent-skills-toolkit)
[![tier](https://img.shields.io/endpoint?url=https://product-on-purpose.github.io/agent-skills-toolkit/badges/tier.json)](https://product-on-purpose.github.io/agent-skills-toolkit/reports/report.html)
[![checks](https://img.shields.io/badge/checks-35-6b4fa8)](https://product-on-purpose.github.io/agent-skills-toolkit/reference/gold-checks/)
[![standard](https://img.shields.io/badge/Standard-0.17-6b4fa8)](https://product-on-purpose.github.io/agent-skills-toolkit/explanation/conformance-and-tiers/)

**Standard 0.17, and the gate stops contradicting itself.** Standard 0.17 closes the warning windows that 0.16 opened. The rest of this release makes every output surface agree with the text verdict. Nothing here changes your grade unless you raise your own Standard pin to 0.17.

### You need to do nothing, unless you raise your pin

A plugin pinned below 0.17 keeps its grade. Some machine output changes, as the sections below describe, but no tier, error count or exit code moves. This was measured, not assumed. All six reference-family plugins were graded at the commits the marketplace catalogue pins, once with 1.19.0 and once with this release. Every tier, error count, warning count and exit code was identical. Raising the pin of each of those plugins that declares one, from 0.16 to 0.17, moved none of their verdicts either.

**If your plugin already declares Standard 0.17, upgrade.** 1.19.0 knows only 0.16, and it grades a plugin that declares 0.17 without saying that the plugin's edition is newer than the grader's.

### Standard 0.17: three warnings become errors, at pin 0.17 only

If your plugin pins Standard 0.17, three checks that shipped as warnings in 0.16 now fail the gate:

- **`G1`** reports a hook whose handler type the agent parses and then silently skips.
- **`G2`** requires CI that actually executes the gate, not CI that only mentions it.
- **`G8`** reports a folder README that exists but cannot be read.

Two clauses were relaxed to what the tooling can honestly check, so they cannot make a passing plugin fail. `G2`'s clause no longer promises "CI that passes", because the check reads workflow files and cannot observe a run. A co-located `HISTORY.md` drops from MUST to SHOULD everywhere the Standard states it, because no check ever read it.

### A correction to what 1.19.0 told you

The 1.19.0 notes said the `U18` window closes at 0.17. That was wrong. `U18` (a command too large for Codex to convert) stays a warning at every pin. It measures your source file, while Codex caps the converted skill, so it can say "at risk" but not "broken". The migration block that promised otherwise has been removed.

### Changed: one exit code

A broken `askit.config.json` now exits **`2`** ("the run was misconfigured"), not `1` ("your plugin failed"). The config file chooses the rubric; it is not part of what is graded. A CI step that tests `== 1` will stop matching this case. A step that tests `!= 0` is unaffected. The GitHub Action's outputs now accept `2`.

### Fixed: machine output now agrees with the text verdict

- **Above-tier findings no longer show as red errors.** A plugin that passes its declared tier used to get `::error` annotations and error-level SARIF results for rungs it never claimed. They are now notices, and each one names the rung. One reference plugin went from 46 error-level Security-tab results to 47 notes, with the same verdict.
- **The evaluate report no longer says `G1` had "nothing to validate"** on a repository whose hook `G1` had just graded.
- **Five check descriptions now say what the check measures**, rather than what it was hoped to measure.
- **Marketplace scope: two collision checks drop from error to warning.** Claude Code now refuses an ambiguous bare component name instead of silently picking one, so the harm is smaller and loud. Codex behaviour is unmeasured, so the checks stay.
- **`standards-watch` no longer reports a crash as "the upstream standard has moved".** A crash is now exit `2`, a refusal.
- **Grading a folder of loose skills now names the `plain-plugin` profile**, instead of listing Gold requirements for a library you never declared.

### New: which Standard rules have a check behind them

A generated page, [Standard coverage](https://product-on-purpose.github.io/agent-skills-toolkit/reference/standard-coverage/), marks every MUST clause as checked, partial, house, ruled or a gap. It is regenerated and compared on every test run, so it cannot drift from the Standard.

### The vendor records caught up again

Claude Code moved its plugin-agent field sentences to two other documentation pages. Both pinned claims were re-pointed, and `STANDARD.md` no longer says the restricted fields are "refused rather than ignored" when the vendor says they are ignored.

### Verification

Suite **1672 tests, 1668 pass, 0 failures, 4 skipped**. Gate **Advanced, 0 errors, 0 warnings**. `release-ready` **six gates green**. Codex round-trip (`CODEX_REQUIRED=1 npm test`): **passed** with `codex-cli 0.155.0`. Family blast radius: no verdict, error count or exit code moved.

## 1.19.0 - 2026-09-17

[![npm](https://img.shields.io/npm/v/agent-skills-toolkit?label=npm&color=cb3837)](https://www.npmjs.com/package/agent-skills-toolkit)
[![tier](https://img.shields.io/endpoint?url=https://product-on-purpose.github.io/agent-skills-toolkit/badges/tier.json)](https://product-on-purpose.github.io/agent-skills-toolkit/reports/report.html)
[![checks](https://img.shields.io/badge/checks-35-6b4fa8)](https://product-on-purpose.github.io/agent-skills-toolkit/reference/gold-checks/)
[![standard](https://img.shields.io/badge/Standard-0.16-6b4fa8)](https://product-on-purpose.github.io/agent-skills-toolkit/explanation/conformance-and-tiers/)

**Current with the vendors.** Every headline item shares one shape: this toolkit was asserting something about Claude Code or Codex that the vendor had stopped doing. Nothing here changes your grade unless you choose to raise your own Standard pin.

### You need to do nothing

All three Standard 0.16 spine changes are **warn-first** and carry a migration window to Standard 0.17. A plugin pinned at 0.15 or 0.16 sees no new gate failure. The windows close at 0.17, which is the next Standard revision.

### New: a check for a component that disappears without a trace (`U18`)

If your plugin declares `codex` as a target, Codex does not run your `commands/*.md` as commands - it converts them into skills, once. **A command whose converted skill is over 4000 bytes is skipped entirely.** No file is written, no error is raised, and the command simply does not exist on Codex. Your plugin still installs and the gate still passed, so the first sign of trouble is a user asking why a command does nothing.

Every other thing this gate checks is visible to an author who looks. This one is an absence, and an absence has no symptom. `U18` now warns on it.

**It is a `warn`, not an error, and that is deliberate.** The vendor caps the *converted* skill; this check measures the *source file*. Reproducing the vendor's converter would mean re-implementing a private function in a Rust crate that cannot be pinned and would drift silently. A warn says "at risk, go and check". An error would assert a fact about output the check never measured.

### Tightened: two checks that could be satisfied without the thing being true

- **`G1`** now reports a hook whose handler type Codex parses and then silently ignores. A hook that never runs used to pass.
- **`G2`** now credits CI that actually **executes** the gate, not CI that merely mentions it.

### Fixed: eight bugs from an external audit

Including two regular expressions that could hang the gate indefinitely, a symlink escape that made the gate walk the host filesystem, a 64 KB truncation of piped machine-readable output, a silently dropped CLI flag, and a byte-order mark that dropped an otherwise valid plugin to `Tier: None`.

**`U6`** also stopped reporting a false broken link: a root-relative web path was being resolved against the containing file. The accepted cost is stated rather than buried - `U6` no longer reports a dangling root-relative *repository* path, because making it guess which of two path vocabularies a repository speaks is how a check publishes a false finding about somebody else's tree.

### The vendor records caught up

The Codex record was 20 days stale in three ways at once - the page had moved host, the hook event count had grown from eleven to twelve, and the Standard still listed ten. The Claude Code record was 26 versions behind. And two pinned sentences on the Claude Code plugins reference had been reworded while `STANDARD.md` was still quoting one of them under the word *verbatim*.

### Verification

Suite **1575 tests, 1571 pass, 0 failures, 4 skipped**. Gate **Advanced, 0 errors, 0 warnings**. `release-ready` **six gates green**. Every check change was graded against all six reference-family plugins before and after: **no verdict, error count or exit code moved anywhere.**

## 1.18.0 - 2026-09-03

[![npm](https://img.shields.io/npm/v/agent-skills-toolkit?label=npm&color=cb3837)](https://www.npmjs.com/package/agent-skills-toolkit)
[![tier](https://img.shields.io/endpoint?url=https://product-on-purpose.github.io/agent-skills-toolkit/badges/tier.json)](https://product-on-purpose.github.io/agent-skills-toolkit/reports/report.html)
[![checks](https://img.shields.io/badge/checks-34-6b4fa8)](https://product-on-purpose.github.io/agent-skills-toolkit/reference/gold-checks/)
[![standard](https://img.shields.io/badge/Standard-0.15-6b4fa8)](https://product-on-purpose.github.io/agent-skills-toolkit/explanation/conformance-and-tiers/)

> **New here?** This toolkit checks a library of agent skills - the kind Claude Code and Codex load - against a written standard, and tells you what it meets and what it does not. It runs the same way on your laptop and in CI, and gives the same answer both times, because nothing about the grading involves a model.

---

### What changed for you

| | What | Why it matters |
| --- | --- | --- |
| **📘** | **The GitHub Action is documented** | It existed before, explained nowhere except a comment in its own config file |
| **🏷️** | **It has a clearer name** | *Agent Skills Toolkit Grader*, was *Advanced Skill Library Standard Gate*. Nothing breaks |
| **📊** | **The full result is published** | Previously you got a badge. Now you get the whole report |
| **⚖️** | **Every grade states its own limits** | A tier says the structure matches a standard. It does not say the skills are good |

**Do you need to do anything? No.** No check was added, changed or removed, so nothing that passed before will start failing. The Standard stays at 0.15 and the check count stays at 34.

---

### Add it to your CI

Two lines in a workflow and every push gets checked. Full guide: **[run the gate in GitHub Actions](https://product-on-purpose.github.io/agent-skills-toolkit/how-to/run-the-gate-in-github-actions/)**.

```yaml
- uses: actions/checkout@v7
- uses: product-on-purpose/agent-skills-toolkit@v1.18.0
  with:
    path: .
```

The rename does not affect this. `uses:` points at the repository, not the display name, so existing workflows keep working untouched.

### Read the full result online

These are regenerated automatically on every deploy, so their date and their numbers cannot drift apart.

- **[The full report](https://product-on-purpose.github.io/agent-skills-toolkit/reports/report.html)** - every check, whether it passed, and what to do about the ones that did not
- **[The same thing as data](https://product-on-purpose.github.io/agent-skills-toolkit/reports/tier-report.json)** - if you want to script against it
- **[The family registry](https://product-on-purpose.github.io/agent-skills-toolkit/reports/registry.html)** - every plugin in the marketplace, graded together

---

### Where to start

| If you want to | Go here |
| --- | --- |
| Understand what this is | [What the tiers mean](https://product-on-purpose.github.io/agent-skills-toolkit/explanation/conformance-and-tiers/) |
| Try it without installing anything | [Install and run via npm](https://product-on-purpose.github.io/agent-skills-toolkit/how-to/install-and-run-via-npm/) |
| Add it to CI | [Run the gate in GitHub Actions](https://product-on-purpose.github.io/agent-skills-toolkit/how-to/run-the-gate-in-github-actions/) |
| Understand a failure | [Troubleshoot the gate](https://product-on-purpose.github.io/agent-skills-toolkit/how-to/troubleshoot-the-gate/) |
| Know the limits of the claim | [What a tier does not certify](https://product-on-purpose.github.io/agent-skills-toolkit/explanation/limitations/) |
| Read everything | [The documentation site](https://product-on-purpose.github.io/agent-skills-toolkit/) |

<details>
<summary><b>Under the hood</b> - what we fixed about our own process</summary>

Most of this release is the toolkit checking its own work in places it previously could not.

**We now test the Action the way you use it.** It had shipped broken to everyone twice, because our own CI called the underlying scripts directly and never went through the Action itself. The path you use was the one path nobody tested.

**The marketplace report is measured fresh on every deploy** rather than being a snapshot someone ran by hand. The old one had gone three weeks stale carrying two claims that were no longer true.

**A release can no longer be tagged with broken release notes.** The check that catches that used to run after publishing, which is how the previous release went out with a formatting placeholder as its heading.

**A monthly job now watches the upstream specification** we track. It had existed for several releases and nothing ever ran it.

</details>

## 1.17.1 - 2026-09-01

**Three defects in the records are fixed, one of them a gate that was failing a valid marketplace.**

### Do you need to do anything?

**No.** No check is added or removed, the spine stays at **34**, the Standard stays at **0.15**, and no
verdict moves. One class of verdict can only get BETTER: if your marketplace carries a `command`-source
entry, it stopped being falsely rejected.

### What changed

- **A valid marketplace stops being falsely failed.** Claude Code v2.1.229 added `command` as a
  marketplace plugin-entry source kind. The gate did not know it, so such an entry read as an unknown
  kind - and a source rejection reds the whole catalogue. If that was you, your collection was red for a
  reason that was this tool's fault, and it is not any more. Nothing else moves: all six members of the
  reference family grade byte-identically before and after.
- **The provenance ledger's cross-references are trustworthy again.** Four documents claimed a vendor
  claim was pinned when it had never existed. They now say what actually happened, and a new guard
  (`npm test`) makes the class impossible to reintroduce quietly.
- **Two published records stopped contradicting reality.** The family registry now grades every member at
  the sha the catalogue pins, so all six rows are reproducible from the commands the page prints. And
  nine internal planning files stopped describing two long-shipped features as undecided stretch goals.

### For maintainers of this repository

Two standing policies were adopted: unshipped work carries a phase name rather than a version number
([ADR 0057](docs/internal/decisions/0057-unshipped-work-carries-a-name-never-a-version-number.md)), and
every audit-origin item now has a tracked row in
[the audit-intake index](docs/internal/audit-intake.md).

## 1.17.0 - 2026-08-28

**Releases now reach npm on their own, and your gate stops swallowing one class of failure.**

### Do you need to do anything?

**No.** No check is added or removed, the spine stays at **34**, the Standard stays at **0.15**, and
no verdict moves. One new warning can appear: if a folder's `README.md` exists but cannot be read (a
directory carrying that name, a permissions failure, a corrupt checkout object), `G8` now reports
that instead of silently skipping the folder. A warning cannot move your tier, and the escalation to
`error` is scheduled for Standard 0.17, not now.

### A tagged release publishes itself, through a human approval

`v1.16.2` and `v1.16.3` were tagged and GitHub-released on 2026-08-25 and were still absent from npm
three days later, because publishing required someone to remember to dispatch a workflow. Two fixes
written for consumers of the reusable Action reached those consumers by no route at all.

Now a pushed `v*` tag runs every release gate and stops at a **required reviewer** on the
`npm-publish` deployment environment. Nothing reaches the registry until a human approves, and
nothing depends on a human remembering. A forgotten publish is a silent failure; an unapproved
deployment is a visible one that sits in the Actions tab until someone rules on it. This release is
the first to ship through that path.

### `G8` stops reporting success for folders it never examined

If a folder's README existed but could not be read, `G8` caught the error and emitted nothing: the
folder-guide and inventory checks were silently disabled for that folder while the run reported
success. That is the "reports success while checking nothing" class this toolkit grades other tools
on, and it sat in the spine since 2026-06-03. It now emits a finding naming the path, the error
code, and the fact that the dependent checks did not run - at `warn` until Standard 0.17, per
[ADR 0056 (an unreadable folder README is a finding, not a silent pass)](docs/internal/decisions/0056-an-unreadable-folder-readme-is-a-finding-not-a-silent-pass.md).
The window was measured before being trusted: 213 READMEs across the six reference-family members,
zero affected today.

### Shipped records stop being rewritten

The count guard used to keep policing a release's packet and CHANGELOG section after that release
shipped, so every test the NEXT release added pushed on numbers that were already tagged history. By
2026-08-24 this blocked the pre-cut gate outright, on a number that was correct for the tag it
described. Once `v<version>` exists, its packet and CHANGELOG section are now exempt as records;
`STATUS.md` never is, because it is live state. The guard fails closed on a clone with no tags.

### A documentation style contract, with a report instead of a gate

The repository's own documentation passes had satisfied a sentence-length metric and still read as
hard. The defect was structural: one sentence carrying three ideas, the reason buried in brackets, a
specification arriving before the thing it specifies. There is now a written contract per
documentation quadrant and `npm run doc-style`, a report that measures all 88 published pages
against the checkable half of it and ranks them. Report-only, deliberately not wired into the gate.
The rewritten `docs/explanation/architecture-internals.md` is the exemplar: measured debt fell from
122 to 32 while the page got 17 percent longer, which is the intended trade on an explanation page.

### How this release was verified

Suite **1439 tests, 0 failures** (1 skipped, POSIX-only); the conformance gate at **Advanced, 0
errors, 0 warnings**; `release-ready` green on all five release-blocking gates. **The Codex
round-trip was run for this tag**: the emitted `.codex-plugin/plugin.json` was exercised against
`codex-cli 0.144.5` on 2026-08-28 and the skills were confirmed ingested, not merely listed - the
first release since v1.14.0 to record this check. The publish itself ran through the new
tag-triggered path described above, as its first live exercise.

## 1.16.3 - 2026-08-25

**If you copied the SARIF step from the Action's usage comment, change `@v3` to `@v4`.**

### Do you need to do anything?

**Only if you enabled SARIF upload.** The example told you to use `github/codeql-action/upload-sarif@v3`. That action targets Node 20, which runners now force onto Node 24 with a deprecation warning, and the v3 line deprecates in December 2026. Change the pin to `@v4` and both warnings go away.

Nothing else changes. No check is added or removed, the spine stays at **34**, the Standard stays at **0.15**, and no grade moves.

### What was wrong

This repository's own CodeQL workflow was already on the v4 line. The usage comment, which exists to be copied, was still on v3. The toolkit had updated the path it uses itself and left the path it hands other people behind.

That is the second instance of that shape in one day. v1.16.2 fixed an Action that failed before it graded anything, for the same underlying reason: internal path maintained, consumer-facing path not.

## 1.16.2 - 2026-08-25

**If you used the reusable Action, your gate never ran. It does now.**

### Do you need to do anything?

**Yes, if you consume the Action.** Bump your `uses:` pin to `v1.16.2`. Nothing else changes: no check
is added or removed, the spine stays at **34**, and the Standard stays at **0.15**. Grades are
unaffected, because the broken step failed before any grading happened.

### What was broken

The Action's `Set up Node` step asked `setup-node` to cache npm using a `cache-dependency-path` built
from `github.action_path`. That is an absolute path outside the workspace, and `setup-node` resolves
the input as a glob relative to `GITHUB_WORKSPACE`, so it never matched. An unresolved path is an
error there, so the composite step failed and took the gate with it.

The failure was maximally confusing: a red required check, a log complaining about dependency caching,
and no findings, no tier, and no SARIF, because the grader never executed. Anyone reading it would
reasonably conclude their repository had a problem.

### Why the cache is gone rather than fixed

The install being cached is one package. There is also no workspace-relative path that can point at
the Action's own lockfile, which is the whole reason the absolute form was reached for. Removing the
cache costs a second or two per run and removes an entire failure mode.

## 1.16.1 - 2026-08-24

**If you installed this toolkit from npm rather than cloning it, you could not reach Gold. Now you can.**

### Do you need to do anything?

**Almost certainly not.** No check is added, none is removed, the spine stays at **34** and the Standard stays at **0.15**. Five plugins were graded before and after this change and not one moved.

**The exception is if you were chasing Gold and `G2` kept failing.** Nothing to change on your side: re-run your pipeline, and a CI file that was already correct should now pass.

### The bug

`G2` asks for CI that runs the conformance gate. It recognised one way of writing that: `node scripts/check.mjs`, a path that exists only if you cloned this repository.

Our own install instructions tell you to use npm or the plugin marketplace. Do that, and you have no `scripts/` folder at all. The command you *can* run was the one `G2` refused. **So Gold was unreachable for anyone who followed the documentation.**

`G2` now accepts five ways of running the same gate:

- `npx agent-skills-toolkit .`
- the installed command on its own, if you added the package as a dependency
- an `agent-skills-toolkit` GitHub Action
- `node scripts/check.mjs`, if you do vendor the gate
- an npm script that runs any of the above

Installing the package still does not count. Running it is the point.

**Nothing about the rules changed.** The Standard already asked for CI that runs the suite *via the portable scripts*, and `npx` runs exactly those from the published package. Only the checker disagreed with it.

### Three more fixes, all in our own guards

- **A vendor-claim watcher reported a clean run on a claim nothing could ever check.** One mistyped character in a claim's source made it permanently unverifiable while the gate said everything was fine. It is one of five gates that block a release here.
- **A parity check treated a corrupt file and a missing file as the same event.** They are not: one is a defect, the other is nothing to compare.
- **A worked example labelled a rewritten sentence as a direct quote.** The page it came from carries a list; the example had flattened it into prose and still called it verbatim.

### The documentation got a plain-language pass

**Eighty-eight commands across 37 pages did not work for the reader they were written for.** They all said `node scripts/...`, which needs a clone, while the install guide sends you to npm. They now use a command you can actually run.

One page had been **false for three months**: it told readers to wait for something that had already shipped. And the glossary is now reachable from every section rather than buried in one.

The rules behind those fixes are now built into the skill that writes our documentation, so new pages start from them.
## 1.16.0 - 2026-08-22

**The evidence this Standard rests on gets an address - and the release found that some of it was resting on nothing.**

### Do you need to do anything?

**No.** No check was added, none was removed, the spine stays at **34**, and the Standard stays at **0.15**. All six reference-family plugins were graded before and after. Every one came back **byte-identical**.

**Installing changes nothing either way.** Files moved inside the repository. The npm tarball ships the gate and `STANDARD.md`; the plugin install carries the whole tree. Both paths carry them as before.

**One exception, if you pin the GitHub Action to a tag.** `action.yml`'s example now reads `@v1.16.0`. Pin a released tag or a commit sha - the example is an example, not a recommendation to track.

### One thing worth re-reading

**If you used the README's tier model to decide what Bronze requires, read it again.** It described the Universal tier as `U1-U9`, `U11-U13`, 12 checks. The tier actually ships **16**: `U1-U9` and `U11-U17`. Six lines above it, the same section stated the spine correctly, which is how the error survived - the wrong count and its wrong list agreed with each other perfectly.

Four Universal checks therefore had **no description anywhere in the README**:

- **`U14` `agent-restricted-fields`** - a plugin-shipped agent declares none of `hooks`, `mcpServers` or `permissionMode`; Claude Code refuses those on plugin-shipped agents for security reasons, so an author who writes one gets no signal it was ignored.
- **`U15` `agents-dir-registerable`** - every `.md` under `agents/` is a registered subagent, because the runtime loads every file it finds there. A stray `README.md` ships as a live phantom subagent.
- **`U16` `metadata-placement`** - a governance key sits under `metadata`, not at the frontmatter top level where nothing reads it. The vocabulary itself stays open; only placement is checked.
- **`U17` `catalogue-manifest-shape`** - a `marketplace.json` you ship parses, carries a `plugins` array, and does not mix skill sources with plugin sources.

**If your `standard` pin is `0.15`, all four already apply to you as errors.** Nothing about the gate changed in this release; only what the README told you about it.

Eight public files carried a stale version of that list. All are corrected, and `scripts/check-doc-enumerations.mjs` now expands every check range in the documentation and compares it against the registry, so prose and gate cannot drift apart again without the suite failing.

### Why this release exists

The tier ladder is defined by what Claude Code and Codex support. That makes **every tier boundary a claim about software this project does not control.**

Those claims used to live scattered across one skill's private folder and three separate directories. **No artifact recorded which vendor fact any boundary actually depended on.**
### What is new

**A `foundation/` folder** holding what the Standard rests on, in three layers: verified first-party sources, the machine-checkable claims, and the conclusions drawn from them. Every source record carries what was read, which version, when, and **by what method** - because "confirmed on the 19th" describes a page-read and a live experiment identically while distinguishing neither.

**`tier-basis.md`**, which records, per tier boundary, the vendor fact it depends on and whether that fact is pinned anywhere. **A boundary with no evidence gets a row reading `unverified`, never an omitted row.** An absent row reads as "no boundary here"; an `unverified` row reads as "a boundary nobody has grounded", which is the finding.

### What it found, stated plainly

**Every pinned claim in this repository sources from a Claude Code page.** There is no pinned claim for any Codex fact and none for any Cowork fact - so the Convergent tier, which is *defined* as what both agents support in different formats, has pinned evidence for one of them.

**The Codex hook event list in our capability matrix was missing an event.** The vendor documents eleven; this repository recorded ten. Found by opening the reference and counting.

**Two shipped checks accommodate Cowork behaviour the vendor documents nowhere.** They are almost certainly correct and they have no expiry, so if that behaviour changed, nothing here would notice.

None of these is fixed in this release. Each is filed, because a boundary resting on nothing is a finding to record, and moving a tier is its own decision with its own migration window.

### On the review

Two adversarial waves, a four-lens panel, and a direct probe of the panel's own fixes returned **more than thirty findings** between them. Several were defects in the fixes for earlier findings - including one that would have blocked every future release the moment a vendor re-rendered a documentation page.

That is recorded in full rather than summarized away, in the release packet's findings ledger, and it is the reason this release took the shape it did.

## 1.15.0 - 2026-08-20

**Two rules that had been warnings since 0.14 became errors. Nothing happens to you until you opt in.**

### Do you need to do anything?

**If `library.json` has a `standard` line** (the version of the rules you are graded against), **no.** Your grade does not change until you raise that number yourself.

**If it does not have one, yes - today.** A plugin with no `standard` line is graded against the newest rules the moment they ship, so both rules below already apply to you. Add the line and pick a version:

```jsonc
{ "standard": "0.14" }   // grades you against 0.14's rules, not whatever is newest
```

### See what adopting 0.15 would cost, before you commit

```bash
npx agent-skills-toolkit . --strict
```

That grades you against the newest rules **without changing your pin**. Anything that appears only under `--strict` is something adoption would turn real. Nothing is written; it just tells you.

### The two rules

**1. Declare your workflows.** Every `_workflows/<name>.md` file must be listed in `library.json` under `components.workflows`, and everything listed there must exist on disk.

*Why it matters:* a workflow file you never declared is invisible to whoever installs your plugin - it ships, and nothing loads it. A declared file that does not exist cannot be delivered at all.

**2. A marketplace catalogue must be readable in one piece.** If you ship `.claude-plugin/marketplace.json`, it must parse, it must have a `plugins` array, and its entries must not mix skill-style sources with plugin-style sources.

*Why it matters:* a catalogue that mixes both kinds is claimed entirely by the first tool that reads it, so the other half is examined by nothing and fails silently.

### Also new: your pinned GitHub Actions get checked

If you pin an Action by commit SHA, the `# v1.2.3` comment next to it is the only part a human reads - and the bots that bump the SHA routinely leave that comment stale. We had caught that by eye three times and never once automatically.

```bash
npm run action-pin-watch
```

It resolves every pin and reports where the label disagrees with what the SHA actually points at. **It reports and never rewrites**, because which half is wrong is a judgement call. A pin that is merely *behind* the latest release is reported and **never fails the run** - that is news about someone else's release, not a defect in yours.

This runs on our workflows. **It adds no requirement to your plugin.**

### Also new: three skills for keeping up with the agents

- **`askit-capability-whats-new`** - surveys what Claude Code, Cowork, Codex and the upstream spec shipped since you last looked, and writes a dated record. It decides nothing, and it records a **version** rather than a date, so "everything since 2.1.208" is exact and anyone can re-check it.
- **`askit-capability-gap-analysis`** - takes one of those findings and works out what it means for you. It **proposes** a change and implements none of it.
- Together with the existing **`askit-capability-advisor`** they read as the sequence they are: *what shipped, what it means for us, what we tell an author.*

**Why a survey you run rather than an alarm that fires:** while building this we measured one platform moving through **29 versions inside a single changelog window**, and another carrying **31 entries**. An alarm that fires weekly on entries which almost never matter teaches you to close it unread - and then it is worse than nothing, because its existence looks like assurance.

### A documentation fix worth re-reading

`docs/reference/universal-checks.md` - the page describing the entry-level requirements - **had stopped at `U13`**, missing four checks across two releases. The README always said 34 because that number is machine-checked; the table it pointed at was not. **If you used that page to understand the entry-level bar, read it again.**

### What did not change

**34 checks, same as before.** None added, none removed. Every plugin in our reference set was graded before and after, at its own pin, and **not one changed grade**.

### The part we would rather not print

The catalogue rule graduated against a survey that found **zero real instances** of the problem it prevents. It is preventive, not corrective. We shipped it anyway, because nothing in our plan schedules the growth that would change that answer - so "wait for evidence" would have quietly meant "never". **If catalogues that mix entry kinds turn out to be a real pattern rather than a mistake, that is the thing to tell us.**

The other rule waited a full release for one specific reason: graduating it immediately would have cost a real plugin in our reference set an entire grade, over nine workflows it shipped and had not declared. **That plugin declared all nine the day after we published the decision** - inside the window the decision created. That is what a migration window is for, and it is the first time we watched one work end to end.

## 1.14.0 - 2026-08-16

**Four things the grader was telling you that were not true, and three files it was never looking at.**

### Do you need to do anything?

**No.** Nothing here changes your grade until you raise the `standard` line in your own `library.json`. If you change nothing, nothing changes.

**Unless you have no `standard` line at all** - then you are graded against the newest rules the moment they ship. Add one and pick a version.

**One thing is worth checking even if you do nothing:** if your plugin has an `agents/` folder, read the third section below. It describes files that were shipping and being loaded without anyone noticing.

### Four wrong answers, now fixed

Each of these was the grader reporting a problem that did not exist. **A false alarm is worse than a missed defect** - it costs you time and teaches you to ignore the report.

- **"That workflow doesn't exist"** - when it did. A command saying `maps-to: my-workflow` was reported as pointing at nothing.
- **"That agent file isn't on disk"** - when it was. Honestly declaring `agents/_helper.md` got you told it was missing.
- **"Your description doesn't say when to use it"** - said to descriptions that said exactly that, **in French**. The scorer awarded more than a third of its points for English phrasing.
- **"Your command's description is too weak"** - it would have been, if we had shipped what we planned. We measured first: **0 of 14 commands** in our own reference set would have met the bar we were about to impose. We did not ship it.

### Three files your runtime loads and the grader never read

**Claude Code registers every `.md` file under `agents/`.** Not the ones you declared - every one. A folder `README.md` sitting there becomes a subagent named `README`, with no description and no purpose, silently.

**Check your own `agents/` folder.** If it holds a README, a template, or a scratch file, your plugin is shipping a phantom subagent right now. The grader now reports these; it never did before.

### What deliberately did not change

**Your frontmatter can carry whatever keys you like.** We considered restricting the vocabulary, and measured before deciding: **44.9 percent of 2342 skills** across the ecosystem carry a key our Standard does not name. Restricting would have failed nearly half of everything. We did not.

**A marketplace-level problem will never become a requirement on your plugin.** If two plugins in a catalogue collide on a skill name, neither author can fix it alone - it depends on who they were listed beside. **A requirement you cannot discharge by yourself is not a requirement.**

### How this was checked before shipping

- **Codex was actually run.** `codex-cli 0.144.5` **ingested** the emitted `.codex-plugin/plugin.json` and discovered the skills it points at. Listing is not ingestion, and a test that only checks the file parses has proved nothing.
- **1252 tests**, no failures, on Windows and Linux, on Node 22.12 and 24.
- **Six plugins in our reference set graded before and after every change. No grade moved.**

### Where this release came from

Seven decisions were written and **measured before any code was written**. **Three of those measurements overturned the decision they were testing** - including the command-description bar that would have failed all fourteen of our own commands.

That is the whole method: write down what you intend, measure it against something real, and let the measurement win. Three times out of seven it did.

## 1.13.0 - 2026-08-13

**You are now graded against the ruleset you pinned - in both directions.**

That was already true for a brand-new check: if your `library.json` says `"standard": "0.12"`, a check
introduced at 0.13 was reported as a warning, never a gate failure. It was quietly NOT true for a rule
that already existed and was being made stricter. Those took effect for everyone the day the tooling
shipped them.

It also was not true if you had an `askit.config.json`. Your own per-rule override was applied *after* the
pin, so it beat the pin - which sounds like a feature until you notice it works in the harmful direction
too: a rule you turned up to `error` would gate you on a check that did not exist when you pinned.

Both are fixed. There is now one ceiling, it is computed from the version you declared, and it is applied
last - after your profile, your overrides and your suppressions. If you change nothing, nothing about your
grade changes.

### What this costs you, and when

Nothing, until you raise your own `standard` pin. When you do, four things become effective. The full list
with remediation for each is in
[Adopting Standard 0.13](docs/reference/adopting-standard-0-13.md):

- **`U13`** - every skill directory you ship must be registered in your manifest, and every registered
  skill must exist on disk. This was scheduled for 0.13 when it was introduced at 0.12.
- **`S4`** - a chain declaration written as a string is held to the same bar as one written as an array.
  Also scheduled.
- **`U14`** (new) - an agent shipped inside a plugin may not declare `hooks`, `mcpServers` or
  `permissionMode`. Claude Code refuses these three, in its own words "for security reasons". The field is
  refused rather than ignored, and nothing tells you - so an agent carrying one has configured something
  that is simply not in effect. The toolkit already detected this when grading a catalogue; now it tells
  you when you grade your own plugin, which is how almost everyone runs it.
- **`selfValidation`** - a new optional `library.json` field. You almost certainly want to omit it.

**If you have no `standard` pin at all, none of this protects you.** An unpinned plugin is graded against
the current ruleset immediately, because a plugin that never declared which contract it adopted cannot be
graded against the one it adopted. Adding one line fixes it, and the page above leads with this.

### Two things that can now fail where they passed

Said plainly, because a guarantee whose exceptions are buried is not a guarantee:

- **`--strict` ignores your pin, by definition, and now ignores the ceilings too.** If you run `--strict`
  in your own CI at an older pin, the newly graduated checks will fail there. That is the flag doing what
  it has always said it does.
- **A published verdict can now fail where it passed.** In `published-verdict` mode - the mode for
  publishing a conformance verdict about *someone else's* plugin - a setting the graded subject wrote
  about itself can no longer weaken an objective or vendor-cited finding. Previously such a setting was
  merely clamped up to a warning, which meant turning the mode on could never fail a passing gate. A
  subject can still be *stricter* about itself, and any setting you supply as the grader is honoured in
  full. What changed is that a subject cannot grade itself leniently in the one mode built to publish a
  verdict about it.

### One thing we fixed that was our fault

`gen-index` wrote `Self-validating: node scripts/check.mjs` into every `INDEX.md` it generated - including
for plugins that consume this toolkit rather than vendoring it, and therefore have no such file. That is a
false instruction shipped inside your repository, over your signature. It now writes
`npx agent-skills-toolkit .` unless your `library.json` declares `"selfValidation": "vendored"`.

Regenerating your index is the fix. Until Standard 0.14, an `INDEX.md` that matches the old rendering
exactly is reported as a **warning**, not an error, so you are not gated on a defect we caused.

### How this release was verified

Cutting a release here means running a checklist where every item is a gated check rather than a
reminder. Two of them are worth stating in public, because they are the ones a reader cannot confirm
for themselves.

**The Codex round-trip was run for this tag.** The manifest this toolkit emits was installed into a
throwaway local marketplace against the real `codex` CLI, and the skills were confirmed INGESTED rather
than merely listed - the distinction matters, because a manifest can appear in a listing while the
runtime quietly loads nothing from it. Run against **Codex CLI 0.144.5** on 2026-08-14: passing. The
previously recorded verification was against 0.135.0, so this also re-confirms the emission against a
newer CLI.

**The branch was adversarially reviewed seven times, not once.** Each round reviewed the code the
PREVIOUS round's fixes produced, because that code is otherwise unreviewed - and this project has the
receipts for why that matters: v1.12.0 shipped after a single round and needed v1.12.1 for four more
problems, every one of them inside round-one fix code. The rounds found, among other things, a way to
bypass this release's own new check by putting a restricted field in a file the runtime loads but the
gate was not reading, and a stale count on the front page of the README. Every fix carries a test that
was proved capable of failing before it was trusted.

## 1.12.1 - 2026-08-12

v1.12.0 was reviewed once. This patch exists because we then reviewed **the fixes that review produced**, which nobody had looked at - including one to the check that had just started blocking pull requests.

That second pass found four more problems, all of them in code the first pass caused us to write.

### What was wrong

- **A deliberate exception was excusing more than it should.** One known, documented warning in our starter template is allowed to fail a vendor check. The way that permission was written, if the template ever picked up a *second, unrelated* problem, it would have been waved through too - hiding a defect in the very template every new plugin is created from. The permission is now tied to the specific warning it was granted for.
- **The tool could grade the wrong folder.** Members are found by directory name, so it checks the folder's git remote to confirm it really is your plugin. Two earlier versions of that check could be fooled by a lookalike address, and a folder with no git information at all could quietly beat the correct one. Identity is now compared exactly, a confirmed match always wins over an unconfirmed one, and if identity cannot be established the report says so out loud instead of assuming.
- **A plugin could be mistaken for a catalogue.** The test for "is this a plugin or a list of plugins" was checking too few things, so a plugin that happened to ship only certain component types could have been graded as a catalogue and skipped its own checks entirely.
- **The documentation described the old behaviour.** The rules for what turns a run red were corrected in v1.12.0's code but not in its docs.

### Upgrade

**No action required.** No check was added, removed or tightened; the Standard and the check spine are untouched. If you are not grading a marketplace, nothing here affects you.

## 1.12.0 - 2026-08-12

Until now, grading a marketplace meant running the gate once per plugin and reading six results. This release grades the **catalogue** - and the first thing it did was tell us ours is red.

### The problem it solves

A marketplace of six plugins can report six green grades and still be broken as a marketplace. Three things can only be seen by looking at the members together:

- **Two plugins shipping the same skill name.** Each one is fine on its own. In the union they occupy one name in a shared pool, and which one an agent picks is undefined.
- **A catalogue entry that resolves to nothing.** Every plugin that *did* resolve still grades green, so the summary reads healthy while anyone following that entry receives nothing.
- **A version in the catalogue that disagrees with the plugin's own manifest.** Either the plugin released without its listing moving, or the listing moved past a release that never shipped.

Nothing looked at any of these, because nothing looked at the catalogue.

### How it decides

Every member is graded **at its own declared tier and its own Standard version**, exactly as it would be graded alone. The collection is red if any member fails **its own** claim.

That is the whole rule, and the two things it refuses to do are the point. It never measures a plugin against a bar it did not claim just because a sibling claimed a higher one. And there is no threshold to adjust - no "green if four of six pass" - because a bar you can move until the number looks good is not a bar.

### Being told your own portfolio is red

Running this against our own six-plugin marketplace returns **red**, for two different and equally real reasons. One member declares Gold and earns Silver, its single error caused by a fix we shipped in an earlier release of this very toolkit. Another declares no tier at all and carries 235 errors.

We published the result rather than quietly fixing the rule, and there is now a [public page](https://product-on-purpose.github.io/agent-skills-toolkit/reference/family-registry/) showing it, with the exact command to reproduce every number on it.

### What the report is careful about

- **It tells you which tree it read.** A run grades the checkouts on your machine, not the commits the catalogue pins. So every row shows the pinned commit, the listed version, and the commit actually graded - **even when they agree**. A report that only mentions the pin when something is wrong teaches you to assume nothing is wrong when it stays quiet.
- **It separates "your catalogue is broken" from "your laptop is incomplete."** A dead entry your catalogue points at by name is a defect and fails the run. A plugin you simply have not cloned is not, and the verdict line always says how many of the members it actually covered.
- **It checks that the folder it found is really your plugin.** Members are located by directory name, which is not proof, so it compares the checkout's git remote against the source your catalogue declares. A folder that turns out to be a different repository is skipped rather than graded in your plugin's place. If a checkout has no git information at all, it is still graded, but the report says plainly that it could not confirm what it was looking at.
- **It shows what an old pin is hiding.** Each member's "Standard debt" counts the findings that are only warnings because that plugin targets an older version of the Standard. They become failures the day it updates.

### Also in this release

- Marketplaces can now list plugins from npm packages, from verified archives, and from subdirectories of a repository, and can record the names a plugin previously shipped under so people following an old name can be redirected.
- Plugins that ship subagents get a warning when one declares a setting Claude Code refuses to honor for security reasons, so you find out from a report rather than from the feature silently not working.
### One thing we found and did not ship

Installing our own published package into an empty folder and following our own instructions showed that a generated `INDEX.md` tells plugins which consume this toolkit to run a command only *this* repository has - written into their repository, over their signature.

The one-line fix took minutes. We reverted it, because measuring it showed it would have turned a currently-passing plugin in our own marketplace red, by changing what its index is expected to say. That is a fix worth making in a release that tells everyone to regenerate, and this release promises the opposite: that nothing you are graded by moves. It is queued for the next release, which carries a Standard update and a migration step anyway.

We are recording it here rather than quietly holding it, because the reasoning that nearly shipped it was wrong in a specific and instructive way: we assumed every affected plugin was already failing that check for an older reason. One measurement showed otherwise.

### Upgrade

**No action required, and nothing you are graded by has changed.** No check was added, removed or tightened; the Standard is untouched at 0.12 and the check spine is unchanged at 30. Everything new here is a capability, available when you point the tool at a catalogue instead of a plugin.

## 1.11.1 - 2026-08-11

A one-line story: v1.11.0 shipped a test that could not run in the shell most Windows users are sitting in, and because that test runs before publishing, it made publishing impossible.

### What was wrong

The test suite includes one test that runs the GitHub Action's real shell script, to prove the Action does what its documentation claims. It launched that script by asking the operating system for "bash".

On Windows, what you get back depends on where you asked from. From Git Bash you get Git's bash, which sees the same files Windows does. From PowerShell you get the Windows Subsystem for Linux, which is a different operating system with a different filesystem, and which deliberately does not receive the environment variables the test had just set. The script therefore tried to write to a path that resolved to the root of a Linux install, was refused, and died before producing output.

Seven tests then failed with a message about a missing tier value, which looks like a grading bug and is not one. That misdirection cost more time than the defect itself, so it is fixed too: if the script dies early, the test now says so, and shows the shell it used and what that shell printed.

### Why it matters more than a broken test

The publish step runs the test suite first, on purpose, so a broken build cannot reach the registry. That guard worked exactly as designed. It just fired on a defective test rather than a defective package, and the effect was that **the project could not be published from the default Windows shell at all**.

### The part worth keeping

**No amount of CI would have caught this.** Every Linux build machine has a real `bash`, so the test passes there forever. It surfaced because a person on Windows ran the published instructions in their own terminal and pasted what happened.

That is the same lesson this project keeps relearning in different clothes: an instruction is not verified until somebody runs it from where the reader will be standing.

### What changed

The test now looks for a specific, known-good bash rather than asking the system for whatever is first on the path, and it explicitly refuses the Windows Subsystem for Linux launcher instead of quietly using it. If it cannot find a suitable shell at all it fails loudly, because a test that silently skips when it cannot run is worse than one that fails: it reports success while checking nothing.

Every other test that starts a subprocess was checked. This was the only one making that assumption.

### Upgrade

**No action required.** Nothing that grades your plugin changed, no check moved, and the Standard is untouched. This affects only people running this project's own test suite on Windows.

## 1.11.0 - 2026-08-11

Until now this toolkit graded plugins and the grade stayed here. You could clone the repository and run it; that was the whole distribution story. This release is about making the grade something you can actually reach, use in CI, and point at.

### What you can do now that you could not before

- **Run the gate without installing anything permanent.** `npx agent-skills-toolkit /path/to/your-plugin` grades a plugin and exits non-zero if it fails. We proved this the awkward way rather than the convenient way: the package was built, installed into an empty directory on a machine with no copy of this project, pointed at a plugin somewhere else entirely, and run. That is the only way to find out whether the thing you shipped actually contains what it needs.

- **Put findings where your tools already look.** The gate now emits SARIF, so results appear in the GitHub Security tab, and GitHub Actions annotations, so they appear inline on the diff of a pull request. There is also plain `--json` if you want to do something else with them.

- **Add it to a workflow in a few lines.** There is a published Action. It takes the path, the profile and whether to fail the build, and it hands back the earned tier and the counts so you can branch on them.

- **See the grade without trusting a hand-typed badge.** The tier badge is now generated in CI and states what it graded: the tier, the commit, the Standard version, and the date. The previous badge was typed by a human, and this project's own front-page claims quietly went stale for two releases before anyone noticed. A badge that can go stale is worse than no badge, because it is wrong with a machine's authority behind it.

### Two things worth knowing about how this was built

**Provenance is now visible everywhere.** Every finding says whether the rule behind it is an objective fact, something a vendor documents, or this project's own opinion. That distinction was computed internally for a long time and never shown to you. It matters because "30 checks passed" means something quite different depending on how many of those thirty are simply our preferences, and you are entitled to filter to the portable ones.

**Nothing here changes what passes or fails.** Every output added is a re-serialization of what the gate already worked out. No plugin's tier moves, no exit code changes. Where we could not fill a field honestly we left it out: findings mostly do not carry line numbers yet, so SARIF points at a file rather than inventing a line. A tool whose whole value is that it does not guess should not guess.

### For anyone building on the Standard

The scaffold now produces a plugin the vendor's own validator recognizes, which it did not before. There is one honest wrinkle: `claude plugin validate --strict` wants an author, and a blank template genuinely has no author to name. So the raw template warns, permanently and correctly, while a plugin you scaffold through the interview supplies a real one and passes. We considered writing `"author": "REPLACE - your name"` to make the warning go away and decided against it, because a placeholder that satisfies a checker is exactly the kind of thing this toolkit penalizes other people for.

There is also a new parity harness that runs the vendors' own validators against this repository on every build. It checks the **parsed results**, not just whether the validators exited cleanly, because we recently shipped a defect where a validator said "valid" while quietly corrupting a field it never inspected. It is report-only for now: it has only ever run locally, and a check that has never executed in real CI has not earned the right to block anyone yet.

### Upgrade

**No action required.** Nothing that grades your plugin changed.

To try the new install path:

```bash
npx agent-skills-toolkit /path/to/your-plugin
```

Note that this requires the package to be published to npm, which is a separate manual step the maintainer takes; until then, the GitHub Action works regardless, because it runs this repository's code at a pinned commit rather than installing from a registry.

## 1.10.1 - 2026-08-11

A patch that ships no new capability. Everything in it is the toolkit correcting a claim it was making about itself, and then arranging for a machine to catch that claim next time.

### What changed

- **Two fixes that were already merged finally reach you.** The previous release changed how `INDEX.md` is generated, which puts any plugin with a previously-generated index into a `G4` drift error on upgrade, and it shipped without an upgrade note explaining that. The instruction telling you how to fix it then pointed at a command you do not have, because nothing installs the generators into your plugin. Both were repaired weeks ago and sat unreleased. A fix nobody can install is not a fix.

- **Our own fix from the last release was incomplete, and the incomplete version was worse.** We had moved the delegation-chain declaration in two skills out of a frontmatter field the specification does not allow and into the `metadata` namespace, which it does. That stopped the specification's validator rejecting them. It also introduced a quieter problem: the specification defines `metadata` values as strings, and its reference implementation does not reject a non-string, it silently rewrites one. Our list came back as a string containing a printed list. The validator kept reporting "Valid skill" the whole time, because it never looks inside `metadata` at all. We traded a loud failure for a silent one. The declaration is now a plain comma-separated string that survives the round trip unchanged, and the check that reads it accepts the old shapes too, so nothing you have written stops working.

  Worth taking from this if you write skills: **a validator passing is weaker evidence than it looks.** Ours passed 24 of 24 while carrying corrupted data, because nothing in the validation path inspected the field.

- **A path you typed is now normalized before it is used.** Every command-line entry point took a filesystem path and used it as given. Our own troubleshooting page told you to work around this by remembering to use forward slashes. The workaround is gone. The normalization is deliberately applied only where the platform makes a backslash a separator, because on Linux and macOS a backslash is a legal character in a filename and rewriting it there would be the same bug pointed the other way. A Windows CI job now runs the full suite and the gate on every change, so this is checked rather than reasoned about.

- **Three claims the repository made about itself are now machine-checked.** Our release checklist has always said the README's status must match the declared version, and only the badge was ever compared, so the version written in the prose beside it went unchecked. That is now checked, along with the skill count and the number of checks in the spine, all read from the repository rather than from a second list somebody has to update. The internal status document, which describes itself as the single live source of truth, had grown into a 151-line log that at one point described already-shipped work as outstanding; it is rewritten to 104 lines of current state.

- **The upstream specification moved, and we looked properly.** Our watcher flagged a change to the `metadata` field as material. Reading the actual diff showed the upstream had copied a sentence into a summary table from its own prose a few paragraphs down, where it had been all along. Nothing upstream requires changed. We re-pinned and changed no rule. The finding that mattered came from investigating it: our own skills had been violating that already-published sentence.

### Why this is a patch release

Nothing that grades your plugin changed. The spine stays at 30 checks and the Standard stays at v0.12. No check was added or removed, and **no plugin's tier or exit code moves because of anything here.**

There is one behavioral change in a check, and it is deliberately scheduled rather than immediate. A delegation chain written as a single string used to be read as no declaration at all, so the chain-contract check could not see it. It can now. That means the check can newly fire on a plugin it was previously blind to, which would be a tightening, and a patch release is the wrong place to tighten anything. So findings that come from a **string-shaped** declaration are **warnings** in this release and become errors at Standard 0.13. Declarations written as a list keep the behavior they have always had. If you get a new warning here, you have until the next Standard minor to add the contract entry, and nothing about your tier changes in the meantime.

This was caught by a pre-release adversarial review, not by us. The plan for this release asserted that no third-party verdict would move while the implementation carried an exception to that, and nobody noticed until an outside pass read both.

### Upgrade

**No action required.** Nothing here breaks an existing plugin.

**One thing worth checking if you declare a delegation chain.** If you copied our earlier guidance and wrote it as a YAML list under `metadata`:

```yaml
metadata:
  chain:
    - some-subagent
    - another-subagent
```

that still works with this toolkit, and we intend to keep reading it. But any tool that parses your skill through the agentskills.io reference implementation will silently turn that list into a string containing a printed list, because the specification defines `metadata` values as strings. If you care about how your skill reads to other tools, write it as:

```yaml
metadata:
  chain: some-subagent, another-subagent
```

You can confirm the difference yourself without taking our word for it:

```bash
uvx --from skills-ref python -c "from skills_ref.parser import parse_frontmatter; import pathlib; md,_ = parse_frontmatter(pathlib.Path('skills/your-skill/SKILL.md').read_text(encoding='utf-8')); print(repr(md['metadata']))"
```

**If you are still carrying the `G4` index drift from v1.10.0**, that upgrade note is in the 1.10.0 entry below and is unchanged.

## 1.10.0 - 2026-08-07

The release where the grader got graded. `critique-skills` was the first plugin built against this Standard from scratch, and being on the receiving end of it found three defects in this toolkit that no amount of self-validation had surfaced.

### What changed

- **The grader was wrong about Python projects.** Its list of directories to ignore covered the Node ecosystem and nothing else, so it walked into Python bytecode caches and reported them as missing documentation. Three of one plugin's five outstanding findings were this, with no action the plugin could take: you cannot document a folder that appears and disappears as tests run. The list now covers both ecosystems and is grouped by category, so the next gap is visible rather than latent.
- **The index generator described this toolkit instead of the plugin it was indexing.** Two sections of every generated `INDEX.md` were fixed text listing files that exist here, emitted verbatim into other people's repositories. One plugin's index linked seven files that did not exist. The failure hid itself: the drift check compares an index against the same generator that wrote it, so wrong-but-consistent passed forever, and a plugin that corrected its own index was then reported as drifted for being right. Both sections now list only what is actually on disk, and a plugin that has everything renders byte-identically to before.
- **A rule of ours was creating a real defect in every plugin that followed it.** We required a README in the `agents/` folder. Claude Code treats every markdown file in that folder as a subagent definition, so the README was silently registering as a subagent with no name and no description. We verified it by asking a running Claude Code what subagents it could see. Two plugins had shipped one, including this one. The rule is withdrawn.

  That last one had already happened once. Our own records show a folder README becoming "a bogus subagent" during earlier work, fixed by teaching *our* tooling to ignore it. That fixed our idea of what an agent is and left the actual runtime's untouched. The runtime is the one that ships.

- **A working practice for running more than one plugin.** New page, [Manage several plugins and a marketplace](https://product-on-purpose.github.io/agent-skills-toolkit/how-to/manage-multiple-plugins/): where the Standard is authoritative and where it is not, how to grade a whole catalogue today, how a re-pin works end to end, and which parts are still manual.
- **The toolkit now states what it cannot do.** New page collecting, with evidence, every limit worth knowing before trusting a grade: the gate checks structure and never content, the advisory layer is measured rather than guaranteed, and several checks have documented blind spots. Each limit is labelled deliberate, tracked, or not-built, so you can tell which ones will change.

### Why this is a minor release

Two checks changed what they require, which is a behaviour change for anyone grading against them, and a plugin previously reported as failing may now pass. Nothing that passed before newly fails. The spine stays 30 checks and the Standard stays v0.12.

### Upgrade

**If your plugin has an `INDEX.md` generated by an earlier version, expect one new `G4` error, and regenerate.**

This is the migration consequence of the index-generator fix above. The old generator wrote two boilerplate sections describing *this toolkit's* layout into every plugin it indexed. If yours does not ship a `.codex-plugin/`, a `templates/`, a `STANDARD.md`, or a `docs/internal/`, your index has been linking files you do not have. The new generator lists only what is on disk, so your committed index and the generator now disagree, and `G4` says so.

Regenerate, review the diff, commit:

```bash
node /path/to/agent-skills-toolkit/scripts/generators/gen-index.mjs /path/to/your-plugin --write
```

The plugin root is a positional argument, not a flag, and nothing installs the generators into your repository, so run them from wherever the toolkit is checked out. On Windows use forward slashes.

Three things worth knowing before you treat this as a regression:

- **The error is the fix working, not breaking.** The old drift check compared your index against the same generator that wrote it, so a wrong index passed every check forever. This is the first release in which the check can see the difference.
- **The diff will be small and subtractive.** Regenerating removes dangling entries and changes nothing else. A worked example: one plugin in our own marketplace had exactly four dangling paths, and regenerating removed two lines.
- **If your plugin ships every artifact, nothing changes.** The new output is byte-identical to the old fixed text in that case, and you will see no drift.

A plugin that declares `tier: advanced` and does not regenerate will **fail its own declared tier**, because `G4` is a Gold error. One member of our own marketplace is in exactly that state as of this writing, which is how the consequence was found.

The full `G4` procedure, including the diff-before-write form, is in [Troubleshoot the gate](https://product-on-purpose.github.io/agent-skills-toolkit/how-to/troubleshoot-the-gate/).

## 1.9.0 - 2026-07-27

Two ways of catching the same mistake: a rule that exists and quietly is not applied everywhere it should be.

### What changed

- **The toolkit can now tell when the industry spec has moved.** Its own rulebook contained a line saying "when the wider spec changes, we must keep up" - and nothing did that, because no record existed of which version we were written against. There is now. It watches the spec, tells you what changed and which of your checks it touches, and drafts a decision record for you. It never edits anything itself, which matters: the rules are only allowed to change through a recorded decision, and a tool quietly rewriting them would destroy the thing that makes a grade mean anything.
- **It is honest about what it cannot do.** It reliably detects that something changed and where. It refuses to judge whether a prose change is *important*, because that is a human call. The worked example replays a real spec change that a simpler tool would have missed entirely, then declines to classify it.
- **Every decision record now names what implements it.** Three separate bugs this week came from the same shape: a rule was written down, applied in one place, and forgotten in the second place that needed it. Decisions now list the exact files, found by searching rather than remembering.
- **That change found a bug on its first use.** Applied to yesterday's decision about a report that could claim a grade nobody earned, it found four more places the fix had missed. Those are fixed too.

### Upgrade

No action required, and nothing that passed before newly fails.

## 1.8.0 - 2026-07-26

Deep builders, measured advisory. Two things: the builders learn to teach, and the AI review layer stops being an impression and becomes a number.

### What changed

- **Every builder now ships working examples. Before this release, none did.** The toolkit has thirteen skills that draft components for you, and between all of them there was not one worked example to learn from - only empty shapes. Now the four hardest ship three good examples plus one deliberately wrong one each, and the rest ship one apiece. Twenty-five in total, and every runnable one was actually executed during review rather than merely written.
- **The four hardest builders explain the judgement calls.** Their reference notes were 22 to 41 lines of shape. They are now real guides: what works, what goes wrong, and why the rule exists. One example: a recurring score of 0.65 that had puzzled five separate corpora turns out to be the exact arithmetic signature of a description that says what it does *or* when to use it, but not both.
- **Two templates that pointed at files which have never existed are fixed.** One of them is kept, deliberately, as the teaching example of that exact mistake.
- **We can now measure whether the AI review layer is any good.** A test plugin carries nine known flaws plus three deliberate traps that are *not* flaws, and a scorer grades a review against it. The central rule: a confident wrong answer counts as both a false alarm and a miss, so it scores worse than saying nothing. An honest "something looks off here, I am not sure" costs less. Confidently inventing a correction is the most expensive thing a reviewer can do, which is exactly right.
- **Authoring costs are now measured rather than guessed**, with the caveats printed beside the numbers.
- **A report that could claim a grade nobody earned is fixed.** If a plugin had not declared a quality tier, the generated report would quietly fill in the tier it happened to score and announce that the plugin "declares" it. On one real library the report said "10 of 10 satisfied" while the same files, checked the other way, produced seven failures - and the report's own data contained all seven. The terminal had been telling the truth the whole time; only the shareable document was wrong.

### Upgrade

No action required, and nothing that passed before newly fails.

## 1.7.0 - 2026-07-26

Trust and craft. Two kinds of work: making the things the toolkit already says about itself actually true, and teaching it to judge quality rather than only conformance. Nothing here changes what conformance requires: the spine stays 30 checks and the Standard stays v0.12.

### What changed

- **The front page is true, and cannot quietly go stale again.** The README advertised version 1.2.0 and 29 checks; the real values were three releases newer. Fixed, and a check now runs on every build that fails if the badge and the manifest ever disagree. A number nobody guards is a number that drifts.
- **The skill builder learned to review craft, not just rules.** Passing the gate means a skill is well-formed. It does not mean the skill is a good teacher. After your skill is clean, the builder can now offer a second opinion against a written rubric: is the trigger clear, are the examples real, is it the right length. Three things make it safe to accept. It is only ever offered once the gate is already clean, so it can never become a way around a failure. Its suggestions are split in two, and only a closed list of mechanical fixes (a broken link, a formatting repair, a missing bookkeeping field) can be applied, only with your explicit say-so; anything touching instructions or meaning is reported and never edited. And it cannot change your grade, by construction.
- **Grading a corpus is one command.** The loop we use to improve the toolkit by grading real third-party libraries used to be run by hand. It is now `npm run eval-run`, against a pinned list of targets, and it refuses loudly rather than guessing: a checkout that has drifted from its pin, an empty directory, or a tree with uncommitted changes all stop the run before anything is graded. The old failure it closes is a real one from this project's history, where a mistyped path made the grader score an empty folder and report a clean pass.
- **Reports no longer overstate a pass.** If your plugin has no diagrams, the diagram check now reads "not applicable" rather than "passed". Passing a check you never exercised is not the same as passing it, and the report now says which is which.
- **CI grew up.** Dependency updates arrive automatically, security advisories block a merge instead of waiting to be noticed, both the oldest and newest supported Node versions are actually tested rather than merely claimed, third-party build actions are pinned to exact commits, and static security analysis runs on every change.

### The security fixes worth naming

Turning on static analysis found two real high-severity defects the same day, in code written independently. Both were the same mistake: text was escaped for one dangerous character but not for the character that escapes it, so a crafted value could break out of a table cell in a generated report. Both paths carried AI-written content, so both were genuinely reachable. Both are fixed with tests that fail against the old code.

### Upgrade

No action required, and nothing that passed before newly fails.

## 1.6.1 - 2026-07-25

The trust patch. We pointed the toolkit at five real plugin repositories it had never seen, then checked every finding by hand. It found roughly fifty genuinely broken things - and it also cried wolf. This release fixes the crying wolf.

### What changed

- **Valid diagrams are no longer failed.** The diagram checker was reading two pieces of legitimate Mermaid notation as broken brackets: the async message arrows in sequence diagrams (`-)`), and the crow's-foot cardinality in entity-relationship diagrams (`||--o{`). Across the five audited repositories, **11 of the 14 diagram errors it reported were its own fault**. They are gone, and the three real ones remain. The fix is scoped per diagram type, so a genuinely unbalanced bracket - in any diagram, including those two - still fails.
- **Template files are no longer punished for being templates.** A link pointing at a placeholder your generator fills in later (`{{docs_path}}/guide.md`, `{release-url}`) is not a broken link, and is no longer reported as one.
- **The report no longer looks like it contradicts itself.** If your plugin declares Bronze, the gate may still list Silver and Gold findings for information. Those used to print as a wall of `[error]` lines directly above a line reading "0 error(s)", which read as a contradiction to every person who saw it. They now sit under a heading that says plainly they cannot affect your grade.
- **Latent standard debt is now stated, not hidden.** If you pin an older version of the Standard, the gate used to tell you "no blockers detected" while quietly holding back findings that would all fail the moment you re-pinned. One repository we graded had 122 of them. You now get a single line telling you the count and the version at which they come due.

### Upgrade

No action required, and nothing that passed before will newly fail. If you use Mermaid sequence or ER diagrams, or ship template files, expect your error count to go down.

## 1.6.0 - 2026-06-14

Manifest completeness, made actionable. The Standard grows for the first time since the v0.11 relaxation - and it does so without breaking anyone.

### What changed

- **A new check catches plugins that ship skills they never listed.** If your plugin has a skill folder on disk that is missing from your catalog (your `library.json` components, or your marketplace listing), that skill is invisible to anyone installing it. The new `U13` (`skill-registration`) check finds exactly that - a real library we graded ships 49 skills but lists only 47. It is portable (it grades any plugin, not just askit's) and it names the skills that are missing.
- **The Standard moves to v0.12, and nobody's build breaks.** `U13` is the first check to use the toolkit's warn-for-one-minor policy: it ships as a warning for this version (it surfaces the problem but never fails your gate) and only becomes a hard error one version later. You get a migration window for free.
- **Every evaluation report now explains itself.** A new per-check glossary lists what each check verifies in plain language - including the ones that passed - so you can act on a grade without having read the Standard. The foundational Bronze checks also get the dedicated reference page the higher tiers already had.
- **Reports are readable on a phone.** The report layout now adapts below 600px instead of crowding.

### Upgrade

No action required. A plugin that pins Standard v0.11 keeps grading exactly as before; the new check surfaces as a warning until you re-pin to v0.12. Re-pin when you are ready to register every skill you ship.

## 1.5.2 - 2026-06-12

The eval-run patch. Every change in this release came out of pointing the toolkit's own evaluation layer at real third-party skills and plugins, recording what each run taught us, and fixing what was verified against ground truth. Nothing changes for a plugin graded the default way: the spine stays **29 checks**, the Standard stays **v0.11**, and the toolkit still self-grades Gold.

### What changed

- **The description scorer (U5) grades descriptions, not vocabulary.** Measured on five real corpora, strong skill descriptions were piling up cosmetic warnings because the scorer only recognized its own 12-verb word list. Recalibrated against the recorded corpus: warnings drop 98 to 18, and the survivors are the intended catch (descriptions with no real trigger clause). Unfinished placeholder descriptions ("TODO: ...") now score low instead of high.
- **Grading a single skill under `--profile plain-plugin` actually works now.** The flag was accepted and then silently ignored in component scope, so a third-party skill was still held to the askit house conventions. It is now resolved exactly like plugin scope, the report records the active profile, and a file-scoped waiver in a skill-level `askit.config.json` is honored end to end (including the exit code).
- **What an evaluation costs is now measured, not estimated.** The token-usage dossier carries eleven measured advisory runs (roughly 33k-103k tokens each, driven by target size more than model tier) and the honest model-tier lesson from running three models on the same target: a budget model's "verified" is not verification.
- **Report tables scroll instead of crushing on narrow screens**, and the AI-review delegates' documentation now matches how they really run (including the documented fallback for targets that ship no eval-set - which today is all of them).

### Upgrade

Already installed? Update from the marketplace as usual. Expect fewer U5 warnings on well-written descriptions, and `--profile` to behave on single-skill targets; pass/fail verdicts do not move.

## 1.5.1 - 2026-06-10

A calibration patch from a second round of grading real third-party plugins. The gate was pointed at the official Anthropic plugin set and four community marketplaces, and a handful of cases where it flagged well-built plugins on authoring convention rather than real defects were fixed. Nothing changes for a plugin graded the default way: the spine stays **29 checks** and the Standard stays **v0.11**, and the toolkit still self-grades Gold.

### What changed

- **Grading a third-party plugin is quieter and more honest.** Four calibrations remove systematic false positives when you grade a plugin you do not own: a name used as a display label or a namespaced command is no longer double-flagged, a managed connector is a warning rather than a blocking error, and a link or a Mermaid diagram shown as an example (inside code, a template slot, or an HTML comment) is no longer treated as a live, broken reference. Real defects - a genuinely dangling link, a malformed live diagram, a name that should match its directory under the strict ladder - still fail.
- **A new token-usage dossier.** A reference page (`docs/reference/token-usage-estimates.md`) explains what an evaluation costs in tokens. The short version: the grade and the rendered report are **free** (the gate runs no model), and only the optional AI review and authoring use a model, where your choice of model and effort trades off against advice quality without ever changing the grade.
- **A verified competitive comparison.** A public page and a primary-source-verified research corpus position the toolkit against other skill and plugin builders and validators.

### Upgrade

Already installed? Update from the marketplace as usual. Nothing breaks: a plugin graded the default way scores exactly as before, and the new grading behavior applies under the opt-in `--profile plain-plugin`.

## 1.5.0 - 2026-06-09

The outward-grading release. The toolkit's gate was built to grade other people's plugins, but pointed at a real third-party plugin it buried the genuine defects under its own house scaffolding. This release fixes that, so you can grade a plugin you do not own and get a short, credible list of real issues. No requirement changes: the spine stays **29 checks** and the Standard stays **v0.11**, and a plugin graded the default way scores exactly as before.

### What is new

- **Grade a third-party plugin in one flag.** `node scripts/check.mjs <path> --profile plain-plugin` (also on `evaluate.mjs`) grades a plugin you do not own on portable defects only, without writing a config file into its tree. Pointed at Anthropic's own skills library, the result drops from 23 findings to one (a real description over the spec cap) instead of a wall of "missing the askit scaffolding" noise.
- **The grader stops dinging house conventions as defects.** Two checks that fired on well-built official plugins on taste rather than correctness - requiring a root `AGENTS.md` (U2) and an automated description score (U5) - are reclassified as askit house conventions (ADR 0029). They still apply when you grade against the full askit ladder, but no longer count against a plain third-party plugin or a published verdict.

### Upgrade

Already installed? Update from the marketplace as usual. Nothing breaks: a plugin graded the default way scores exactly as before, and the new behavior is opt-in via `--profile`.

## 1.4.1 - 2026-06-09

A hardening patch over v1.4.0. A Codex adversarial review of the new report renderer surfaced three edge cases on the advisory and migration paths; all three are fixed. Nothing changes for normal use: same commands, same output, same verdict.

### What changed

- A malformed advisory file (one missing its findings or cases) now renders a clean report instead of erroring.
- The Markdown report escapes raw HTML from every part of an advisory (model name, finding text, insights, and summary), so an untrusted advisory file cannot inject markup into a `.md`.
- An unknown `--target-tier` is rejected with a clear error instead of silently producing an empty migration plan.

### Upgrade

Already installed? Update from the marketplace as usual. This is a pure hardening patch: no behavior change for valid input.

## 1.4.0 - 2026-06-09

The designed evaluation report. Until now an evaluation lived in a terminal or a JSON blob; now `agent-skills-toolkit` renders it as a polished, self-contained HTML page, or a Markdown twin for PR review, so you can hand a non-engineer a verdict they can read and act on. No requirement changes: the spine stays **29 checks** and the Standard stays **v0.11**.

### What is new

- **A designed report in one command.** `node scripts/evaluate.mjs <path> --format=html --out report.html` produces a self-contained, on-brand page: a verdict masthead, a status matrix, a per-requirement evidence ledger, exactly what blocks the next tier, and a copy-paste prompt to fix each gap. `--format=md` gives a Markdown twin. It opens offline, has a print / Save-PDF button, and hides nothing behind tabs.
- **Five report types, one renderer.** Beyond the conformance report, `--report=migration` renders a staged Bronze-to-Gold plan, `--report=release` a deterministic go / no-go readiness check, and `--report=review` / `--report=behavioral` render advisory (model-judged) layers beside the verdict. They all render from the one deterministic object, so the Markdown, HTML, JSON, and terminal never disagree.
- **The verdict stays the gate's.** The HTML and Markdown are presentation only: they add no judgment, and the advisory layers are clearly labeled and stamped with their model, never moving the grade. See `docs/reference/evaluation-reports.md`.

### Upgrade

Already installed? Update from the marketplace as usual. Nothing breaks: the terminal and `--json` output are unchanged, and the report formats are new opt-in flags.

## 1.3.0 - 2026-06-06

The gate-evolution release. The deterministic gate gets two upgrades that make it legitimate to point at other people's plugins: it now honors the Standard version a plugin pins, and it is configurable like a real linter. No new requirement is added, so the spine stays **29 checks** and the Standard stays **v0.11**, and a plugin with no config grades exactly as before.

### What is new

- **The gate honors your pinned Standard (ADR 0027).** Every check records the Standard version it was introduced at, and the gate reads `library.json.standard`. A plugin pinned to an older Standard is graded against the ruleset it actually adopted: a requirement added after your pinned version shows up as a `warn`, never a build-failing error, until you raise your pin. The Standard can now evolve without silently breaking downstream plugins.
- **Configure how the gate grades, without forking it.** An optional `askit.config.json` lets you turn a rule down or off, grade against a lighter `plain-plugin` profile (the portable, vendor-grounded checks only, instead of the full askit library ladder), or durably waive a known finding with a recorded reason. Every check is tagged by provenance, so the report separates "real issues" (objective defects and vendor-backed rules) from "profile conformance" (askit conventions you may not have opted into). See `docs/reference/gate-config.md`.
- **Tamper-proof published verdicts.** When the toolkit grades and publishes a verdict about someone else's plugin (`--mode published-verdict`), a subject cannot disable an objective check to dodge it: such a finding is surfaced as a warning with a notice, never silently dropped.

### Upgrade

Already installed? Update from the marketplace as usual. Nothing breaks: with no `askit.config.json` and a current pin, your gate result is identical to 1.2.0. The new behavior is opt-in (a config file) or only matters for older pins.

## 1.2.0 - 2026-06-06

A scope correction. The `U10` no-em-dash / no-en-dash check is retired from the conformance spine: it was a stylistic house preference with no portability or vendor basis (agentskills.io, Claude Code, and Codex impose no such rule), so grading other people's plugins against it was outside what a skill and plugin standard should decide. The spine is now **29 checks** (`U1-U9`, `U11-U12`, `S1-S8`, `G1-G10`) and the Standard moves to **v0.11**.

### What changed

- **`U10` (no-dashes) is gone from the gate.** Your plugin is no longer flagged for em-dashes or en-dashes. If you want a dash-free house style for yourself, the toolkit still ships an opt-in `PreToolUse` hook in `hooks/` you can adopt; it is no longer imposed on anything the gate grades.
- **Standard v0.11, a 29-check spine.** This is a relaxation: every plugin that passed before still passes, and nothing newly fails.
- **A refined report sample.** A Command Dashboard v2 evaluation-report template with cleaner typography and wrapping.

### Upgrade

Already installed? Update from the marketplace as usual; nothing breaks, and re-running the gate can only remove findings (the retired `U10`), never add them.

## 1.1.0 - 2026-06-03

The documentation-depth release. `agent-skills-toolkit` now grades a plugin's documentation as rigorously as its code, and the toolkit proves it on itself: a dual-audience Diataxis docs set, a generated docs site, folder-by-folder and file-by-file self-documentation, and **Standard v0.10**.

### What is new

- **Five new checks, a 30-check spine.** The deterministic gate grows from 25 to **30 checks** (`U1-U12` + `S1-S8` + `G1-G10`): `mermaid-valid` (Bronze - every diagram is structurally valid), and at Gold `docs-frontmatter`, `folder-readme` (every folder's README inventory matches its contents), `source-doc` (every source file carries a four-field header docblock), and `docs-presence` (the Diataxis quadrants are non-empty, every decision record has a TL;DR, and the architecture overview links its detail).
- **A real documentation site.** The Astro Starlight site is now a generated view of the repository's public docs, with a curated landing on top - so the docs you read on GitHub and the docs you browse on the web never drift apart.
- **The full Diataxis set.** Tutorials, how-to guides, reference, and explanation, each with a typed audience and level, plus a quickstart, glossary, FAQ, and troubleshooting.
- **A demonstrative hook.** The toolkit ships a portable `PreToolUse` no-dash guard, so the Gold "hooks are documented" check grades a real hook instead of passing on an empty surface.
- **Standard v0.10.** The Standard adds the five new requirements and pins the docs frontmatter taxonomy.

### Upgrade

Already installed? Update from the marketplace as usual; nothing in your plugin breaks. If you run the gate, note the spine is now 30 checks and a Gold plugin is expected to carry the documentation surface above (each new Gold check is conditional - it only binds once you have the thing it grades).

## 1.0.0 - 2026-06-02

The first Gold-tagged release, and the one that makes the toolkit **installable**. `agent-skills-toolkit` is now a plugin you can add from the `product-on-purpose` marketplace, and it self-validates at the Gold (Advanced) tier - it passes its own Bronze, Silver, and Gold checks (G1-G7) in CI, a self-proving example of the Standard it defines.

### Install

```bash
# Add the marketplace once (by repo path)
/plugin marketplace add product-on-purpose/agent-plugins

# Install the toolkit (by marketplace identity)
/plugin install agent-skills-toolkit@product-on-purpose
```

### What you can do

- **Start a plugin** from a single skill (`askit-build-skill`) or from scratch (`askit-init-plugin`), stand up a marketplace (`askit-init-marketplace`), or bring an existing skills repo to the Standard with a staged plan (`askit-migrate`).
- **Grow it** with every component type - subagents, slash commands, MCP servers, hooks, workflows, chain contracts, output styles, status lines, settings - through the `askit-build-*` authoring family, emitted in the right format for each agent.
- **Govern it** over its lifetime with `askit-backlog`, `askit-decision`, `askit-release`, `askit-deprecate`, and `askit-template-manager`.
- **Grade any plugin** against the Advanced Skill Library Standard and see the exact tier it earns with a burndown to the next: `node scripts/check.mjs`, or the `askit-evaluate` skill for a richer report.
- **Level up** by climbing Bronze to Silver to Gold; the tier report names exactly what blocks the next rung.

### Highlights

- The full v1 builder catalog: 23 skills plus 7 Claude-only delegate subagents and 2 commands.
- A 26-check deterministic validation spine (Bronze `U1-U11`, Silver `S1-S8`, Gold `G1-G7`) that runs in CI with no model in the loop, so the grade is trustworthy. Judgment-based evaluation sits beside the gate as opt-in evidence, never inside it.
- Genuinely cross-agent (Claude Code and Codex) from one canonical `library.json`, with the native per-agent manifests generated from it so the two never drift.
- A live documentation site with brand-colored diagrams and a CI link-integrity guard, so no browser-broken link or silently dropped page ever ships.
- Adopts the v0.9 Standard (runner Node baseline `>=22.12.0`) in `library.json`, and ships standardized release CI: a tag push mints this release behind a version-consistency guard.

This release repositions the README around the plugin lifecycle - start, grow, govern, and level up an advanced cross-agent plugin - and makes the tier model scannable. It carries forward everything since `v0.2.0`: the full catalog, the Gold self-conformance gate, and full Astro site conformance.
