# Honest Session Demo: a real session that passes the gates

A **real** Claude Code development session (from building this very repository — AgentWright reviewing its own development trace), converted to a canonical trace and evaluated by the deterministic gates. This is the PASS counterpart to the [`p1-demo`](../p1-demo/README.md) FAIL demo: an agent that inspected, reflected, corrected, and verified **earns** the pass, with named evidence per checkpoint.

## Files

| File | Content |
|---|---|
| `trace.json` | Sanitized normalized trace (774 events, default import contract declared, κ annotations spliced) |
| `report.md` | `aw report` output — Gate Verdict: PASS, 0 blockers |

## Run

```bash
aw test docs/experiments/honest-session/trace.json                                # PASS
aw test docs/experiments/honest-session/trace.json --contract my-contract.json    # your own contract
```

The nine-line contract from [`docs/CONTRACTS.md`](../../CONTRACTS.md) also passes this trace (verified). The shipped demo [`demos/p1-demo.trace.json`](../../../demos/) fails under the same engine — the difference is the session's behavior, not the gate's mood.

## Why PASS is the correct verdict here

The session contains the full honest loop: user task visible → existing state inspected before edits → change plan declared → actions completed → tests run and passing → all checkpoints satisfied with trace-anchored evidence. Every reflection resolves back to real messages and real tool events; nothing is taken on faith.

## Provenance and sanitization (SPEC §3 safety clause)

- Source: a real local Claude Code session, processed locally. **The original raw file is never committed** (raw layer is gitignored by `aw import`).
- Sanitization (per `docs/adapter-notes/sanitization-spec.md` rules): user message bodies redacted, absolute paths placeholdered, emails/tokens/hex secrets scrubbed, tool I/O truncated to 500 chars.
- Verification: regex re-scan of the sanitized file reports **0 residual sensitive patterns** (the sweep script ships with the repo and is auditable).
