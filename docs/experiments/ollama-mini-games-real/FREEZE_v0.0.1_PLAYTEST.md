# AgentWright v0.0.1 Playtest Freeze

Date: 2026-06-12
Branch: `core/v0.0.1-runtime`
Commit: `4924710`
Tag: `v0.0.1-playtest-freeze`

## Frozen Artifacts

- Playable demo: `demos/ollama-mini-games/index.html`
- Game manifest: `demos/ollama-mini-games/games-data.js`
- Trace report: `docs/experiments/ollama-mini-games-real/REPORT.md`
- User feedback fixes: `docs/experiments/ollama-mini-games-real/FEEDBACK_FIXES.md`
- Trace files: `docs/experiments/ollama-mini-games-real/traces/*.json`
- Ollama benchmark: `docs/experiments/ollama-game-15/REPORT.md`

## Validation At Freeze

- `corepack pnpm check`
- `corepack pnpm test`
- Result at freeze: `62 tests passed`

## Freeze Criteria

- Fifteen playable mini-games exist in one browser demo.
- Each game has an AgentWright trace path.
- User playtest feedback for Game 5 and Game 10 has been converted into fixes and regression tests.
- Git working tree was clean before freeze.

## Known Limits

- Browser screenshot and canvas-pixel validation are not automated in this environment.
- The playable suite uses deterministic generation records for trace reproducibility; it is not proof that local Ollama can generate all fifteen games end to end without human correction.
- AgentWright currently records test workflow quality better than player comprehension quality.
