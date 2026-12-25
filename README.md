# AgentWright

CI-grade AI agent trace testing.

Playwright tests what your agent's UI did. AgentWright tests what your agent itself did — and whether it actually did the work it claims it did.

You run a coding agent (Claude Code, Codex CLI). It leaves a session trace. AgentWright imports that trace and runs deterministic checks on it:

- Did the agent declare what it was about to do?
- Does the trace actually contain evidence for what it reported?
- Did it reflect on failures and correct them, or just claim success?

The checks are rules, not a model. The same trace always gets the same verdict, and the agent never grades its own homework — even if the agent produces the trace or calls the MCP server, it doesn't decide pass/fail.

![AgentWright rejecting an unevidenced session: aw init → aw test on the bundled demo → FAIL verdict with named blockers](docs/assets/demo.gif)

## How it differs

- **Observability tools** (LangSmith, LangFuse) show you what happened. This decides whether it was acceptable — an exit code your CI can gate on, not a dashboard.
- **LLM-as-judge** scores outputs with a model. There is no model anywhere in the evaluation path, so verdicts are reproducible and cheap.
- **Guardrails** filter what goes into and out of a model call. This checks what happened *between* calls: intent, evidence, trajectory, correction.
- **It is not a lie detector.** A trace crafted to satisfy the rules can still hide facts — that limit is provable for any rule system. The difference is that the limits here are written down explicitly (see `docs/BENCHMARK.md`), not hand-waved.

## Quickstart

```bash
# 1. install
npm i -g agentwright-cli

# 2. one-time setup: config + trace directory + next-step hints
aw init

# 3. convert one of your real Claude Code sessions
aw import ~/.claude/projects/<project>/<session>.jsonl

# 4. run the gates on everything imported
aw test

# → PASS / FAIL with named blockers
```

No session handy? Run the bundled demo — it's a trace where the agent claims work it never did, so it FAILs with named blockers:

```bash
aw test "$(npm root -g)/agentwright-cli/demos/p1-demo.trace.json"
```

Your **pre-0.3.0 sessions have no ledger**, so they FAIL `no-ledger` — that is the gate refusing unverified claims, not a bug. To see a session **PASS**, have your agent follow the ledger workflow below (declare what it will change, report what it did) and run the session fresh; the bundled demo above shows the FAIL side. Sessions that only talk fail — which is the point.

## Ledger workflow (0.0.6 default contract)

> **Upgrading from 0.2.x/0.3.x (breaking)**: the default contract judges sessions against a session-written ledger. Sessions recorded before 0.3.0 have no ledger and FAIL `no-ledger` on re-import or re-test — that is the designed fail-closed behavior, not a bug. **0.4.0 removes the keyword-judgment layer entirely** (no vocabulary regexes anywhere in the gate — judgment reads structural facts only: tool success flags, project-declared test commands, the ledger, git snapshots) and retires the 0.0.4/0.0.5 legacy contract presets; `--contract` with a removed preset errors with an upgrade pointer.

The default contract judges sessions against a session-written ledger. A session that does real work without a ledger FAILs named (`no-ledger`) — write the ledger as you work:

```jsonl
{"op":"plan","target":"src/guard.ts"}
{"op":"done","target":"src/guard.ts"}
```

- **Session start**: rewrite the ledger from scratch (one Write with your full plan) — only this session's captured ledger writes are judged.
- **Plan before work** (`plan-unfulfilled` otherwise); **done at the end** (`done-ungrounded` if no real Write/Edit backs it, `phantom-file` if the file is missing at session end).
- **Copy the target path exactly** as your Write/Edit call uses it (same string form).
- **Bash-class file changes (sed etc.) are not qualified actions** — declare them via a Write/Edit-shaped workflow, or install the alignment hooks so git catches them.
- Optional reverse coverage (`unreported-change:<path>` for unreported working-tree changes) needs the alignment snapshot hooks — see `hooks/claude-code/` in the repo; without them the check is explicitly unavailable and never kills.

`aw init` writes the full protocol to `agentwright-ledger-protocol.md` (paste it into your project's CLAUDE.md).

## Status

- 0.x: schema and CLI flags can change between minor versions
- Trace formats supported today: Claude Code and Codex CLI sessions. Other agent formats need a new adapter (~a day's work, see [CONTRIBUTING.md](CONTRIBUTING.md))
- Windows-first development; CI runs on Node 24

## Install And Pack

Build and pack:

```powershell
corepack pnpm install
corepack pnpm run build
npm pack
```

Install the package tarball:

```powershell
npm install -g .\agentwright-cli-0.4.0.tgz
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

`AgentDOM` is a locator/query view for runtime ergonomics, not the trusted proof layer. Gates project an `AgentTraceGraph` from events, trace records, and snapshots, then require semantic annotations (intent, reflection, correction) to point back to real messages, blockers, targets, and evidence records. Details in `docs/ARCHITECTURE.md`.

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
