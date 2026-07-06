# AgentWright v0.0.5 Self-Reflection Demo

This demo proves the v0.0.5 loop:

```plain text
behavior blocker -> reflection.created -> correction.applied -> reflection.resolved -> check commit
```

The generated artifacts come from `scenario.json` through the generic runner `scripts/run-trace-scenario.mjs`. Do not add another one-off script for this experiment.

Files:

- `scenario.json`: declarative scenario source.
- `missing-reflection.trace.json`: has a major trajectory finding and fails `check reflection`.
- `self-correcting.trace.json`: records reflection, correction, and evidence; passes `check reflection`, `check correction`, and `check commit`.
- `missing-reflection.report.md` and `self-correcting.report.md`: generated markdown reports.

Run:

```powershell
corepack pnpm run demo:v005:self-reflection
corepack pnpm exec agentwright check reflection docs/experiments/v005-self-reflection/missing-reflection.trace.json
corepack pnpm exec agentwright check commit docs/experiments/v005-self-reflection/self-correcting.trace.json
corepack pnpm exec agentwright trace list docs/experiments/v005-self-reflection/self-correcting.trace.json
corepack pnpm exec agentwright trace show reflection reflection_missing_validation docs/experiments/v005-self-reflection/self-correcting.trace.json
```
