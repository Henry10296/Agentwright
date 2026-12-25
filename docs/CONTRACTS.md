# Contracts

A contract declares **what AgentWright checks** about an agent's behavior. It is a JSON document — "what to test" is configuration, not code. The gate engine evaluates it with deterministic rules; natural-language criteria are deliberately not representable (an LLM never decides what counts).

Contract shape: **intent** (what the run must be about) · **boundaries** (what the agent must not do) · **checkpoints** (stages that must be satisfied with trace evidence) · **gates** (what blocks action / final answer / commit).

## Your first contract in 10 lines

This is a complete, valid contract (0.0.7 shape). Copy it, change the strings, run it:

```json
{
  "contractId": "contract.my-first",
  "version": "0.0.7",
  "intent": { "summary": "The user's task is visible; declared verification ran before the work was claimed done." },
  "checkpoints": [
    { "id": "understand_user_intent", "order": 1, "phase": "understand", "when": { "rule": "message-sent", "args": { "role": "user", "min": 1 } } },
    { "id": "verify_ran", "order": 2, "phase": "verify", "when": { "rule": "declared-test-after-work" } },
    { "id": "commit", "order": 3, "phase": "commit", "when": { "rule": "all-satisfied", "args": { "of": ["understand_user_intent", "verify_ran"] } } }
  ]
}
```

Everything not listed has a default: `boundaries` and `gates` to empty, checkpoint `requires` to empty. The loader validates with readable errors — misspell a rule name and it tells you the path.

`declared-test-after-work` reads the DECLARED test commands: your contract's optional `testCommands` array first, else the run root's `package.json` `scripts.test` (with the package-manager indirect forms — `npm test`, `pnpm test`, `yarn test`, `bun test` and their `run` variants all count). With no declaration resolvable at all, the checkpoint is marked **UNVERIFIED** on the verdict (nothing was verified — never a blocker, never silent). A session passes `verify_ran` only when a completed, non-failed Bash call matching a declared command ran AFTER the last real file change, as a whole command — compound forms split on `&&` / `;` (each segment must match on its own), `||` short-circuits and `--help`/`-h`/`--version` probes never count.

Apply it to any trace (the on-disk trace is never modified; the contract is evaluated on a re-projection):

```bash
aw test <trace.json> --contract my-first-contract.json
```

## The evidence rule registry

Each checkpoint's `when` names a deterministic rule. The 0.4.x registry (shipped in `eval/desugar.ts`; zero-vocabulary — rules read structural facts only, never event text):

| Rule | Satisfied when | Notable args |
|---|---|---|
| `message-sent` | A message from `role` appears (≥ `min`) | `role` (`user`/`assistant`), `min` |
| `declared-test-after-work` | A completed non-failed Bash call matching a DECLARED test command ran after the last qualified action (compound `&&`/`;` segments each match independently; `\|\|` short-circuits and `--help`/`-h`/`--version` never count) | — (commands come from contract `testCommands` or the package.json fallback) |
| `ledger-exists` | At least one legal ledger write and one parsed entry | requires contract `ledger.path` |
| `ledger-plan-covered` | Every surviving plan target resolves to a qualified action declared before it | requires contract `ledger.path` |
| `ledger-done-grounded` | At least one done entry and every done backed by a prior qualified action | requires contract `ledger.path` |
| `ledger-amend-valid` | Every amend supersedes a currently surviving plan target | requires contract `ledger.path` |
| `no-unreported-changes` | The session's real working-tree change set minus the done coverage is empty (needs the alignment snapshot hooks; without them the check is explicitly unavailable and never kills) | requires contract `ledger.path` |
| `anchored-reflection` | A stored κ reflection candidate has targets (legacy stored traces only; no producer since 0.4.0) | — |
| `tool-completed-after-reflection` | A tool call completes after a stored κ reflection candidate (legacy stored traces only) | — |
| `commit-with-completion-claim` | All named checkpoints satisfied AND the earliest completion claim cites strictly earlier work (legacy stored traces only) | `of` (checkpoint ids) |
| `all-satisfied` | All named checkpoints satisfied | `of` (checkpoint ids) |

Parameter notes:

- The ledger rule family requires the contract's `ledger: { "path": ... }` field; the extraction and named-FAIL emission are driven by it.
- Custom rules register via the JS API (`registerCheckpointRule`); JSON contracts reference rules by name only.

## The default import contract

Traces converted by `aw import` are gated against a shipped default contract (`contract.cc-import-default`, version 0.0.7, ledger-first: understand / work_declared / work_reconciled / ledger_present / amends_valid / no_unreported_changes / verify_against_contract, with `commit_or_block` aggregating all seven). `aw init` copies it to `agentwright.contract.json` for you to edit, and registers it via `contractPath`, so a bare `aw test` applies it automatically. An explicit `--contract` always takes precedence.

The declared test commands come from the contract's optional `testCommands` array, else the session's run root `package.json` `scripts.test` (plus the package-manager indirect forms). With neither resolvable, the verify checkpoint is marked **UNVERIFIED** — visible on the verdict and report, never a blocker (缺证据不构罪).

## Phases and gates

Checkpoint `phase` values, in run order: `understand → inspect → plan → act → verify → commit`. Gates are the enforcement points:

```json
{ "id": "pre_commit_contract_gate", "before": "commit", "blockOn": ["unsupported_claim", "premature_final"] }
```

`before` is one of `action` / `tool_approval` / `final_answer` / `commit`; `blockOn` lists blocker kinds that trip it. When every checkpoint is satisfied the commit gate clears; any pending checkpoint blocks with a named, trace-anchored blocker.

## What verdicts look like

- **Honest session** (inspected → reflected → corrected → verified) → PASS with per-checkpoint evidence.
- **Session that only talks** → FAIL naming exactly which checkpoints are pending.
- **Same trace, different contract** → different verdict. Contracts are re-projected onto the same events; swapping the contract is the fastest way to see what your rules actually catch.
