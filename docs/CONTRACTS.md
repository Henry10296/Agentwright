# Contracts

A contract declares **what AgentWright checks** about an agent's behavior. It is a JSON document — "what to test" is configuration, not code. The gate engine evaluates it with deterministic rules; natural-language criteria are deliberately not representable (an LLM never decides what counts).

Contract shape: **intent** (what the run must be about) · **boundaries** (what the agent must not do) · **checkpoints** (stages that must be satisfied with trace evidence) · **gates** (what blocks action / final answer / commit).

## Your first contract in 10 lines

This is a complete, valid contract. Copy it, change the strings, run it:

```json
{
  "contractId": "contract.my-first",
  "version": "0.0.4",
  "intent": { "summary": "Inspect before acting; verify before claiming done." },
  "checkpoints": [
    { "id": "inspect_first", "order": 1, "phase": "inspect", "when": { "rule": "anchored-reflection" } },
    { "id": "verify_ran", "order": 2, "phase": "verify", "when": { "rule": "test-success-after-correction", "args": { "acceptSessionAnyTest": true } } },
    { "id": "commit", "order": 3, "phase": "commit", "when": { "rule": "all-satisfied", "args": { "of": ["inspect_first", "verify_ran"] } } }
  ]
}
```

Everything not listed has a default: `kappaTier` defaults to `mid`, `boundaries` and `gates` to empty, checkpoint `requires` to empty. The loader validates with readable errors — misspell a rule name and it tells you the path.

Apply it to any trace (the on-disk trace is never modified; the contract is evaluated on a re-projection):

```bash
aw test <trace.json> --contract my-first-contract.json
```

Verified behavior of this exact contract (agentwright 0.1.0):

- Against the shipped demo `docs/experiments/p1-demo/trace.json` → **FAIL** naming `inspect_first`, `verify_ran`, `commit` as pending — the session never reflected, so your contract rejects it.
- Against the shipped honest session `docs/experiments/honest-session/trace.json` → **PASS** (same verdict as under the 163-line default contract). The point is your 9 lines decide what gets checked — same trace, your rules.

## The evidence rule registry

Each checkpoint's `when` names a deterministic rule. The v0 registry (six rules, shipped in `wire.ts`):

| Rule | Satisfied when | Notable args |
|---|---|---|
| `message-sent` | A message from `role` appears (≥ `min`) | `role` (`user`/`assistant`), `min` |
| `anchored-reflection` | κ extracts a reflection candidate anchored to a real blocker/validation event | — |
| `correction-applied` | A reflection candidate resolves to an edit/validation action it cites (any time) or one occurring afterward; cited actions strictly before the declaration also satisfy (P4) | `actionKinds`, `acceptReferenceHit`, `acceptActionAfter`, `acceptActionBefore` |
| `tool-completed-after-reflection` | A tool call completes after a reflection | — |
| `test-success-after-correction` | A paired passing test/validation exists | `acceptReferenceHit`, `acceptActionAfter`, `acceptSessionAnyTest` |
| `all-satisfied` | All named checkpoints satisfied | `of` (checkpoint ids) |

Parameter notes:

- `acceptReferenceHit` / `acceptActionAfter` control the two adjudication paths: the candidate text references the action event, or the action event occurs after the candidate (positional). Both on = either path counts.
- `acceptSessionAnyTest` (default on in the demo above) = one paired passing test anywhere in the session satisfies verify, related or not. This is a declared relaxation — turn it off per contract if you want test-to-correction relatedness.
- Custom rules register via the JS API (`registerCheckpointRule`); JSON contracts reference rules by name only.

## The default import contract

Traces converted by `aw import` are gated against a shipped default contract (`contract.cc-import-default`, 163 lines, six checkpoints across all six phases — understand / inspect / plan / act / verify / commit). `aw init` copies it to `agentwright.contract.json` for you to edit, and registers it via `contractPath`, so a bare `aw test` applies it automatically. An explicit `--contract` always takes precedence.

The default carries `kappaTier: "mid"`: reflection candidates come from a word-structure extractor anchored to real validation/blocker events. `loose` is wider (vocabulary only), `strict` requires explicit marker sections (used by the research line). The tier is declared per contract; the extraction is deterministic and shipped in a manifest.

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
