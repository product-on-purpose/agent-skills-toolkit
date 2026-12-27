// what-it-is:   the components-index check (S3)
// what-it-does: asserts the library.json components index and disk list the same skills, subagents, commands and
//               workflows, MATCHING BY NAME in both directions. It reads no entry's "path", "version" or
//               "status": a declared version disagreeing with the component's frontmatter passes (reproduced
//               2026-09-18). "status" agreement with frontmatter is S8's; the path/version-agreement
//               rule is ADR 0059's sec 5.1 ruling and is not written
// why:          enforces the Standard requirement S3 deterministically, one module per reqId, so the gate stays model-free
// used-by:      registered in scripts/lib/registry.mjs; run by scripts/check.mjs and evaluate.mjs
import { finding, SEVERITY } from "../lib/findings.mjs";
import { acceptsFlatServers } from "./mcp-valid.mjs";

export const meta = { id: "components-index", reqId: "S3", since: "0.x", provenance: "house" };

/**
 * The workflow half of the components mirror is a NEW SUBRULE under an existing reqId, so it needs
 * finding-level migration metadata of its own (ADR 0044 point 4, ADR 0047). `S3`'s `meta.since` is
 * `0.x` - it describes when the CHECK appeared and says nothing about when a rule inside it did - so
 * without this the subrule would arrive with no window at all and fail a live family member
 * on the day it landed. Measured, not assumed: unwindowed it gave `thinking-framework-skills`
 * 9 new errors; windowed it moved no verdict at all.
 *
 * The `reason` is ACTIVATION-NEUTRAL by construction: it states what the migration is ABOUT and never
 * claims a cap is currently in force, because under `--strict` the pin is undefined, nothing binds,
 * and the finding is a live error while this metadata is still visible in `--json`. The run-specific
 * `migrationNotice` is what describes an ACTIVE cap. Round 17 of the v1.13.0 review caught the first
 * draft of exactly this text asserting otherwise.
 */
const WORKFLOW_MIRROR_MIGRATION = {
  capAt: "warn",
  until: "0.15",
  reason: "the workflow half of the components mirror is introduced at Standard 0.14 and gates at 0.15",
};

