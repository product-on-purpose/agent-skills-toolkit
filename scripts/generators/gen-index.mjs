// what-it-is:   the INDEX.md generator
// what-it-does: regenerates the navigational INDEX.md deterministically from library.json plus component frontmatter
// why:          a generated index that is drift-checked (G4) cannot silently disagree with the components it lists.
//               Tiers are retired (ADR 0067), so no level is written. An INDEX.md from an earlier version still
//               names one, and G4 accepts it: it asks this generator for the old line, whose names come from
//               scripts/lib/retired-tier.mjs
// used-by:      run by contributors and the per-phase cadence; its output is drift-checked by index-drift (G4)
import { loadPlugin } from "../lib/load-plugin.mjs";
import { writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { normalizeArgPath } from "../lib/fs-utils.mjs";
import { TIER_NAME, TIER_ORDER } from "../lib/retired-tier.mjs";

/**
 * The Manifests and Documentation rows, as data rather than fixed strings.
 *
 * Each row is a list of fragments; a fragment renders only when its `p` exists on disk. A row with
 * no surviving fragment is dropped, and a section with no surviving row loses its heading too.
 *
 * This is existence-filtered rather than hardcoded because these two sections describe the plugin
 * being indexed, not this toolkit. A plugin that ships no `.codex-plugin/`, no `templates/`, or no
 * `docs/internal/STATUS.md` previously received an INDEX.md asserting all three, and because
 * `index-drift` (G4) compares on-disk INDEX against this same generator, the dangling links passed
 * every drift check forever. Reported by critique-skills: seven dangling links out of twenty-four.
 *
 * Fragment text carries no trailing period; a row joins its survivors with "; " and adds one. A
 * plugin that does ship every artifact therefore renders byte-identically to the previous fixed
 * strings, so no existing INDEX.md changes unless it was asserting a path that is not there.
 */
const MANIFEST_ROWS = [
  [{ p: "library.json", t: "[`library.json`](library.json) - authored canonical cross-agent manifest (the source of truth)" }],
  [{ p: ".claude-plugin/plugin.json", t: "[`.claude-plugin/plugin.json`](.claude-plugin/plugin.json) - Claude Code native manifest (generated; do not hand-edit)" }],
  [{ p: ".codex-plugin/plugin.json", t: "[`.codex-plugin/plugin.json`](.codex-plugin/plugin.json) - Codex native manifest (generated; do not hand-edit)" }],
  [{ p: "manifest.generated.json", t: "[`manifest.generated.json`](manifest.generated.json) - agent index (generated)" }],
];

const DOC_ROWS = [
  [{ p: "STANDARD.md", t: "[`STANDARD.md`](STANDARD.md) - the Advanced Skill Library Standard (normative)" }],
  [{ p: "README.md", t: "[`README.md`](README.md) - overview, positioning, quickstart" }],
  [
    { p: "CHANGELOG.md", t: "[`CHANGELOG.md`](CHANGELOG.md) - full technical history" },
    { p: "RELEASE-NOTES.md", t: "[`RELEASE-NOTES.md`](RELEASE-NOTES.md) - curated, user-facing notes" },
  ],
  [{ p: "docs", t: "[`docs/`](docs/) - Diataxis docs (reference, how-to, explanation)" }],
  [
    { p: "docs/internal/decisions", t: "[`docs/internal/decisions/`](docs/internal/decisions/) - ADRs" },
    { p: "docs/internal/backlog", t: "[`docs/internal/backlog/`](docs/internal/backlog/) - backlog" },
    { p: "docs/internal/STATUS.md", t: "[`docs/internal/STATUS.md`](docs/internal/STATUS.md) - live tracker" },
  ],
  [
    { p: "agents/_chain-permitted.yaml", t: "[`agents/_chain-permitted.yaml`](agents/_chain-permitted.yaml) - the chain contract" },
    { p: "templates", t: "[`templates/`](templates/) - scaffolder templates" },
  ],
  [{ p: "scripts", t: "[`scripts/`](scripts/) - the Node validation spine (conformance checks, generators, gate, evaluate)" }],
];

/** Render the rows whose paths exist under root, dropping empty rows entirely. */
function renderRows(root, rows) {
  const out = [];
  for (const row of rows) {
    const parts = row.filter((f) => root && existsSync(path.join(root, f.p))).map((f) => f.t);
    if (parts.length) out.push(`- ${parts.join("; ")}.`);
  }
  return out;
}

const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
// Collapse internal whitespace/newlines so a multi-line frontmatter description renders as one
// stable single-line bullet (keeps the generated INDEX well-formed and the drift check stable).
const desc = (c) => {
  const d = c.frontmatter && c.frontmatter.description;
  return typeof d === "string" ? d.replace(/\s+/g, " ").trim() : "";
};

/** The two self-validation renderings. Absent, or anything not in the enum, means the npx form. */
export function selfValidationLine(declared) {
  return declared === "vendored"
    ? "Self-validating: `node scripts/check.mjs`."
    : "Self-validating: `npx agent-skills-toolkit .`.";
}

/**
 * Render INDEX.md, the human navigation map, deterministically from library.json + component
 * frontmatter. INDEX is a generated artifact, and G4 (index current) checks it: edit the source (frontmatter,
 * library.json, or this generator), not the output. Editorial narrative lives in README.md
 * (overview) and AGENTS.md (agent guidance), not here. Components are name-sorted and rendered
 * as links to their on-disk paths so the map stays click-through; the output is stable for the
 * drift check.
 *
 * `retiredTier` is for index-drift (G4) alone. It writes the level line that versions up to v1.24.0 wrote, so
 * that a file made by them still compares equal. The generator itself passes nothing, and the `tier` in
 * library.json is not read. index-drift hands over that field as somebody wrote it, so only the three old words name a
 * level. Anything else, an object included, names none.
 */
export function renderIndex(ctx, retiredTier) {
  const data = ctx.library?.data ?? {};
  const name = data.name ?? "plugin";
  const label = TIER_ORDER.includes(retiredTier) ? TIER_NAME[retiredTier] : null;
  const skills = [...(ctx.skills ?? [])].sort(byName);
  const subagents = [...(ctx.subagents ?? [])].sort(byName);
  const commands = [...(ctx.commands ?? [])].sort(byName);

  const lines = [];
  lines.push(`# INDEX - ${name}`);
  lines.push("");
  lines.push("> Generated from `library.json` + component frontmatter by `gen-index` and");
  lines.push("> drift-checked (G4). Edit the source, not this file. Overview and positioning are");
  lines.push("> in [`README.md`](README.md); agent guidance is in [`AGENTS.md`](AGENTS.md).");
  lines.push("");
  const stateBits = [];
  if (label) stateBits.push(`**Tier:** ${label} (${retiredTier}).`);
  if (data.standard) stateBits.push(`Standard ${data.standard}.`);
  if (data.version) stateBits.push(`Version ${data.version}.`);
  // E35, FIXED at v1.13.0 (ADR 0044's subrule rule). This line used to be emitted UNCONDITIONALLY,
  // including into plugins that have no `scripts/check.mjs`, so for them it named a command nothing
  // installs - shipped inside the CONSUMER's own repository, over their signature. Found by running this
  // repository's own published instruction from a consumer's position.
  //
  // Three drafts inferred identity from a side effect and each was rejected, so the fixtures that kill
  // them still exist:
  //   1. `existsSync(<root>/scripts/check.mjs)` - a generic path. A consumer with an unrelated file
  //      there gets an INDEX telling its readers to self-validate by running SOMEONE ELSE'S program.
  //   2. the `G2` self-hosting condition - `self-hosting.mjs` never calls existsSync on the gate at
  //      all; it regex-matches workflow YAML. A consumer whose CI merely REFERENCES the path satisfies
  //      it. A check answering "does your CI mention the gate" was read as answering "are you the gate".
  //   3. `library.json` name equalling this toolkit's - a name in a target's own manifest is authored
  //      data, not authenticated identity. A fork, a rename, or an unrelated plugin using the name gets
  //      the same false instruction.
  //
  // The shipped rule stops inferring and reads a DECLARATION. The renderer owns the command text for
  // both cases; the manifest only SELECTS between them, which is why `selfValidation` is a closed enum
  // rather than a command string - free text would let a plugin write arbitrary content into its own
  // INDEX through our generator, and would give G4 a value it cannot check. A generator should not infer
  // a fact about a repository that the repository can simply state.
  stateBits.push(selfValidationLine(data.selfValidation));
  lines.push(stateBits.join(" "));
  lines.push("");

  lines.push("## Components");
  lines.push("");
  lines.push(`### Skills (${skills.length})`);
  lines.push("");
  if (skills.length === 0) lines.push("- none yet");
  for (const s of skills) lines.push(`- [\`${s.name}\`](skills/${s.name}/) - ${desc(s)}`);
  lines.push("");

  lines.push(`### Subagents (${subagents.length}, Claude-only)`);
  lines.push("");
  if (subagents.length === 0) lines.push("- none");
  for (const s of subagents) lines.push(`- [\`${s.name}\`](agents/${s.name}.md) - ${desc(s)}`);
  lines.push("");

  lines.push(`### Commands (${commands.length})`);
  lines.push("");
  if (commands.length === 0) lines.push("- none");
  for (const c of commands) lines.push(`- [\`/${c.name}\`](commands/${c.name}.md) - ${desc(c)}`);
  lines.push("");

  const manifestLines = renderRows(ctx.root, MANIFEST_ROWS);
  if (manifestLines.length) {
    lines.push("## Manifests");
    lines.push("");
    lines.push(...manifestLines);
    lines.push("");
  }

  const docLines = renderRows(ctx.root, DOC_ROWS);
  if (docLines.length) {
    lines.push("## Documentation and governance");
    lines.push("");
    lines.push(...docLines);
  }

  // Trim a trailing blank left when the docs section is absent, so the file still ends with
  // exactly one newline rather than a blank line.
  while (lines.length && lines[lines.length - 1] === "") lines.pop();

  return lines.join("\n") + "\n";
}

/**
 * The pre-v1.13.0 rendering, which emitted the vendored self-validation line unconditionally.
 *
 * EXACTLY ONE CALLER: `scripts/checks/index-drift.mjs`. It exists so `G4` can tell a file THIS TOOLKIT
 * generated with the old defect apart from a file its author hand-edited. Only an exact match against
 * this output earns the migration cap; every other form of drift stays a hard error, so strictness is
 * unchanged for every case except the one this toolkit caused.
 */
export function renderLegacyIndex(ctx, retiredTier) {
  return renderIndex(ctx, retiredTier).replace(
    selfValidationLine(ctx.library?.data?.selfValidation),
    "Self-validating: `node scripts/check.mjs`."
  );
}


if (process.argv[1]?.endsWith("gen-index.mjs")) {
  // Normalized through normalizeArgPath so a Windows backslash root is not silently misread (the
  // historical defect: docs/how-to/troubleshoot-the-gate.md).
  const rawRoot = process.argv.find((a, i) => i >= 2 && !a.startsWith("--"));
  const root = rawRoot !== undefined ? normalizeArgPath(rawRoot) : process.cwd();
  const ctx = loadPlugin(root);
  const text = renderIndex(ctx);
  if (process.argv.includes("--write")) writeFileSync(path.join(root, "INDEX.md"), text);
  else process.stdout.write(text);
}
