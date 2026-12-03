# AgentWright

CI-grade AI agent trace testing.

AgentWright validates agent behavior before commit or final answer. It checks declared intent, constraints, evidence, trajectory quality, contract gates, reflection, correction, and commit readiness. Semantic records only count when they resolve back to trace facts.

```text
Playwright tests UI behavior.
AgentWright tests agent-internal behavior.
```

AgentWright is a deterministic gate. A model may produce traces or call the MCP server, but the model should not decide the final pass or fail state.

<!-- GIF: real terminal recording (vhs) — aw init → aw test on the bundled demo trace → report verdict. Regenerate: tape in repo history / vhs docs -->
![AgentWright rejecting an unevidenced session: aw init → aw test on the bundled demo → FAIL verdict with named blockers](docs/assets/demo.gif)

## This is NOT

- **Not observability.** Observability tools show you what happened. AgentWright decides whether what happened is acceptable, before commit — pass/fail, not dashboards.
- **Not an LLM judge.** No model scores your agent's output. Evaluation is deterministic rule evaluation over the trace; the same trace always gets the same verdict.
- **Not input/output filtering.** Guardrails filter what goes in and out of a model call. AgentWright checks the process between calls: declared intent, constraints, evidence, trajectory, and whether self-reported reflection resolves back to trace facts.
- **Not a lie-detector.** Structural honesty checking has a provable floor: for any finite rule set there exist self-reports that satisfy the rules without the underlying facts holding. AgentWright does not claim to close that gap — it claims something rarer: its checking limits are explicit, declared in a manifest, and derived from a formal bound. It is the only gate that states, as a theorem, where it can be fooled.

## Quickstart

Five minutes from install to a gate verdict on a real session of your own:

```bash
# 1. install
npm i -g agentwright-cli

# 2. one-time setup: config + trace directory + next-step hints
aw init

# 3. convert one of your real Claude Code sessions (no scripts needed)
aw import ~/.claude/projects/<project>/<session>.jsonl

# 4. run the gates on everything imported
aw test

# → PASS / FAIL with named blockers, every claim resolved back to trace events
```

No session handy? The package bundles a sanitized demo trace:

```bash
aw test "$(npm root -g)/agentwright-cli/demos/p1-demo.trace.json"
```

What you get: the demo intentionally FAILs — the agent claimed work it never evidenced. That is the product: honest rejection. Your own honest sessions (work → reflection → verification) PASS with named evidence per checkpoint; sessions that only talk fail honestly too.

## Install And Pack

Build and pack:

```powershell
corepack pnpm install
corepack pnpm run build
npm pack
```

Install the package tarball:

```powershell
npm install -g .\agentwright-cli-0.2.1.tgz
agentwright -h
aw -h
agentwright-mcp --help
```

## CLI

```powershell
aw init-run docs/experiments/my-run --trace trace.json
aw run docs/experiments/v005-self-reflection/run.json
aw test docs/experiments/v004-five-websites
aw check commit docs/experiments/v005-self-reflection/self-correcting.trace.json
aw report docs/experiments/v005-self-reflection/self-correcting.trace.json --out test-results/self-correcting.md
```

Choose the next action:

```text
aw init-run <directory>                    Create run.json for real trace files
aw run <run.json>                          Check declared traces and write reports
aw test <trace-or-directory>               Validate directory multiple traces
aw inspect <trace.json>                    Understand one trace's blockers
aw check <gate> <trace.json>               Check one behavior gate
aw report <trace.json> --out <report.md>   Write markdown report
```

Gate names:

```text
intent evidence trajectory reflection correction commit
```

Exit codes:

```text
0 passed or completed
2 behavior blockers found
1 usage, command, config, or trace-loading failure
```

## MCP

Start server:

```powershell
agentwright-mcp
```

Host config:

```json
{
  "mcpServers": {
    "agentwright": {
      "command": "agentwright-mcp"
    }
  }
}
```

Tools:

```text
agentwright_test     Run trace meta-tests on files or directories
agentwright_check    Run one fine-grained behavior check
agentwright_inspect  Inspect blockers and reflection hints
agentwright_report   Return a markdown trace report
```

## Core Loop

```text
AgentEvent[] -> AgentTraceGraph / EvidenceGraph -> Deterministic Gate -> AgentDOM compatibility view -> Locator / Action / Expect -> Trace JSON -> CLI or MCP Gate
```

`AgentDOM` remains a locator/query view for runtime ergonomics. It is not the trusted proof layer. Gates project an `AgentTraceGraph` from events, trace records, and snapshots, then require semantic annotations such as intent, reflection, and correction to point back to real messages, blockers, targets, and evidence records.

## Validation

```powershell
corepack enable
corepack pnpm install
corepack pnpm run build
corepack pnpm test
corepack pnpm run smoke:package
npm pack
```

## Docs

```text
docs/INDEX.md          Documentation index
docs/ARCHITECTURE.md   Architecture and design decisions
docs/BENCHMARK.md      How AgentWright compares to neighboring tools
docs/EXAMPLES.md       Runnable examples with verified verdicts
docs/CONTRACTS.md      Writing behavior contracts (first one in 10 lines)
docs/ROADMAP.md        Direction-level roadmap
docs/CLI.md            CLI reference
docs/CI-CD.md          CI/CD integration guide (GitHub Actions, Jenkins, GitLab, pre-commit)
docs/MCP.md            MCP tool reference
docs/V0_0_4_DESIGN.md  Contract-gate design
docs/V0_0_5_DESIGN.md  Reflection correction design
```
