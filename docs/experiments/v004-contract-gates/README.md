# AgentWright v0.0.4 Contract Gates Demo

This demo shows AgentWright as an internal behavior testing runtime with first-class contracts.

## What It Proves

- A passing run can satisfy declared checkpoints and pass the pre-commit contract gate.
- A blocked run records a contract violation with contract id, gate id, checkpoint id, target event ids, reason, and suggested fix.
- Static trace replay can explain why commit was blocked without rerunning the adapter.

## Outputs

- `passing-trace.json`: satisfied contract.
- `blocked-trace.json`: rejected contract.
- `trace.json`: same as the blocked trace for CLI/report defaults.
- `TRACE_REPORT.md`: Markdown report for the blocked trace.

## Run

```powershell
corepack pnpm run demo:v004:contract-gates
corepack pnpm run cli -- inspect docs/experiments/v004-contract-gates/trace.json
```
