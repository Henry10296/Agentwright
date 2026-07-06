# AgentWright v0.0.5 Self-Reflection Demo

This demo proves the v0.0.5 loop:

```plain text
behavior blocker -> reflection.created -> correction.applied -> reflection.resolved -> check commit
```

The source is `run.json`. `aw run` starts the configured adapter runs, records events, generates `scenario.json`, writes trace/report artifacts, and checks the expected gates. Do not hand-write `scenario.json` or add another one-off script for this experiment.

Files:

- `run.json`: declarative AW run source.
- `scenario.json`: generated event scenario snapshot.
- `missing-reflection.trace.json`: has a major trajectory finding and fails `check reflection`.
- `self-correcting.trace.json`: records reflection, correction, and evidence; passes `check reflection`, `check correction`, and `check commit`.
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
