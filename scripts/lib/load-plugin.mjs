// what-it-is:   the plugin loader
// what-it-does: builds the check context (root, library, skills, subagents, agentDocs, commands, workflows, manifests) that every check reads
// why:          loading once into a shared context keeps each check synchronous and free of its own I/O setup
// used-by:      imported by scripts/check.mjs, evaluate.mjs, gen-result-badge.mjs, and the unit tests
import { readFileSync, existsSync, statSync } from "node:fs";
import path from "node:path";
import { readJsonSafe, fileExists, listSkillDirs, listAgentFilesNamed, listRuntimeAgentDocsNamed, listCommandFiles, listWorkflowFiles } from "./fs-utils.mjs";
import { parseFrontmatter } from "./frontmatter.mjs";

const isDir = (p) => existsSync(p) && statSync(p).isDirectory();

/**
 * The plugin SHAPE test: a directory looks like a plugin if it carries library.json, AGENTS.md, or a
 * skills/ subdirectory. Lives here, in the loader, rather than privately inside evaluate.mjs, because
 * marketplace scope (ADR 0039) has to ask the same question of every catalogue member and importing it
 * back out of evaluate.mjs would be a cycle. One copy means a member and a directly-graded plugin can
 * never be judged by two drifting definitions of "is this a plugin".
 */
export function looksLikePlugin(target) {
  return (
    existsSync(path.join(target, "library.json")) ||
    existsSync(path.join(target, "AGENTS.md")) ||
    isDir(path.join(target, "skills"))
  );
}

/** Load one skill directory into a SkillInfo. Read failure becomes a parseError (fail-safe). */
export function loadSkill(dir) {
  const skillMdPath = path.join(dir, "SKILL.md");
  // Resolved first: from inside the skill's folder the path is ".", and that is not what the folder is called.
  const name = path.basename(path.resolve(dir));
  let raw;
  try {
    raw = readFileSync(skillMdPath, "utf8");
  } catch (e) {
    return { name, dir, skillMdPath, raw: null, frontmatter: null, body: "", parseError: e.message };
  }
  const { frontmatter, body, parseError } = parseFrontmatter(raw);
  return { name, dir, skillMdPath, raw, frontmatter, body, parseError };
}

/** Load one agents/<name>.md into a SubagentInfo (parallel to loadSkill). Read failure becomes a parseError (fail-safe). */
/**
 * `name` is passed in rather than derived, because a nested agent's identity includes its subpath:
 * the vendor registers agents/review/security.md as <plugin>:review:security, so a bare basename would
 * collide it with agents/security.md. Defaults to the basename for the callers that have no subpath.
 */
export function loadSubagent(file, name = null) {
  let raw;
  try {
    raw = readFileSync(file, "utf8");
  } catch (e) {
    return { name: name ?? path.basename(file, ".md"), file, raw: null, frontmatter: null, body: "", parseError: e.message };
  }
  const { frontmatter, body, parseError } = parseFrontmatter(raw);
  return { name: name ?? path.basename(file, ".md"), file, raw, frontmatter, body, parseError };
}

/** Load one commands/<name>.md into a CommandInfo (parallel to loadSubagent). */
export function loadCommand(file) {
  let raw;
  try {
    raw = readFileSync(file, "utf8");
  } catch (e) {
    return { name: path.basename(file, ".md"), file, raw: null, frontmatter: null, body: "", parseError: e.message };
  }
  const { frontmatter, body, parseError } = parseFrontmatter(raw);
  return { name: path.basename(file, ".md"), file, raw, frontmatter, body, parseError };
}

/**
 * library.json must hold a JSON OBJECT. `null`, a list or a bare string parses without an error and carries
 * no field at all, so it used to read as "no library.json here" (null) or to crash U1 (a string). Under the
 * core rules, where U1 does not run, it would pass in silence. It is reported as the unreadable file it is.
 */
function readLibrary(libPath) {
  const { data, parseError } = readJsonSafe(libPath);
  const isObject = data !== null && typeof data === "object" && !Array.isArray(data);
  if (parseError || isObject || !fileExists(libPath)) return { path: libPath, data, parseError };
  return { path: libPath, data: null, parseError: "the top level must be a JSON object" };
}

/**
 * Did the loader find ANYTHING a rule could look at? An empty folder, or the wrong folder, satisfies every
 * core rule because there is nothing to break, and "Pass" would then be a verdict about nothing (ADR 0067
 * section 4). An AGENTS.md alone does not count: no core rule reads it.
 */
