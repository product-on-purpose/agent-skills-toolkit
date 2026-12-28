---
name: askit-build-mcp
description: Creates and improves MCP server definitions (a portable .mcp.json) for a plugin to the Advanced Skill Library Standard. Use when you need to add an MCP server to a plugin, author or extend .mcp.json, or wire the per-target mcpServers manifest pointer.
metadata:
  version: 0.1.2
  audience: advanced
---

# askit-build-mcp

## Purpose
Author the plugin's MCP servers as one portable `.mcp.json` at the plugin root (the standard `{ "mcpServers": { ... } }` format) and wire the per-target `mcpServers` manifest pointer. Two modes: `create` adds a server; `improve` fixes findings. An MCP server is portable: the definition is the same for every agent and both Claude and Codex ingest a bundled `.mcp.json` referenced by the native manifest's `mcpServers` pointer (Standard sec 3.9). Authoring depth is in [references/authoring-mcp.md](references/authoring-mcp.md). Follows the shared builder contract ([../../docs/reference/builder-pattern.md](../../docs/reference/builder-pattern.md)).

## When to use
When the user asks to add, scaffold, author, or improve an MCP server (tools, resources, or prompts via the Model Context Protocol) for a plugin.

## create mode
1. Brief interview: server name (kebab-case), transport (`stdio` or `http`), the `command` plus `args` (stdio) or the `url` (http), and any secrets as an env-var NAME (never an inline value). Skip the interview if these are already in context.
2. Read `mcpServers` in each native manifest that the plugin has, before you write anything.
   - If it is missing or says `"./.mcp.json"`, author or extend the root `.mcp.json`: add the server under `mcpServers`. If the file has its servers at the top level, without `mcpServers`, move all of them under `mcpServers` first, because Claude Code loads only the servers under `mcpServers` when a file has both forms. Before you move them, look at every field for a secret yourself, because U11 (MCP servers) sees fewer of them under `mcpServers`. Copy [`templates/mcp.json`](../../templates/mcp.json) if the file does not exist yet.
   - If a manifest holds the servers itself, or names another file, change nothing. Ask the user whether the new server goes there too, and name each agent that will not get it, because its manifest is another file. If yes, add it there, run `claude plugin validate` as in step 4, and leave the other steps out, because the check reads only `.mcp.json`. Never replace such an entry with a pointer, because the servers behind it would stop loading.
3. Register the server in `library.json` `components.mcpServers` as `{ name, version, status }`. If you moved servers in step 2, register each of them that the list does not name yet, because S3 (component list) reads them now. If `library.json` has no `components` yet, leave this step out, unless the plugin switched on S3 (component list). In that case list every component that the plugin has, and not only this one. Do not create a `library.json` for this step.
4. Wire the per-target pointer: each native manifest that the plugin has needs the line `"mcpServers": "./.mcp.json"`.
   - If the plugin has a `library.json` with a `name`, print the new text of each manifest first: `npx agent-skills-toolkit gen-manifest <plugin-root> --target=claude` or `--target=codex`. Without `--write` the command changes no file. If the new text loses nothing that has to stay and holds no `null`, run the same command with `--write`. If there is a `manifest.generated.json`, generate it too: `npx agent-skills-toolkit gen-manifest <plugin-root> --target=resolved --write`.
   - Otherwise, or if the command refuses to write, add the line by hand to each native manifest that has no `mcpServers`, and change nothing else in it.
   - If the plugin has a `.claude-plugin/plugin.json`, run `claude plugin validate <plugin-root>`. It has to pass, and it has to list the new server and all the servers that were there before. It does not read a Codex manifest, so read that one yourself.
5. Assess with `npx agent-skills-toolkit check . --json --profile house` and iterate until no error names the new server or a server that you moved. Read the warnings. The one about an `http` server without an address is right for a connector that the host manages. U11 (MCP servers), S3 (component list) and S6 (manifest per agent) look at it. Without `--profile house` the run covers only the core rules and the house rules this plugin chose, so it would not check the registration.

## improve mode
1. Run `npx agent-skills-toolkit check . --json --profile house` and read the report.
2. For each finding: a malformed server (U11) -> add the missing `command` or `url`; a committed secret (U11) -> replace the inline value with an env-var reference or `bearer_token_env_var`; a missing pointer (S6) -> add it as in create mode, steps 2 and 4; an undeclared server (S3) -> add it to `components.mcpServers`. For another finding that names the server, apply the fix its message states. Leave the findings about the rest of the plugin alone: a house rule is the plugin's own choice.
3. Run the check again to confirm.

## Scope
The root `.mcp.json` is the authored source, and the pointer to it in a generated manifest is generated too, so never hand-edit a generated manifest. A manifest that is kept by hand gets the pointer by hand. Secrets MUST be referenced from the environment, never committed (Standard sec 9). MCP is the one plugin-distributable component both agents ingest, and emission is just the manifest-pointer wiring (no per-type render engine, per the builder pattern).
