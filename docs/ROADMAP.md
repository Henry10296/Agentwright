# Roadmap

Direction-level roadmap — what AgentWright is becoming and in what order. No dates here; concrete milestones land as GitHub issues when scheduled.

## Now (in the repository)

- Six deterministic gates: intent, evidence, trajectory, reflection, correction, commit
- CLI (`aw`) + MCP server, one gate engine behind both (no rule drift)
- Import adapters: Claude Code and Codex sessions → canonical trace (`aw import`, double-layer, field tri-state)
- Contract DSL (JS API + JSON config) with a default import contract — no vacuous passes
- κ annotation extraction with declared, tiered word lists (manifest-shipped)
- Reports with anchored blockers (`aw report`, `--json` for machines)
- CI/CD recipes: GitHub Actions, Jenkins, GitLab, pre-commit hook ([`docs/CI-CD.md`](CI-CD.md))

## Next (v0.2.x)

- **Witness-typing gate hardening** — stricter reference checks (corrections must cite events after the reflection they answer; evidence must be in-scope observations). New checks only; existing gate semantics do not change.
- **Contract first-write experience** — a working contract in ≤10 lines; `aw init` defaults tuned from real dogfooding data, not guesswork.
- **Runnable example set expansion** — an honest-PASS example from a real (sanitized) session alongside the current synthetic scenarios; contract-customization and GitHub Action walkthroughs.
- **Dogfooding demo** — a 3-minute walkthrough of AgentWright reviewing its own development traces.

## Later

- **Adapter SDK + integration guide** (Tier 3) — map any observable agent's trace onto the canonical schema in ~a hundred lines. *(SDK landed 2026-12-01: `@agentwright/adapter-sdk`, see docs/ADAPTER-SDK.md.)*
- **OTel GenAI standards adapter** (Tier 2) — one adapter covering every agent that emits OpenTelemetry GenAI semantic conventions.
- **MCP self-check gate** (Phase 2) — agents call AgentWright through MCP *before* claiming done and file a receipt; same engine, adversarial context (the agent knows the standard).
- **LLM understanding layer** — advisory only, physically separated from verdicts: graded suspicions that can trigger *stricter deterministic checks*, never a pass/fail. If it is ever fooled, the system degrades to today's baseline gate.

## Non-goals

- Dashboards / observability — that's the neighbors' job ([comparison](BENCHMARK.md)); AgentWright decides, it doesn't visualize.
- LLM-as-judge scoring — no model scores your output.
- Training loops, multi-agent orchestration — out of scope.

## Versioning

Pre-1.0: minor versions (`0.x`) may break APIs — everything is experimental until `1.0`, and breaking changes are documented in `CHANGELOG.md`.
