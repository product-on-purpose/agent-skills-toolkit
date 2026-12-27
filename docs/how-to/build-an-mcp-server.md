---
title: "Build an MCP server"
description: "Add a Model Context Protocol server to a plugin - author the portable `.mcp.json`, register it, and wire the manifest pointer."
audience: engineer
level: intermediate
---

# How to build an MCP server

Add a Model Context Protocol server to a plugin: author the portable `.mcp.json`, register it, and wire the manifest pointer.

## 1. Create

Invoke `askit-build-mcp` (create mode). It asks for the server name, transport (`stdio` or `http`), the `command`/`args` or `url`, and any secrets as env-var NAMES. It writes the server into the root `.mcp.json` (copying `templates/mcp.json` if the file does not exist).

If a native manifest already holds servers itself, or names another file for them, the skill changes nothing and asks you first. A server inside one manifest reaches only the agent of that manifest. If you add the new server in that same place, leave out the steps below, because the check reads only `.mcp.json`. A pointer to `.mcp.json` in place of that entry would switch off the servers behind it.

## 2. Register

Add the server to `library.json` `components.mcpServers` as `{ name, version, status }`.

## 3. Wire the pointer

    npx agent-skills-toolkit gen-manifest . --write --target=all

Each native manifest gains `"mcpServers": "./.mcp.json"`. Before you run it, read [what `library.json` needs first](emit-for-multiple-agents.md#2-generate-the-native-manifests). For a plugin that supports one agent, use `--target=claude` or `--target=codex`. If the command refuses to write, or if `library.json` does not have what it needs, add the line by hand to a manifest that has no `mcpServers`.

## 4. Validate

    npx agent-skills-toolkit evaluate . --json --profile house

Three rules look at the server:

- U11 (MCP servers) reports a malformed server or a committed secret. It is a core rule, so it runs without the flag too.
- S3 (component list) reports a server that `library.json` does not list. It is a house rule.
- S6 (manifest per agent) reports a manifest without the pointer. It is a house rule.

Fix what they report, and run the command again until no finding names your server.

## Secrets

Never commit a credential. Use an env-var reference: `"MY_TOKEN": ""` under `env` for stdio, or `bearer_token_env_var` for http. See [authoring-mcp](../../skills/askit-build-mcp/references/authoring-mcp.md).

## See also

- [`askit-build-mcp` reference](../reference/askit-build-mcp.md)
- [The rules](../reference/rules.md#u11-mcp-servers)
