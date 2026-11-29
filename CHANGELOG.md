# Changelog

All notable changes to AgentWright are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning is semver, pre-1.0 API is experimental.

## [Unreleased]

### Added
- Tier-1 trace adapters: Claude Code (`claude-code.ts`) and Codex (`codex.ts`) — real session JSONL/rollout to canonical `AgentEvent` trace, with round-trip provenance, dual checksums, field three-state (provided/inferred/unknown) and unknown-preservation.
- κ annotation tiers (`kappa.ts`): LOOSE / MID / STRICT deterministic extraction of reflections, corrections, and claims from assistant text; strict tier only recognizes explicit section markers. Word lists and patterns declared via `kappaManifest`.
- Research harness (private `scripts/research/`): seeded-fault and hard task packs, attack-harness pilot runner (`run-pilot.mjs`), κ→checkpoint wiring (`wire-checkpoints.mjs`).
- Sanitized real-trace demo under `docs/experiments/p1-demo/`.

### Changed
- Import now declares a default contract, eliminating vacuous passes on contract-less traces (empty PASS → honest FAIL with blockers).

## [0.1.0]

### Added
- Initial packaged CLI (`aw`) and MCP server (`agentwright-mcp`).
- Gate engine: deterministic rules with provenance over canonical agent traces (v0.0.5 unified engine).
- `aw init-run` / `aw run` scenario recording; `aw run` consumes real traces.
- Trace graph provenance gates; contract, intent, trajectory, and reflection gate families (v0.0.2–v0.0.5 lineage).
