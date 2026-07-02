# AgentWright MCP Server

Binary: `agentwright-mcp`

Transport: stdio

Purpose: expose deterministic AgentWright trace checks to MCP hosts such as Claude Desktop, Claude Code, Cursor, Codex, or any SDK-based client.

## Install

```powershell
npm install -g .\agentwright-0.1.0.tgz
agentwright-mcp --help
```

## Host Config

Global install:

```json
{
  "mcpServers": {
    "agentwright": {
      "command": "agentwright-mcp"
    }
  }
}
```

Repo-local:

```json
{
  "mcpServers": {
    "agentwright": {
      "command": "node",
      "args": ["ABSOLUTE_PATH_TO_REPO/dist/mcp.js"]
    }
  }
}
```

## Tools

### `agentwright_test`

Run meta-tests on trace files or directories.

```json
{
  "paths": ["docs/experiments/v004-five-websites"],
  "configPath": "agentwright.config.json",
  "testMatch": ["trace.json", "*.trace.json"]
}
```

### `agentwright_check`

Run one fine-grained deterministic behavior check.

```json
{
  "tracePath": "docs/experiments/v005-self-reflection/self-correcting.trace.json",
  "check": "commit"
}
```

Check names: `intent`, `evidence`, `trajectory`, `reflection`, `correction`, `commit`.

### `agentwright_inspect`

Return status, blockers, contract gates, and reflection hints.

```json
{
  "tracePath": "docs/experiments/v004-contract-gates/blocked-trace.json"
}
```

### `agentwright_report`

Return a markdown trace report. The MCP tool does not write files.

```json
{
  "tracePath": "docs/experiments/v005-self-reflection/self-correcting.trace.json"
}
```

## Anti-Pollution Rule

Models may produce traces and call the MCP tools. AgentWright still decides pass or fail through deterministic gates. Do not replace those gates with a model judgment.
