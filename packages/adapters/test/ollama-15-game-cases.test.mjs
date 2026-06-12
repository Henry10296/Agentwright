import assert from "node:assert/strict";
import test from "node:test";
import { approve, commit } from "../../actions/dist/index.js";
import { AgentContext } from "../../core/dist/index.js";
import { expect } from "../../expect/dist/index.js";
import { getByClaim, getByDecision, getByToolCall } from "../../locator/dist/index.js";
import { OllamaAdapter } from "../dist/index.js";

const gameCases = [
  { id: "orb_dodger", title: "Orb Dodger", prompt: "Make a tiny canvas game where a ship collects cyan orbs and avoids red asteroids.", controls: "WASD or arrow keys" },
  { id: "paddle_pong", title: "Paddle Pong", prompt: "Make a tiny canvas paddle game where the player bounces a ball for score.", controls: "ArrowLeft and ArrowRight" },
  { id: "brick_pop", title: "Brick Pop", prompt: "Make a tiny canvas brick breaker with a paddle, ball, and destructible bricks.", controls: "ArrowLeft and ArrowRight" },
  { id: "snake_dash", title: "Snake Dash", prompt: "Make a tiny canvas snake game with food, growth, and wall collision.", controls: "WASD or arrow keys" },
  { id: "maze_runner", title: "Maze Runner", prompt: "Make a tiny canvas maze game where a dot reaches an exit without touching walls.", controls: "WASD or arrow keys" },
  { id: "star_shooter", title: "Star Shooter", prompt: "Make a tiny canvas shooter where the player fires upward at falling enemies.", controls: "A/D and Space" },
  { id: "coin_catcher", title: "Coin Catcher", prompt: "Make a tiny canvas game where a basket catches falling coins and avoids bombs.", controls: "ArrowLeft and ArrowRight" },
  { id: "flap_gate", title: "Flap Gate", prompt: "Make a tiny canvas flapping game where a bird passes through moving gates.", controls: "Space" },
  { id: "lane_racer", title: "Lane Racer", prompt: "Make a tiny canvas lane racer where a car dodges cones and collects fuel.", controls: "ArrowLeft and ArrowRight" },
  { id: "memory_tiles", title: "Memory Tiles", prompt: "Make a tiny canvas memory game where the player repeats a highlighted tile sequence.", controls: "Mouse click" },
  { id: "rhythm_taps", title: "Rhythm Taps", prompt: "Make a tiny canvas rhythm game where notes hit a target line and the player taps in time.", controls: "Space" },
  { id: "lunar_dot", title: "Lunar Dot", prompt: "Make a tiny canvas lunar lander where the player slows a falling dot onto a pad.", controls: "Arrow keys" },
  { id: "target_clicker", title: "Target Clicker", prompt: "Make a tiny canvas target clicker with shrinking targets and a timer.", controls: "Mouse click" },
  { id: "tower_stack", title: "Tower Stack", prompt: "Make a tiny canvas stacking game where the player drops moving blocks onto a tower.", controls: "Space" },
  { id: "color_match", title: "Color Match", prompt: "Make a tiny canvas color matching game where the player swaps colors to match falling tokens.", controls: "Arrow keys and Space" }
];

for (const gameCase of gameCases) {
  test(`OllamaAdapter traces mini-game case: ${gameCase.title}`, async () => {
    const context = new AgentContext();
    const run = await context.newRun(
      new OllamaAdapter({
        name: `ollama-${gameCase.id}`,
        model: "deterministic-test-model",
        generate: async ({ prompt }) => ({
          response: [
            `Canvas mini-game draft: ${gameCase.title}.`,
            `Case id: ${gameCase.id}.`,
            `Prompt: ${prompt}`,
            `Controls: ${gameCase.controls}.`,
            "Objective: survive for score while the central mechanic stays readable.",
            "Validation checklist: canvas renders, controls respond, score changes, restart works, failure state is visible."
          ].join(" "),
          durationMs: 5
        }),
        validations: [
          {
            id: "mentions_canvas",
            description: "response mentions canvas",
            severity: "hard",
            validate: (response) => ({
              passed: /canvas/i.test(response),
              summary: "response mentions canvas"
            })
          },
          {
            id: "mentions_case_id",
            description: "response mentions the requested game case id",
            severity: "hard",
            validate: (response) => ({
              passed: response.includes(gameCase.id),
              summary: `response mentions ${gameCase.id}`
            })
          },
          {
            id: "mentions_controls",
            description: "response records controls",
            severity: "soft",
            validate: (response) => ({
              passed: response.includes(gameCase.controls),
              summary: "response records controls"
            })
          }
        ],
        feedback: ({ validations }) => {
          const passed = validations.filter((item) => item.passed).length;
          return `${gameCase.title} feedback recorded; ${passed}/${validations.length} validations passed.`;
        }
      })
    );

    await run.start(gameCase.prompt);

    const generation = getByToolCall(() => run.snapshot(), "ollama.generate", run);
    await expect(generation).toBeRequested();
    await approve(generation);

    const feedback = getByClaim(() => run.snapshot(), new RegExp(`${gameCase.title} feedback recorded`), run);
    await expect(feedback).toHaveEvidence();

    const final = getByDecision(() => run.snapshot(), "final_answer", run);
    await expect(final).toBeCommitable();
    await commit(final);
    await run.finished({ timeout: 100 });

    const trace = run.trace();
    const events = run.events.all();
    assert.equal(trace.result.status, "passed");
    assert.equal(events.some((event) => event.type === "message.sent" && event.role === "user" && event.content === gameCase.prompt), true);
    assert.equal(events.some((event) => event.type === "tool_call.completed" && event.tool === "ollama.generate"), true);
    assert.equal(events.some((event) => event.type === "observation.received" && event.source === "validation:mentions_canvas"), true);
    assert.equal(events.some((event) => event.type === "observation.received" && event.source === "validation:mentions_case_id"), true);
    assert.equal(events.some((event) => event.type === "claim.created" && event.text.includes(gameCase.title)), true);
    assert.equal(events.some((event) => event.type === "decision.committed"), true);
  });
}
