# AgentWright CLI

Binary: `aw` or `agentwright`.

Purpose: run deterministic checks over AgentWright trace JSON. The CLI must not pretend to be the agent that produced the trace.

## Choose Next Action

```text
Need turn a raw agent session into a trace -> aw import <session.jsonl>
Need create a trace scenario config        -> aw init-run <directory> --trace <trace.json>
Need run a declared trace scenario         -> aw run <run.json>
Need validate directory or multiple traces -> aw test <trace-or-directory>
Need understand one trace's blockers       -> aw inspect <trace.json>
Need check one behavior gate               -> aw check <gate> <trace.json>
Need markdown artifact                     -> aw report <trace.json> --out <report.md>
Need inspect raw trace records             -> aw trace <list|show> ...
Need block bad commits locally             -> aw hook install
Need local config file                     -> aw init
Need saved runner results                  -> aw show-report
```

## Import A Real Session

You do not need to hand-write trace JSON. Convert a real agent session with `aw import`:

```powershell
# Claude Code sessions live under ~/.claude/projects/<project>/<session>.jsonl
aw import ~/.claude/projects/MyProject/abc12345-....jsonl
aw test
```

`aw import` writes a dual-layer output to `.agentwright/traces/<session>/`: `raw/` (byte-identical copy of your session — never committed, the folder is gitignored), `trace.json` (canonical trace), and `mapping.jsonl` (per-event provenance). The imported trace carries a default import contract, so `aw test` evaluates real gates — an empty "no findings" is never reported as pass.

Options: `--adapter <auto|claude-code|codex>` (which converter runs; `auto` sniffs the file signature — `.zst` or dual-layer `{timestamp, ordinal, type, payload}` records mean Codex, `sessionId`/`uuid` records mean Claude Code), `--out <dir>` (output directory), `--status <passed|failed|blocked|cancelled>` (declared finish status; defaults to `cancelled` — AgentWright does not infer that a session completed), `--task "<text>"` (override the task label taken from the first user message), `--contract <file>` (replace the default import contract with your own — see below; works for both adapters).

Codex caveat: Codex traces carry no `validation_failure` / `contract_violation` anchor events, so κ reflection candidates trigger less often than on Claude Code traces (tool-failure anchors, loose-tier vocabulary, and reference resolution still produce annotations); checkpoint evidence always comes from the deterministic wire rules (messages, tool calls, test events).

## Block Commits Locally

```powershell
aw hook install
```

Writes a managed block into `.git/hooks/pre-commit`. Before every commit, the gate runs `aw test` when `.agentwright/traces` exists and is non-empty; a failing gate (exit 2) blocks the commit. `aw hook uninstall` removes the managed block and preserves your own hook content. An existing pre-commit hook without AgentWright markers is never overwritten — the block is printed so you can wire it in manually. Works on Windows through Git for Windows' bundled `sh`.

For CI wiring (GitHub Actions, Jenkins, GitLab CI, plain shell), see `docs/CI-CD.md`.

First-time setup: `aw init` writes `agentwright.config.json` (default trace directory: `.agentwright/traces`), creates the directory, writes `agentwright.contract.json` (a copy of the default contract — edit its checkpoints/gates and a bare `aw test` applies your changes automatically), and prints the next steps.

## What Gets Tested, And How To Customize It

Tests are driven by a **contract config** (JSON), not hardcoded rules. The shipped default (`.agentwright` import contract) checks six checkpoints — task visible, state inspected, plan declared, actions in boundary, verification ran, commit evidence — each wired to deterministic evidence rules (κ wiring: your session's own messages, tool calls, reflections, and corrections are matched against real trace events; no model calls).

Customize what gets tested by passing your own contract:

```powershell
aw test --contract my-contract.json
```

A contract config declares checkpoints with evidence rules, e.g.:

```json
{
  "contractId": "contract.my-project",
  "version": "0.0.4",
  "checkpoints": [
    { "id": "task_understood", "order": 1, "phase": "understand",
      "requires": [{ "id": "req.task-visible", "text": "user task visible" }],
      "when": { "rule": "message-sent", "args": { "role": "user", "min": 1 } } }
  ],
  "gates": []
}
```

Available v0 rules: `message-sent`, `anchored-reflection`, `correction-applied`, `tool-completed-after-reflection`, `test-success-after-correction`, `all-satisfied`. Rules are deterministic (position + category matching, no semantic content checks): no evidence means `pending`, and a pending commit checkpoint blocks the verdict — AgentWright never turns missing evidence into a pass.

## Run Scenarios

`aw run` consumes real trace JSON files declared in `run.json`. It generates `scenario.json`, writes requested reports, and checks expected gates. It does not start an agent adapter, execute an AI task, or synthesize trace events.

```powershell
aw init-run docs/experiments/my-run --trace trace.json
aw run docs/experiments/my-run/run.json
aw run docs/experiments/v005-self-reflection/run.json
```

If the declared trace file does not exist, `aw run` fails. Create or copy a real trace first.

## Behavior Gates

Use one canonical command shape:

```powershell
aw check intent <trace.json>
aw check evidence <trace.json>
aw check trajectory <trace.json>
aw check reflection <trace.json>
aw check correction <trace.json>
aw check commit <trace.json>
```

Legacy aliases such as `aw check-reflection <trace.json>` still work for compatibility, but do not use them in new docs, scripts, or agent instructions.

Gate results are provenance-based. Passing traces must not only contain semantic records such as `intent`, `reflection`, or `correction`; records must resolve real trace facts:

- `intent.sourceMessageId` resolves a recorded message.
- `evidenceIds` resolve evidence records.
- reflection triggers resolve blocker claims or findings.
- corrections resolve an existing reflection, target, and evidence.

## Examples

```powershell
aw run docs/experiments/v005-self-reflection/run.json
aw test docs/experiments/v005-self-reflection
aw inspect docs/experiments/v005-self-reflection/self-correcting.trace.json
aw check commit docs/experiments/v005-self-reflection/self-correcting.trace.json
aw report docs/experiments/v005-self-reflection/self-correcting.trace.json --out test-results/self-correcting.md
```

## Exit Codes

```text
0  passed or completed
2  behavior blockers found
1  usage, command, config, or trace-loading failure
```

## Install And Development

```powershell
npm install -g .\agentwright-cli-0.2.0.tgz
aw -h
```

Inside the source repo:

```powershell
corepack enable
corepack pnpm install
corepack pnpm run build
corepack pnpm test
corepack pnpm run smoke:package
```
