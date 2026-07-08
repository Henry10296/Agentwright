# AgentWright v0.0.5 Self-Reflection Demo

This demo proves the v0.0.5 loop:

```plain text
behavior blocker -> reflection.created -> correction.applied -> reflection.resolved -> check commit
```

The source is `run.json`. `aw run` consumes the existing trace files, generates `scenario.json`, writes markdown reports, and checks expected gates. It does not start an adapter or synthesize agent behavior.

Files:

- `run.json`: declarative AW trace scenario.
- `scenario.json`: generated scenario summary.
- `missing-reflection.trace.json`: has a major trajectory finding and fails `check reflection`.
- `self-correcting.trace.json`: records reflection, correction, evidence; passes `check reflection`, `check correction`, and `check commit`.
- `missing-reflection.report.md` and `self-correcting.report.md`: generated markdown reports.

Run:

```powershell
aw run docs/experiments/v005-self-reflection/run.json
aw test docs/experiments/v005-self-reflection
aw check reflection docs/experiments/v005-self-reflection/missing-reflection.trace.json
aw check commit docs/experiments/v005-self-reflection/self-correcting.trace.json
aw trace list docs/experiments/v005-self-reflection/self-correcting.trace.json
aw trace show reflection reflection_missing_validation docs/experiments/v005-self-reflection/self-correcting.trace.json
```
