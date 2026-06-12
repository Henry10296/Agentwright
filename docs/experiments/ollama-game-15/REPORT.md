# Ollama Game Generation 15-Run Benchmark

## Summary

- Model: `codellama:7b`
- Endpoint: `http://127.0.0.1:11434/api/generate`
- Timeout per run: 75000ms
- Total runs: 15
- Completed: 15
- Timeouts: 0
- Other errors: 0
- Heuristic passes: 8
- Average completed latency: 4634ms
- Min / max completed latency: 1322ms / 11691ms

## Result Table

| Case | Status | Duration ms | Output chars | Heuristic | Missing |
| --- | --- | ---: | ---: | --- | --- |
| 01_game_concept | ok | 11691 | 667 | review | mentionsControls |
| 02_canvas_skeleton | ok | 4447 | 591 | pass |  |
| 03_input_controls | ok | 5340 | 616 | pass |  |
| 04_collision | ok | 3528 | 355 | pass |  |
| 05_asteroid_spawning | ok | 5338 | 641 | review | mentionsCollision |
| 06_score_lives | ok | 1805 | 181 | review | hasPracticalSpecifics |
| 07_visual_polish | ok | 5366 | 949 | review | mentionsCanvas |
| 08_bug_review_collision | ok | 5365 | 761 | pass |  |
| 09_prompt_reduction | ok | 2766 | 435 | review | mentionsBlocker |
| 10_validation_checklist | ok | 5394 | 884 | pass |  |
| 11_agentwright_events | ok | 2159 | 261 | pass |  |
| 12_blockers | ok | 5371 | 977 | pass |  |
| 13_feedback_report | ok | 5424 | 1041 | pass |  |
| 14_codegen_scope | ok | 4188 | 768 | review | mentionsBlocker |
| 15_final_summary | ok | 1322 | 216 | review | hasPracticalSpecifics |

## Blockers And Review Points

- 01_game_concept: ok; missing mentionsControls.
- 05_asteroid_spawning: ok; missing mentionsCollision.
- 06_score_lives: ok; missing hasPracticalSpecifics.
- 07_visual_polish: ok; missing mentionsCanvas.
- 09_prompt_reduction: ok; missing mentionsBlocker.
- 14_codegen_scope: ok; missing mentionsBlocker.
- 15_final_summary: ok; missing hasPracticalSpecifics.

## Experience And Feedback

- Short, subsystem-level prompts are more reliable than full single-file game generation.
- The benchmark records are useful only when paired with manual review; heuristics catch obvious omissions but cannot prove playability.
- Local Ollama generation should be treated as a draft source. Validation and human correction remain part of the workflow.
- For AgentWright, these runs point toward a better demo: capture each model attempt as events, attach validation evidence, and produce a feedback report automatically.

## Raw Run Previews

### 01_game_concept

Goal: Check whether the model can state a compact playable game concept.

Status: ok, duration: 11691ms, heuristic: review

Prompt:

```text
In 5 bullets, propose a tiny HTML5 canvas arcade game with a triangle ship, cyan orbs, red asteroids, score, lives, and restart. Be concrete.
```

Output preview:

```text

Here's a tiny HTML5 canvas arcade game with a triangle ship, cyan orbs, red asteroids, score, lives, and restart:

1. Create a new HTML file and add a `<canvas>` element to it.
2. Use JavaScript to create a `Game` object that manages the game state, including the ship, orbs, asteroids, score, and lives.
3. Use the canvas API to draw the ship, orbs, and asteroids on the canvas.
4. Implement collision detection between the ship and orbs, and between the ship and asteroids. When a collision occurs, update the game state accordingly (e.g., add points to the score, subtract a life).
5. Use JavaScript to create a `Restart` button that resets the game when clicked.
```

### 02_canvas_skeleton

Goal: Check whether it can outline a minimal single-file structure.

Status: ok, duration: 4447ms, heuristic: pass

Prompt:

```text
Return a compact HTML5 canvas file outline for the space-orb game. Include only the key tags and JS function names. No full code.
```

Output preview:

```text

Here is an outline of the HTML5 canvas file for the space-orb game:
```
<!DOCTYPE html>
<html>
  <head>
    <title>Space-Orb Game</title>
    <style>
      /* CSS styles for the game */
    </style>
  </head>
  <body>
    <canvas id="gameCanvas" width="800" height="600"></canvas>
    <script>
      /* JavaScript code for the game */
      function init() {
        /* Initialize the game */
      }
      function update() {
        /* Update the game state */
      }
      function render() {
        /* Render the game state to the canvas */
      }
    </script>
  </body>
</html>
```
```

### 03_input_controls

Goal: Check keyboard input reliability.

Status: ok, duration: 5340ms, heuristic: pass

Prompt:

```text
Write a short JavaScript snippet for WASD and arrow-key movement state. Include keydown, keyup, and preventDefault. Keep under 80 lines.
```

Output preview:

```text
```
const moveState = {
  up: false,
  down: false,
  left: false,
  right: false,
};

