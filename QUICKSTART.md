# Quick start

From zero to a checked plugin in a few minutes. Install the toolkit, check a plugin, then start a new plugin or bring an existing skills repo to the Standard.

New here? Read [What it is](README.md#what-it-is) in the README first. For the full normative rules, see [`STANDARD.md`](STANDARD.md).

## 1. Install

The toolkit installs on Claude Code and Codex - it ships both native manifests. You **add** the marketplace by its repo path, then **install** by the marketplace identity (`@product-on-purpose`): the path is the address, the identity is the brand.

```bash
# Add the marketplace once (by repo path)
/plugin marketplace add product-on-purpose/agent-plugins

# Install the toolkit (by marketplace identity)
/plugin install agent-skills-toolkit@product-on-purpose
```

## 2. Check a plugin

The check says whether a plugin passes, and lists what to fix. By default it runs the 13 core rules, which ask whether the plugin works. You can add any of the 22 house rules ([the rules](docs/reference/rules.md)). There are three ways to run it, and all three run the same checks.

**From a terminal, with nothing installed.** The gate is published to npm, so this works on any plugin directory right now, including one you have not touched yet:

```bash
npx agent-skills-toolkit .                     # check the plugin in this directory
npx agent-skills-toolkit /path/to/your-plugin  # or one somewhere else
```

**Ask your agent.** Invoke the `askit-evaluate` skill - run the `/askit-evaluate` command, or just say "check this plugin against the Standard." It runs the deterministic core and presents the result, the rules that ran, and what to fix.

**From a clone.** With this repository checked out, the scripts run directly - this is the form CI and pre-commit hooks use. Anywhere Node 22.12+ runs, with one runtime dependency (a YAML parser):

```bash
node scripts/check.mjs <target>            # the result, with a real exit code
node scripts/evaluate.mjs <target> --json  # the same result as JSON for tooling
node scripts/evaluate.mjs <target> --format=html --out report.html  # a self-contained HTML report
```

A sound plugin with no `askit.config.json` reports:

```
Running the core rules, because nobody chose any others. To run every house rule too, add `--profile house`. To keep some of them on, list each one under `rules` in askit.config.json.


Pass: 13 core rules. 22 house rules not run.

0 error(s), 0 warning(s).
```

A `library.json` that still has a `tier` changes nothing about which rules run. The check says so in one line, and [Drop the tier](docs/how-to/drop-the-tier.md) shows how to move.

The skill is the door; the script is the engine. Only a deterministic gate with a real exit code can run in CI and let a plugin prove itself.

## 3. Then build

Pick the path that matches where you are.

**Start a new plugin.** Invoke `askit-init-plugin`, or just ask your agent to "start a new plugin." It onboards you by interview, questionnaire, or hybrid mode, then scaffolds a plugin that passes the core rules from the start:

- a minimal `library.json` carrying the four required fields
- a root `AGENTS.md` entrypoint
- a minimal `.claude-plugin/plugin.json` (`name`, `version`, `description` only), so it installs on Claude Code and Codex from the first commit
- README and CHANGELOG starters

Give it an author in interview mode and `claude plugin validate --strict` passes outright. Decline, and the manifest stays exactly as minimal as the template: still install-recognized, just short of `--strict`-clean.

Then add your first skill with `askit-build-skill` and run the check again to confirm that it still passes.

**Bring an existing skills repo to the Standard.** Adopt an ad-hoc or foreign skills repo into a conformant plugin. Invoke `askit-migrate`, or ask your agent to "migrate this repo to the Standard." It runs in three modes:

- `assess` - survey the repo, map each piece to a Standard component type, run the core rules, and list the house rules that fit what it contains.
- `plan` - put the steps in order, settle which house rules to switch on (none is a normal answer), and name the `askit-build-*` skill or the rule that closes each step.
- `adopt` - write the minimal canonical `library.json`, an `askit.config.json` for the house rules you chose, and a root `AGENTS.md` if you want one, so the rest of the plan can run through `askit-evaluate` and the builders.

From there, the `askit-build-*` family adds each component to the Standard, and the check tells you when each one passes.

## Where to go next

- **Tutorials** - [`docs/tutorials/`](docs/tutorials/) for guided, start-to-finish lessons: [build your first skill](docs/tutorials/build-your-first-skill.md), then [start a plugin and pass the check](docs/tutorials/start-a-plugin.md).
- **How-to guides** - [`docs/how-to/`](docs/how-to/) has task-focused walkthroughs: [scaffold a plugin](docs/how-to/scaffold-a-plugin.md), [adopt a foreign repo](docs/how-to/adopt-a-foreign-repo.md), [build and evaluate a skill](docs/how-to/build-and-evaluate-a-skill.md), [add house rules](docs/how-to/add-house-rules.md), and more.
- **Live docs site** - [product-on-purpose.github.io/agent-skills-toolkit](https://product-on-purpose.github.io/agent-skills-toolkit/) for the published guides, per-component reference, and explanation.
- **The README** - [`README.md`](README.md) for what the toolkit is, the two kinds of rule, and the full catalog.
- **The Standard** - [`STANDARD.md`](STANDARD.md) for the normative rules every tool here enforces.
