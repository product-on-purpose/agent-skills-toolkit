// what-it-is:   the text of every rule, in one place
// what-it-does: holds, for each rule, its short name, the sentence that says what it checks, the severity of its
//               finding, the sections of the Standard that state it, what it looks at and how to fix a finding;
//               ruleTextProblems() names a rule without an entry, an entry without a rule, and an empty field
// why:          the page of the rules and the upstream standards watch say the same about a rule only when both read
//               one source. The watch must not be able to write a file, so this module imports nothing at all
// used-by:      scripts/gen-rules.mjs, scripts/gen-standard-coverage.mjs and scripts/lib/standards-watch.mjs

/**
 * - `name`      the short name that stands beside the ID.
 * - `finding`   the severity the check itself gives its finding. tests/unit/gen-rules.test.mjs compares it with what the
 *               check really emits. `also` names an exception.
 * - `standard`  the sections that state the rule, as the column "Stated in" of sections 2.5 and 2.6 of STANDARD.md
 *               gives them. Where that column says "here", it is the section of the table. A test compares the two.
 * - `checks`    what the rule checks, in one sentence.
 * - `looksAt`   what the check reads, and what it does not see although a reader could expect it to.
 * - `fix`       what ends a finding. Links in it start at docs/reference/, where the page of the rules is.
 */