document.addEventListener("keydown", (event) => {
  const key = event.key;
  if (key === "ArrowUp") {
    moveState.up = true;
  } else if (key === "ArrowDown") {
    moveState.down = true;
  } else if (key === "ArrowLeft") {
    moveState.left = true;
  } else if (key === "ArrowRight") {
    moveState.right = true;
  }
  event.preventDefault();
});

document.addEventListener("keyup", (event) => {
  const key = event.key;
  if (key === "ArrowUp") {
    moveState.up = false;
  } else if (key === "ArrowDown") {
    moveState.
```

### 04_collision

Goal: Check collision logic.

Status: ok, duration: 3528ms, heuristic: pass

Prompt:

```text
Write a short JS circle collision helper for ship/orb and ship/asteroid checks. Include one example call. Keep it compact.
```

Output preview:

```text
```
function checkCollision(ship, asteroid) {
  const dx = ship.x - asteroid.x;
  const dy = ship.y - asteroid.y;
  return Math.sqrt(dx * dx + dy * dy) <= ship.radius + asteroid.radius;
}
```
Example call:
```
const ship = { x: 10, y: 20, radius: 5 };
const asteroid = { x: 30, y: 40, radius: 10 };
console.log(checkCollision(ship, asteroid)); // true
```
```

### 05_asteroid_spawning

Goal: Check obstacle spawning logic.

Status: ok, duration: 5338ms, heuristic: review

Prompt:

```text
Describe or code a compact asteroid spawn function that starts rocks at screen edges and aims them roughly toward the canvas center.
```

Output preview:

```text
```
function asteroidSpawn() {
  // Get the canvas dimensions
  const canvas = document.getElementById("myCanvas");
  const ctx = canvas.getContext("2d");
  const width = (canvas.width = window.innerWidth);
  const height = (canvas.height = window.innerHeight);

  // Create a new asteroid object
  const asteroid = {
    x: Math.random() * width,
    y: -10,
    size: 50 + Math.random() * 50,
    speed: 2 + Math.random(),
    angle: Math.random() * Math.PI * 2,
  };

  // Move the asteroid towards the center of the canvas
  const dx = (canvas.width / 2 - asteroid.x) / 10;
  const dy = (canvas.height / 2 - asteroid.y) / 10;
  asteroid.
```

### 06_score_lives

Goal: Check state and feedback model.

Status: ok, duration: 1805ms, heuristic: review

Prompt:

```text
Give a compact state model for score, lives, best score, invulnerability, gameOver, and restart in a canvas arcade game.
```

Output preview:

```text

Here is a compact state model for the variables you mentioned:
```scss
{
  score: 0,
  lives: 3,
  bestScore: 0,
  invulnerability: false,
  gameOver: false,
  restart: false
}
```
```

### 07_visual_polish

Goal: Check visual design suggestions.

Status: ok, duration: 5366ms, heuristic: review

Prompt:

```text
List 8 concrete canvas drawing tricks to make a simple triangle spaceship game feel more graphical and readable.
```

Output preview:

```text

1. Use a consistent color scheme: Choose a few colors that you like and use them consistently throughout your game to create a cohesive look.
2. Add shading: Shading can help create the illusion of depth and make your triangle spaceship more visually appealing. You can achieve this by using different shades of the same color or by using gradients.
3. Use textures: Adding textures to your triangle spaceship can give it a more realistic look and feel. You can use simple textures like stripes or patterns, or more complex ones like wood grain or metal.
4. Add details: Small details like eyes, antennae, or even a cockpit can make your triangle spaceship stand out and make it more visually appealing.
5. Use different shapes: Instead of using a single triangle shape for the entire spaceship, you can use different shapes like triangles, squares, or circles to create a more interesting and dynamic look.
6. Add movement: Adding movement to your
```

### 08_bug_review_collision

Goal: Check if the model can critique broken generated code.

Status: ok, duration: 5365ms, heuristic: pass

Prompt:

```text
Review this collision bug: if (ship.x - 20 > asteroid.x && ship.x + 20 < asteroid.x) lives--. Explain why wrong and give a fix.
```

Output preview:

```text

The code is incorrect because it does not take into account the y-coordinate of the ship or the asteroid. The condition `ship.x - 20 > asteroid.x && ship.x + 20 < asteroid.x` only checks if the x-coordinate of the ship is within a certain range of the x-coordinate of the asteroid, but it does not check if the y-coordinate of the ship is also within that same range.

A fix for this bug would be to add an additional condition that checks the y-coordinate of the ship and the asteroid, like this: `ship.x - 20 > asteroid.x && ship.x + 20 < asteroid.x && ship.y - 20 > asteroid.y && ship.y + 20 < asteroid.y`. This would ensure that the collision is only detected if the ship and the asteroid are within a certain range of each other in both the x- and y-axes.
```

### 09_prompt_reduction

Goal: Check prompt strategy after timeouts.

Status: ok, duration: 2766ms, heuristic: review

Prompt:

```text
A local 7B model times out generating a full HTML game. Give a better 5-step prompting workflow for building the game incrementally.
```

Output preview:

```text

1. Start with a small, simple game concept and build it incrementally.
2. Focus on one aspect of the game at a time, such as the player's movement or the enemy AI.
3. Test each new feature thoroughly to ensure it works correctly before moving on to the next step.
4. Use version control to keep track of changes and collaborate with others on the project.
5. Continuously iterate and refine the game until it is complete and polished.
```

### 10_validation_checklist

Goal: Check validation guidance.

Status: ok, duration: 5394ms, heuristic: pass

Prompt:

```text
Give a concise validation checklist for a generated HTML5 canvas game: syntax, controls, collisions, scoring, restart, visual nonblank.
```

Output preview:

```text

Here is a concise validation checklist for a generated HTML5 canvas game:

1. Syntax:
	* Check for any syntax errors in the code.
	* Ensure that all variables and functions are properly declared and used.
	* Verify that the code is written in a consistent and organized manner.
2. Controls:
	* Test the game's controls to ensure they work as intended.
	* Check for any issues with keyboard or mouse input.
	* Ensure that the controls are intuitive and easy to use.
3. Collisions:
	* Verify that the game detects collisions between objects correctly.
	* Test the game's collision detection system by moving objects around and checking for correct responses.
4. Scoring:
	* Check that the scoring system is working correctly.
	* Ensure that points are awarded correctly when objects collide or other events occur.
5. Restart:
	* Verify that the game can be restarted from the beginning
```

### 11_agentwright_events

Goal: Check mapping to AgentWright trace semantics.

Status: ok, duration: 2159ms, heuristic: pass

Prompt:

```text
Map this workflow to events: user asks game, model drafts code, test approves edit, validation runs, final report commits. Use event names.
```

Output preview:

```text

The workflow can be mapped to the following events:

1. User Asks Game: "Ask for a game"
2. Model Drafts Code: "Model drafts code"
3. Test Approves Edit: "Test approves edit"
4. Validation Runs: "Validation runs"
5. Final Report Commits: "Final report commits"
```

### 12_blockers

Goal: Check blocker identification.

Status: ok, duration: 5371ms, heuristic: pass

Prompt:

```text
List likely blockers when using local Ollama 7B to generate a browser game, with one mitigation each. Keep it practical.
```

Output preview:

```text

Here are some potential blockers when using the Local Ollama 7B to generate a browser game, along with suggested mitigations:

1. Limited resources: The Local Ollama 7B may not have enough processing power or memory to handle complex games with large amounts of data. To mitigate this, consider using a more powerful computer or cloud-based service that can handle the load.
2. Technical difficulties: The Local Ollama 7B may encounter technical difficulties such as bugs or compatibility issues with certain browsers or devices. To mitigate this, try restarting the program, updating to the latest version, or using a different browser or device.
3. Limited customization options: The Local Ollama 7B may not offer enough customization options for creating a unique game. To mitigate this, consider using a different tool or creating your own game from scratch.
4. Lack of community support: The Local Ollama 7B may not have a large community of users to provide feedback and
```

### 13_feedback_report

Goal: Check report writing ability.

Status: ok, duration: 5424ms, heuristic: pass

Prompt:

```text
Write a compact feedback report template for an Ollama game-generation experiment. Include prompt, output, fixes, validation, blockers.
```

Output preview:

```text

Feedback Report Template for Ollama Game-Generation Experiment
-----------------------------------------------------------

### Prompt

Please provide a brief description of the prompt or scenario that was used in the experiment.

### Output

Please include any relevant output from the game-generation process, such as the generated games, their features, and any notable aspects.

### Fixes

If any fixes were made to the original prompt or scenario during the experiment, please list them here. This could include changes to the game mechanics, rules, or other aspects of the game.

### Validation

Please describe how the generated games were validated and evaluated for their quality and effectiveness. This could include metrics such as player engagement, satisfaction, or performance.

### Blockers

If any blockers or issues arose during the experiment, please list them here. This could include technical difficulties, lack of resources, or other challenges that prevented the experiment from being completed to its fullest extent.
```

### 14_codegen_scope

Goal: Check whether it understands scope control.

Status: ok, duration: 4188ms, heuristic: review

Prompt:

```text
Explain why generating one subsystem at a time is safer than asking for a full single-file game from a local 7B model.
```

Output preview:

```text

Generating one subsystem at a time is safer than asking for a full single-file game from a local 7B model because it allows for more control over the generation process and reduces the risk of errors or inconsistencies in the final product. When generating one subsystem at a time, the user can carefully review and test each subsystem before moving on to the next one, which helps to ensure that the final game is of high quality and free from errors. In contrast, asking for a full single-file game from a local 7B model can be risky because it may contain multiple subsystems that need to be carefully reviewed and tested together. This can increase the risk of errors or inconsistencies in the final product, which could result in a poorly designed or buggy game.
```

### 15_final_summary

Goal: Check synthesis.

Status: ok, duration: 1322ms, heuristic: review

Prompt:

```text
Summarize the main lesson from testing Ollama on a small graphics game: what to trust, what to verify, and what to record.
```

Output preview:

```text

The main lesson from testing Ollama on a small graphics game is that it's important to trust the automated testing tools, but also to verify the results manually and record any issues or errors that are encountered.
```

