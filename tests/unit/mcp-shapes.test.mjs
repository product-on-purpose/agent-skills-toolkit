// U11 (MCP servers) reported files that Claude Code loads without a complaint: servers at the top level of
// .mcp.json without the "mcpServers" wrapper, WebSocket servers, and an address with a default for a variable
// (backlog E93: U11 fails MCP files that Claude Code loads). Half of this file pins the other direction: which
// files still get exactly the finding they got before, and that no other rule wakes up.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { check } from "../../scripts/checks/mcp-valid.mjs";
import { check as checkComponentList } from "../../scripts/checks/components-index.mjs";
import { loadPlugin } from "../../scripts/lib/load-plugin.mjs";
import { runGate } from "../../scripts/check.mjs";
import { renderManifest, renderClaudeNativeManifest, renderCodexNativeManifest } from "../../scripts/generators/gen-manifest.mjs";

const NO_WRAPPER = '.mcp.json is present but has no valid "mcpServers" object.';
const mustDeclare = (name) => `.mcp.json server "${name}" must declare a non-empty "command" (stdio) or a valid http(s) "url" (http).`;
const FAKE = "FAKEFAKEFAKEFAKEFAKE00";

/** A plugin folder with this .mcp.json, and optionally a library.json and an askit.config.json. */
function plugin(t, mcp, { library, config } = {}) {
  const root = mkdtempSync(path.join(tmpdir(), "ast-mcp-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, ".claude-plugin"));
  writeFileSync(path.join(root, ".claude-plugin", "plugin.json"), JSON.stringify({ name: "sample", version: "1.0.0", description: "A sample" }));
  writeFileSync(path.join(root, ".mcp.json"), JSON.stringify(mcp));
  if (library) writeFileSync(path.join(root, "library.json"), JSON.stringify(library));
  if (config) writeFileSync(path.join(root, "askit.config.json"), JSON.stringify(config));
  return root;
}
const messages = (t, mcp) => check(loadPlugin(plugin(t, mcp))).map((f) => `${f.severity}: ${f.message}`);
const wrapped = (def) => ({ mcpServers: { s: def } });

const STDIO = { command: "node", args: ["server.mjs"] };
const HTTP = { type: "http", url: "https://example.test/mcp" };

test("servers at the top level of .mcp.json, without the wrapper, are accepted", (t) => {
  for (const flat of [{ db: STDIO }, { db: HTTP }, { db: STDIO, api: HTTP }, { db: { type: "ws", url: "wss://example.test/s" } }, {}]) {
    assert.deepEqual(messages(t, flat), [], JSON.stringify(flat));
  }
});

test("the shape of the official github plugin is accepted: one server, a header that names a variable", (t) => {
  assert.deepEqual(messages(t, { github: { type: "http", url: "https://example.test/mcp/", headers: { Authorization: "Bearer ${GITHUB_PERSONAL_ACCESS_TOKEN}" } } }), []);
});

// One finding with the old text, whatever is wrong and however often. A waiver can match on the text, and a
// rule set to "warn" must not print more lines than before.
test("a file without the wrapper that has any problem keeps the one old error, word for word", (t) => {
  const broken = {
    "one entry without a command": { good: STDIO, bad: {} },
    "a text beside the servers": { $schema: "https://example.test/schema.json", db: STDIO },
    "a null entry": { db: null },
    "a secret in env": { db: { ...STDIO, env: { API_KEY: FAKE } } },
    "a secret in the address": { db: { type: "http", url: `https://example.test/mcp?api_key=${FAKE}` } },
    "an http server without a url, which only warns inside the wrapper": { db: { type: "http", url: "" } },
    "two problems": { a: {}, b: { ...STDIO, env: { API_KEY: FAKE } } },
    "a wrapper with a wrong name": { mcp_servers: { db: STDIO } },
    "a list": [STDIO],
    "a text": "x",
    "a wrapper that is null": { mcpServers: null },
    "a wrapper that is a text": { mcpServers: "x", db: STDIO },
  };
  for (const [what, mcp] of Object.entries(broken)) assert.deepEqual(messages(t, mcp), [`error: ${NO_WRAPPER}`], what);
});

test("a WebSocket server is accepted when its type says ws", (t) => {
  for (const url of ["wss://example.test/s", "ws://127.0.0.1:9000/s", "WSS://example.test/s"]) {
    assert.deepEqual(messages(t, wrapped({ type: "ws", url })), [], url);
  }
});

test("a WebSocket address without type ws, and type ws without an address, keep the old error", (t) => {
  for (const def of [{ url: "wss://example.test/s" }, { type: "http", url: "wss://example.test/s" }, { type: "ws" }, { type: "ws", url: "" }, { type: "ws", url: "ftp://example.test" }]) {
    assert.deepEqual(messages(t, wrapped(def)), [`error: ${mustDeclare("s")}`], JSON.stringify(def));
  }
});

test("a WebSocket server with a secret in its address keeps both findings that it always had", (t) => {
  assert.deepEqual(messages(t, wrapped({ type: "ws", url: `wss://example.test/s?api_key=${FAKE}` })), [`error: ${mustDeclare("s")}`, 'error: .mcp.json server "s" embeds a secret in url query parameter "api_key"; use env indirection instead (sec 9).']);
  assert.deepEqual(messages(t, wrapped({ type: "ws", url: "wss://user:pass@example.test/s" })), [`error: ${mustDeclare("s")}`, 'error: .mcp.json server "s" embeds credentials in its url; use env indirection instead (sec 9).']);
});

test("an address whose variables all have a default is read with the defaults", (t) => {
  const accepted = [
    ["http", "http://127.0.0.1:${FUSION_MCP_PORT:-27182}/mcp"],
    ["http", "${API_BASE_URL:-https://api.example.com}/mcp"],
    ["sse", "http://${HOST:-localhost}:${PORT:-8080}/mcp"],
    ["streamable-http", "${API_BASE_URL:-https://api.example.com}/mcp"],
    ["ws", "ws://localhost:${PORT:-9000}/s"],
  ];
  for (const [type, url] of accepted) assert.deepEqual(messages(t, wrapped({ type, url })), [], `${type} ${url}`);
});

test("an address with a variable that cannot be read with its defaults keeps the old error", (t) => {
  const refused = [
    ["http", "${API_URL}"], // no default: nothing is known about the address
    ["http", "http://localhost:${PORT}/mcp"],
    ["http", "${user_config.api_url}"],
    ["http", "${API_BASE_URL:-https://api.example.com}/${PATH_PART}"], // one of two has a default
    ["http", "${API_URL:-not a url}"],
    ["http", "${API_URL:-}"],
    ["http", "${API_URL:-ftp://example.test}"],
    ["http", "${API_URL:-wss://example.test}"], // a WebSocket address needs type ws
    [undefined, "${API_URL:-https://api.example.com}"], // Claude Code reads an entry without a type as stdio
    ["stdio", "${API_URL:-https://api.example.com}"],
    ["http", `\${API_URL:-https://api.example.com}?api_key=${FAKE}`],
    ["http", `\${API_URL:-https://api.example.com/?token=${FAKE}}`],
    ["http", "${API_URL:-https://user:pass@example.test}"],
    ["http", `\${A:-\${B:-https://example.test/?token=${FAKE}}}`], // a default inside a default
    ["http", "${API_URL:-https://api.example.com"], // never closed
  ];
  for (const [type, url] of refused) assert.deepEqual(messages(t, wrapped({ type, url })), [`error: ${mustDeclare("s")}`], `${type} ${url}`);
});

test("a very long address with a variable is read in linear time", () => {
  const started = Date.now();
  for (const url of ["${A:-".repeat(20000), `\${A:-${"x".repeat(200000)}`, "${A:-1}".repeat(20000)]) check({ mcpServers: [{ name: "s", def: { type: "http", url } }] });
  assert.ok(Date.now() - started < 2000, `${Date.now() - started} ms`);
});

test("loadPlugin keeps flat servers apart from the servers in the wrapper", (t) => {
  const flat = loadPlugin(plugin(t, { db: STDIO }));
  assert.deepEqual(flat.mcpServers, []);
  assert.equal(flat.mcpMalformed, true);
  assert.deepEqual(flat.mcpFlatServers, [{ name: "db", def: STDIO }]);
  for (const mcp of [wrapped(STDIO), [STDIO], "x", null, { mcpServers: null }, { mcpServers: "x", db: STDIO }]) {
    assert.equal(loadPlugin(plugin(t, mcp)).mcpFlatServers, null, JSON.stringify(mcp));
  }
});

// The reason for the separate field. S3 (component list) and S6 (manifest per agent) read ctx.mcpServers. With
// the flat servers in that list, this plugin, which passed, would get two new errors.
const LIBRARY = { name: "sample", version: "1.0.0", description: "A sample", standard: "0.19", "agent-targets": ["claude"], components: { skills: [] } };
const live = (report) => report.findings.filter((f) => !f.suppressed && ["error", "warn"].includes(f.effectiveSeverity ?? f.severity)).map((f) => `${f.reqId} ${f.message}`);

test("a file without the wrapper wakes neither S3 nor S6 for a plugin that switched U11 off", (t) => {
  const root = plugin(t, { db: STDIO }, { library: LIBRARY, config: { rules: { U11: "off", S3: "error", S6: "error" } } });
  assert.deepEqual(live(runGate(root)), []);
});

test("a waiver that quotes the old error still covers a flat file with a secret", (t) => {
  const waiver = { suppressions: [{ reqId: "U11", message: 'no valid "mcpServers" object', reason: "known" }] };
  const root = plugin(t, { db: { ...STDIO, env: { API_KEY: FAKE } } }, { library: LIBRARY, config: waiver });
  assert.deepEqual(live(runGate(root)), []);
});

test("S3 finds a declared server in a file without the wrapper, and still reports one that is nowhere", (t) => {
  const library = { ...LIBRARY, components: { skills: [], mcpServers: [{ name: "db", version: "1.0.0" }, { name: "ghost", version: "1.0.0" }] } };
  const found = checkComponentList(loadPlugin(plugin(t, { db: STDIO }, { library }))).map((f) => f.message);
  assert.deepEqual(found, ['library.json components.mcpServers declares "ghost" but it is not a server in .mcp.json.']);
});

test("the generated manifests are the same for a file without the wrapper as before", (t) => {
  const ctx = loadPlugin(plugin(t, { db: STDIO }, { library: LIBRARY }));
  const { mcpFlatServers, ...before } = ctx;
  assert.ok(mcpFlatServers);
  for (const render of [renderManifest, renderClaudeNativeManifest, renderCodexNativeManifest]) assert.equal(render(ctx), render(before), render.name);
});

// A folder that holds nothing but an .mcp.json: an empty wrapper already passed, so an empty file does too.
test("an .mcp.json without any server gives the same result with and without the wrapper", (t) => {
  assert.deepEqual(messages(t, {}), messages(t, { mcpServers: {} }));
});

// A default is text that everybody can read, so a secret there is a committed secret. A file that failed before must
// not start to pass with one. The wrapped http and stdio shapes passed before, and keep passing.
test("a secret as the default of a variable keeps the old error in every shape that is newly accepted", (t) => {
  const secret = `\${TOKEN:-${FAKE}}`;
  assert.deepEqual(messages(t, wrapped({ type: "ws", url: `wss://example.test/s?api_key=${secret}` })), [`error: ${mustDeclare("s")}`]);
  assert.ok(messages(t, wrapped({ type: "ws", url: `wss://\${U:-user}:${secret}@example.test/s` })).includes(`error: ${mustDeclare("s")}`));
  for (const def of [{ type: "ws", url: "wss://example.test/s", bearer_token: secret }, { type: "http", url: "http://127.0.0.1:${PORT:-80}/mcp", env: { API_KEY: secret } }]) {
    assert.deepEqual(messages(t, wrapped(def)), [`error: ${mustDeclare("s")}`], JSON.stringify(def));
  }
  for (const def of [{ type: "http", url: `https://example.test/mcp?api_key=${secret}` }, { type: "http", url: "https://example.test/mcp", bearer_token: secret }, { ...STDIO, env: { API_KEY: secret } }]) {
    assert.deepEqual(messages(t, { db: def }), [`error: ${NO_WRAPPER}`], JSON.stringify(def));
    assert.deepEqual(messages(t, wrapped(def)), [], "inside the wrapper it passed before, so it still passes");
  }
});

test("a default that is no secret stays accepted without the wrapper", (t) => {
  assert.deepEqual(messages(t, { db: { ...STDIO, env: { API_KEY: "${API_KEY}", LEVEL: "${LEVEL:-info}", TOKEN: "${TOKEN:-}" } }, ws: { type: "ws", url: "wss://${HOST:-example.test}/s?room=${ROOM:-main}" }, open: { type: "ws", url: "wss://${HOST}/s" } }), []);
});

// Inside the wrapper this rule never compared a server with its type. A file without the wrapper failed whatever was
// in it, so there the comparison takes no pass away.
test("without the wrapper, a server that does not fit its type keeps the one old error", (t) => {
  for (const def of [{ type: "stdio", url: "https://example.test" }, { type: "ws", command: "node" }, { type: "http", command: "node" }, { url: "https://example.test" }, { type: "carrier-pigeon", command: "node" }, { type: 5, command: "node" }, { type: "ws", url: "no address", command: "node" }, { command: "node", url: `http://h.example:99999?token=${FAKE}` }]) {
    assert.deepEqual(messages(t, { db: def }), [`error: ${NO_WRAPPER}`], JSON.stringify(def));
    assert.deepEqual(messages(t, wrapped(def)), [], `inside the wrapper it passed before: ${JSON.stringify(def)}`);
  }
  for (const def of [{ type: "stdio", command: "node" }, { type: "sse", url: "https://example.test" }, { type: "streamable-http", url: "https://example.test" }]) {
    assert.deepEqual(messages(t, { db: def }), [], JSON.stringify(def));
  }
});

test("S3 counts a server without the wrapper only when U11 accepts its file", (t) => {
  const s3 = (mcp) => checkComponentList({ ...loadPlugin(plugin(t, mcp)), library: { data: { components: { mcpServers: [{ name: "db" }] } } } }).map((f) => f.message).filter((m) => m.includes("mcpServers"));
  assert.deepEqual(s3({ db: STDIO }), []);
  for (const mcp of [{ db: null }, { db: {} }, { db: STDIO, other: null }, { db: "x" }]) assert.match(s3(mcp).join(), /declares "db" but it is not a server in \.mcp\.json/, JSON.stringify(mcp));
});

// The findings of one address were handed over as the arguments of one call, and Node allows about 120,000.
test("an address with a huge number of secrets is read without a crash", (t) => {
  const url = `https://example.test/?${`key=${FAKE}&`.repeat(150000)}`;
  assert.deepEqual(messages(t, { db: { type: "http", url } }), [`error: ${NO_WRAPPER}`]);
  assert.equal(messages(t, wrapped({ type: "http", url })).length, 150000);
});

test("a newly accepted server needs fields that Claude Code loads, and the others are not read more strictly", (t) => {
  const old = { flat: [`error: ${NO_WRAPPER}`], one: [`error: ${mustDeclare("s")}`] };
  for (const odd of [{ args: "server.mjs" }, { args: ["a", 5] }, { env: "x" }, { env: { A: 5 } }, { env: null }, { env: [] }, { headers: "x" }, { headers: ["x"] }, { headers: { A: null } }]) {
    const what = JSON.stringify(odd);
    assert.deepEqual(messages(t, { db: { ...STDIO, ...odd } }), old.flat, what);
    assert.deepEqual(messages(t, { db: { ...HTTP, ...odd } }), old.flat, what);
    assert.deepEqual(messages(t, wrapped({ type: "ws", url: "wss://example.test/s", ...odd })), old.one, what);
    assert.deepEqual(messages(t, wrapped({ type: "http", url: "http://127.0.0.1:${PORT:-8080}/mcp", ...odd })), old.one, what);
    assert.deepEqual(messages(t, wrapped({ ...STDIO, ...odd })), [], `it passed before: ${what}`);
    assert.deepEqual(messages(t, wrapped({ ...HTTP, ...odd })), [], `it passed before: ${what}`);
  }
});

test("the exact borders of the newly accepted addresses", (t) => {
  for (const def of [{ type: "ws", url: "https://example.test/s" }, { type: "http", url: "http://127.0.0.1:${PORT:-}/mcp" }, { type: "sse", url: "http://127.0.0.1:${port2:-80}/mcp" }]) {
    assert.deepEqual(messages(t, wrapped(def)), [], JSON.stringify(def));
  }
  for (const def of [{ type: "sse", url: "ws://example.test" }, { type: "streamable-http", url: "wss://example.test" }, { type: "http", url: "http://h:${PORT-8080}/" }, { type: "http", url: "http://h:${1PORT:-80}/" }, { type: "http", url: "http://h:${A.B:-80}/" }]) {
    assert.deepEqual(messages(t, wrapped(def)), [`error: ${mustDeclare("s")}`], JSON.stringify(def));
  }
  assert.deepEqual(messages(t, wrapped({ type: "http", url: "https://example.test/?api_key=${K}&page=${FAKE_PAGE_NUMBER}" })), []);
  assert.deepEqual(messages(t, wrapped({ type: "http", url: `https://example.test/?page=${FAKE}` })), [], "the name of the parameter suggests no secret");
  assert.match(messages(t, wrapped({ ...HTTP, bearer_token: FAKE })).join(), /inlines a bearer token/);
  assert.match(messages(t, wrapped({ type: "http", url: "https://:pass@example.test/" })).join(), /embeds credentials in its url/);
});

test("a secret default counts wherever it stands in a newly accepted server", (t) => {
  const or = (name) => "${" + name + ":-" + FAKE + "}";
  const secret = [
    { ...STDIO, env: { AUTH_TOKEN: `Bearer ${or("T")}` } },
    { ...STDIO, env: { AUTH: `Bearer ${or("API_TOKEN")}` } },
    { ...STDIO, args: ["--auth", or("API_KEY")] },
    { ...HTTP, headers: { Authorization: `Bearer ${or("API_TOKEN")}` } },
    { ...HTTP, headers: { Authorization: `Bearer ${or("PAT")}` } },
    { ...HTTP, bearer_token: `x ${or("T")}` },
    { ...HTTP, url: `https://example.test/${or("API_KEY")}` },
  ];
  for (const def of secret) {
    assert.deepEqual(messages(t, { s: def }), [`error: ${NO_WRAPPER}`], JSON.stringify(def));
    assert.deepEqual(messages(t, wrapped(def)), [], `it passed before: ${JSON.stringify(def)}`);
  }
  const ws = { type: "ws", url: "wss://example.test/s" };
  assert.deepEqual(messages(t, wrapped({ ...ws, env: secret[0].env })), [`error: ${mustDeclare("s")}`]);
  for (const def of [{ ...STDIO, env: { API_KEY: "${API_KEY:-}" } }, { ...STDIO, env: { API_KEY: "${API_KEY:-changeme}" } }, { ...STDIO, env: { REGION: "${REGION:-north-america-east-region}" } }, { ...ws, headers: { Authorization: "Bearer ${TOKEN}" } }]) {
    assert.deepEqual(messages(t, { s: def }), [], JSON.stringify(def));
  }
});
