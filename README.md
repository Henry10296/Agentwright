# AgentWright

Internal tests for Agent Runs.

AgentWright is not a web app tester, a general eval platform, or an artifact generator. Its core job is to test an agent from the inside: intent capture, constraints, plan, tool path, evidence, trajectory findings, and final commit actability.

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

The next design target is v0.0.4 contract gates:

```plain text
User Intent -> AgentContract -> Checkpoints -> Gates -> Contract Violations -> Commit Block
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