export const RULE_TEXT = Object.freeze({
  U3: {
    name: "valid header", finding: "error", standard: ["3.1", "3.8"],
    checks: "Every skill's header parses, and has a name, and a description within the length limit. The characters and the length of the name are checked only where it equals the folder name. Where it differs, U4 (name matches folder) reports that instead.",
    looksAt: "The rule reads the header of every skill. Where the name differs from the folder, it leaves the characters and the length of the name to U4 (name matches folder). It says nothing about a key that it does not know. No rule checks that a command or a subagent has a name.",
    fix: "Give the header a `name` and a `description`. A name has 1 to 64 characters: small letters, digits, and single hyphens between them. A description has 1 to 1024 characters. If the header does not parse, look for a value that contains a colon and a space, and put quotes around that value. `askit-build-skill` in improve mode works through these findings.",
  },
  U4: {
    name: "name matches folder", finding: "error", standard: ["3.1"],
    checks: "A skill's name equals its folder name.",
    looksAt: "The rule compares the `name` in the header of every skill with the name of its folder. Capital and small letters count as different. It skips a skill whose header cannot be read or has no `name`, because U3 (valid header) reports that. It does not read a command or a subagent.",
    fix: "Set `name` to the name of the folder. If you rename the folder instead, correct the entry in `library.json` too.",
  },
  U6: {
    name: "links resolve", finding: "error", standard: ["2.5"],
    checks: "Every relative link of the form `[text](path)` in a `SKILL.md`, and in the Markdown files directly in its `references/`, leads to something that exists.",
    looksAt: "The rule reads `SKILL.md` and the `.md` files directly in `references/`. It does not read a deeper folder, another file of the skill, a command or a subagent. It skips links in fenced code blocks and in backticks, web addresses, paths that begin with `/`, and paths that contain a curly bracket. It does not check that the heading after a `#` exists.",
    fix: "Correct the path, or create the file. A path starts at the folder of the file that contains the link, so a file in `references/` reaches the skill with `../SKILL.md`. For a file whose name contains a space, put the path in angle brackets, or write `%20` for the space.",
  },
  U7: {
    name: "body length", finding: "warn", standard: ["1", "3.1"],
    checks: "A skill's body stays within 500 lines.",
    looksAt: "The rule counts the lines of every `SKILL.md` below its header. It does not count words or tokens. It does not read commands or subagents.",
    fix: "Move the longest parts into files in `references/`, and link to them.",
  },
  U8: {
    name: "manifests agree", finding: "error", standard: ["5"],
    checks: "`library.json` and the native manifests can be read, and carry the same name and version.",
    also: "A name that differs only warns.",
    looksAt: "The rule reads `library.json`, `.claude-plugin/plugin.json` and `.codex-plugin/plugin.json`, where they exist. It compares the name and the version, and no other field. A native manifest without a version is reported when `library.json` has one.",
    fix: "If a file cannot be read, correct its JSON by hand. If the values differ, set the right ones in `library.json` and run `npx agent-skills-toolkit gen-manifest . --write --target=all`. For a plugin that supports one agent, use `--target=claude` or `--target=codex`. The command writes nothing and names the field when a native manifest would lose a value that `library.json` does not have. Then add that field to `library.json` and run the command again. If the command says that no field of `library.json` carries it, correct the name or the version in the native manifest by hand.",
  },
  U9: {
    name: "package version", finding: "error", standard: ["2.5"],
    checks: "`package.json`, where it has a version, carries the version of `library.json`.",
    looksAt: "The rule reads the `package.json` beside `library.json`. It checks nothing when one of the two files has no version. A `package.json` that is not valid JSON is reported too.",
    fix: "Correct the JSON if it is not valid, and set both versions to the same number. The one in `library.json` is the one that counts. `askit-release` sets both when it raises the version.",
  },
  U11: {
    name: "MCP servers", finding: "error", standard: ["3.9", "9"],
    checks: "Every MCP server definition is well-formed, and has no recognizable secret in its `env`, its `bearer_token` or its URL.",
    also: "An HTTP server with no address only warns.",
    looksAt: "The rule reads every server in `.mcp.json`, also when the servers stand at the top level of the file, without the `mcpServers` wrapper. In a file without the wrapper, each server also has to fit its `type`, and an HTTP server with no address is an error. Such a file gets one message for everything that is wrong with its servers, and that message does not name the server. The rule looks for a secret in `env`, in `bearer_token` and in the URL. It does not see a plain secret in `args` or `headers`. In `env` it sees a secret only when the name suggests one, such as `API_KEY`. The value also needs at least 16 characters, and only letters, digits, hyphens and underscores. It does not start the server.",
    fix: 'Correct the JSON if it cannot be read, and put all servers into one object with the name `mcpServers`. Give a local server a `command`, and a remote server a `url` that begins with `https://` or `http://`. If its `type` is `ws`, the `url` can also begin with `wss://` or `ws://`. If the address contains a variable, give the variable a default, such as `${PORT:-8080}`. Take a secret out of the file and name an environment variable instead, such as `"API_KEY": "${API_KEY}"`. A secret that was committed stays in the Git history, so replace it. `askit-build-mcp` in improve mode corrects the file.',
  },
  U12: {
    name: "diagrams", finding: "error", standard: ["2.1"],
    checks: "Every Mermaid diagram is structurally valid.",
    looksAt: "The rule reads every `mermaid` block that is fenced with three backticks, in all `.md` and `.mdx` files of the plugin. It skips a block in an HTML comment, and folders such as `node_modules`, `dist` and `_local`. It checks the structure only, so a diagram that passes can still fail to render. It knows a fixed list of diagram types and reports any other, even if Mermaid can draw it. For example, it does not know `venn-beta`.",
    fix: 'Begin the block with a known type of diagram, such as `flowchart` or `sequenceDiagram`. Close every bracket, every quotation mark and the block itself. Use spaces and no tabs. Put a label that contains a bracket in quotes, such as `A["f(x"]`.',
  },
  U13: {
    name: "skills registered", finding: "error", standard: ["2.1"],
    checks: "Where a manifest lists the skills, every skill on disk is listed and every listed skill exists.",
    looksAt: "The rule compares the folders in `skills/` with `components.skills` in `library.json`. Without that list, it uses `.claude-plugin/marketplace.json` if an entry there points below `skills/`. Where neither file lists skills, it checks nothing. An entry in `library.json` counts by its `path` and not by its `name`.",
    fix: "Add an entry for the skill. In `library.json` it needs a `path` such as `skills/acme-notes`. In `marketplace.json` it needs a `source` such as `./skills/acme-notes`. Remove an entry whose folder is gone.",
  },
  U14: {
    name: "refused agent fields", finding: "error", standard: ["2.1"],
    checks: "No agent declares a field that Claude Code refuses for security reasons.",
    looksAt: "The rule reads the header of every `.md` file in `agents/` and in the folders below it, including a `README.md`. A field counts even when it is empty. The rule skips a header that does not parse, and no other rule reports that header.",
    fix: "Remove `hooks`, `mcpServers` and `permissionMode` from the header. Declare a hook in `hooks/hooks.json` and a server in `.mcp.json` instead, for the whole plugin.",
  },
  U15: {
    name: "agents folder", finding: "error", standard: ["3.3"],
    checks: "No `README.md` and no Markdown file with a leading underscore lies under `agents/`, because Claude Code loads each one as a subagent.",
    looksAt: "The rule looks at the names of the `.md` files in `agents/` and in the folders below it. It reports a `README.md`, and a name that begins with an underscore. Any other `.md` file there counts as a subagent, even if it is only a note.",
    fix: "Move the file out of `agents/`. The text of a `README.md` can go into `AGENTS.md` or into the README of the plugin. If the file is meant to be a subagent, take the underscore out of its name. An entry in `library.json` alone does not end the finding.",
  },
  U17: {
    name: "marketplace file", finding: "error", standard: ["12"],
    checks: "A marketplace file can be read and does not mix two kinds of source.",
    looksAt: "The rule reads `.claude-plugin/marketplace.json`, if it exists. One kind of entry has a `source` below `skills/`, and the other kind has any other `source`. The rule also reports a missing `plugins` list and an entry without a `source`. It does not check whether a source leads anywhere.",
    fix: "Correct the JSON, and give every entry in `plugins` a `source`. If the file mixes the two kinds, keep one kind and move the other to a marketplace of its own.",
  },
  U18: {
    name: "command size", finding: "warn", standard: ["3.2"],
    checks: "A command stays under the size at which Codex silently skips it. It runs only when `library.json` names `codex` in `agent-targets`.",
    looksAt: "In a plugin that names `codex` in `agent-targets`, the rule measures every command file. It reports one that has more than 4000 bytes. Codex applies that limit to the skill that it makes from the command, and the rule does not see that skill. A file just below the limit can still be too large.",
    fix: "Split the command, or move most of its text into the skill that it runs.",
  },
  U1: {
    name: "library manifest", finding: "error", standard: ["5", "5.1"],
    checks: "`library.json` exists and has a name, a version, a description and a Standard edition.",
    looksAt: "The rule reads `library.json` at the root of the plugin. The version needs three numbers, such as `1.0.0`. Of the name, the description and the edition, the rule checks only that they are there. If the file has a `selfValidation`, its value has to be `npx` or `vendored`.",
    fix: "Add the field that is missing, correct its value, or create the file. `askit-init-plugin` writes one for a new plugin.",
  },
  U2: {
    name: "root agent guide", finding: "error", standard: ["3.10"],
    checks: "A root `AGENTS.md` exists.",
    also: "A plugin with no skills only warns.",
    looksAt: "The rule checks that `AGENTS.md` exists at the root of the plugin. It does not read the file, so an empty file, a dead link and a wrong count all pass. The rule also warns when the plugin has no skill.",
    fix: "Write an `AGENTS.md`. `askit-build-agents-md` does this. The warning ends when the plugin has its first skill.",
  },
  U5: {
    name: "description score", finding: "warn", standard: ["3.1", "8.1"],
    checks: "A skill description says what the skill does and when to use it, by this toolkit's own score.",
    looksAt: "The rule scores the words in the description of every skill. It cannot tell whether the description is true. The score reads English only. It leaves out a description with very few common English words, and the check prints how many it left out. A description in another language can still be scored when it contains short words that English has too, such as `a` or `in`. Its score then says nothing about its quality.",
    fix: "Say what the skill does, with a verb such as `Creates` or `Reviews`. Say when to use it, with words such as `Use when the user asks for`. Leave out empty words such as `helps with`, and placeholders such as `TODO`.",
  },
  U16: {
    name: "header placement", finding: "error", standard: ["3.7"],
    checks: "Governance keys such as `version` sit under `metadata` in a skill's header.",
    looksAt: "The rule looks for these keys outside `metadata` in the header of every skill: `version`, `updated`, `audience`, `category`, `agent-targets`, `status`, `deprecated-by`, `remove-in` and `chain`. It says nothing about any other key, such as `verified-against`. It does not read the headers of commands and subagents.",
    fix: "Move the key under `metadata`. If `metadata` already has a value for it, remove the one outside. A `chain:` with nothing after it, or with `null`, is no value: the one outside still counts, so move that one before you remove it. An empty list, `[]`, is a value.",
  },
  S1: {
    name: "agent targets", finding: "error", standard: ["2.2", "5.1"],
    checks: "`library.json` names the agents the plugin supports.",
    looksAt: "The rule reads `agent-targets` in `library.json`. It has to be a list that names `claude`, `codex` or both. The rule does not check that the plugin works on these agents. When the file is missing, the rule checks nothing, and U1 (library manifest) reports that.",
    fix: 'Add `"agent-targets": ["claude", "codex"]`, or name only the agent that the plugin supports.',
  },
  S2: {
    name: "name prefix", finding: "error", standard: ["5.1", "8.2"],
    checks: "`library.json` declares a name prefix, and every skill, command and subagent carries it.",
    looksAt: "The rule reads `prefix` in `library.json`. It compares it with the folder name of every skill and the file name of every command and subagent. For a subagent in a folder below `agents/`, the folder needs the prefix. The rule does not look at workflows, hooks and MCP servers, or at the `name` in a header. When the file is missing, the rule checks nothing, and U1 (library manifest) reports that.",
    fix: 'Add a prefix in small letters that ends in a hyphen, such as `"prefix": "acme-"`. Then rename each component that does not carry it: its folder or file, the `name` in its header, and its entry in `library.json`.',
  },
  S3: {
    name: "component list", finding: "error", standard: ["3.4", "5.1"],
    checks: "The component list in `library.json` matches the files on disk.",
    looksAt: "The rule compares the names under `components` in `library.json` with the skills, subagents, commands, workflows and MCP servers on disk. It does not compare hooks and chain contracts, but every value under `components` has to be a list. It does not check the `path` or the `version` of an entry. When `library.json` is missing, the rule checks nothing, and U1 (library manifest) reports that.",
    fix: "Add an entry for each component that is missing, and remove the entry of one that is gone. Write `components` as an object with one list for each type, such as `{ \"skills\": [] }`. No command writes this list for you. For a skill, write the `path` too, because U13 (skills registered) reads it.",
  },
  S4: {
    name: "agent chains", finding: "error", standard: ["3.6"],
    checks: "Every call that a component declares is permitted, and the contract names only components that exist.",
    looksAt: "The rule compares every `chain` in the header of a skill or a subagent with `agents/_chain-permitted.yaml`. It takes the `chain` under `metadata`. If that is missing or has nothing after the colon, it takes the one outside. That file has to exist as soon as a component declares a call or the plugin has a workflow. The rule does not see a call that only stands in the text of a component. It does not check whether the file permits the steps of a workflow. The file can name skills, subagents, commands and workflows. The rule reports a name that belongs to none of them.",
    fix: "If a header names something that does not exist, correct the header first. Then add the call to the file, in a list below the name of the component that calls. Remove an entry whose component is gone. If the plugin has a workflow and no calls, a file that contains only `{}` satisfies the rule. `askit-build-chain-contract` in improve mode corrects the file.",
  },
  S5: {
    name: "workflow steps", finding: "error", standard: ["3.4"],
    checks: "Every workflow step names a skill that exists.",
    looksAt: "The rule reads `steps` in the header of every workflow. A step is the name of a skill, or an entry with a `skill`. A workflow whose steps are only in its text passes.",
    fix: "Correct the name in the step, or create the skill. A step cannot name a subagent.",
  },
  S6: {
    name: "manifest per agent", finding: "error", standard: ["2.2", "3.9"],
    checks: "Every supported agent has its own manifest file. It needs `agent-targets` (S1).",
    looksAt: 'The rule looks for `.claude-plugin/plugin.json` when `agent-targets` names `claude`, and for `.codex-plugin/plugin.json` when it names `codex`. If `.mcp.json` has a server, each of these files also needs `"mcpServers": "./.mcp.json"`. The rule does not check the format of any other component.',
    fix: "Run `npx agent-skills-toolkit gen-manifest . --write --target=all`. For a plugin that supports one agent, use `--target=claude` or `--target=codex`. The command writes nothing when a native manifest holds a value that it would lose. If the finding is about the servers, write `\"mcpServers\": \"./.mcp.json\"` into that native manifest by hand. Move servers that stand there into `.mcp.json` first, and list them in `library.json` if S3 (component list) is on.",
  },
  S7: {
    name: "command mapping", finding: "error", standard: ["3.2"],
    checks: "Every command names the one skill or workflow it runs.",
    looksAt: "The rule reads the header of every command. It needs a `description`, and a `maps-to` that names one skill or one workflow on disk. The rule does not judge what the description says. It does not notice when a skill and a workflow have the same name.",
    fix: "Add the `description` or the `maps-to` that is missing, or correct the name in `maps-to`. If the header does not parse, correct that first. `askit-build-command` in improve mode does this.",
  },
  S8: {
    name: "status agrees", finding: "error", standard: ["5.1"],
    checks: "A component's status in its header matches `library.json`.",
    looksAt: "The rule reads the `status` under `metadata` in the header of every skill, subagent and command that `library.json` lists. A header without a status passes. The rule does not look at workflows, hooks and MCP servers.",
    fix: "Set the `status` in the header and the `status` of the entry to the same value.",
  },
  G1: {
    name: "hook write-ups", finding: "error", standard: ["3.5"],
    checks: "Every hook says what it is and what it fires on.",
    looksAt: "The rule reads `hooks/hooks.json`. Every hook on `PreToolUse` or `PostToolUse` needs a `matcher`, and every action needs one of the types `command`, `http`, `mcp_tool`, `prompt` and `agent`. If `agent-targets` names `codex`, or if there is a `.codex-plugin/plugin.json`, the rule also reports the types `prompt` and `agent`, because Codex skips them. The rule does not check that the scope and the failure behavior are written down, although the Standard asks for both.",
    fix: "Correct what the finding names: the JSON, the `matcher`, the list of actions or the `type`. In a plugin for Codex, use the type `command` in place of `prompt` or `agent`. `askit-build-hook` in improve mode works through these findings.",
  },
  G2: {
    name: "check in CI", finding: "error", standard: ["4"],
    checks: "A CI workflow calls this toolkit's check.",
    looksAt: "The rule reads the text of the workflow files in `.github/workflows/`. It accepts `npx agent-skills-toolkit`, the GitHub Action, `node scripts/check.mjs`, and the installed command `agent-skills-toolkit` in a `run:` step. It also accepts an npm script that runs the installed command, `npx agent-skills-toolkit` or `node scripts/check.mjs`, when the workflow starts that script. The name of the script has to follow `run` directly, as in `npm run check`. It does not follow a script that starts another npm script. It does not see which command, folder or rules the workflow names, whether the workflow ever starts, or whether it passes.",
    fix: "Add a step with `run: npx agent-skills-toolkit check .`, or use the Action as [Run the gate in GitHub Actions](../how-to/run-the-gate-in-github-actions.md) shows.",
  },
  G3: {
    name: "chain tests", finding: "error", standard: ["8.3"],
    checks: "Every chain and every hook is named in an eval file under `evals/`.",
    looksAt: "The rule reads the calls in `agents/_chain-permitted.yaml` and the events in `hooks/hooks.json`. Each of them has to stand under `covers` in a file `evals/*.eval.json`. The rule also reports a file that it cannot read, or that names a call or an event that is gone. It does not check whether a file contains a case, or whether CI runs one.",
    fix: "Add a file for the call or the event, as [Add eval coverage](../how-to/add-eval-coverage.md) shows. Correct or remove a file that the rule cannot read, or that names something that is gone.",
  },
  G4: {
    name: "index current", finding: "error", standard: ["5", "10.3"],
    checks: "The generated `INDEX.md` is up to date.",
    looksAt: "The rule compares `INDEX.md` with what the generator writes today from `library.json` and the headers. It does not compare `manifest.generated.json` or the native manifests. U8 (manifests agree) compares the name and the version of the native manifests.",
    fix: "Run `npx agent-skills-toolkit gen-index . --write`. Do not edit `INDEX.md` by hand.",
  },
  G5: {
    name: "release notes", finding: "error", standard: ["10.6"],
    checks: "A `RELEASE-NOTES.md` exists beside the changelog.",
    looksAt: "The rule checks that `RELEASE-NOTES.md` is at the root of the plugin, that it is not empty, and that it is not a copy of `CHANGELOG.md`. It does not check whether the text is written for users, or whether it is up to date.",
    fix: "Write a `RELEASE-NOTES.md` that tells users what changed for them. `askit-release` does this in its notes mode.",
  },
  G6: {
    name: "retirement details", finding: "error", standard: ["7.5"],
    checks: "A deprecated component names its replacement and the version that removes it.",
    looksAt: "The rule reads the `status` of every entry under `components` in `library.json`. The status can be `active`, `deprecated` or `experimental`, or it can be missing. The rule does not check that the replacement exists. It does not check when the component is removed, or whether the changelog says so.",
    fix: "Give the deprecated entry a `deprecated-by` with the name of the replacement, and a `remove-in` with the version that removes it. Correct a status that is none of the three. `askit-deprecate` records these fields.",
  },
  G7: {
    name: "docs headers", finding: "error", standard: ["8.4"],
    checks: "Every published docs page has the header fields this toolkit uses.",
    looksAt: "The rule reads every `.md` file in `docs/`, except those in `docs/internal/`. It does not read `.mdx` files. It does not judge how a description is written, and it does not check `doc-role`.",
    fix: "Add or correct the `title`, `description`, `audience` or `level`. Write `tags`, if there are any, as a list. [Frontmatter taxonomy](frontmatter-taxonomy.md) lists the values. Take a colon that is followed by a space out of a description.",
  },
  G8: {
    name: "folder READMEs", finding: "error", standard: ["2.6"],
    checks: "Each folder that the check looks at has a README that lists its contents.",
    looksAt: "The rule looks at `scripts/` and its folders `checks/`, `generators/` and `lib/`. It also looks at `templates/`, `evals/`, `hooks/`, `.github/workflows/`, `site/scripts/`, each folder directly in `skills/`, and each folder directly in `docs/` except `internal/`. It looks at no other folder, and it does not check what a README says about a file.",
    fix: "Write a `README.md` with a `title` in its header and a heading `## Inventory`. Below that heading, write a list with `-`, with one line for each file and folder that is directly in the folder. Each line begins with the name in backticks. A table or a numbered list does not count. In a folder of `docs/`, the header also needs the fields that G7 (docs headers) asks for. `askit-build-docs` does this in its folder-readme mode.",
  },
  G9: {
    name: "source headers", finding: "error", standard: ["2.6"],
    checks: "Every source file in `scripts/`, `site/scripts/` and `hooks/` starts with this toolkit's four-line header.",
    looksAt: "The rule reads the first 30 lines of every `.mjs`, `.js` and `.py` file in `scripts/`, `site/scripts/` and `hooks/`, and in the folders below them. It looks at no other folder and no other type of file. It does not judge what the header says.",
    fix: "Start the file with four comment lines that begin with `what-it-is:`, `what-it-does:`, `why:` and `used-by:`. Write a text after each colon.",
  },
  G10: {
    name: "docs sections", finding: "error", standard: ["2.6"],
    checks: "All four documentation sections have content, and the architecture pages link up.",
    looksAt: "The rule checks nothing without a `docs/` folder. With one, it needs a page in each of `docs/tutorials/`, `docs/how-to/`, `docs/reference/` and `docs/explanation/`. It needs exactly one page with `doc-role: architecture-overview`, and exactly one with `doc-role: architecture-detailed`. The first has to link to the second, and a link in a code block counts too. Every decision record in `docs/internal/decisions/`, such as `0001-name.md`, needs a heading `## TL;DR`.",
    fix: "Add the page, the `doc-role`, the link or the heading that the finding names. If two pages have the same `doc-role`, take it out of one.",
  },
});

/** The fields every entry needs. `also` is the only optional one. */
export const RULE_FIELDS = Object.freeze(["name", "finding", "standard", "checks", "looksAt", "fix"]);

const isText = (v) => typeof v === "string" && v.trim() !== "";
const isFilled = (field, v) => (field === "standard" ? Array.isArray(v) && v.length > 0 && v.every(isText) : isText(v));

/** Why `text` does not describe exactly the rules in `reqIds`, one sentence for each problem. An empty list is good. */
export function ruleTextProblems(reqIds, text = RULE_TEXT) {
  const known = new Set(reqIds);
  return [
    ...[...known].filter((id) => !Object.hasOwn(text, id)).map((id) => `there is no text for ${id}`),
    ...Object.keys(text).filter((id) => !known.has(id)).map((id) => `there is a text for ${id}, a rule that is gone`),
    ...Object.entries(text).flatMap(([id, entry]) => RULE_FIELDS.filter((f) => !isFilled(f, entry?.[f])).map((f) => `the text for ${id} has no "${f}"`)),
  ];
}
