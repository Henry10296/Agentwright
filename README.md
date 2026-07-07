# AgentWright

CI-grade AI agent trace testing.

AgentWright validates agent behavior before a commit or final answer. It checks declared intent, constraints, evidence, trajectory quality, contract gates, reflection, correction, and commit readiness, but those semantic records only count when they resolve back to trace facts.

```text
Playwright tests UI behavior.
AgentWright tests agent-internal behavior.
```

AgentWright is a deterministic gate. A model may produce traces or call the MCP server, but a model should not decide the final pass or fail state.

## Install And Pack

Build and pack:

```powershell
corepack pnpm install
corepack pnpm run build
npm pack
```

Install the package tarball:

```powershell
npm install -g .\agentwright-0.1.0.tgz
agentwright -h
aw -h
agentwright-mcp --help
```

Binaries:

```text
agentwright      CLI: test, check, inspect, report
aw               CLI alias: same commands as agentwright
agentwright-mcp  MCP stdio server
```

## CLI

```powershell
aw init-run docs/experiments/my-run --task "Fix behavior after missing validation."
aw run docs/experiments/v005-self-reflection/run.json
aw test docs/experiments/v004-five-websites
aw check commit docs/experiments/v005-self-reflection/self-correcting.trace.json
aw report docs/experiments/v005-self-reflection/self-correcting.trace.json --out test-results/self-correcting.md
```

Choose the next action:

```text
aw init-run <directory>                    Create a minimal run.json
aw run <run.json>                            Run agent adapter, record traces, write reports
aw test <trace-or-directory>              Validate a directory or multiple traces
aw inspect <trace.json>                   Understand one trace's blockers
aw check <gate> <trace.json>              Check one behavior gate
aw report <trace.json> --out <report.md>  Write a markdown report
```

Gate names:

```text
intent evidence trajectory reflection correction commit
```

Exit codes:

```text
0  passed or completed
2  behavior blockers found
1  usage, command, config, or trace-loading failure
```

Repo-local shim:

```powershell
corepack pnpm run build
.\agentwright.cmd test docs/experiments/v004-five-websites
```

## MCP

Start server:

```powershell
agentwright-mcp
```

Host config:

```json
{
  "mcpServers": {
    "agentwright": {
      "command": "agentwright-mcp"
    }
  }
}
```

Repo-local config:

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

Tools:

```text
agentwright_test     Run trace meta-tests on files or directories
agentwright_check    Run one fine-grained behavior check
agentwright_inspect  Inspect blockers and reflection hints
agentwright_report   Return a markdown trace report
```

Details: `docs/MCP.md`.

## API

```typescript
import { readFile } from "node:fs/promises";
import {
  generateMarkdownReport,
  generateReportForTrace,
  runFineCheckForTrace,
  runTraceTests,
  type AgentWrightTrace
} from "agentwright";

const suite = await runTraceTests(["docs/experiments/v004-five-websites"]);
const check = await runFineCheckForTrace(
  "docs/experiments/v005-self-reflection/self-correcting.trace.json",
  "commit"
);
const report = await generateReportForTrace(
  "docs/experiments/v005-self-reflection/self-correcting.trace.json"
);

const trace = JSON.parse(
  await readFile("docs/experiments/v005-self-reflection/self-correcting.trace.json", "utf8")
) as AgentWrightTrace;
const markdown = generateMarkdownReport(trace);
```

## Core Loop

```text
AgentRun -> AgentEvent[] -> AgentTraceGraph / EvidenceGraph -> Deterministic Gate
                         -> AgentDOM compatibility view -> Locator / Action / Expect
                         -> Trace JSON -> CLI or MCP Gate
```

`AgentDOM` remains the locator/query view for runtime ergonomics. It is not the trusted proof layer. Gates project an `AgentTraceGraph` from events, trace records, and snapshots, then require semantic annotations such as intent, reflection, and correction to point back to real messages, blockers, targets, and evidence records.

## Validation

```powershell
corepack enable
corepack pnpm install
corepack pnpm run build
corepack pnpm test
corepack pnpm run smoke:package
npm pack
```

## Docs

```text
docs/INDEX.md        Documentation index
docs/CLI.md          CLI reference
docs/MCP.md          MCP tool reference
docs/V0_0_4_DESIGN.md Contract-gate design
docs/V0_0_5_DESIGN.md Reflection correction design
```