export function foundNothingToCheck(ctx) {
  const { root } = ctx;
  return !ctx.library?.data && !ctx.library?.parseError &&
    !ctx.claudeManifest && !ctx.codexManifest && !ctx.claudeManifestParseError && !ctx.codexManifestParseError &&
    [ctx.skills, ctx.agentDocs, ctx.commands, ctx.workflows].every((list) => (list ?? []).length === 0) &&
    !ctx.mcpPath &&
    !fileExists(path.join(root, "hooks", "hooks.json")) &&
    !fileExists(path.join(root, ".claude-plugin", "marketplace.json"));
}

/**
 * Is a SKILL.md at the root the only skill here, with no library.json beside it? The loader reads skills
 * under skills/ only, so nothing in a plugin check would look at that file, and an agent, a hook or a native
 * manifest beside it would be enough to print "Pass". With a skills/ folder the root file is not a skill the
 * runtime loads, so that shape is an ordinary plugin.
 */
export function onlySkillIsAtTheRoot(ctx) {
  return ctx.skills.length === 0 && fileExists(path.join(ctx.root, "SKILL.md")) && !fileExists(path.join(ctx.root, "library.json"));
}

/** @returns {PluginContext} */
export function loadPlugin(root) {
  const library = readLibrary(path.join(root, "library.json"));

  const agentsMd = path.join(root, "AGENTS.md");
  const agentsMdPath = fileExists(agentsMd) ? agentsMd : null;

  const skills = listSkillDirs(root).map((dir) => loadSkill(dir));
  const subagents = listAgentFilesNamed(root).map(({ file, name }) => loadSubagent(file, name));
  // Everything the RUNTIME loads from agents/, a superset of what the plugin registers: README.md and
  // underscore-prefixed files are excluded from registration and loaded anyway. A check about what a
  // plugin SHIPS must read this list, not `subagents`.
  const agentDocs = listRuntimeAgentDocsNamed(root).map(({ file, name }) => loadSubagent(file, name));
  const commands = listCommandFiles(root).map((f) => loadCommand(f));
  // Workflows are a first-class component (Standard sec 3.4) that the loader never knew
  // about, so `S7` read `ctx.workflows` and always got `undefined`: a command declaring
  // `maps-to: <a real workflow>` was reported as resolving to nothing, which is a gate finding making
  // a FALSE statement about the consumer's filesystem. `loadSubagent` is reused for the shape, and the
  // name is the FILENAME basename, not a frontmatter field - workflows in the wild carry `title`, and
  // the basename is what both `maps-to` and the Standard's `_workflows/<name>.md` refer to.
  const workflows = listWorkflowFiles(root).map((f) => loadSubagent(f));

  // A present-but-invalid manifest yields data:null plus a parseError. Both are exposed: dropping the
  // parseError made an unloadable plugin.json indistinguishable from an absent one, so U8 skipped it
  // and the gate graded a plugin Claude Code cannot load as passing.
  // Claude Code accepts a byte order mark in its manifest (`claude plugin validate`, 2.1.329), so it is not
  // an unloadable file. Nothing is known about Codex there, so its manifest is read as strictly as before.
  const claude = readJsonSafe(path.join(root, ".claude-plugin", "plugin.json"), { allowBom: true });
  const codex = readJsonSafe(path.join(root, ".codex-plugin", "plugin.json"));

  // One portable .mcp.json at the plugin root holds ALL servers (Standard sec 3.9).
  // Parse its mcpServers map into a list of { name, def }; absent => [].
  const mcp = readJsonSafe(path.join(root, ".mcp.json"));
  const mcpPresent = mcp.data !== null || mcp.parseError !== null;
  const mcpMap = mcp.data && typeof mcp.data.mcpServers === "object" && mcp.data.mcpServers !== null ? mcp.data.mcpServers : null;
  const mcpServers = mcpMap ? Object.entries(mcpMap).map(([name, def]) => ({ name, def })) : [];
  const mcpPath = mcpPresent ? ".mcp.json" : null;
  const mcpParseError = mcp.parseError;
  // Present + valid JSON but no usable mcpServers object => malformed (mcp-valid fails closed).
  const mcpMalformed = mcpPresent && !mcp.parseError && mcpMap === null;
  // Claude Code and Codex also load a file that has the servers at the top level, without the wrapper. Those
  // servers get a list of their own and stay OUT of mcpServers on purpose: S3 (component list) and S6 (manifest
  // per agent) read mcpServers, so a plugin that switched U11 off would get new errors from them.
  const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const mcpFlatServers = mcpMalformed && isObject(mcp.data) && !Object.hasOwn(mcp.data, "mcpServers")
    ? Object.entries(mcp.data).map(([name, def]) => ({ name, def }))
    : null;

  return { root, library, agentsMdPath, skills, subagents, agentDocs, commands, workflows, claudeManifest: claude.data, codexManifest: codex.data, claudeManifestParseError: claude.parseError, codexManifestParseError: codex.parseError, mcpServers, mcpFlatServers, mcpPath, mcpParseError, mcpMalformed };
}
