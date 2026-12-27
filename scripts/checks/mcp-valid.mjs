// what-it-is:   the mcp-valid check (U11)
// what-it-does: MCP server definitions live in one portable .mcp.json at the plugin root (Standard sec 3.9)
// why:          enforces the Standard requirement U11 deterministically, one module per reqId, so the gate stays model-free
// used-by:      registered in scripts/lib/registry.mjs; run by scripts/check.mjs and evaluate.mjs
import { finding, SEVERITY } from "../lib/findings.mjs";

export const meta = { id: "mcp-valid", reqId: "U11", since: "0.x", provenance: "objective" };

// Inline values that look like a credential rather than an env/indirection reference.
const SECRETISH_KEY = /(token|secret|key|password|passwd|api[_-]?key|bearer)/i;
const LOOKS_LIKE_SECRET = /^[A-Za-z0-9_\-]{16,}$/;

// The types of a server that is reached over an address ("streamable-http" is Claude Code's alias for "http").
const REMOTE_TYPES = new Set(["http", "streamable-http", "sse", "ws"]);
// `${NAME:-default}`, with no other variable inside the default.
const VARIABLE_WITH_DEFAULT = /\$\{([A-Za-z_][A-Za-z0-9_]*):-([^{}$]*)\}/g;

function err(msg) {
  return finding(meta.id, SEVERITY.ERROR, msg, { file: ".mcp.json", reqId: meta.reqId });
}

/** The secrets that a server commits inline: in `env`, as `bearer_token`, and in its address (user name or query). */
function secretsIn(name, def, url) {
  const out = [];
  if (def.env && typeof def.env === "object") {
    for (const [k, v] of Object.entries(def.env)) {
      if (SECRETISH_KEY.test(k) && typeof v === "string" && LOOKS_LIKE_SECRET.test(v)) {
        out.push(err(`.mcp.json server "${name}" appears to inline a secret in env."${k}"; reference it from the environment instead (sec 9).`));
      }
    }
  }
  if (typeof def.bearer_token === "string" && LOOKS_LIKE_SECRET.test(def.bearer_token)) {
    out.push(err(`.mcp.json server "${name}" inlines a bearer token; use "bearer_token_env_var" instead (sec 9).`));
  }
  if (url?.username || url?.password) {
    out.push(err(`.mcp.json server "${name}" embeds credentials in its url; use env indirection instead (sec 9).`));
  }
  for (const [k, v] of url?.searchParams ?? []) {
    if (SECRETISH_KEY.test(k) && LOOKS_LIKE_SECRET.test(v)) {
      out.push(err(`.mcp.json server "${name}" embeds a secret in url query parameter "${k}"; use env indirection instead (sec 9).`));
    }
  }
  return out;
}

const isHttp = (url) => url.protocol === "http:" || url.protocol === "https:";

function parseUrl(text) {
  try {
    return new URL(text);
  } catch {
    return null;
  }
}

/** The server with each `${NAME:-default}` replaced by its default, in the places where a secret is looked for. */
function withDefaults(def) {
  const fill = (v) => (typeof v === "string" ? v.replace(VARIABLE_WITH_DEFAULT, "$2") : v);
  const env = def.env && typeof def.env === "object" ? Object.fromEntries(Object.entries(def.env).map(([k, v]) => [k, fill(v)])) : def.env;
  return { ...def, url: fill(def.url), bearer_token: fill(def.bearer_token), env };
}

// THREE SHAPES THAT THIS RULE USED TO REFUSE and that Claude Code loads: a WebSocket server, an address that is one
// only with its defaults filled in, and servers without the "mcpServers" wrapper. Such a server is accepted only when
// nothing else is wrong with it: Claude Code drops a server whose fields have the wrong form, and a secret counts also
// as the default of a variable, because everybody can read it. Otherwise it keeps the findings it always had. The
// other shapes are NOT read more strictly. They pass today with such faults, and a plugin that passes must not start
// to fail.

/** Have `args`, `env` and `headers` the form that Claude Code asks for: a list of texts, and objects of texts? */
function hasLoadableFields({ args, env, headers }) {
  const areTexts = (list) => list.every((v) => typeof v === "string");
  const isMapOfTexts = (v) => v === undefined || (v !== null && typeof v === "object" && !Array.isArray(v) && areTexts(Object.values(v)));
  return (args === undefined || (Array.isArray(args) && areTexts(args))) && isMapOfTexts(env) && isMapOfTexts(headers);
}

const SECRET_HEADER = /^(?:proxy-)?authorization$|^cookie$/i;
/** Does a variable have a secret as its default? The name of the variable or of the field around it says so. */
function hasSecretDefault({ url, bearer_token, env, headers, args }) {
  const fields = [["url", url], ["bearer_token", bearer_token], ...[env, headers, args].flatMap((v) => Object.entries(v ?? {}))];
  return fields.some(([field, text]) => typeof text === "string" && [...text.matchAll(VARIABLE_WITH_DEFAULT)].some(
    ([, variable, value]) => LOOKS_LIKE_SECRET.test(value) && (SECRETISH_KEY.test(variable) || SECRETISH_KEY.test(field) || SECRET_HEADER.test(field))));
}

