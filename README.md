# AgentWright

Meta-tests for Agent Runs.

AgentWright is a validation environment for agents that need to inspect their own behavior, reflect on failures, and correct themselves before committing an answer. Its CLI is the external test entrypoint: another agent, CI job, or harness can feed AgentWright a trace and receive a pass/fail result plus reflection hints.

AgentWright is not a web app tester, a general eval platform, or an artifact generator. Its core job is to test an agent from the inside: intent capture, constraints, plan, tool path, evidence, trajectory findings, contract violations, reflection hints, and final commit actability.

The public mental model is:

```plain text
Playwright tests UI behavior.
AgentWright tests agent-internal behavior.
```

AgentWright validates this core loop:

```plain text
AgentRun -> AgentEvent[] -> AgentDOM -> Locator -> Action / Expect -> Trajectory Review -> Trace JSON -> Report
```

The current release is intentionally narrow. It focuses on observable internal agent behavior, not claims about model cognition.

## CLI Test Runner

The primary external interface is:

```bash
agentwright test [trace-or-dir...]
```

In this workspace:

```bash
corepack pnpm run aw:test -- docs/experiments/v004-contract-gates
```

Exit codes:

- `0`: the agent behavior passed the meta-test.
- `2`: AgentWright found blockers and printed reflection hints.
- `1`: CLI usage or trace loading failed.

Useful variants:

```bash
corepack pnpm run aw:test -- docs/experiments/v004-contract-gates --reporter json
corepack pnpm run aw:test -- docs/experiments/v004-contract-gates --output test-results/agentwright
corepack pnpm run aw:test -- docs/experiments/v004-contract-gates/trace.json --report docs/experiments/v004-contract-gates/TRACE_REPORT.md
corepack pnpm run cli -- inspect docs/experiments/v004-contract-gates/trace.json
```

`report` remains available, but it is an output format, not the main product surface:

```bash
corepack pnpm run cli -- report docs/experiments/v004-contract-gates/trace.json --out docs/experiments/v004-contract-gates/TRACE_REPORT.md
```

Initialize a local config:

```bash
corepack pnpm run cli -- init --config agentwright.config.json
```

Example config:

```json
{
  "testDir": "docs/experiments",
  "testMatch": ["trace.json", "*-trace.json", "*.awtrace.json"],
  "reporter": "line",
  "outputDir": "test-results/agentwright"
}
```

## Core Scope

- `@agentwright/core`: AgentEvent, EventStore, AgentDOM projection, AgentRun, AgentContext, command queue, TraceRecorder
- `@agentwright/locator`: BehaviorLocator and AgentDOM queries
- `@agentwright/expect`: auto-retrying behavior expectations
- `@agentwright/actions`: command-queue based approve, block, and commit
- `@agentwright/adapters`: MockResearcherAdapter
- `@agentwright/test`: test fixture API for agent-internal behavior tests

v0.0.3 adds first-class internal behavior surfaces:

```plain text
Intent -> Constraints -> Success Criteria -> Plan -> Trajectory -> Findings -> Quality Gate -> Commit
```

v0.0.4 adds the external meta-test gate:

```plain text
Trace JSON -> agentwright test -> Contract Violations -> Reflection Hints -> Pass / Fail
```

See `docs/V0_0_4_DESIGN.md`.

## Demo Shape

```typescript
import { test, expect } from "@agentwright/test";

test("researcher grounds claims before final answer", async ({ aw }) => {
  const context = await aw.newContext({
    tools: { web_search: "mocked" },
    memory: "isolated",
    budget: { maxSteps: 10 }
  });

  const run = await context.newRun("researcher");

  await run.start("Research the latest React release.");

  const search = run.getByRole("tool_call", { name: "web_search" });
  await expect(search).toBeRequested();
  await search.approve();

  const claim = run.getByRole("claim", { name: /React/ });
  await expect(claim).toAppear();
  await expect(claim).toHaveEvidence();

  const final = run.getByRole("decision", { name: "final_answer" });
  await expect(final).toBeCommitable();
  await final.commit();

  await run.finished();
});
```

## v0.0.3 Demo

```bash
pnpm run demo:v003:agent-playwright
```

The demo writes:

```plain text
docs/experiments/v003-agent-playwright-demo/trace.json
docs/experiments/v003-agent-playwright-demo/TRACE_REPORT.md
```

## Local Checks

```bash
pnpm install
pnpm build
pnpm test
```

