# AgentWright

Playwright for Agent Runs.

AgentWright v0.0.1 validates this core loop:

```plain text
AgentEvent -> AgentDOM -> Locator -> Action / Expect -> Trace JSON -> Demo
```

The first release is intentionally narrow. Replay, codegen, full CLI polish, GUI trace viewing, and broad framework adapters are deferred to v0.0.2 or later.

## v0.0.1 Scope

- AgentEvent schema
- EventStore
- AgentDOM projection
- BehaviorLocator
- Auto-retrying expectations
- Command-queue based actions
- MockResearcherAdapter
- Trace JSON
- researcher-basic demo

## Local Checks

```bash
pnpm install
pnpm build
pnpm test
```

