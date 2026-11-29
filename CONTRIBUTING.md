# Contributing to AgentWright

Thanks for considering a contribution. AgentWright is a deterministic gate for AI agent traces — the model never decides pass/fail, the rule engine does. Keep that invariant in mind in every change.

## Development setup

```bash
corepack pnpm install
corepack pnpm run build   # tsc -b + package build
corepack pnpm test        # 70 behavior tests
corepack pnpm run smoke:package
```

Requires Node 22+. Windows and Linux are both first-class (CI runs both).

## Ground rules

- **Deterministic only.** Gate evaluation must never call a model. If your change adds a model call into the pass/fail path, it will be rejected.
- **Provenance.** Semantic records (reflections, claims, corrections) only count when they resolve back to trace facts. New semantic channels must declare their resolution rules and export them via a manifest.
- **Explicit imprecision.** Any heuristic vocabulary or pattern (e.g. κ word lists) must be declared in the emitted manifest, never hidden.
- **No fabricated data.** Tests run against real traces or machine-verifiable fixtures.

## Versioning

Pre-1.0: minor versions (`0.x`) may break APIs — the API is experimental until `1.0`. Breaking changes are documented in CHANGELOG.md.

## Pull requests

1. Fork + branch from `main`.
2. `pnpm build && pnpm test` green locally.
3. Keep the diff minimal; one logical change per PR.
4. Describe the behavior change, not just the code change.
