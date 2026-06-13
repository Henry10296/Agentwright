# AgentWright v0.0.2 Freeze Record

Date: 2026-06-13
Status: sealed with known limits

## Release Decision

AgentWright v0.0.2 is frozen as the evidence-backed artifact validation MVP.

This freeze means:

- no more feature expansion inside v0.0.2;
- no more demo inflation as release evidence;
- remaining product-quality gaps move to v0.0.3;
- v0.0.2 claims are limited to trace schema, artifact validation, evidence bundles, feedback lifecycle, regression binding, and Markdown reporting.

It does not mean AgentWright can fully judge agent intent, action quality, or trajectory quality beyond the explicit event/evidence contract.

## Branch Freeze

Freeze branch:

```plain text
codex/v0.0.2-freeze
```

Branch policy:

- this branch is a sealed v0.0.2 snapshot;
- do not add new v0.0.2 features on this branch;
- only documentation corrections or release-critical metadata fixes are allowed after freeze;
- v0.0.3 work must start from a new branch;
- pushing this branch should happen only after the local freeze commit is reviewed.

## Delivered Scope

- Trace schema upgraded to 0.0.2.
- Artifact, validation, evidence, feedback, and regression records are first-class trace surfaces.
- AgentDOM projects artifacts, validations, evidence, and feedback.
- Locators added for artifact, validation, evidence, and feedback nodes.
- Expect matchers added for evidence-backed validation and feedback regression gates.
- HTML artifact persistence and deterministic validators added.
- Markdown report generator added.
- v0.0.1 legacy report compatibility retained.
- `artifact-validation-space-orbs` test records evidence-backed validation.
- Medium-games experiment records 10 generated artifacts with unique gameplay checks.
- AgentWright self-audit records its own remaining blockers as trace evidence.

## Evidence

- `corepack pnpm test`: 69/69 passed.
- Medium games experiment: 10/10 passed.
- Medium games totals: 110 validations, 120 evidence bundles, 10 feedback records.
- AgentWright self-audit: blocked, 8 validations, 5 failed findings, 5 feedback records.

Primary artifacts:

- `docs/experiments/v002-medium-games/gallery.html`
- `docs/experiments/v002-medium-games/REPORT.md`
- `docs/experiments/v002-medium-games/results.json`
- `docs/experiments/agentwright-self-audit/REVIEW.md`
- `docs/experiments/agentwright-self-audit/TRACE_REPORT.md`
- `docs/experiments/agentwright-self-audit/trace.json`

## Known Limits

These are accepted as out of v0.0.2 scope and must not be hidden:

- AgentWright does not yet define a first-class policy for judging agent intent understanding, action quality, or trajectory quality.
- The medium-games experiment is not part of the default `pnpm test` gate.
- `ValidationKind` accepts arbitrary custom strings without a registry, owner, severity, or required evidence schema.
- `AgentTraceV002.result.blockerIds` is defined but not populated by `TraceRecorder`.
- `evidence.attached` still mixes legacy claim evidence and v0.0.2 target evidence under the same event type.
- Browser, screenshot, or canvas-pixel checks are optional artifact-specific evidence adapters, not AW core.

## Final Boundary

v0.0.2 is valid as:

```plain text
From trace to evidence.
```

v0.0.2 is not valid as:

```plain text
Automatic agent-intent judge, universal action-quality judge, or autonomous trajectory evaluator.
```

## Next Version Candidates

v0.0.3 should focus on:

- agent behavior policy checks;
- trajectory and action-quality evidence;
- validation registry and evidence requirements;
- structured blocker IDs in trace results;
- cleanup of legacy and v0.0.2 evidence attachment semantics;
- optional browser-runtime evidence adapters for browser artifacts;
- optional CI gate for showcase experiments.
