# AgentWright

Playwright for Agent Runs.

AgentWright v0.0.1 validates this core loop:

```plain text
AgentEvent -> AgentDOM -> Locator -> Action / Expect -> Trace JSON -> Demo
```

The first release is intentionally narrow. Replay, codegen, full CLI polish, GUI trace viewing, and broad framework adapters are deferred to v0.0.2 or later.

## v0.0.1 Scope

- `@agentwright/core`: AgentEvent, EventStore, AgentDOM projection, AgentRun, AgentContext, command queue, TraceRecorder
- `@agentwright/locator`: BehaviorLocator and AgentDOM queries
- `@agentwright/expect`: auto-retrying behavior expectations
- `@agentwright/actions`: command-queue based approve, block, and commit
- `@agentwright/adapters`: MockResearcherAdapter
- `@agentwright/test`: test fixture API and researcher-basic demo

The demo writes trace JSON to:

```plain text
.agentwright/traces/{runId}.json
```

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

## Local Checks

```bash
pnpm install
pnpm build
pnpm test
```

## Experiment Records

- `docs/OLLAMA_GAME_DEMO_REPORT.md`: local Ollama game-generation record, including prompt, model behavior, manual fixes, validation, and feedback.
- `docs/experiments/ollama-game-15/MANUAL_REVIEW.md`: manual review of the 15-run Ollama benchmark, including blockers and product feedback.
- `docs/experiments/ollama-adapter-15-game-cases/REPORT.md`: 15 deterministic OllamaAdapter mini-game cases that trace prompt, response, validation, feedback, and commit.
- `demos/ollama-mini-games/index.html`: playable 15-game Canvas suite.
- `docs/experiments/ollama-mini-games-real/REPORT.md`: per-game AgentWright trace report for the playable 15-game suite.
- `demos/ollama-space-orbs/index.html`: playable single-file Canvas demo produced from that experiment.

