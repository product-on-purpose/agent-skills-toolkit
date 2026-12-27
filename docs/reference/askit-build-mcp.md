---
title: "askit-build-mcp"
description: "Authors a plugin's MCP servers as one portable `.mcp.json` and wires the per-target `mcpServers` manifest pointer."
audience: engineer
level: intermediate
---

# askit-build-mcp (reference)

Authors a plugin's MCP servers as one portable `.mcp.json` and wires the per-target `mcpServers` manifest pointer.

## Modes
- `create`: interview (name, transport, command/args or url, env-var names), author or extend `.mcp.json`, register in `library.json` `components.mcpServers`, run `gen-manifest --write --target=all`, evaluate to 0 errors. Set `author`, `homepage` and `repository` in `library.json` before `gen-manifest`. The command writes `null` for each one that is missing, and `claude plugin validate` then fails.
- `improve`: consume evaluate findings (malformed server, committed secret, missing pointer, undeclared server) and fix each.

## Checks it must satisfy
- **U11 (MCP servers):** each server is well-formed (stdio has `command`, http has `url`) and commits no inline secret (use env-var references or `bearer_token_env_var`).
- **S3 (component list):** every `.mcp.json` server is declared in `components.mcpServers`, and vice versa.
- **S6 (manifest per agent):** when `.mcp.json` exists, each declared target's native manifest carries the `mcpServers` pointer.

U11 is a core rule and always runs. S3 and S6 are house rules. To check them, add `--profile house` to the evaluate command.

## Notes
One `.mcp.json` at the plugin root holds all servers; the manifest pointers are generated (never hand-edit them). The user-level `config.toml` `mcp_servers` table is a separate, non-plugin path (Standard sec 3.9). See the [build-an-mcp-server how-to](../how-to/build-an-mcp-server.md) and the [authoring-mcp reference](../../skills/askit-build-mcp/references/authoring-mcp.md).
