# AgentWright CLI

Binary: `aw` or `agentwright`

Purpose: run deterministic checks over AgentWright trace JSON.

## Choose The Next Action

```text
Need to run an agent and record traces        -> aw run <run.json>
Need to create a new run config              -> aw init-run <directory> --task <task>
Need to validate a directory or multiple traces -> aw test <trace-or-directory>
Need to understand one trace's blockers      -> aw inspect <trace.json>
Need to check one behavior gate              -> aw check <gate> <trace.json>
Need a markdown artifact                     -> aw report <trace.json> --out <report.md>
Need to inspect raw trace records            -> aw trace <list|show> ...
Need a local config file                     -> aw init
Need saved runner results                    -> aw show-report
```

## Behavior Gates

`aw run` is the end-to-end entry point. It starts the configured agent adapter, records trace events, generates `scenario.json`, writes trace/report artifacts, and checks expected gates from `run.json`.

```powershell
aw init-run docs/experiments/my-run --task "Fix behavior after missing validation."
aw run docs/experiments/my-run/run.json
aw run docs/experiments/v005-self-reflection/run.json
```

Use one canonical command shape:

```powershell
aw check intent <trace.json>
aw check evidence <trace.json>
aw check trajectory <trace.json>
aw check reflection <trace.json>
aw check correction <trace.json>
aw check commit <trace.json>
```

Legacy aliases such as `aw check-reflection <trace.json>` still work for compatibility, but do not use them in new docs, scripts, or agent instructions.

Gate results are provenance-based. A passing trace must not only contain semantic records such as `intent`, `reflection`, or `correction`; those records must resolve to real trace facts:

- `intent.sourceMessageId` resolves to a recorded message.
- `evidenceIds` resolve to evidence records.
- reflection triggers resolve to the blocker they claim to explain.
- corrections resolve to an existing reflection, target, and evidence.

## Examples

```powershell
aw run docs/experiments/v005-self-reflection/run.json
aw init-run docs/experiments/my-run --task "Fix behavior after missing validation."
aw test docs/experiments/v005-self-reflection
aw inspect docs/experiments/v005-self-reflection/self-correcting.trace.json
aw check commit docs/experiments/v005-self-reflection/self-correcting.trace.json
aw report docs/experiments/v005-self-reflection/self-correcting.trace.json --out test-results/self-correcting.md
```

## Exit Codes

```text
0 passed or completed
2 behavior blockers found
1 usage, command, config, or trace-loading failure
```

## Install And Development

```powershell
npm install -g .\agentwright-0.1.0.tgz
aw -h
```

Inside the source repo:

```powershell
corepack enable
corepack pnpm install
corepack pnpm run build
corepack pnpm test
corepack pnpm run smoke:package
```
