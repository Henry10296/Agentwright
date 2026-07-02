# AgentWright Project Management

## Project Goal

AgentWright is an internal testing runtime for instrumented AgentRuns. It tests observable agent-internal behavior: intent, constraints, plan, tool path, evidence, trajectory findings, and final commit actability.

It is not a web app tester, artifact generator, or generic eval scoreboard. The closest analogy is:

```plain text
Playwright tests UI behavior.
AgentWright tests agent-internal behavior.
```

Core loop:

```plain text
AgentEvent -> AgentDOM -> Locator -> Action / Expect -> Trajectory Review -> Trace JSON -> Report
```

## Release Lanes

### v0.0.1 Core

Required outcomes:

- A TypeScript workspace builds cleanly.
- `pnpm test` runs the researcher-basic demo.
- Every `AgentEvent` has `id`, `runId`, and `timestamp`.
- `approve`, `block`, and `commit` enqueue commands instead of writing confirmed events directly.
- The adapter consumes the command queue and emits confirmation events.
- Trace JSON records events, expectations, actions, and final result.

### v0.0.2 Deferred

- Static replay from trace.
- Deterministic codegen from trace.
- CLI polish: `init`, `test`, `replay`, `codegen`.
- Markdown report.
- Snapshot inspection UX.

### v0.0.3 Agent-Internal Trajectory Quality

- Intent, constraint, success criteria, plan, trajectory, step quality, and trajectory finding are first-class trace objects.
- Deterministic trajectory review generates trace-backed findings instead of relying on a single judge score.
- Final commit can be blocked by internal behavior quality gates.

### v0.0.4 Agent-Internal Contract Gates

- User intent, scope boundaries, required checkpoints, and stop gates become a declared `AgentContract`.
- The runtime can fail a run before final commit when the agent skips inspection, leaves scope, makes unsupported claims, or violates denied paths/tools.
- Reports explain the exact contract, checkpoint, gate, violation, evidence, and target event ids behind a block.
- See `docs/V0_0_4_DESIGN.md`.

## Milestones

### M0: Repository Setup

- GitHub repository exists.
- Branch policy is documented.
- Labels and issue templates are created.
- CI runs install, build, and test.
- `main` is protected.

### M1: Protocol Foundation

- `AgentEvent` schema implemented with runtime validation.
- `EventStore` append is immutable.
- `waitForEventAfter` is cursor-based.
- Projection tests pass.

### M2: Runtime Surface

- `AgentRun` and `AgentContext` are usable through test fixtures.
- `AgentDOM` projection supports messages, tool calls, claims, evidence, obligations, decisions, and violations.
- `BehaviorLocator` is lazy.
- Strict resolution is applied only to actions and single-node matchers.

### M3: Actions and Expectations

- Expectations pass focused tests.
- `approve`, `block`, and `commit` use the controller command queue.
- Action timeout does not emit false confirmation events.

### M4: Mock Adapter and Trace

- `MockResearcherAdapter` completes the researcher-basic flow.
- Adapter emits obligations and resolves them before final commit.
- Trace JSON is written on pass and failure.
- Trace never contains unconfirmed action facts.

## Definition of Done

A v0.0.1 task is done only when:

- It has focused tests.
- It does not widen scope into v0.0.2 features.
- It preserves the command-queue control model.
- It keeps event ids and target ids separate.
- It updates docs if it changes public API or protocol semantics.
- It passes `pnpm build` and `pnpm test`.

