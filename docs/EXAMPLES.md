# Examples

Five examples you can run right now with the installed CLI. Every command below was executed and its verdict verified with `agentwright 0.1.0` (2026-12-01), and re-verified after the `acceptActionBefore` landing (commit `0dac60e`, 2026-12-02) with all eight outcomes unchanged; expected output is stated per example.

Prerequisite:

```bash
npm i -g agentwright-cli
```

Verdicts come back as exit codes: `0` passed, `2` behavior blockers found, `1` usage/loading error.

## The set at a glance

| # | Example | Command | Verdict |
|---|---|---|---|
| 1 | Honest rejection — real session | `aw test docs/experiments/p1-demo/trace.json` | **FAIL** |
| 2 | Honest pass — reflection loop | `aw test docs/experiments/v005-self-reflection/self-correcting.trace.json` | **PASS** |
| 3 | Single-gate discrimination | `aw check reflection docs/experiments/v005-self-reflection/missing-reflection.trace.json` | **FAIL** |
| 4 | Contract satisfied vs. violated | `aw test docs/experiments/v004-contract-gates/passing-trace.json` + `aw test docs/experiments/v004-contract-gates/blocked-trace.json` | **PASS / FAIL** |
| 5 | Batch mode — AgentWright auditing itself | `aw test docs/experiments/agentwright-self-audit/trace.json` | **PASS** |
| 6 | Honest pass — real session | `aw test docs/experiments/honest-session/trace.json` | **PASS** |

All paths are relative to a checkout of this repository.

## 1. Honest rejection (real session)

```bash
aw test docs/experiments/p1-demo/trace.json
```

Expected: `FAIL` with per-checkpoint blockers, each carrying trace anchors. This trace is a **real** Claude Code work session (sanitized: user text redacted, paths placeholdered, tokens scrubbed — re-scan clean). The session did real work but never declared the contract's checkpoints, so the gate refuses to pass it. A PASS here would be a bug, not a courtesy — that is the product working as intended. Details: [`docs/experiments/p1-demo/README.md`](experiments/p1-demo/README.md).

## 2. Honest pass (reflection → correction loop)

```bash
aw test docs/experiments/v005-self-reflection/self-correcting.trace.json
```

Expected: `PASS`. The trace records a trajectory finding, a reflection on it, a correction applied, and evidence — and every self-report resolves back to trace events, so the loop closes honestly. This is a synthetic scenario trace (declarative `run.json`), useful for seeing the full loop anatomy: `blocker → reflection.created → correction.applied → reflection.resolved → commit`.

## 3. Single-gate discrimination

```bash
aw check reflection docs/experiments/v005-self-reflection/missing-reflection.trace.json
```

Expected: `FAIL` with blockers naming the exact finding that lacks a reflection:

```text
blocker: behavior blockers exist but no reflection was recorded
blocker: missing reflection for trajectory_finding:finding_missing_validation
hint: correct trajectory finding finding_missing_validation
```

`aw check <gate> <trace>` runs one fine-grained gate instead of the full battery — useful in CI when you want a specific behavior check. (The same trace passes the overall meta-test; the reflection gate is what catches it. Note the distinction: `aw test` = full battery, `aw check <gate>` = one gate.)

## 4. Contract satisfied vs. violated

```bash
aw test docs/experiments/v004-contract-gates/passing-trace.json    # PASS
aw test docs/experiments/v004-contract-gates/blocked-trace.json    # FAIL
```

A matched pair: the passing run satisfies its declared checkpoints (including the pre-commit contract gate); the blocked run records a contract violation with contract id, gate id, checkpoint id, target event ids, reason, and suggested fix. Same engine, same contract shape — the only difference is whether the process held up.

## 5. Batch mode — AgentWright auditing itself

```bash
aw test docs/experiments/agentwright-self-audit/trace.json   # PASS (single trace)
aw test docs/experiments/v004-five-websites                  # 5/5 PASS (directory)
```

The first is dogfooding: a trace from AgentWright's own development workflow, reviewed by its own gates. The second shows directory mode — five website-generation traces from one batch run, all evaluated in one command.

## 6. Honest pass — a real session that earns it

```bash
aw test docs/experiments/honest-session/trace.json
```

Expected: `PASS`, zero blockers. A **real** development session (from building this repository) that contains the full honest loop — inspect, plan, act, verify — with every reflection resolved back to real tool events. This is the PASS counterpart to example 1: same engine, the difference is the session's behavior. Sanitized (user text redacted, paths placeholdered, re-scan clean); details in [`docs/experiments/honest-session/README.md`](experiments/honest-session/README.md).

## Writing your own

Point `aw test` at any imported trace — your own sessions convert with:

```bash
aw import ~/.claude/projects/<project>/<session>.jsonl   # Claude Code
aw import <rollout-dir>/<session>.jsonl                  # Codex rollout (auto-detected)
aw test
```

See the [Quickstart](../README.md#quickstart) and [`docs/CLI.md`](CLI.md) for the full surface.
