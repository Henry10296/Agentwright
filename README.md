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
AgentRun -> AgentEvent[] -> AgentDOM -> Locator -> Action / Expect -> Trajectory Review -> Reflection -> Correction -> Trace JSON -> CLI Gate
```

The current release is intentionally narrow. It focuses on observable internal agent behavior, not claims about model cognition.

## CLI Test Runner

The primary external interface is a Playwright-style command surface:

```bash
agentwright
```

That prints the command index. Each subcommand is implemented as its own TypeScript command module behind the single `cli.ts` entrypoint.

Current command surface:

```plain text
agentwright test              Run trace meta-tests
agentwright inspect           Inspect one trace
agentwright check             Run one fine-grained behavior check
agentwright check-intent      Check captured intent and criteria
agentwright check-evidence    Check evidence-backed behavior
agentwright check-trajectory  Check trajectory quality
agentwright check-reflection  Check self-reflection coverage
agentwright check-correction  Check correction closure
agentwright check-commit      Check commit readiness gates
agentwright trace             List or show trace records
agentwright report            Generate a markdown trace report
agentwright init              Create agentwright.config.json
agentwright show-report       Print saved runner results
```

The main external test command is:

```bash
agentwright test [trace-or-dir...]
```

In this workspace:

```powershell
.\agentwright.cmd test docs/experiments/v004-five-websites
```

Windows PowerShell does not load executables from the current directory as bare commands. If PowerShell suggests `.\agentwright`, use the checked-in command shim explicitly:

```powershell
.\agentwright.cmd -h
.\agentwright.cmd test -h
.\agentwright.cmd test docs/experiments/v004-five-websites
```

The package-manager path is also available after installing workspace links:

```powershell
corepack pnpm exec agentwright -h
corepack pnpm exec agentwright test docs/experiments/v004-five-websites
```

After package install/link, the command is the package bin:

```bash
agentwright test docs/experiments/v004-five-websites
```

The pnpm script remains available:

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
corepack pnpm exec agentwright check reflection test-results/agentwright/cli/self-correcting.trace.json
corepack pnpm exec agentwright check correction test-results/agentwright/cli/self-correcting.trace.json
corepack pnpm exec agentwright check commit test-results/agentwright/cli/self-correcting.trace.json
corepack pnpm exec agentwright trace list test-results/agentwright/cli/self-correcting.trace.json
corepack pnpm exec agentwright trace show reflection reflection_1 test-results/agentwright/cli/self-correcting.trace.json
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
  "testMatch": ["trace.json", "*-trace.json", "*.trace.json", "*.awtrace.json"],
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

v0.0.5 adds explicit self-reflection and correction gates:

```plain text
Behavior Blocker -> reflection.created -> correction.applied -> reflection.resolved -> agentwright check commit
```

See `docs/V0_0_5_DESIGN.md`.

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
corepack pnpm run demo:v003:agent-playwright
```

The demo writes:

```plain text
docs/experiments/v003-agent-playwright-demo/trace.json
docs/experiments/v003-agent-playwright-demo/TRACE_REPORT.md
```

## Five Website CLI Demo

```bash
corepack pnpm run demo:v004:five-websites
corepack pnpm run aw:test -- docs/experiments/v004-five-websites --output test-results/agentwright-five-websites
```

This generates five static website artifacts, five AgentWright traces, and validates them through the external CLI runner.

## v0.0.5 Self-Reflection Demo

```bash
corepack pnpm run demo:v005:self-reflection
corepack pnpm exec agentwright check reflection docs/experiments/v005-self-reflection/missing-reflection.trace.json
corepack pnpm exec agentwright check commit docs/experiments/v005-self-reflection/self-correcting.trace.json
corepack pnpm exec agentwright trace show reflection reflection_missing_validation docs/experiments/v005-self-reflection/self-correcting.trace.json
```

This generates one failing trace with an unresolved behavior blocker and one passing trace with `reflection.created`, `correction.applied`, and `reflection.resolved`.

## Local Checks

```bash
corepack enable
corepack pnpm install
corepack pnpm run build
corepack pnpm test
```

