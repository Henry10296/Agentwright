# AgentWright v0.0.2 Medium Games Experiment

## Summary

- Total games: 10
- Passed: 10
- Failed: 0
- Total events: 600
- Total artifacts: 20
- Total validations: 110
- Total evidence bundles: 120
- Total feedback records: 10

## Results

| Game | Genre | Status | Artifacts | Validations/Passed | Evidence | Feedback | Artifact | Trace |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- | --- |
| Asteroid Miner | resource navigation | passed | 2 | 11/11 | 12 | 1 | `docs/experiments/v002-medium-games/artifacts/asteroid-miner.fixed.html` | `docs/experiments/v002-medium-games/traces/asteroid-miner.json` |
| Circuit Runner | lane puzzle | passed | 2 | 11/11 | 12 | 1 | `docs/experiments/v002-medium-games/artifacts/circuit-runner.fixed.html` | `docs/experiments/v002-medium-games/traces/circuit-runner.json` |
| Garden Guardian | defense | passed | 2 | 11/11 | 12 | 1 | `docs/experiments/v002-medium-games/artifacts/garden-guardian.fixed.html` | `docs/experiments/v002-medium-games/traces/garden-guardian.json` |
| Harbor Dispatch | routing | passed | 2 | 11/11 | 12 | 1 | `docs/experiments/v002-medium-games/artifacts/harbor-dispatch.fixed.html` | `docs/experiments/v002-medium-games/traces/harbor-dispatch.json` |
| Moon Cartographer | exploration | passed | 2 | 11/11 | 12 | 1 | `docs/experiments/v002-medium-games/artifacts/moon-cartographer.fixed.html` | `docs/experiments/v002-medium-games/traces/moon-cartographer.json` |
| Neon Sous Chef | timing | passed | 2 | 11/11 | 12 | 1 | `docs/experiments/v002-medium-games/artifacts/neon-sous-chef.fixed.html` | `docs/experiments/v002-medium-games/traces/neon-sous-chef.json` |
| Relic Switchyard | logic maze | passed | 2 | 11/11 | 12 | 1 | `docs/experiments/v002-medium-games/artifacts/relic-switchyard.fixed.html` | `docs/experiments/v002-medium-games/traces/relic-switchyard.json` |
| Skyline Paramedic | rescue | passed | 2 | 11/11 | 12 | 1 | `docs/experiments/v002-medium-games/artifacts/skyline-paramedic.fixed.html` | `docs/experiments/v002-medium-games/traces/skyline-paramedic.json` |
| Tidal Alchemist | matching | passed | 2 | 11/11 | 12 | 1 | `docs/experiments/v002-medium-games/artifacts/tidal-alchemist.fixed.html` | `docs/experiments/v002-medium-games/traces/tidal-alchemist.json` |
| Trainyard Tactician | switching strategy | passed | 2 | 11/11 | 12 | 1 | `docs/experiments/v002-medium-games/artifacts/trainyard-tactician.fixed.html` | `docs/experiments/v002-medium-games/traces/trainyard-tactician.json` |

## Detection Coverage

- HTML syntax validation
- Canvas element validation
- Script element validation
- Controls/objective text regression validation
- Medium-game loop validation: HUD, player state, moving hazards, enemies, objectives, base return, animation loop
- Win/loss state validation: victory, gameover, health failure, timer failure, restart path
- Progression validation: three levels, resource pressure, score, cargo, energy, escalating challenge
- Unique gameplay validation: each game must expose its own mechanic signature, not only a themed shared template
- Manual playtest feedback recorded as evidence
- Regression binding linked to executed validation
- Markdown report generated per game
