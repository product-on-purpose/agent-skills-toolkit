// what-it-is:   a small, complete plugin that declares no tier, written to a temporary folder (ADR 0067)
// what-it-does: writes the files of a plugin that passes all 35 rules under `--profile house`, generates its
//               manifests and INDEX.md with the shipped generators, and lets a test change any file first
// why:          the committed fixtures each isolate one rule and none passes them all, so they cannot show
//               that one defect is the only difference between a pass and a fail. The folder is outside this
//               repository, which is where every real user of the default rules is
// used-by:      tests/unit/tierless-result.test.mjs, tests/unit/house-rules-opt-in.test.mjs,
//               tests/unit/gen-manifest.test.mjs and tests/unit/no-level-names.test.mjs
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const json = (value) => JSON.stringify(value, null, 2) + "\n";
const doc = (title, body, extra = "") => `---\ntitle: ${title}\ndescription: ${title}, for people who use notebook-tools.\naudience: both\nlevel: beginner\n${extra}---\n# ${title}\n\n${body}\n`;
const guide = (folder, children) => `---\ntitle: "${folder} - folder guide"\ndescription: What the ${folder} folder holds.\naudience: engineer\nlevel: beginner\n---\n# ${folder}\n\n## Inventory\n\n${children.map(([name, what]) => `- \`${name}\` - ${what}`).join("\n")}\n`;

/** The authored files, by path. INDEX.md and the two native manifests are generated from these. */
export function pluginFiles() {
  return {
    "library.json": json({
      name: "notebook-tools",
      version: "1.2.0",
      description: "Skills that tidy, check and summarise research notebooks for a small team.",
      standard: "0.17",
      "agent-targets": ["claude", "codex"],
      prefix: "nb-",
      author: { name: "Example Author" },
      license: "Apache-2.0",
      components: {
        skills: [{ name: "nb-tidy", path: "skills/nb-tidy/SKILL.md", version: "1.0.0", status: "active" }],
        subagents: [{ name: "nb-checker", path: "agents/nb-checker.md", version: "1.0.0", status: "active" }],
        commands: [{ name: "nb-tidy", path: "commands/nb-tidy.md", "maps-to": "nb-tidy" }],
      },
    }),
    "AGENTS.md": "# AGENTS.md - notebook-tools\n\nSkills for tidying research notebooks. The list of skills is in library.json.\n",
    "README.md": "# notebook-tools\n\nSkills that tidy research notebooks.\n",
    "CHANGELOG.md": "# Changelog\n\n## 1.2.0\n\n- Added the checker.\n",
    "RELEASE-NOTES.md": "# Release notes\n\n## 1.2.0\n\nNotebooks are now checked after they are tidied.\n",
    "skills/nb-tidy/SKILL.md": [
      "---", "name: nb-tidy",
      'description: Reviews and tidies a research notebook by ordering entries, fixing headings and flagging missing dates. Use when the user asks to "tidy my notebook", "clean up these notes", or "put this notebook in order".',
      "metadata:", "  version: 1.0.0", "  status: active", "  chain: nb-checker", "---",
      "# Tidy a notebook", "",
      "1. Read the notebook from top to bottom before changing anything.",
      "2. Put the entries in date order, and flag every entry that has no date.",
      "3. Make the heading levels consistent, following [the heading rules](references/headings.md).",
      "4. Ask the nb-checker agent to compare the result with the original, and report anything that was lost.", "",
    ].join("\n"),
    "skills/nb-tidy/references/headings.md": "# Heading rules\n\nOne first-level heading for each notebook, and a second-level heading for each day.\n",
    "agents/nb-checker.md": [
      "---", "name: nb-checker",
      "description: Compares a tidied notebook with its original and lists anything that was lost. Use when a notebook has just been reorganised and its content has to be verified.",
      "tools: Read", "metadata:", "  version: 1.0.0", "  status: active", "---",
      "Read both files. List every sentence of the original that the tidied notebook no longer contains.", "",
    ].join("\n"),
    "agents/_chain-permitted.yaml": "nb-tidy:\n  - nb-checker\n",
    "commands/nb-tidy.md": "---\ndescription: Tidy a research notebook.\nmaps-to: nb-tidy\n---\nUse the nb-tidy skill on $ARGUMENTS.\n",
    "hooks/README.md": guide("hooks", [["hooks.json", "registers the hook"], ["note.mjs", "prints a reminder after a notebook is written"]]),
    "hooks/hooks.json": json({ description: "Reminds the user to check a notebook after it is written.", hooks: { PostToolUse: [{ matcher: "Write", description: "Fires after a file is written, and prints a reminder.", hooks: [{ type: "command", command: "node \"${CLAUDE_PLUGIN_ROOT}/hooks/note.mjs\"" }] }] } }),
    "hooks/note.mjs": "// what-it-is:   a reminder hook\n// what-it-does: prints one line after a notebook is written\n// why:          people forget to run the checker\n// used-by:      hooks/hooks.json\nconsole.log(\"Remember to check the notebook.\");\n",
    "evals/README.md": guide("evals", [["chain.eval.json", "covers the chain and the hook"]]),
    "evals/chain.eval.json": json({ covers: { chain: ["nb-tidy", "nb-checker"], hook: "PostToolUse" }, cases: [{ id: "keeps-every-entry", prompt: "Tidy this notebook.", expect: "Every entry is still there." }] }),
    "skills/nb-tidy/README.md": guide("nb-tidy", [["SKILL.md", "the skill"], ["references/", "the heading rules"]]),
    "docs/tutorials/first-notebook.md": doc("Tidy your first notebook", "Open a notebook and ask for it to be tidied."),
    "docs/how-to/check-a-notebook.md": doc("Check a notebook", "Ask for the tidied notebook to be compared with the original."),
    "docs/reference/skills.md": doc("Skills", "nb-tidy puts a notebook in order."),
    "docs/explanation/architecture.md": doc("How tidying works", "The skill calls the checker. See [the details](architecture-details.md).", "doc-role: architecture-overview\n"),
    "docs/explanation/architecture-details.md": doc("How tidying works in detail", "The entries are ordered first, and the headings change afterwards.", "doc-role: architecture-detailed\n"),
    "docs/explanation/README.md": guide("explanation", [["architecture.md", "the overview"], ["architecture-details.md", "the details"]]),
    "docs/tutorials/README.md": guide("tutorials", [["first-notebook.md", "a first notebook, step by step"]]),
    "docs/how-to/README.md": guide("how-to", [["check-a-notebook.md", "checking a tidied notebook"]]),
    "docs/reference/README.md": guide("reference", [["skills.md", "the list of skills"]]),
    ".github/workflows/README.md": guide("workflows", [["ci.yml", "runs the check on every push"]]),
    ".github/workflows/ci.yml": "name: ci\non: [push]\njobs:\n  check:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - run: npx agent-skills-toolkit check .\n",
  };
}

const put = (dir, files) => {
  for (const [rel, content] of Object.entries(files)) {
    const file = path.join(dir, rel);
    if (content === null) { rmSync(file, { recursive: true, force: true }); continue; }
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
};

function inTempFolder(use) {
  const dir = mkdtempSync(path.join(tmpdir(), "askit-tierless-"));
  try { return use(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}

const generate = (dir, script, ...args) => execFileSync(process.execPath, [path.join(ROOT, "scripts/generators", script), dir, "--write", ...args], { stdio: "pipe" });

/** The whole plugin, generated files included. The generators run once for each test process. */
let complete = null;
function completeFiles() {
  return complete ??= inTempFolder((dir) => {
    put(dir, pluginFiles());
    generate(dir, "gen-manifest.mjs", "--target=all");
    generate(dir, "gen-index.mjs");
    // Everything on disk, and not a list of the generated files: INDEX.md names whichever ones it finds.
    const all = readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.join(e.parentPath, e.name));
    return Object.fromEntries(all.map((file) => [path.relative(dir, file).replace(/\\/g, "/"), readFileSync(file, "utf8")]));
  });
}

/**
 * Write the plugin, apply `change`, and hand the folder to `use`. `change` maps a path to its new content, or
 * to null to delete it. `reindex` regenerates INDEX.md afterwards, for a change that would otherwise also make
 * it stale. `config` becomes askit.config.json: an object, or a string to write as it is. The
 * folder is always removed.
 */
export function withPlugin({ change = {}, config, reindex = false } = {}, use) {
  return inTempFolder((dir) => {
    put(dir, { ...completeFiles(), ...change, ...(config === undefined ? {} : { "askit.config.json": typeof config === "string" ? config : json(config) }) });
    if (reindex) generate(dir, "gen-index.mjs");
    return use(dir);
  });
}

/** A temporary folder with only these files in it. */
export const withFiles = (files, use) => inTempFolder((dir) => { put(dir, files); return use(dir); });

/** library.json with `change` applied to the parsed object. */
export function libraryWith(change) {
  const data = JSON.parse(pluginFiles()["library.json"]);
  change(data);
  return json(data);
}

/** One authored file with `from` replaced by `to`. Throws when `from` is not there, so a test cannot break nothing. */
export function edited(rel, from, to) {
  const text = pluginFiles()[rel];
  if (!text.includes(from)) throw new Error(`${rel} does not contain ${JSON.stringify(from)}`);
  return { [rel]: text.replace(from, () => to) };
}
