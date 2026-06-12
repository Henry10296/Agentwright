# Ollama Space Orbs

This is a dependency-free HTML5 Canvas mini game created from a local Ollama coding experiment.

The game itself is intentionally small. The important artifact is the recorded workflow: prompt, model behavior, human fixes, validation, and feedback.

## Run

Open this file in a browser:

```text
demos/ollama-space-orbs/index.html
```

Controls:

- `WASD` or arrow keys: move
- `R`: restart
- `Restart` button: restart

Goal:

- Collect cyan orbs.
- Avoid red asteroids.
- Survive and improve the best score.

## Recorded Experience

See:

```text
docs/OLLAMA_GAME_DEMO_REPORT.md
```

Key finding: the local model produced a useful game direction, but not production-ready code. Long single-file generation timed out or truncated, and the final playable version required manual correction, validation, and visual polish.