/** Is nothing wrong with this server, as far as the rule can see? Asked only of a server that is newly accepted. */
function hasNoFault(name, def) {
  if (!hasLoadableFields(def) || hasSecretDefault(def)) return false;
  const filled = withDefaults(def);
  return secretsIn(name, filled, parseUrl(filled.url)).length === 0;
}

/** Is this a WebSocket server, or a server whose address parses once every variable has its default? */
function isNewlyAccepted(name, def, url) {
  if (!REMOTE_TYPES.has(def.type) || !hasNoFault(name, def)) return false;
  const filled = withDefaults(def).url;
  if (!url && filled.includes("${")) return false; // a variable without a default says nothing about the address
  const address = parseUrl(filled);
  return address !== null && (isHttp(address) || (def.type === "ws" && (address.protocol === "ws:" || address.protocol === "wss:")));
}

/** Is this server reached over an address that can be used? `url` is its address, parsed as it stands, or null. */
const isRemoteServer = (name, def, url) =>
  typeof def.url === "string" && ((url !== null && isHttp(url)) || isNewlyAccepted(name, def, url));

/**
 * Is a file without the "mcpServers" wrapper good as it is? Each server needs what its type asks for: an address, or
 * a command (without a type, or with "stdio"). S3 (component list) asks the same question.
 * @param {{name: string, def: unknown}[] | null | undefined} servers
 */
export function acceptsFlatServers(servers) {
  if (!servers || checkServers(servers).length > 0) return false;
  return servers.every(({ name, def }) => {
    if (!hasNoFault(name, def)) return false;
    if (REMOTE_TYPES.has(def.type)) return isRemoteServer(name, def, parseUrl(def.url));
    return (def.type === undefined || def.type === "stdio") && typeof def.command === "string" && def.url == null;
  });
}

/**
 * MCP server definitions live in one portable .mcp.json at the plugin root
 * (Standard sec 3.9). The check FAILS CLOSED: a present-but-broken .mcp.json is an
 * error, never silently treated as "no servers". For each server: well-formed
 * (a stdio server has a non-empty `command`; a remote server has a valid http(s)
 * `url`, or a ws(s) one when its type is "ws"); secrets MUST NOT be committed inline
 * (env indirection / bearer_token_env_var, sec 9). Conditional: no .mcp.json => not applicable.
 *
 * The servers may stand at the top level, without the "mcpServers" wrapper, because Claude Code and Codex load
 * that shape too. Such a file passes only when none of its servers has a finding. Otherwise it keeps the one
 * error it always had, word for word: a waiver can quote that text, and a more exact message would be a new,
 * unwaived finding.
 */
export function check(ctx) {
  if (ctx.mcpParseError) return [err(`.mcp.json is present but not valid JSON: ${ctx.mcpParseError}`)];
  if (ctx.mcpMalformed) {
    if (acceptsFlatServers(ctx.mcpFlatServers)) return [];
    return [err('.mcp.json is present but has no valid "mcpServers" object.')];
  }
  return checkServers(ctx.mcpServers ?? []);
}

function checkServers(servers) {
  const out = [];
  for (const { name, def } of servers) {
    if (!def || typeof def !== "object") {
      out.push(err(`.mcp.json server "${name}" must be an object.`));
      continue;
    }
    const isStdio = typeof def.command === "string" && def.command.trim() !== "";
    const url = typeof def.url === "string" ? parseUrl(def.url) : null;
    if (!isStdio && !isRemoteServer(name, def, url)) {
      // A typed http server with an empty/absent url is the managed-connector pattern: the host
      // (e.g. Claude Cowork) supplies the endpoint at runtime. Anthropic's official knowledge-work
      // plugins ship gmail/google-calendar this way suite-wide, so it is a warning and not an
      // error that fails the run (the U10 / ADR 0028 lesson: do not fail the platform author's own
      // deliberate convention).
      // A genuinely underspecified server (no type, no command, no url) stays an error.
      const urlEmpty = def.url === "" || def.url == null;
      if (def.type === "http" && urlEmpty) {
        out.push(finding(meta.id, SEVERITY.WARN, `.mcp.json server "${name}" declares type "http" with no url; treated as a host-resolved managed connector. If it is meant to be self-contained, add a url.`, { file: ".mcp.json", reqId: meta.reqId }));
      } else {
        out.push(err(`.mcp.json server "${name}" must declare a non-empty "command" (stdio) or a valid http(s) "url" (http).`));
      }
    }
    // One by one: a server can hold more findings than a call takes arguments.
    for (const f of secretsIn(name, def, url)) out.push(f);
  }
  return out;
}
