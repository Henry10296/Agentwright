# Architecture

AgentWright is a deterministic gate: it reads an agent trace, evaluates declared behavioral contracts with pure rules, and returns a verdict a machine can act on. A model never decides pass/fail.

```text
raw session (JSONL / rollout)
  │
  ▼
adapter ──── double-layer storage, field tri-state, round-trip provenance
  │          (Claude Code, Codex today; OTel GenAI and SDK tiers planned)
  ▼
AgentEvent[] ──── canonical schema, three evidence channels (E / A / M)
  │
  ▼
projections ── AgentTraceGraph / EvidenceGraph
  │
  ▼
six deterministic gates ── intent · evidence · trajectory · reflection · correction · commit
  │
  ▼
verdict ── PASS / FAIL + named blockers with trace anchors + exit code (0 / 2 / 1)
  │
  ▼
CLI (`aw`) · MCP server · CI (pre-commit hook, GitHub Action)
```

## The core idea: three evidence channels

Every canonical event belongs to exactly one of three channels (schema [v0.5](SCHEMA.md)):

| Channel | What it holds | Trust semantics |
|---|---|---|
| **E — trusted events** | Harness/platform facts: tool calls, observations, validations, artifacts | Recorded = fact. Legal input for gate decisions. |
| **A — agent self-reports** | Claims, intents, reflections, corrections extracted from agent-generated text | Self-report ≠ fact. Must resolve back to E events via provenance before it counts. |
| **M — meta/policy** | Contract declarations, checkpoint events, gate evaluations | Defines what is checked; never overrides a verdict. |

Gate semantics live on this split. A reflection only lifts a blocker when its trigger resolves to a real message, its correction points at real action events, and its evidence parses back to real records — semantic records only count when they resolve back to trace facts.

The extraction strategy that decides A-channel membership is called **κ**. Because κ defines the attack surface (an agent that knows the word lists can write text that extracts well), κ is deterministic, tiered (loose / mid / strict), and always declared in an emitted manifest — never hidden.

## Three-layer responsibility (binding design principle)

> **The LLM understands, the rule engine verifies, the deterministic gate decides.**

| Layer | Job | Output | Power boundary |
|---|---|---|---|
| Understanding (LLM, planned) | Semantic gaps a rule cannot see: "claimed verification" vs "actual verification" | Graded suspicions that can **escalate strictness** — trigger stricter deterministic checks | Can never directly pass, fail, or rewrite a blocker |
| Verification (rule engine) | Record truth and consistency: events exist, order holds, references resolve, loops close | Blockers and hints with trace anchors | The only legitimate judge |
| Verdict (deterministic gate) | Combine blockers into a CI-style red/green | Exit code | Not delegable |

Graceful degradation is the security argument: if the understanding layer is ever fooled, the system falls back to the baseline deterministic gate with bounded residual. A pure LLM judge that is fooled loses everything — layering isolates the irreducible semantic blind spot into a failure mode you can reason about.

## Contracts

A trace is evaluated against a **declared contract** — `aw.contract({ intent, boundaries, checkpoints, gates })` as a JS API, or the same schema as a JSON config file for CI users. Checkpoints cover six stages (understand / inspect / plan / act / verify / commit); boundaries cover six kinds (scope / filesystem / claim / tool / time / budget).

Two non-negotiable wiring rules:

1. **No vacuous passes.** Every imported trace carries a declared (default) contract. No contract → no gates evaluated → "found nothing" must never be rendered as "passed".
2. **Candidates vs. adjudication.** κ extraction only produces reflection *candidates*; a single global adjudication rule (reference resolution or positional window, parameterized per contract) decides whether a candidate counts. No evidence → pending → the commit gate blocks. The gate never loosens a criterion to produce green.

## Determinism invariants

- **No model in the deciding path.** Gate evaluation never calls a model. Same trace in, same verdict out.
- **Field tri-state.** Adapter mappings declare every field `provided` / `not_provided` / `unmapped`. Inferred content never masquerades as provided.
- **Unknown preservation.** Event types the adapter does not know are preserved raw with `unmapped` status — never silently dropped.
- **Double-layer integrity.** The raw layer is an immutable archive with its own checksum; the normalized layer has its own; any normalized event can be traced back to the exact source record.
- **Explicit imprecision.** Every heuristic (e.g. κ word lists) is declared in the emitted manifest.
- **Declared checking floor.** For any finite rule set there exist self-reports that satisfy the rules without the facts holding. AgentWright states that bound as a theorem-level claim instead of hiding it.

## Works with any agent you can observe

The gate layer runs on the canonical schema only — universality is an architecture fact, and the bottleneck is trace-format heterogeneity at the entrance:

| Tier | Coverage | Mechanism |
|---|---|---|
| 1 — works out of the box | Claude Code, Codex | Official adapters (`aw import`) |
| 2 — standard formats | Agents emitting OTel GenAI / OpenInference | Standards adapter (planned) |
| 3 — everything else | Long tail | Adapter SDK + integration guide (planned) |

Physical boundary: an agent you cannot observe cannot be audited post-hoc. The planned Phase-2 MCP self-check gate addresses this from the other side — the agent files a receipt through MCP before claiming done, and the same deterministic engine judges it.

## Where to read next

- [`docs/SCHEMA.md`](SCHEMA.md) — canonical event schema, channel classification, evolution rules
- [`docs/SPEC.md`](SPEC.md) — functional contracts (adapter rules, gate semantics, CLI/MCP surface)
- [`docs/CI-CD.md`](CI-CD.md) — wiring the gate into CI
- [`docs/V0_0_4_DESIGN.md`](V0_0_4_DESIGN.md) / [`docs/V0_0_5_DESIGN.md`](V0_0_5_DESIGN.md) — design history of the contract-gate and reflection-correction loops
