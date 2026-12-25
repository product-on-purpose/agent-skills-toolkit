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

## 2. Register

Add the server to `library.json` `components.mcpServers` as `{ name, version, status }`.

## 3. Wire the pointer

    npx agent-skills-toolkit gen-manifest . --write --target=all

Each native manifest gains `"mcpServers": "./.mcp.json"`.

## 4. Validate

    npx agent-skills-toolkit evaluate . --json --profile house

Fix any mcp-valid (malformed server / committed secret), S3 (undeclared server), or S6 (missing pointer) findings, and iterate until none names your server.

## Secrets

Never commit a credential. Use an env-var reference: `"MY_TOKEN": ""` under `env` for stdio, or `bearer_token_env_var` for http. See [authoring-mcp](../../skills/askit-build-mcp/references/authoring-mcp.md).

## See also

- [`askit-build-mcp` reference](../reference/askit-build-mcp.md)
- [Conformance and tiers](../explanation/conformance-and-tiers.md)
