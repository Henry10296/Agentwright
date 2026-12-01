# Changelog

All notable changes to AgentWright are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versioning is semver, pre-1.0 API is experimental.

## [Unreleased]

### Added
- **Import 守卫（fail-loud + 降级告警）**：`aw import` 对解析成功但零 canonical 事件的会话直接抛错（错误信息含解析/不可解析行统计与 raw 副本路径，提示上游格式可能漂移），不再把 harness-only 会话导入成一条"看起来诚实的空 trace"；当 ≥80% 已解析行只进 raw 层（健康会话天然携带 50-70% harness 行，阈值取 0.8 而非 0.5）时，`stats.degradationWarning` 与 mapping.jsonl 落 `degradation-warning` 条目，损失不再静默。回归：`packages/adapters/test/import-guards.test.mjs` 五条用例（正常导入 / claude-code + codex 全 harness 硬错 / 降级告警 / 阈值下静默）。
- Independent review fixes (15 findings: 12 confirmed / 2 plausible / 1 rejected): (F1) κ annotation events (reflections/claims) now splice into the final trace at both production sites — the evidence chain (why an edit counts as a correction) is auditable instead of dangling; manifest declarations updated to match; retest path strips old annotations before re-deriving so retried contracts never double-count. (F3) `spec` in the test-command pattern got a word boundary — "inspection/specific" output no longer counts as verification. (F2, declared) `acceptSessionAnyTest` semantic boundary documented in SPEC §7.1: one passing test anywhere satisfies verify, related or not — user-approved relaxation, configurable off. Review report: `.claude/tasks/review-2026-11-30-kappa-wiring.md`.
- Non-commit gates evaluate as passed when the trace raises no contract violations (summary states the basis); the confusing bare "pending" on scope/final-answer gates is gone. `aw init` now also writes `agentwright.contract.json` (a copy of the default contract to edit) and registers it via `contractPath` in the config — a bare `aw test` applies it automatically; `--contract` still takes precedence.
- **κ evidence wiring (SPEC §7.1)**: imported traces no longer sit at all-pending checkpoints. A deterministic wire engine (`wire.ts` + rule registry) evaluates contract checkpoints against κ annotations (reflection/correction) and real trace events, emitting `contract.checkpoint.started/satisfied` events; the commit gate evaluates on the `all-satisfied` aggregation. Real-session verified: an honest 774-event session now wires all six checkpoints with named evidence and PASSes; a session without a reflection loop still FAILs, naming exactly which steps lack evidence. Product-line default κ tier: `mid`.
- Sanitized demo trace now ships in the npm package (`demos/p1-demo.trace.json`) — `aw test demos/p1-demo.trace.json` works straight after install; README quickstart updated with the import-first-mile path (`aw init` → `aw import` → bare `aw test`).
- Verify criterion widened by default (`acceptSessionAnyTest`): a paired passing test/validation anywhere in the session counts as "verification ran" — real sessions run tests before writing the summary, and honest backward references must not fail on position. Configurable off per contract.
- **Contract configs (JSON) — "what to test" is config, not code**: the previously hardcoded default import contract moved to `default-import-contract.json` (config-driven via `contractEventFromConfig`, shared by claude-code and codex adapters). Six v0 evidence rules registered (`message-sent`, `anchored-reflection`, `correction-applied`, `tool-completed-after-reflection`, `test-success-after-correction`, `all-satisfied`); custom rules can register via `registerCheckpointRule`. Natural-language criteria are deliberately not representable (PRD #1).
- `aw test --contract <file>`: retest existing traces under a different contract — strips `contract.*` events, declares the given contract, re-wires evidence deterministically, re-projects records; the on-disk trace is never modified. Same traces, different contracts → different verdicts.
- `aw import <session.jsonl>` CLI command — converts a raw Claude Code session (`~/.claude/projects/<project>/*.jsonl`) into a testable trace without hand-writing scripts. Dual-layer output to `.agentwright/traces/<session>/` (raw copy gitignored, canonical `trace.json`, provenance `mapping.jsonl`); prints stats and the next command. Options: `--out`, `--status` (declared finish status, default `cancelled` — not inferred), `--task`.
- Guided load errors: missing trace paths and invalid trace JSON now point to `aw import` / `aw init` instead of raw ENOENT/SyntaxError crashes; JSONL input is detected and rerouted (`aw import`).
- `aw init` now creates the trace directory and prints import → test → report next steps.
- Markdown reports open with a **Gate Verdict** section (verdict, blocker count, named blockers, run-status disambiguation for `cancelled`); contract/gate content moved ahead of record sections; empty record sections render as one explanatory line instead of a wall of `- None`. Contract-less PASS is explicitly marked vacuous (SPEC §3 non-vacuous rule).

### Changed
- **Unified correction adjudication (SPEC §7.1 proposal/adjudication separation)**: κ tiers no longer emit `correction.applied` — they propose reflection candidates only; the wire engine adjudicates every proposal identically (reference criterion: resolved targets include an edit/validation action; position criterion: an action exists at/after the reflection), with parameters (`actionKinds` / `acceptReferenceHit` / `acceptActionAfter`) configurable per contract. Fixes three reproduced tier defects: loose had no correction path at all (structurally never passed), mid required the proposal text to name a *future* event (honest "summarize at the end" sessions failed), strict stamped any well-formatted four-section proposal without checking what it referenced (format-compliance leak). Regression anchor: an honest 774-event session still PASSes at mid; a Read-only-referencing template proposal no longer satisfies `declare_change_plan`.
- `KAPPA_TEST_COMMAND_PATTERN` promoted to a `kappa.ts` export (single source; the wire engine previously carried a drifted copy in a private research script).
- **BREAKING-ish**: default `testDir` is now `.agentwright/traces` (was `docs/experiments` — a dev-repo habit that never existed in user projects). `aw init` writes the new default; existing configs are unaffected.
- Import now declares a default contract, eliminating vacuous passes on contract-less traces (empty PASS → honest FAIL with blockers).

## [0.1.0]

### Added
- Initial packaged CLI (`aw`) and MCP server (`agentwright-mcp`).
- Gate engine: deterministic rules with provenance over canonical agent traces (v0.0.5 unified engine).
- `aw init-run` / `aw run` scenario recording; `aw run` consumes real traces.
- Trace graph provenance gates; contract, intent, trajectory, and reflection gate families (v0.0.2–v0.0.5 lineage).
