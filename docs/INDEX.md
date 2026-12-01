# AgentWright Documentation Index

Purpose: CI-grade AI agent trace testing.

Core boundary:

```text
Playwright tests UI behavior.
AgentWright tests agent-internal behavior.
```

## Documents

```text
README.md             Install, pack, CLI, MCP, and API
docs/ARCHITECTURE.md  Architecture and design decisions
docs/BENCHMARK.md     Category comparison with neighboring tools
docs/EXAMPLES.md      Runnable examples with verified verdicts
docs/CONTRACTS.md     Writing behavior contracts (first one in 10 lines)
docs/ROADMAP.md       Direction-level roadmap
docs/CLI.md           Packaged CLI reference
docs/ADAPTER-SDK.md   Adapter SDK guide (write a platform adapter in ~60 lines)
docs/CI-CD.md         CI/CD integration guide (GitHub Actions, Jenkins, GitLab, pre-commit)
docs/MCP.md           MCP server reference
docs/V0_0_4_DESIGN.md Contract-gate design
docs/V0_0_5_DESIGN.md Reflection correction design
```

## Validation

```powershell
corepack pnpm run build
corepack pnpm test
corepack pnpm run smoke:package
```

Model output can provide traces. Deterministic AgentWright gates decide pass or fail.