export function check(ctx) {
  const lib = ctx.library?.data;
  if (!lib) return [];
  const out = [];
  const components = lib.components;
  if (components === undefined) {
    out.push(finding(meta.id, SEVERITY.ERROR, "library.json is missing \"components\" index (required; Standard sec 5.1).", { file: "library.json", reqId: meta.reqId }));
    return out;
  }
  if (typeof components !== "object" || components === null || Array.isArray(components)) {
    out.push(finding(meta.id, SEVERITY.ERROR, "library.json \"components\" must be an object keyed by component type (e.g. { \"skills\": [...] }).", { file: "library.json", reqId: meta.reqId }));
    return out;
  }
  // Every declared component-type value must be an array - not only the four known keys, so a
  // malformed (object/string) value under any type (workflows, hooks, chain-contracts, ...) fails
  // closed rather than being silently skipped by the type-specific checks below.
  for (const key of Object.keys(components)) {
    if (components[key] !== undefined && !Array.isArray(components[key])) {
      out.push(finding(meta.id, SEVERITY.ERROR, `library.json components.${key} must be an array.`, { file: "library.json", reqId: meta.reqId }));
    }
  }
  const declaredSkills = Array.isArray(components.skills) ? components.skills : [];
  const onDiskSkillNames = new Set((ctx.skills || []).map((s) => s.name));
  const declaredSkillNames = new Set();
  for (const c of declaredSkills) {
    if (!c || typeof c.name !== "string") {
      out.push(finding(meta.id, SEVERITY.ERROR, "library.json components.skills entry is missing required string \"name\".", { file: "library.json", reqId: meta.reqId }));
      continue;
    }
    declaredSkillNames.add(c.name);
    if (!onDiskSkillNames.has(c.name)) {
      out.push(finding(meta.id, SEVERITY.ERROR, `library.json components.skills declares "${c.name}" but it is not on disk under skills/.`, { file: "library.json", reqId: meta.reqId }));
    }
  }
  for (const s of (ctx.skills || [])) {
    if (!declaredSkillNames.has(s.name)) {
      out.push(finding(meta.id, SEVERITY.ERROR, `skills/${s.name} exists on disk but is not declared in library.json components.skills.`, { file: "library.json", reqId: meta.reqId }));
    }
  }
  const declaredSubagents = Array.isArray(components.subagents) ? components.subagents : [];
  // agentDocs, not subagents, and ONLY on this side of the mirror (ADR 0046 point 5). This direction
  // asks "is the declared file on disk", so it must test the actual filesystem: an author who honestly
  // declares agents/_shadow.md was told `declares "_shadow" but it is not on disk under agents/` about
  // a file that IS on disk. That is not a missing rule, it is a published finding stating a falsehood,
  // and correcting it can only ever REMOVE a finding, so it needs no migration window.
  //
  // The OPPOSITE direction below - "on disk but not declared" - deliberately still reads `subagents`.
  // That direction is a TIGHTENING, and U15 owns it: once U15 gates, no conforming plugin can have an
  // unregistered agents/*.md at all, so the two lists coincide and this check is complete without being
  // widened. Widening it instead would tell the author to declare agents/README.md as a subagent, which
  // creates the phantom the 2026-08-06 G8 exemption exists to prevent. The asymmetry is deliberate;
  // without this comment it reads as an oversight and gets "fixed".
  const onDiskSubagentNames = new Set((ctx.agentDocs ?? ctx.subagents ?? []).map((s) => s.name));
  const declaredSubagentNames = new Set();
  for (const c of declaredSubagents) {
    if (!c || typeof c.name !== "string") {
      out.push(finding(meta.id, SEVERITY.ERROR, "library.json components.subagents entry is missing required string \"name\".", { file: "library.json", reqId: meta.reqId }));
      continue;
    }
    declaredSubagentNames.add(c.name);
    if (!onDiskSubagentNames.has(c.name)) {
      out.push(finding(meta.id, SEVERITY.ERROR, `library.json components.subagents declares "${c.name}" but it is not on disk under agents/.`, { file: "library.json", reqId: meta.reqId }));
    }
  }
  for (const s of (ctx.subagents || [])) {
    if (!declaredSubagentNames.has(s.name)) {
      out.push(finding(meta.id, SEVERITY.ERROR, `agents/${s.name}.md exists on disk but is not declared in library.json components.subagents.`, { file: "library.json", reqId: meta.reqId }));
    }
  }
  const declaredCommands = Array.isArray(components.commands) ? components.commands : [];
  const onDiskCommandNames = new Set((ctx.commands || []).map((c) => c.name));
  const declaredCommandNames = new Set();
  for (const c of declaredCommands) {
    if (!c || typeof c.name !== "string") {
      out.push(finding(meta.id, SEVERITY.ERROR, "library.json components.commands entry is missing required string \"name\".", { file: "library.json", reqId: meta.reqId }));
      continue;
    }
    declaredCommandNames.add(c.name);
    if (!onDiskCommandNames.has(c.name)) {
      out.push(finding(meta.id, SEVERITY.ERROR, `library.json components.commands declares "${c.name}" but it is not on disk under commands/.`, { file: "library.json", reqId: meta.reqId }));
    }
  }
  for (const c of (ctx.commands || [])) {
    if (!declaredCommandNames.has(c.name)) {
      out.push(finding(meta.id, SEVERITY.ERROR, `commands/${c.name}.md exists on disk but is not declared in library.json components.commands.`, { file: "library.json", reqId: meta.reqId }));
    }
  }
  // Workflows: the bidirectional mirror, same shape as skills/subagents/commands above, but every
  // finding carries the migration window (ADR 0047). Workflows were the only component type
  // with no mirror between manifest and disk, so a plugin could ship nine and declare none and be
  // told nothing - the `U13` argument (a component on disk but unregistered ships invisibly) applied
  // to a component type that was simply forgotten.
  const declaredWorkflows = Array.isArray(components.workflows) ? components.workflows : [];
  const onDiskWorkflowNames = new Set((ctx.workflows || []).map((w) => w.name));
  const declaredWorkflowNames = new Set();
  for (const c of declaredWorkflows) {
    if (!c || typeof c.name !== "string") {
      out.push(finding(meta.id, SEVERITY.ERROR, "library.json components.workflows entry is missing required string \"name\".", { file: "library.json", reqId: meta.reqId, migration: WORKFLOW_MIRROR_MIGRATION }));
      continue;
    }
    declaredWorkflowNames.add(c.name);
    if (!onDiskWorkflowNames.has(c.name)) {
      out.push(finding(meta.id, SEVERITY.ERROR, `library.json components.workflows declares "${c.name}" but it is not on disk under _workflows/.`, { file: "library.json", reqId: meta.reqId, migration: WORKFLOW_MIRROR_MIGRATION }));
    }
  }
  for (const w of (ctx.workflows || [])) {
    if (!declaredWorkflowNames.has(w.name)) {
      out.push(finding(meta.id, SEVERITY.ERROR, `_workflows/${w.name}.md exists on disk but is not declared in library.json components.workflows.`, { file: "library.json", reqId: meta.reqId, migration: WORKFLOW_MIRROR_MIGRATION }));
    }
  }
  const declaredMcp = Array.isArray(components.mcpServers) ? components.mcpServers : [];
  // A declared server may stand in a file without the "mcpServers" wrapper, if U11 (MCP servers) accepts that file.
  // The loop below, which reports a server that is NOT declared, leaves those out: they were never read before, so
  // that would be a new error.
  const flatServers = acceptsFlatServers(ctx.mcpFlatServers) ? ctx.mcpFlatServers : [];
  const onDiskMcpNames = new Set([...(ctx.mcpServers || []), ...flatServers].map((s) => s.name));
  const declaredMcpNames = new Set();
  for (const c of declaredMcp) {
    if (!c || typeof c.name !== "string") {
      out.push(finding(meta.id, SEVERITY.ERROR, "library.json components.mcpServers entry is missing required string \"name\".", { file: "library.json", reqId: meta.reqId }));
      continue;
    }
    declaredMcpNames.add(c.name);
    if (!onDiskMcpNames.has(c.name)) {
      out.push(finding(meta.id, SEVERITY.ERROR, `library.json components.mcpServers declares "${c.name}" but it is not a server in .mcp.json.`, { file: "library.json", reqId: meta.reqId }));
    }
  }
  for (const s of (ctx.mcpServers || [])) {
    if (!declaredMcpNames.has(s.name)) {
      out.push(finding(meta.id, SEVERITY.ERROR, `.mcp.json server "${s.name}" is not declared in library.json components.mcpServers.`, { file: "library.json", reqId: meta.reqId }));
    }
  }
  return out;
}
