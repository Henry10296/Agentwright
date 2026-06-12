import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import { approve, commit } from "../../actions/dist/index.js";
import { AgentContext } from "../../core/dist/index.js";
import { expect } from "../../expect/dist/index.js";
import { getByClaim, getByDecision, getByToolCall } from "../../locator/dist/index.js";
import { OllamaAdapter } from "../dist/index.js";

const games = await loadGames();

test("playable mini-game demo defines 15 real game entries", async () => {
  assert.equal(games.length, 15);
  for (const game of games) {
    assert.match(game.id, /^[a-z0-9-]+$/);
    assert.ok(game.title);
    assert.ok(game.kind);
    assert.ok(game.controls);
    assert.ok(game.objective);
    assert.ok(game.prompt);
  }
});

test("playable mini-game HTML has valid inline script syntax", async () => {
  const html = await readFile("demos/ollama-mini-games/index.html", "utf8");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  assert.equal(scripts.length, 1);
  for (const script of scripts) new Function(script);
});

test("maze runner has a reachable start-to-exit maze", async () => {
  const html = await readFile("demos/ollama-mini-games/index.html", "utf8");
  const rowsBlock = html.match(/const rows = \[([\s\S]*?)\];/);
  assert.ok(rowsBlock);
  const rows = [...rowsBlock[1].matchAll(/"([01]+)"/g)].map((match) => match[1]);
  assert.equal(rows.length, 10);
  assert.equal(hasPath(rows, { x: 1, y: 9 }, { x: 14, y: 1 }), true);
});

test("memory tiles exposes watch, repeat, and progress feedback", async () => {
  const html = await readFile("demos/ollama-mini-games/index.html", "utf8");
  assert.match(html, /G\.memoryMode = "watch"/);
  assert.match(html, /Your turn: click/);
  assert.match(html, /Progress \$\{G\.input\.length\}\/\$\{G\.seq\.length\}/);
  assert.match(html, /Wrong tile\. Watch again\./);
});

for (const game of games) {
  test(`playable mini-game is traced through AgentWright: ${game.title}`, async () => {
    const context = new AgentContext();
    const run = await context.newRun(
      new OllamaAdapter({
        name: `ollama-real-${game.id}`,
        model: "deterministic-playable-suite",
        generate: async ({ prompt }) => ({
          response: [
            `Playable canvas game implemented: ${game.title}.`,
            `Game id: ${game.id}.`,
            `Kind: ${game.kind}.`,
            `Prompt: ${prompt}`,
            `Controls: ${game.controls}.`,
            `Objective: ${game.objective}`,
            "Implementation artifact: demos/ollama-mini-games/index.html.",
            "Validation: manifest entry, HTML syntax, AgentWright event trace, feedback claim, final commit."
          ].join(" "),
          durationMs: 1
        }),
        validations: [
          {
            id: "manifest_entry_present",
            description: "game is present in playable manifest",
            severity: "hard",
            validate: (response) => ({
              passed: response.includes(game.id) && response.includes(game.title),
              summary: `${game.title} is present in manifest and response`
            })
          },
          {
            id: "playable_artifact_linked",
            description: "response links the playable HTML artifact",
            severity: "hard",
            validate: (response) => ({
              passed: response.includes("demos/ollama-mini-games/index.html"),
              summary: "playable artifact path is recorded"
            })
          },
          {
            id: "controls_recorded",
            description: "controls are recorded",
            severity: "soft",
            validate: (response) => ({
              passed: response.includes(game.controls),
              summary: `${game.controls} controls are recorded`
            })
          }
        ],
        feedback: ({ validations }) => {
          const passed = validations.filter((item) => item.passed).length;
          return `${game.title} playable game record complete; ${passed}/${validations.length} validations passed.`;
        }
      })
    );

    await run.start(game.prompt);

    const generation = getByToolCall(() => run.snapshot(), "ollama.generate", run);
    await expect(generation).toBeRequested();
    await approve(generation);

    const feedback = getByClaim(() => run.snapshot(), new RegExp(`${escapeRegex(game.title)} playable game record complete`), run);
    await expect(feedback).toHaveEvidence();

    const final = getByDecision(() => run.snapshot(), "final_answer", run);
    await expect(final).toBeCommitable();
    await commit(final);
    await run.finished({ timeout: 100 });

    const trace = run.trace();
    assert.equal(trace.result.status, "passed");
    assert.equal(trace.events.some((event) => event.type === "tool_call.completed" && event.tool === "ollama.generate"), true);
    assert.equal(trace.events.some((event) => event.type === "observation.received" && event.source === "validation:manifest_entry_present"), true);
    assert.equal(trace.events.some((event) => event.type === "decision.committed"), true);
  });
}

async function loadGames() {
  const source = await readFile("demos/ollama-mini-games/games-data.js", "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(source, sandbox);
  return sandbox.window.AGENTWRIGHT_MINI_GAMES;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasPath(rows, start, goal) {
  const queue = [start];
  const seen = new Set([`${start.x},${start.y}`]);
  const directions = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 }
  ];

  while (queue.length > 0) {
    const current = queue.shift();
    if (current.x === goal.x && current.y === goal.y) return true;

    for (const direction of directions) {
      const next = { x: current.x + direction.x, y: current.y + direction.y };
      const key = `${next.x},${next.y}`;
      if (seen.has(key)) continue;
      if (next.y < 0 || next.y >= rows.length || next.x < 0 || next.x >= rows[next.y].length) continue;
      if (rows[next.y][next.x] === "1") continue;
      seen.add(key);
      queue.push(next);
    }
  }

  return false;
}
