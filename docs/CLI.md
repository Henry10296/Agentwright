# AgentWright CLI

Binary: `aw` or `agentwright`.

Purpose: run deterministic checks over AgentWright trace JSON. The CLI must not pretend to be the agent that produced the trace.

## Choose Next Action

```text
Need create a trace scenario config        -> aw init-run <directory> --trace <trace.json>
Need run a declared trace scenario         -> aw run <run.json>
Need validate directory or multiple traces -> aw test <trace-or-directory>
Need understand one trace's blockers       -> aw inspect <trace.json>
Need check one behavior gate               -> aw check <gate> <trace.json>
Need markdown artifact                     -> aw report <trace.json> --out <report.md>
Need inspect raw trace records             -> aw trace <list|show> ...
Need local config file                     -> aw init
Need saved runner results                  -> aw show-report
```

## Run Scenarios

`aw run` consumes real trace JSON files declared in `run.json`. It generates `scenario.json`, writes requested reports, and checks expected gates. It does not start an agent adapter, execute an AI task, or synthesize trace events.

```powershell
aw init-run docs/experiments/my-run --trace trace.json
aw run docs/experiments/my-run/run.json
aw run docs/experiments/v005-self-reflection/run.json
```

If the declared trace file does not exist, `aw run` fails. Create or copy a real trace first.

## Behavior Gates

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

Gate results are provenance-based. Passing traces must not only contain semantic records such as `intent`, `reflection`, or `correction`; records must resolve real trace facts:

- `intent.sourceMessageId` resolves a recorded message.
- `evidenceIds` resolve evidence records.
- reflection triggers resolve blocker claims or findings.
- corrections resolve an existing reflection, target, and evidence.

## Examples

```powershell
aw run docs/experiments/v005-self-reflection/run.json
aw test docs/experiments/v005-self-reflection
aw inspect docs/experiments/v005-self-reflection/self-correcting.trace.json
aw check commit docs/experiments/v005-self-reflection/self-correcting.trace.json
aw report docs/experiments/v005-self-reflection/self-correcting.trace.json --out test-results/self-correcting.md
```

## Exit Codes

```text
0  passed or completed
2  behavior blockers found
1  usage, command, config, or trace-loading failure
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
