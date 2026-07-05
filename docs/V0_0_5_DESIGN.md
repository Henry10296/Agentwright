# AgentWright v0.0.5 Design

v0.0.4 is sealed at tag `v0.0.4`. v0.0.5 returns AgentWright to the core product: automated tests for an agent's own behavior, including whether it reflected on a failure and corrected itself before commit.

## Goal

AgentWright must make self-reflection observable. A trace should not merely say "the agent improved"; it must show the trigger, root cause, correction plan, applied correction, evidence, and final resolution.

Core loop:

```plain text
Behavior Blocker -> reflection.created -> correction.applied -> reflection.resolved -> fine-grained CLI gate
```

## Trust Boundary

`intent`, `reflection`, and `correction` are annotations over the trace, not trusted facts by themselves. Gates must resolve those annotations through an `AgentTraceGraph`:

- intent must derive from a recorded `message.sent`.
- evidence references must resolve to real `evidence.created` or trace evidence records.
- reflection must point to an existing blocker trigger such as feedback, trajectory finding, contract violation, validation failure, or intent mismatch.
- correction must close an existing reflection, target an existing trace record, and carry resolvable evidence.

`AgentDOM` remains as a compatibility/query view for locators and matchers. It is not the authoritative proof structure for pass/fail.

## New Trace Surface

v0.0.5 adds first-class events:

```plain text
reflection.created
reflection.resolved
correction.applied
```

`reflection.created` records:

- `triggerType`: feedback, trajectory finding, contract violation, validation failure, or intent mismatch.
- `triggerId`: the exact behavior problem being reflected on.
- `rootCause`: why the agent thinks it failed.
- `correctionPlan`: what it will change.
- `targetEventIds`: trace events that prove the failure context.

`correction.applied` records:

- `reflectionId`: the reflection it answers.
- `targetType` and `targetId`: what was corrected.
- `evidenceIds`: proof that the correction happened.

`reflection.resolved` closes the loop with evidence.

## Fine-Grained CLI

The CLI is no longer one coarse runner. v0.0.5 adds small commands that external agents and CI can call independently:

```plain text
agentwright check intent <trace.json>
agentwright check evidence <trace.json>
agentwright check trajectory <trace.json>
agentwright check reflection <trace.json>
agentwright check correction <trace.json>
agentwright check commit <trace.json>
agentwright trace list <trace.json>
agentwright trace show reflection <id> <trace.json>
```

The older flat command aliases remain available for compatibility:

```plain text
agentwright check-intent <trace.json>
agentwright check-evidence <trace.json>
agentwright check-trajectory <trace.json>
agentwright check-reflection <trace.json>
agentwright check-correction <trace.json>
agentwright check-commit <trace.json>
```

Each command returns:

- exit `0` when that slice passes.
- exit `2` when that slice has behavior blockers.
- human-readable `blocker:` and `hint:` lines.

`check reflection` requires blockers to have explicit reflection records. `check correction` requires those reflections to have evidence-backed corrections and be resolved. `check commit` allows a past major finding only when the trace proves the reflection/correction loop is closed.

Runtime matchers, runtime actions, and CLI checks share the same gate engine in `@agentwright/core`. The runtime path may pass live `AgentDOM`, while the CLI path passes saved `AgentTrace`; both are normalized into an `AgentTraceGraph` before gate checks run. This keeps `expect(final).toBeCommitable()`, `final.commit()`, and `agentwright check commit <trace.json>` from drifting into separate rule sets.

## Automated Behavior Testing

v0.0.5 proves the self-testing loop in three places:

- Core projection test: `projectAgentDOM` replays reflection and correction nodes from events.
- Runtime test: `@agentwright/test` runs the `reflective-self-correction` adapter, observes a behavior blocker, checks `reflection` and `correction` nodes, and allows `expect(final).toBeCommitable()` only after the correction loop is closed.
- Live adapter test: hard validation failure in the Ollama adapter emits `reflection.created` before the failed run closes.
- CLI tests: one trace fails for missing self-reflection, while a self-correcting trace passes `check reflection`, `check correction`, and `check commit`.
- Gate engine tests: the same behavior blocker produces the same commit blocker through live DOM input and saved trace input, and invalid provenance is rejected for missing intent source messages, missing evidence IDs, missing reflection triggers, and missing correction evidence.

This keeps AgentWright scoped to observable internal behavior. It does not claim to inspect hidden model cognition; it tests trace-backed behavior records.
