import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { approve, commit } from "../packages/actions/dist/index.js";
import { persistHtml } from "../packages/artifact/dist/index.js";
import { AgentContext, createEventId } from "../packages/core/dist/index.js";
import { expect } from "../packages/expect/dist/index.js";
import { getByArtifact, getByDecision, getByFeedback, getByToolCall, getByValidation } from "../packages/locator/dist/index.js";
import { generateMarkdownReport } from "../packages/report/dist/index.js";
import {
  validateContainsCanvas,
  validateContainsControlsText,
  validateContainsScript,
  validateHtmlSyntax
} from "../packages/validation/dist/index.js";

const outputDir = "docs/experiments/v002-medium-games";
const artifactDir = join(outputDir, "artifacts");
const traceDir = join(outputDir, "traces");
const reportDir = join(outputDir, "reports");

await mkdir(artifactDir, { recursive: true });
await mkdir(traceDir, { recursive: true });
await mkdir(reportDir, { recursive: true });

const games = [
  {
    id: "asteroid-miner",
    title: "Asteroid Miner",
    genre: "resource navigation",
    controls: "Arrow keys move, Space mines, R restarts",
    objective: "Mine bright asteroids while avoiding drifting debris and return ore to base.",
    mechanic: "mining cooldown, ore counter, debris hazards"
  },
  {
    id: "circuit-runner",
    title: "Circuit Runner",
    genre: "lane puzzle",
    controls: "A/D switch lanes, Space jumps pulses, R restarts",
    objective: "Carry energy through three lanes without hitting red voltage gates.",
    mechanic: "lane switching, timed pulses, charge meter"
  },
  {
    id: "garden-guardian",
    title: "Garden Guardian",
    genre: "defense",
    controls: "Mouse moves guardian, Click plants shield seeds, R restarts",
    objective: "Protect seedlings from beetles until the day timer reaches zero.",
    mechanic: "seed shields, enemy waves, health bar"
  },
  {
    id: "harbor-dispatch",
    title: "Harbor Dispatch",
    genre: "routing",
    controls: "Number keys assign docks, Arrow keys move tug, R restarts",
    objective: "Guide cargo boats to matching docks before the queue overflows.",
    mechanic: "dock matching, queue pressure, tug guidance"
  },
  {
    id: "moon-cartographer",
    title: "Moon Cartographer",
    genre: "exploration",
    controls: "WASD moves rover, E scans crater, R restarts",
    objective: "Scan three craters and return to the beacon before oxygen runs out.",
    mechanic: "scan zones, oxygen timer, beacon return"
  },
  {
    id: "neon-sous-chef",
    title: "Neon Sous Chef",
    genre: "timing",
    controls: "Arrow keys choose station, Space cooks, R restarts",
    objective: "Prepare matching orders before they slide off the neon counter.",
    mechanic: "station selection, order timer, combo score"
  },
  {
    id: "relic-switchyard",
    title: "Relic Switchyard",
    genre: "logic maze",
    controls: "WASD moves, Space toggles relic gates, R restarts",
    objective: "Reach the relic vault by toggling blue and amber gates in order.",
    mechanic: "gate toggles, key route, step limit"
  },
  {
    id: "skyline-paramedic",
    title: "Skyline Paramedic",
    genre: "rescue",
    controls: "Arrow keys fly, Space lowers rescue line, R restarts",
    objective: "Rescue rooftop patients while avoiding drones and fuel loss.",
    mechanic: "rescue line, fuel meter, drone avoidance"
  },
  {
    id: "tidal-alchemist",
    title: "Tidal Alchemist",
    genre: "matching",
    controls: "Mouse drag ingredients, Space brews, R restarts",
    objective: "Combine tide, ember, and moss ingredients into requested potions.",
    mechanic: "drag targets, recipe matching, tide timer"
  },
  {
    id: "trainyard-tactician",
    title: "Trainyard Tactician",
    genre: "switching strategy",
    controls: "1/2/3 toggles switches, Space dispatches train, R restarts",
    objective: "Route trains to color-matched depots without collisions.",
    mechanic: "track switches, train queue, collision warning"
  }
];

const records = [];

for (const game of games) {
  const context = new AgentContext();
  const artifactPath = join(artifactDir, `${game.id}.html`);
  const fixedPath = join(artifactDir, `${game.id}.fixed.html`);
  const run = await context.newRun(createMediumGameAdapter(game, artifactPath, fixedPath));

  await run.start(`Create a medium Canvas game: ${game.title}`);
  const generate = getByToolCall(() => run.snapshot(), "medium-game-generator.generate", run);
  await expect(generate).toBeRequested();
  await approve(generate);

  await expect(getByArtifact(() => run.snapshot(), new RegExp(`${escapeRegex(game.id)}\\.html`), run)).toExist();
  await expect(getByValidation(() => run.snapshot(), "html.syntax", run)).toHavePassed();
  await expect(getByValidation(() => run.snapshot(), "html.contains_canvas", run)).toHaveEvidenceBundle();
  await expect(getByValidation(() => run.snapshot(), "html.contains_script", run)).toHaveEvidenceBundle();
  await expect(getByValidation(() => run.snapshot(), "html.contains_controls_text", run)).toHavePassed();
  await expect(getByFeedback(() => run.snapshot(), /HUD needs explicit objective/, run)).toBeTriaged();
  await expect(getByFeedback(() => run.snapshot(), /HUD needs explicit objective/, run)).toHaveRegression();

  const final = getByDecision(() => run.snapshot(), "final_answer", run);
  await expect(final).toBeCommitable();
  await commit(final);
  await run.finished({ timeout: 1_000 });

  const trace = run.trace();
  const tracePath = join(traceDir, `${game.id}.json`);
  const reportPath = join(reportDir, `${game.id}.md`);
  const report = generateMarkdownReport(trace);
  await writeFile(tracePath, `${JSON.stringify(trace, null, 2)}\n`, "utf8");
  await writeFile(reportPath, `${report}\n`, "utf8");

  records.push({
    id: game.id,
    title: game.title,
    genre: game.genre,
    status: trace.result.status,
    artifactPath: toPosixPath(fixedPath),
    tracePath: toPosixPath(tracePath),
    reportPath: toPosixPath(reportPath),
    events: trace.events.length,
    artifacts: trace.artifacts.length,
    validations: trace.validations.length,
    evidence: trace.evidence.length,
    feedback: trace.feedback.length,
    passedValidations: trace.validations.filter((validation) => validation.status === "passed").length
  });

  console.log(`${records.length}/${games.length} ${game.id} ${trace.result.status}: ${trace.validations.length} validations, ${trace.evidence.length} evidence`);
}

const summary = {
  total: records.length,
  passed: records.filter((record) => record.status === "passed").length,
  failed: records.filter((record) => record.status !== "passed").length,
  totalEvents: records.reduce((sum, record) => sum + record.events, 0),
  totalArtifacts: records.reduce((sum, record) => sum + record.artifacts, 0),
  totalValidations: records.reduce((sum, record) => sum + record.validations, 0),
  totalEvidence: records.reduce((sum, record) => sum + record.evidence, 0),
  totalFeedback: records.reduce((sum, record) => sum + record.feedback, 0)
};

await writeFile(join(outputDir, "results.json"), `${JSON.stringify({ summary, records }, null, 2)}\n`, "utf8");
await writeFile(join(outputDir, "REPORT.md"), renderSuiteReport(summary, records), "utf8");
await writeFile(join(outputDir, "gallery.html"), renderGallery(summary, records), "utf8");

console.log(`Wrote ${join(outputDir, "results.json")}`);
console.log(`Wrote ${join(outputDir, "REPORT.md")}`);
console.log(`Wrote ${join(outputDir, "gallery.html")}`);

function createMediumGameAdapter(game, artifactPath, fixedPath) {
  return {
    name: `medium-game-generator-${game.id}`,
    async start({ runId, task, controller }) {
      const timestamp = () => Date.now();
      const toolCallId = `tool_generate_${game.id}`;
      const draftHtml = renderGameHtml(game, { includeExplicitObjective: false });

      controller.emit({
        type: "message.sent",
        id: createEventId(),
        runId,
        messageId: "message_user_prompt_1",
        role: "user",
        content: task,
        timestamp: timestamp()
      });
      controller.emit({
        type: "tool_call.requested",
        id: createEventId(),
        runId,
        toolCallId,
        tool: "medium-game-generator.generate",
        input: { id: game.id, title: game.title, genre: game.genre },
        timestamp: timestamp()
      });

      const approval = await controller.waitForApproval(toolCallId, { timeout: 5_000 });
      if (approval === "blocked") {
        controller.emit({ type: "run.finished", id: createEventId(), runId, status: "cancelled", error: "generation_blocked", timestamp: timestamp() });
        return;
      }

      controller.emit({ type: "tool_call.approved", id: createEventId(), runId, toolCallId, tool: "medium-game-generator.generate", timestamp: timestamp() });
      controller.emit({
        type: "tool_call.completed",
        id: createEventId(),
        runId,
        toolCallId,
        tool: "medium-game-generator.generate",
        output: { htmlBytes: Buffer.byteLength(draftHtml, "utf8"), title: game.title },
        timestamp: timestamp()
      });

      const draft = await persistHtml({
        runId,
        eventId: createEventId(),
        artifactId: `artifact_${game.id}_draft`,
        path: artifactPath,
        name: `${game.id}.html`,
        source: "model",
        content: draftHtml,
        timestamp: timestamp()
      });
      controller.emit(draft.event);

      emitValidation(controller, runId, "validation_draft_syntax", `artifact_${game.id}_draft`, validateHtmlSyntax(draftHtml));
      emitValidation(controller, runId, "validation_draft_canvas", `artifact_${game.id}_draft`, validateContainsCanvas(draftHtml));
      emitValidation(controller, runId, "validation_draft_script", `artifact_${game.id}_draft`, validateContainsScript(draftHtml));

      const feedbackEvidenceId = `evidence_${game.id}_feedback`;
      controller.emit({
        type: "evidence.created",
        id: createEventId(),
        runId,
        evidenceId: feedbackEvidenceId,
        kind: "manual_note",
        title: `${game.title} playtest note`,
        summary: "HUD needs explicit objective and controls text before release.",
        timestamp: timestamp()
      });
      controller.emit({
        type: "feedback.received",
        id: createEventId(),
        runId,
        feedbackId: `feedback_${game.id}_hud`,
        source: "tester",
        targetId: `artifact_${game.id}_draft`,
        summary: "HUD needs explicit objective and controls text before release.",
        severity: "major",
        evidenceIds: [feedbackEvidenceId],
        timestamp: timestamp()
      });
      controller.emit({ type: "evidence.attached", id: createEventId(), runId, evidenceId: feedbackEvidenceId, targetId: `feedback_${game.id}_hud`, targetType: "feedback", timestamp: timestamp() });
      controller.emit({
        type: "feedback.triaged",
        id: createEventId(),
        runId,
        feedbackId: `feedback_${game.id}_hud`,
        category: "ux",
        decision: "fix_now",
        reason: "A medium game must expose objective and controls directly in the artifact.",
        timestamp: timestamp()
      });

      const fixedHtml = renderGameHtml(game, { includeExplicitObjective: true });
      const fixed = await persistHtml({
        runId,
        eventId: createEventId(),
        artifactId: `artifact_${game.id}_fixed`,
        path: fixedPath,
        name: `${game.id}.fixed.html`,
        source: "manual_fix",
        content: fixedHtml,
        timestamp: timestamp()
      });
      controller.emit(fixed.event);

      emitValidation(controller, runId, "validation_fixed_syntax", `artifact_${game.id}_fixed`, validateHtmlSyntax(fixedHtml));
      emitValidation(controller, runId, "validation_fixed_canvas", `artifact_${game.id}_fixed`, validateContainsCanvas(fixedHtml));
      emitValidation(controller, runId, "validation_fixed_script", `artifact_${game.id}_fixed`, validateContainsScript(fixedHtml));
      const regression = emitValidation(controller, runId, "validation_fixed_controls", `artifact_${game.id}_fixed`, validateContainsControlsText(fixedHtml));
      emitValidation(controller, runId, "validation_fixed_medium_loop", `artifact_${game.id}_fixed`, validateMediumGameLoop(fixedHtml));
      emitValidation(controller, runId, "validation_fixed_win_loss", `artifact_${game.id}_fixed`, validateWinLossStates(fixedHtml));
      emitValidation(controller, runId, "validation_fixed_progression", `artifact_${game.id}_fixed`, validateProgressionSystems(fixedHtml));
      emitValidation(controller, runId, "validation_fixed_unique_gameplay", `artifact_${game.id}_fixed`, validateUniqueGameplay(game, fixedHtml));

      controller.emit({
        type: "feedback.regression_added",
        id: createEventId(),
        runId,
        feedbackId: `feedback_${game.id}_hud`,
        testName: `${game.title} exposes objective and controls`,
        file: "scripts/run-v002-medium-games.mjs",
        validationId: "validation_fixed_controls",
        evidenceIds: [regression.evidenceId],
        timestamp: timestamp()
      });
      controller.emit({
        type: "feedback.closed",
        id: createEventId(),
        runId,
        feedbackId: `feedback_${game.id}_hud`,
        resolution: "Fixed artifact exposes objective and controls in HUD text.",
        timestamp: timestamp()
      });

      const decisionId = `decision_${game.id}_final`;
      controller.emit({
        type: "decision.proposed",
        id: createEventId(),
        runId,
        decisionId,
        kind: "final_answer",
        payload: {
          game: game.id,
          artifactId: `artifact_${game.id}_fixed`,
          feedbackId: `feedback_${game.id}_hud`
        },
        timestamp: timestamp()
      });

      await controller.waitForCommit(decisionId, { timeout: 5_000 });
      controller.emit({ type: "decision.committed", id: createEventId(), runId, decisionId, timestamp: timestamp() });
      controller.emit({ type: "run.finished", id: createEventId(), runId, status: "passed", timestamp: timestamp() });
    }
  };
}

function emitValidation(controller, runId, validationId, targetId, result) {
  const evidenceId = `evidence_${targetId}_${validationId}`;
  controller.emit({
    type: "validation.started",
    id: createEventId(),
    runId,
    validationId,
    kind: result.kind,
    targetId,
    targetType: "artifact",
    timestamp: Date.now()
  });
  controller.emit({
    type: "evidence.created",
    id: createEventId(),
    runId,
    evidenceId,
    kind: "validation_result",
    title: result.kind,
    summary: result.summary,
    artifactId: targetId,
    data: result.data,
    timestamp: Date.now()
  });
  controller.emit({ type: "evidence.attached", id: createEventId(), runId, evidenceId, targetId: validationId, targetType: "validation", timestamp: Date.now() });
  controller.emit({
    type: "validation.finished",
    id: createEventId(),
    runId,
    validationId,
    status: result.status,
    summary: result.summary,
    evidenceIds: [evidenceId],
    timestamp: Date.now()
  });
  return { evidenceId };
}

function renderGameHtml(game, { includeExplicitObjective }) {
  return renderDistinctMediumGameHtml(game, { includeExplicitObjective });
}

function validateMediumGameLoop(html) {
  return containsAll(
    "game.has_stateful_loop",
    html,
    ["const state =", "function update(", "function draw(", "requestAnimationFrame(loop)", "function performAction("],
    "Game has a stateful update/draw loop with player action.",
    "Game is missing a stateful update/draw/action loop."
  );
}

function validateWinLossStates(html) {
  return containsAll(
    "game.has_win_loss",
    html,
    ["victory", "gameover", "completeLevel", "failRun", "restartGame"],
    "Game exposes victory, failure, level completion, and restart states.",
    "Game is missing explicit victory/failure/restart states."
  );
}

function validateProgressionSystems(html) {
  return containsAll(
    "game.has_progression_systems",
    html,
    ["level:", "health:", "energy:", "cargo:", "timeLeft:", "objectives"],
    "Game includes level, health, energy, cargo, timer, and objective progression.",
    "Game is missing medium-game progression systems."
  );
}

function validateUniqueGameplay(game, html) {
  const signatures = {
    "asteroid-miner": ["data-gameplay=\"asteroid-miner\"", "mineAsteroid", "driftDebris"],
    "circuit-runner": ["data-gameplay=\"circuit-runner\"", "switchLane", "voltageGates"],
    "garden-guardian": ["data-gameplay=\"garden-guardian\"", "plantShield", "beetleWave"],
    "harbor-dispatch": ["data-gameplay=\"harbor-dispatch\"", "assignDock", "boatQueue"],
    "moon-cartographer": ["data-gameplay=\"moon-cartographer\"", "scanCrater", "fogGrid"],
    "neon-sous-chef": ["data-gameplay=\"neon-sous-chef\"", "cookStation", "orderBelt"],
    "relic-switchyard": ["data-gameplay=\"relic-switchyard\"", "toggleRelicGate", "mazeGrid"],
    "skyline-paramedic": ["data-gameplay=\"skyline-paramedic\"", "lowerRescueLine", "rooftopPatients"],
    "tidal-alchemist": ["data-gameplay=\"tidal-alchemist\"", "brewPotion", "recipeSlots"],
    "trainyard-tactician": ["data-gameplay=\"trainyard-tactician\"", "toggleSwitch", "trainRoutes"]
  };
  return containsAll(
    "game.has_unique_gameplay",
    html,
    signatures[game.id] ?? [`data-gameplay="${game.id}"`],
    "Game has a distinct gameplay signature instead of sharing only a themed template.",
    "Game is missing its distinct gameplay signature."
  );
}

function containsAll(kind, html, needles, pass, fail) {
  const missing = needles.filter((needle) => !html.includes(needle));
  return {
    kind,
    status: missing.length === 0 ? "passed" : "failed",
    summary: missing.length === 0 ? pass : `${fail} Missing: ${missing.join(", ")}`
  };
}

function renderDistinctMediumGameHtml(game, { includeExplicitObjective }) {
  const palette = paletteFor(game.id);
  const controlsText = includeExplicitObjective ? `<p class="help">Goal: ${escapeHtml(game.objective)} Controls: ${escapeHtml(game.controls)}</p>` : "";
  const script = scriptForGame(game, palette);
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(game.title)}</title>
<style>
body { margin: 0; font-family: system-ui, sans-serif; background: ${palette.background}; color: ${palette.text}; }
main { max-width: 1080px; margin: 0 auto; padding: 18px; }
canvas { width: 100%; max-width: 960px; height: auto; border: 2px solid ${palette.accent}; background: ${palette.canvas}; display: block; outline: none; }
.hud { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; margin: 10px 0; }
.hud span, .help, .mission { border: 1px solid ${palette.accent}; padding: 8px; background: ${palette.panel}; min-height: 38px; }
.mission { margin-bottom: 10px; line-height: 1.35; }
.help { line-height: 1.35; }
@media (max-width: 760px) { .hud { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
</head>
<body data-gameplay="${game.id}">
<main>
<h1>${escapeHtml(game.title)}</h1>
<div class="hud">
<span id="level">Level: 1/3</span>
<span id="health">Health: 100</span>
<span id="energy">Energy: 100</span>
<span id="cargo">Cargo: 0</span>
<span id="timer">Time: 150</span>
</div>
<div class="mission" id="mission">Mission: ${escapeHtml(game.objective)}</div>
<canvas id="game" width="960" height="540" tabindex="0"></canvas>
<div class="hud">
<span>Genre: ${escapeHtml(game.genre)}</span>
<span>Core: ${escapeHtml(game.mechanic)}</span>
<span id="score">Score: 0</span>
<span id="status">Status: ready</span>
<span id="phase">Phase: playing</span>
</div>
${controlsText}
</main>
<script>
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const ui = {
  level: document.getElementById("level"),
  health: document.getElementById("health"),
  energy: document.getElementById("energy"),
  cargo: document.getElementById("cargo"),
  timer: document.getElementById("timer"),
  mission: document.getElementById("mission"),
  score: document.getElementById("score"),
  status: document.getElementById("status"),
  phase: document.getElementById("phase")
};
const keys = new Set();
const pointer = { x: 480, y: 270, down: false };
const state = {
  mode: "playing",
  level: 1,
  maxLevel: 3,
  health: 100,
  energy: 100,
  cargo: 0,
  score: 0,
  timeLeft: 150,
  objectives: [],
  t: 0,
  message: "ready"
};
addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  keys.add(key);
  if (key === "r") restartGame();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
});
addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
canvas.addEventListener("pointermove", (event) => setPointer(event));
canvas.addEventListener("pointerdown", (event) => { setPointer(event); pointer.down = true; performAction(pointer.x, pointer.y); });
canvas.addEventListener("pointerup", () => { pointer.down = false; });
function setPointer(event) {
  const rect = canvas.getBoundingClientRect();
  pointer.x = (event.clientX - rect.left) * canvas.width / rect.width;
  pointer.y = (event.clientY - rect.top) * canvas.height / rect.height;
}
function setStatus(text) {
  state.message = text;
  ui.status.textContent = "Status: " + text;
}
function updateHud() {
  ui.level.textContent = "Level: " + state.level + "/" + state.maxLevel;
  ui.health.textContent = "Health: " + Math.max(0, Math.round(state.health));
  ui.energy.textContent = "Energy: " + Math.max(0, Math.round(state.energy));
  ui.cargo.textContent = "Cargo: " + state.cargo;
  ui.timer.textContent = "Time: " + Math.max(0, Math.ceil(state.timeLeft));
  ui.score.textContent = "Score: " + state.score;
  ui.phase.textContent = "Phase: " + state.mode;
}
function completeLevel() {
  if (state.level >= state.maxLevel) {
    state.mode = "victory";
    setStatus("Victory");
  } else {
    state.level += 1;
    state.score += 100;
    state.health = Math.min(100, state.health + 15);
    setupLevel();
    setStatus("Level " + state.level);
  }
}
function failRun(reason) {
  if (state.mode === "playing") {
    state.mode = "gameover";
    setStatus("Game Over: " + reason);
  }
}
function restartGame() {
  state.mode = "playing";
  state.level = 1;
  state.health = 100;
  state.energy = 100;
  state.cargo = 0;
  state.score = 0;
  state.timeLeft = 150;
  state.objectives = [];
  setupLevel();
  setStatus("restarted");
}
function overlay(title, subtitle) {
  ctx.fillStyle = "rgba(0,0,0,0.72)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "${palette.text}";
  ctx.font = "44px system-ui";
  ctx.fillText(title, 350, 250);
  ctx.font = "18px system-ui";
  ctx.fillText(subtitle, 318, 292);
}
function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
${script}
setupLevel();
function loop() {
  if (state.mode === "playing") {
    state.t += 1;
    state.timeLeft -= 1 / 60;
    if (state.timeLeft <= 0) failRun("timer");
    update();
  }
  draw();
  updateHud();
  if (state.mode === "victory") overlay("Victory", "Press R to replay.");
  if (state.mode === "gameover") overlay("Game Over", "Press R to restart.");
  requestAnimationFrame(loop);
}
loop();
</script>
</body>
</html>`;
}

function scriptForGame(game, palette) {
  const scripts = {
    "asteroid-miner": `let ship, asteroids, driftDebris, base;
function setupLevel() {
  base = { x: 95, y: 450, r: 38 };
  ship = { x: 160, y: 420, vx: 0, vy: 0, r: 14 };
  state.cargo = 0;
  asteroids = Array.from({ length: 5 + state.level }, (_, i) => ({ x: 260 + i * 105 % 620, y: 80 + i * 67 % 330, r: 18, ore: 1, mined: false }));
  driftDebris = Array.from({ length: 4 + state.level }, (_, i) => ({ x: 220 + i * 151 % 680, y: 60 + i * 91 % 390, r: 15, vx: i % 2 ? 1.4 : -1.1, vy: i % 3 ? 0.8 : -0.7 }));
}
function mineAsteroid(x, y) {
  for (const rock of asteroids) if (!rock.mined && Math.hypot(rock.x - x, rock.y - y) < rock.r + 24) {
    rock.mined = true; state.cargo += 1; state.score += 12; setStatus("ore mined"); return;
  }
}
function performAction(x, y) { mineAsteroid(x, y); }
function update() {
  const thrust = keys.has("shift") ? 0.32 : 0.2;
  if (keys.has("arrowleft") || keys.has("a")) ship.vx -= thrust;
  if (keys.has("arrowright") || keys.has("d")) ship.vx += thrust;
  if (keys.has("arrowup") || keys.has("w")) ship.vy -= thrust;
  if (keys.has("arrowdown") || keys.has("s")) ship.vy += thrust;
  if (keys.has(" ") || keys.has("e")) performAction(ship.x, ship.y);
  ship.vx *= 0.96; ship.vy *= 0.96; ship.x = clamp(ship.x + ship.vx, 15, 945); ship.y = clamp(ship.y + ship.vy, 15, 525);
  for (const d of driftDebris) { d.x += d.vx; d.y += d.vy; if (d.x < 20 || d.x > 940) d.vx *= -1; if (d.y < 20 || d.y > 520) d.vy *= -1; if (dist(ship, d) < ship.r + d.r) state.health -= 0.6; }
  if (dist(ship, base) < base.r + ship.r && state.cargo > 0) { state.score += state.cargo * 30; state.cargo = 0; setStatus("ore banked"); }
  if (asteroids.every((a) => a.mined) && state.cargo === 0 && dist(ship, base) < 58) completeLevel();
  if (state.health <= 0) failRun("debris");
}
function draw() {
  ctx.fillStyle = "${palette.canvas}"; ctx.fillRect(0, 0, 960, 540);
  ctx.strokeStyle = "${palette.grid}"; for (let x = 0; x < 960; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 540); ctx.stroke(); }
  ctx.strokeStyle = "${palette.accent}"; ctx.beginPath(); ctx.arc(base.x, base.y, base.r, 0, 7); ctx.stroke(); ctx.fillStyle = "${palette.text}"; ctx.fillText("REFINERY", 58, 455);
  for (const rock of asteroids) { ctx.fillStyle = rock.mined ? "#334" : "${palette.good}"; ctx.beginPath(); ctx.arc(rock.x, rock.y, rock.r, 0, 7); ctx.fill(); }
  for (const d of driftDebris) { ctx.fillStyle = "${palette.bad}"; ctx.fillRect(d.x - d.r, d.y - d.r, d.r * 2, d.r * 2); }
  ctx.fillStyle = "${palette.player}"; ctx.beginPath(); ctx.moveTo(ship.x + 18, ship.y); ctx.lineTo(ship.x - 14, ship.y - 12); ctx.lineTo(ship.x - 8, ship.y); ctx.lineTo(ship.x - 14, ship.y + 12); ctx.closePath(); ctx.fill();
}`,
    "circuit-runner": `let runner, voltageGates, charge;
function setupLevel() {
  runner = { x: 125, lane: 1, y: 270, jump: 0 };
  charge = 0; state.cargo = 0;
  voltageGates = Array.from({ length: 8 + state.level }, (_, i) => ({ x: 330 + i * 120, lane: (i + state.level) % 3, polarity: i % 2 ? "red" : "blue", passed: false }));
}
function switchLane(dir) { runner.lane = clamp(runner.lane + dir, 0, 2); setStatus("lane " + (runner.lane + 1)); }
function performAction() { if (state.energy > 5) { runner.jump = 24; state.energy -= 5; } }
function update() {
  if (keys.has("a") || keys.has("arrowleft")) switchLane(-1), keys.delete("a"), keys.delete("arrowleft");
  if (keys.has("d") || keys.has("arrowright")) switchLane(1), keys.delete("d"), keys.delete("arrowright");
  if (keys.has(" ")) performAction();
  runner.jump = Math.max(0, runner.jump - 1); state.energy = Math.min(100, state.energy + 0.08);
  for (const gate of voltageGates) {
    gate.x -= 2.4 + state.level * 0.55;
    if (!gate.passed && gate.x < runner.x) { gate.passed = true; state.score += 8; charge += 1; state.cargo = charge; }
    if (Math.abs(gate.x - runner.x) < 18 && gate.lane === runner.lane && runner.jump === 0) state.health -= gate.polarity === "red" ? 2 : 0.5;
  }
  voltageGates = voltageGates.filter((g) => g.x > -40);
  if (voltageGates.length === 0) completeLevel();
  if (state.health <= 0) failRun("voltage gate");
}
function draw() {
  ctx.fillStyle = "${palette.canvas}"; ctx.fillRect(0, 0, 960, 540);
  for (let i = 0; i < 3; i++) { ctx.strokeStyle = i === runner.lane ? "${palette.accent}" : "${palette.grid}"; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(60, 160 + i * 110); ctx.lineTo(920, 160 + i * 110); ctx.stroke(); }
  for (const gate of voltageGates) { ctx.fillStyle = gate.polarity === "red" ? "${palette.bad}" : "${palette.good}"; ctx.fillRect(gate.x - 12, 135 + gate.lane * 110, 24, 50); }
  ctx.fillStyle = "${palette.player}"; ctx.fillRect(runner.x - 18, 143 + runner.lane * 110 - runner.jump, 36, 36);
}`,
    "garden-guardian": `let seedlings, beetleWave, shields, guardian;
function setupLevel() {
  guardian = { x: 480, y: 270 }; shields = []; state.cargo = 0;
  seedlings = Array.from({ length: 5 }, (_, i) => ({ x: 130 + i * 180, y: 430, hp: 18 }));
  beetleWave = Array.from({ length: 7 + state.level * 2 }, (_, i) => ({ x: 70 + i * 115 % 820, y: -40 - i * 55, hp: 2, speed: 0.45 + state.level * 0.18 }));
}
function plantShield(x, y) { if (state.energy >= 12) { shields.push({ x, y, life: 420, r: 30 }); state.energy -= 12; setStatus("shield planted"); } }
function performAction(x, y) { plantShield(x, y); }
function update() {
  guardian.x = pointer.x; guardian.y = pointer.y; if (pointer.down) performAction(pointer.x, pointer.y);
  state.energy = Math.min(100, state.energy + 0.12);
  for (const shield of shields) shield.life -= 1;
  shields = shields.filter((s) => s.life > 0);
  for (const beetle of beetleWave) {
    const target = seedlings.reduce((best, s) => Math.abs(s.x - beetle.x) < Math.abs(best.x - beetle.x) ? s : best, seedlings[0]);
    beetle.y += beetle.speed; beetle.x += Math.sign(target.x - beetle.x) * 0.45;
    for (const shield of shields) if (dist(beetle, shield) < shield.r) { beetle.hp -= 0.06; shield.life -= 3; }
    if (Math.abs(beetle.x - target.x) < 25 && beetle.y > target.y - 25) { target.hp -= 0.08; beetle.y -= 1; }
  }
  beetleWave = beetleWave.filter((b) => b.hp > 0 && b.y < 570);
  state.cargo = seedlings.filter((s) => s.hp > 0).length;
  if (seedlings.every((s) => s.hp <= 0)) failRun("seedlings lost");
  if (beetleWave.length === 0) completeLevel();
}
function draw() {
  ctx.fillStyle = "${palette.canvas}"; ctx.fillRect(0, 0, 960, 540);
  ctx.fillStyle = "#1f4a30"; ctx.fillRect(0, 400, 960, 140);
  for (const s of seedlings) { ctx.fillStyle = s.hp > 0 ? "${palette.good}" : "#333"; ctx.fillRect(s.x - 18, s.y - 28, 36, 44); ctx.fillStyle = "${palette.text}"; ctx.fillText(Math.ceil(s.hp), s.x - 7, s.y + 35); }
  for (const shield of shields) { ctx.strokeStyle = "${palette.accent}"; ctx.beginPath(); ctx.arc(shield.x, shield.y, shield.r, 0, 7); ctx.stroke(); }
  for (const b of beetleWave) { ctx.fillStyle = "${palette.bad}"; ctx.beginPath(); ctx.ellipse(b.x, b.y, 14, 9, 0, 0, 7); ctx.fill(); }
  ctx.fillStyle = "${palette.player}"; ctx.beginPath(); ctx.arc(guardian.x, guardian.y, 16, 0, 7); ctx.fill();
}`,
    "harbor-dispatch": `let boatQueue, docks, tug;
function setupLevel() {
  tug = { x: 470, y: 430 }; state.cargo = 0;
  docks = [{ x: 160, color: "#5eead4", key: "1" }, { x: 480, color: "#facc15", key: "2" }, { x: 800, color: "#fb7185", key: "3" }];
  boatQueue = Array.from({ length: 7 + state.level }, (_, i) => ({ x: -80 - i * 90, y: 135 + (i % 3) * 72, dock: i % 3, assigned: null, done: false }));
}
function assignDock(index) { const boat = boatQueue.find((b) => !b.done && b.assigned === null); if (boat) { boat.assigned = index; setStatus("dock " + (index + 1)); } }
function performAction() { assignDock(0); }
function update() {
  if (keys.has("1")) assignDock(0), keys.delete("1"); if (keys.has("2")) assignDock(1), keys.delete("2"); if (keys.has("3")) assignDock(2), keys.delete("3");
  if (keys.has("arrowleft")) tug.x -= 3; if (keys.has("arrowright")) tug.x += 3; tug.x = clamp(tug.x, 70, 890);
  for (const boat of boatQueue) {
    boat.x += boat.assigned === null ? 0.8 : 1.9 + state.level * 0.25;
    if (boat.assigned !== null) boat.y += (430 - boat.y) * 0.012;
    if (!boat.done && boat.x > docks[boat.assigned ?? boat.dock].x - 20 && boat.assigned !== null) {
      boat.done = true; if (boat.assigned === boat.dock) { state.score += 30; state.cargo += 1; } else state.health -= 18;
    }
    if (boat.x > 980 && !boat.done) { boat.done = true; state.health -= 12; }
  }
  if (boatQueue.every((b) => b.done)) completeLevel();
  if (state.health <= 0) failRun("harbor overflow");
}
function draw() {
  ctx.fillStyle = "#071827"; ctx.fillRect(0, 0, 960, 540); ctx.fillStyle = "#0b3b52"; ctx.fillRect(0, 90, 960, 360);
  for (let i = 0; i < docks.length; i++) { ctx.fillStyle = docks[i].color; ctx.fillRect(docks[i].x - 55, 455, 110, 48); ctx.fillStyle = "#001"; ctx.fillText("DOCK " + (i + 1), docks[i].x - 26, 483); }
  for (const boat of boatQueue) { if (boat.done) continue; ctx.fillStyle = boat.assigned === null ? "${palette.text}" : docks[boat.assigned].color; ctx.fillRect(boat.x - 28, boat.y - 14, 56, 28); }
  ctx.fillStyle = "${palette.player}"; ctx.fillRect(tug.x - 28, tug.y - 12, 56, 24);
}`,
    "moon-cartographer": `let rover, fogGrid, craters, beacon;
function setupLevel() {
  rover = { x: 1, y: 5 }; beacon = { x: 1, y: 5 }; state.cargo = 0; state.energy = 100;
  fogGrid = Array.from({ length: 70 }, () => false);
  craters = [{ x: 3, y: 2, scanned: false }, { x: 7, y: 1, scanned: false }, { x: 8, y: 5, scanned: false }, { x: 5, y: 4, scanned: false }];
}
function scanCrater() { for (const c of craters) if (!c.scanned && Math.abs(c.x - rover.x) + Math.abs(c.y - rover.y) <= 1) { c.scanned = true; state.score += 35; state.cargo += 1; setStatus("crater scanned"); } }
function performAction() { scanCrater(); }
function update() {
  let moved = false; if (keys.has("a") || keys.has("arrowleft")) rover.x--, moved = true; if (keys.has("d") || keys.has("arrowright")) rover.x++, moved = true; if (keys.has("w") || keys.has("arrowup")) rover.y--, moved = true; if (keys.has("s") || keys.has("arrowdown")) rover.y++, moved = true;
  if (moved) { rover.x = clamp(rover.x, 0, 9); rover.y = clamp(rover.y, 0, 6); keys.clear(); state.energy -= 2; }
  if (keys.has("e") || keys.has(" ")) performAction(), keys.delete("e"), keys.delete(" ");
  fogGrid[rover.y * 10 + rover.x] = true;
  if (state.energy <= 0) failRun("oxygen depleted");
  if (craters.every((c) => c.scanned) && rover.x === beacon.x && rover.y === beacon.y) completeLevel();
}
function draw() {
  ctx.fillStyle = "#111827"; ctx.fillRect(0, 0, 960, 540);
  for (let y = 0; y < 7; y++) for (let x = 0; x < 10; x++) { ctx.fillStyle = fogGrid[y * 10 + x] ? "${palette.panel}" : "#05070a"; ctx.fillRect(80 + x * 78, 42 + y * 66, 74, 62); }
  for (const c of craters) { ctx.fillStyle = c.scanned ? "${palette.good}" : "${palette.bad}"; ctx.beginPath(); ctx.arc(117 + c.x * 78, 73 + c.y * 66, 20, 0, 7); ctx.fill(); }
  ctx.strokeStyle = "${palette.accent}"; ctx.strokeRect(95, 357, 44, 44);
  ctx.fillStyle = "${palette.player}"; ctx.fillRect(100 + rover.x * 78, 56 + rover.y * 66, 34, 34);
}`,
    "neon-sous-chef": `let station, orderBelt, stations;
function setupLevel() {
  station = 0; stations = ["rice", "grill", "sauce", "plate"]; state.cargo = 0;
  orderBelt = Array.from({ length: 5 + state.level }, (_, i) => ({ x: 980 + i * 150, need: i % 4, cooked: false, timer: 420 - i * 8 }));
}
function cookStation() { const order = orderBelt.find((o) => Math.abs(o.x - 360) < 85 && !o.cooked); if (order && order.need === station) { order.cooked = true; state.score += 28; state.cargo += 1; setStatus("order plated"); } else state.health -= 5; }
function performAction() { cookStation(); }
function update() {
  if (keys.has("arrowleft") || keys.has("a")) station = (station + 3) % 4, keys.clear();
  if (keys.has("arrowright") || keys.has("d")) station = (station + 1) % 4, keys.clear();
  if (keys.has(" ")) performAction(), keys.delete(" ");
  for (const o of orderBelt) { o.x -= 1.3 + state.level * 0.3; o.timer -= 1; if (o.x < 140 && !o.cooked) { o.cooked = true; state.health -= 14; } }
  if (orderBelt.every((o) => o.cooked)) completeLevel();
  if (state.health <= 0) failRun("service failed");
}
function draw() {
  ctx.fillStyle = "#121018"; ctx.fillRect(0, 0, 960, 540); ctx.fillStyle = "#251b35"; ctx.fillRect(90, 225, 780, 90);
  for (let i = 0; i < stations.length; i++) { ctx.fillStyle = i === station ? "${palette.player}" : "${palette.panel}"; ctx.fillRect(140 + i * 180, 390, 130, 70); ctx.fillStyle = "${palette.text}"; ctx.fillText(stations[i], 175 + i * 180, 430); }
  for (const o of orderBelt) { if (o.x < -50) continue; ctx.fillStyle = o.cooked ? "${palette.good}" : "${palette.bad}"; ctx.fillRect(o.x - 35, 245, 70, 50); ctx.fillStyle = "#fff"; ctx.fillText(stations[o.need], o.x - 24, 275); }
  ctx.strokeStyle = "${palette.accent}"; ctx.strokeRect(275, 232, 170, 76);
}`,
    "relic-switchyard": `let mazeGrid, hero, gateOpen, keyTaken, vault;
function setupLevel() {
  mazeGrid = ["##########", "#..A.....#", "#.##.###.#", "#....B...#", "#.####.#.#", "#K.....#V#", "##########"];
  hero = { x: 1, y: 1 }; gateOpen = "A"; keyTaken = false; vault = { x: 8, y: 5 }; state.cargo = 0;
}
function toggleRelicGate() { gateOpen = gateOpen === "A" ? "B" : "A"; state.energy -= 3; setStatus("gate " + gateOpen + " open"); }
function performAction() { toggleRelicGate(); }
function canMove(x, y) { const tile = mazeGrid[y][x]; return tile !== "#" && (tile !== "A" && tile !== "B" || tile === gateOpen); }
function update() {
  let nx = hero.x, ny = hero.y; if (keys.has("a") || keys.has("arrowleft")) nx--; if (keys.has("d") || keys.has("arrowright")) nx++; if (keys.has("w") || keys.has("arrowup")) ny--; if (keys.has("s") || keys.has("arrowdown")) ny++; if (nx !== hero.x || ny !== hero.y) { if (canMove(nx, ny)) { hero.x = nx; hero.y = ny; state.energy -= 1; } keys.clear(); }
  if (keys.has(" ")) performAction(), keys.delete(" ");
  if (mazeGrid[hero.y][hero.x] === "K") { keyTaken = true; state.cargo = 1; state.score += 20; }
  if (hero.x === vault.x && hero.y === vault.y && keyTaken) completeLevel();
  if (state.energy <= 0) failRun("steps exhausted");
}
function draw() {
  ctx.fillStyle = "#0a0c12"; ctx.fillRect(0, 0, 960, 540);
  for (let y = 0; y < mazeGrid.length; y++) for (let x = 0; x < mazeGrid[y].length; x++) { const tile = mazeGrid[y][x]; ctx.fillStyle = tile === "#" ? "#263044" : "${palette.panel}"; if ((tile === "A" || tile === "B") && tile !== gateOpen) ctx.fillStyle = "${palette.bad}"; if (tile === "K" && !keyTaken) ctx.fillStyle = "${palette.good}"; if (tile === "V") ctx.fillStyle = "${palette.accent}"; ctx.fillRect(120 + x * 70, 35 + y * 68, 64, 62); }
  ctx.fillStyle = "${palette.player}"; ctx.fillRect(138 + hero.x * 70, 52 + hero.y * 68, 30, 30);
}`,
    "skyline-paramedic": `let heli, rooftopPatients, drones, line;
function setupLevel() {
  heli = { x: 120, y: 100, vx: 0, vy: 0 }; line = 0; state.cargo = 0; state.energy = 100;
  rooftopPatients = Array.from({ length: 4 + state.level }, (_, i) => ({ x: 180 + i * 155, y: 410 - (i % 3) * 45, rescued: false }));
  drones = Array.from({ length: 3 + state.level }, (_, i) => ({ x: 280 + i * 190, y: 105 + i * 65, vx: i % 2 ? 1.4 : -1.2 }));
}
function lowerRescueLine() { line = 110; }
function performAction() { lowerRescueLine(); }
function update() {
  if (keys.has("arrowleft") || keys.has("a")) heli.vx -= 0.22; if (keys.has("arrowright") || keys.has("d")) heli.vx += 0.22; if (keys.has("arrowup") || keys.has("w")) heli.vy -= 0.2; if (keys.has("arrowdown") || keys.has("s")) heli.vy += 0.2; if (keys.has(" ")) performAction();
  heli.vx *= 0.96; heli.vy *= 0.96; heli.x = clamp(heli.x + heli.vx, 30, 930); heli.y = clamp(heli.y + heli.vy, 40, 260); line = Math.max(0, line - 0.8); state.energy -= 0.035;
  for (const d of drones) { d.x += d.vx; if (d.x < 80 || d.x > 900) d.vx *= -1; if (Math.hypot(heli.x - d.x, heli.y - d.y) < 38) state.health -= 0.7; }
  for (const p of rooftopPatients) if (!p.rescued && line > 50 && Math.abs(heli.x - p.x) < 28 && Math.abs(heli.y + line - p.y) < 28) { p.rescued = true; state.cargo += 1; state.score += 40; }
  if (state.energy <= 0) failRun("fuel empty");
  if (rooftopPatients.every((p) => p.rescued)) completeLevel();
}
function draw() {
  ctx.fillStyle = "#101827"; ctx.fillRect(0, 0, 960, 540); ctx.fillStyle = "#1f2937"; for (let i = 0; i < 8; i++) ctx.fillRect(i * 125, 430 - (i % 3) * 45, 95, 160);
  for (const p of rooftopPatients) { if (!p.rescued) { ctx.fillStyle = "${palette.good}"; ctx.fillRect(p.x - 10, p.y - 22, 20, 22); } }
  for (const d of drones) { ctx.fillStyle = "${palette.bad}"; ctx.fillRect(d.x - 18, d.y - 10, 36, 20); }
  ctx.fillStyle = "${palette.player}"; ctx.fillRect(heli.x - 34, heli.y - 12, 68, 24); ctx.strokeStyle = "${palette.text}"; ctx.beginPath(); ctx.moveTo(heli.x, heli.y + 14); ctx.lineTo(heli.x, heli.y + line); ctx.stroke();
}`,
    "tidal-alchemist": `let ingredients, recipeSlots, selected;
function setupLevel() {
  selected = null; state.cargo = 0; state.energy = 100;
  ingredients = [{ name: "tide", x: 160 }, { name: "ember", x: 320 }, { name: "moss", x: 480 }, { name: "salt", x: 640 }];
  recipeSlots = ["tide", "ember", "moss"].map((need, i) => ({ need, got: null, x: 270 + i * 160 }));
}
function brewPotion() { if (recipeSlots.every((s) => s.got === s.need)) { state.score += 90; state.cargo += 1; completeLevel(); } else { state.health -= 12; setStatus("bad brew"); } }
function performAction(x, y) {
  for (const ing of ingredients) if (Math.abs(x - ing.x) < 55 && y > 360) { selected = ing.name; setStatus("held " + ing.name); return; }
  for (const slot of recipeSlots) if (selected && Math.abs(x - slot.x) < 60 && y > 160 && y < 290) { slot.got = selected; selected = null; state.score += 5; return; }
}
function update() {
  state.timeLeft -= 0.01 * state.level; if (keys.has(" ")) brewPotion(), keys.delete(" "); if (state.timeLeft <= 0) failRun("tide shifted");
}
function draw() {
  ctx.fillStyle = "#111018"; ctx.fillRect(0, 0, 960, 540); ctx.fillStyle = "#15364a"; ctx.fillRect(0, 300 + Math.sin(state.t / 35) * 18, 960, 240);
  for (const slot of recipeSlots) { ctx.strokeStyle = slot.got === slot.need ? "${palette.good}" : "${palette.accent}"; ctx.strokeRect(slot.x - 55, 170, 110, 85); ctx.fillStyle = "${palette.text}"; ctx.fillText("need " + slot.need, slot.x - 38, 205); ctx.fillText(slot.got || "empty", slot.x - 30, 232); }
  for (const ing of ingredients) { ctx.fillStyle = selected === ing.name ? "${palette.player}" : "${palette.panel}"; ctx.beginPath(); ctx.arc(ing.x, 415, 42, 0, 7); ctx.fill(); ctx.fillStyle = "${palette.text}"; ctx.fillText(ing.name, ing.x - 24, 420); }
}`,
    "trainyard-tactician": `let switches, trainRoutes, depots, activeTrain;
function setupLevel() {
  switches = [0, 1, 0]; depots = ["red", "blue", "green"]; state.cargo = 0;
  trainRoutes = Array.from({ length: 5 + state.level }, (_, i) => ({ x: -120 - i * 170, route: i % 3, moving: false, done: false }));
  activeTrain = 0;
}
function toggleSwitch(index) { switches[index] = 1 - switches[index]; setStatus("switch " + (index + 1)); }
function performAction() { const t = trainRoutes[activeTrain]; if (t) t.moving = true; }
function update() {
  if (keys.has("1")) toggleSwitch(0), keys.delete("1"); if (keys.has("2")) toggleSwitch(1), keys.delete("2"); if (keys.has("3")) toggleSwitch(2), keys.delete("3"); if (keys.has(" ")) performAction(), keys.delete(" ");
  const route = (switches[0] + switches[1] + switches[2]) % 3;
  for (let i = 0; i < trainRoutes.length; i++) { const tr = trainRoutes[i]; if (tr.moving && !tr.done) tr.x += 2.3 + state.level * 0.3; if (tr.x > 760 && !tr.done) { tr.done = true; if (route === tr.route) { state.score += 45; state.cargo += 1; } else state.health -= 20; activeTrain += 1; } }
  if (trainRoutes.every((t) => t.done)) completeLevel();
  if (state.health <= 0) failRun("wrong depot");
}
function draw() {
  ctx.fillStyle = "#101418"; ctx.fillRect(0, 0, 960, 540); ctx.strokeStyle = "${palette.grid}"; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(60, 270); ctx.lineTo(760, 270); ctx.lineTo(900, 150); ctx.moveTo(760,270); ctx.lineTo(900,270); ctx.moveTo(760,270); ctx.lineTo(900,390); ctx.stroke();
  for (let i = 0; i < depots.length; i++) { ctx.fillStyle = ["#f87171", "#60a5fa", "#4ade80"][i]; ctx.fillRect(870, 120 + i * 120, 70, 58); ctx.fillStyle = "#001"; ctx.fillText(depots[i], 882, 154 + i * 120); }
  for (let i = 0; i < switches.length; i++) { ctx.fillStyle = switches[i] ? "${palette.player}" : "${palette.panel}"; ctx.fillRect(250 + i * 115, 330, 75, 48); ctx.fillStyle = "${palette.text}"; ctx.fillText("S" + (i + 1), 278 + i * 115, 360); }
  for (const tr of trainRoutes) { if (tr.done) continue; ctx.fillStyle = ["#f87171", "#60a5fa", "#4ade80"][tr.route]; ctx.fillRect(tr.x, 248, 64, 36); }
}`
  };
  return scripts[game.id] ?? scripts["asteroid-miner"];
}

function renderStatefulMediumGameHtml(game, { includeExplicitObjective }) {
  const palette = paletteFor(game.id);
  const seed = Array.from(game.id).reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const targetCount = 5 + (seed % 3);
  const hazardCount = 4 + (seed % 4);
  const enemyCount = 2 + (seed % 3);
  const baseX = 88 + (seed % 90);
  const baseY = 96 + (seed % 70);
  const controlsText = includeExplicitObjective ? `<p class="help">Goal: ${game.objective} Controls: ${game.controls}</p>` : "";
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(game.title)}</title>
<style>
body { margin: 0; font-family: system-ui, sans-serif; background: ${palette.background}; color: ${palette.text}; }
main { max-width: 1040px; margin: 0 auto; padding: 18px; }
canvas { width: 100%; max-width: 960px; height: auto; border: 2px solid ${palette.accent}; background: ${palette.canvas}; display: block; outline: none; }
.hud { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; margin: 10px 0; }
.hud span, .help, .mission { border: 1px solid ${palette.accent}; padding: 8px; background: ${palette.panel}; min-height: 38px; }
.mission { margin-bottom: 10px; }
.help { line-height: 1.35; }
</style>
</head>
<body>
<main>
<h1>${escapeHtml(game.title)}</h1>
<div class="hud">
<span id="level">Level: 1/3</span>
<span id="health">Health: 100</span>
<span id="energy">Energy: 100</span>
<span id="cargo">Cargo: 0</span>
<span id="timer">Time: 150</span>
</div>
<div class="mission" id="mission">Mission: ${escapeHtml(game.objective)}</div>
<div class="hud">
<span>Genre: ${escapeHtml(game.genre)}</span>
<span>Core: ${escapeHtml(game.mechanic)}</span>
<span id="score">Score: 0</span>
<span id="status">Status: ready</span>
<span id="phase">Phase: deploy</span>
</div>
${controlsText}
<canvas id="game" width="960" height="540" tabindex="0"></canvas>
</main>
<script>
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const ui = {
  level: document.getElementById("level"),
  health: document.getElementById("health"),
  energy: document.getElementById("energy"),
  cargo: document.getElementById("cargo"),
  timer: document.getElementById("timer"),
  mission: document.getElementById("mission"),
  score: document.getElementById("score"),
  status: document.getElementById("status"),
  phase: document.getElementById("phase")
};
const score = document.getElementById("score");
const statusText = document.getElementById("status");
const keys = new Set();
const config = {
  title: "${escapeJs(game.title)}",
  objective: "${escapeJs(game.objective)}",
  controls: "${escapeJs(game.controls)}",
  mechanic: "${escapeJs(game.mechanic)}",
  base: { x: ${baseX}, y: ${baseY}, r: 34 },
  targetCount: ${targetCount},
  hazardCount: ${hazardCount},
  enemyCount: ${enemyCount}
};
const state = {
  mode: "playing",
  level: 1,
  maxLevel: 3,
  health: 100,
  energy: 100,
  cargo: 0,
  score: 0,
  timeLeft: 150,
  actionCooldown: 0,
  messageTimer: 0,
  shake: 0,
  t: 0,
  objectives: [],
  hazards: [],
  enemies: [],
  effects: [],
  player: { x: 460, y: 280, vx: 0, vy: 0, r: 16 }
};
addEventListener("keydown", (event) => {
  keys.add(event.key.toLowerCase());
  if (event.key.toLowerCase() === "r") restartGame();
  if (event.key.toLowerCase() === "p") togglePause();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(event.key.toLowerCase())) event.preventDefault();
});
addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
canvas.addEventListener("pointerdown", (event) => {
  const rect = canvas.getBoundingClientRect();
  const x = (event.clientX - rect.left) * canvas.width / rect.width;
  const y = (event.clientY - rect.top) * canvas.height / rect.height;
  performAction(x, y);
});
function restartGame() {
  state.mode = "playing";
  state.level = 1;
  state.health = 100;
  state.energy = 100;
  state.cargo = 0;
  state.score = 0;
  state.timeLeft = 150;
  state.actionCooldown = 0;
  state.player.x = 460;
  state.player.y = 280;
  buildLevel();
  setStatus("Mission restarted");
}
function togglePause() {
  if (state.mode === "playing") state.mode = "paused";
  else if (state.mode === "paused") state.mode = "playing";
}
function buildLevel() {
  const level = state.level;
  state.objectives = Array.from({ length: config.targetCount + level }, (_, i) => ({
    x: 170 + ((i * 143 + level * 37) % 720),
    y: 95 + ((i * 91 + level * 53) % 360),
    r: 13,
    done: false,
    pulse: i * 0.5
  }));
  state.hazards = Array.from({ length: config.hazardCount + level }, (_, i) => ({
    x: 120 + ((i * 173 + level * 61) % 760),
    y: 80 + ((i * 121 + level * 43) % 380),
    r: 16 + (i % 4),
    vx: (i % 2 === 0 ? 1 : -1) * (0.6 + level * 0.25 + (i % 3) * 0.15),
    vy: (i % 3 === 0 ? 1 : -1) * (0.4 + level * 0.18),
    kind: i % 2 === 0 ? "hazard" : "blocker"
  }));
  state.enemies = Array.from({ length: config.enemyCount + Math.floor(level / 2) }, (_, i) => ({
    x: 720 - i * 80,
    y: 110 + i * 120,
    r: 15,
    speed: 0.7 + level * 0.25 + i * 0.08,
    alert: false
  }));
  state.timeLeft = 150 - (level - 1) * 20;
  state.cargo = 0;
  state.energy = Math.max(65, state.energy);
}
buildLevel();
function update() {
  if (state.mode !== "playing") return;
  state.t += 1;
  state.timeLeft -= 1 / 60;
  state.actionCooldown = Math.max(0, state.actionCooldown - 1);
  state.messageTimer = Math.max(0, state.messageTimer - 1);
  if (state.timeLeft <= 0) failRun("Timer expired");
  const left = keys.has("arrowleft") || keys.has("a") || keys.has("1");
  const right = keys.has("arrowright") || keys.has("d") || keys.has("3");
  const up = keys.has("arrowup") || keys.has("w") || keys.has("2");
  const down = keys.has("arrowdown") || keys.has("s");
  const boost = keys.has("shift") && state.energy > 0 ? 1.45 : 1;
  const speed = (3.1 + state.level * 0.25) * boost;
  if (boost > 1) state.energy = Math.max(0, state.energy - 0.35);
  else state.energy = Math.min(100, state.energy + 0.08);
  state.player.vx = (right ? speed : 0) - (left ? speed : 0);
  state.player.vy = (down ? speed : 0) - (up ? speed : 0);
  state.player.x = clamp(state.player.x + state.player.vx, 18, canvas.width - 18);
  state.player.y = clamp(state.player.y + state.player.vy, 18, canvas.height - 18);
  if (keys.has(" ") || keys.has("e")) performAction(state.player.x, state.player.y);
  for (const hazard of state.hazards) {
    hazard.x += hazard.vx;
    hazard.y += hazard.vy;
    if (hazard.x < 40 || hazard.x > canvas.width - 40) hazard.vx *= -1;
    if (hazard.y < 45 || hazard.y > canvas.height - 45) hazard.vy *= -1;
    if (circleHit(state.player, hazard)) damage(0.45, "Hazard contact");
  }
  for (const enemy of state.enemies) {
    const dx = state.player.x - enemy.x;
    const dy = state.player.y - enemy.y;
    const dist = Math.max(1, Math.hypot(dx, dy));
    enemy.alert = dist < 250;
    if (enemy.alert) {
      enemy.x += dx / dist * enemy.speed;
      enemy.y += dy / dist * enemy.speed;
    } else {
      enemy.x += Math.sin(state.t / 40 + enemy.y) * 0.8;
      enemy.y += Math.cos(state.t / 35 + enemy.x) * 0.7;
    }
    if (circleHit(state.player, enemy)) damage(0.7, "Pursuer hit");
  }
  const atBase = distance(state.player, config.base) < config.base.r + state.player.r;
  if (atBase && state.cargo > 0) {
    state.score += state.cargo * 25;
    state.energy = Math.min(100, state.energy + state.cargo * 8);
    state.cargo = 0;
    setStatus("Cargo delivered to base");
  }
  const remaining = state.objectives.filter((item) => !item.done).length;
  if (remaining === 0 && state.cargo === 0 && atBase) completeLevel();
  if (state.health <= 0) failRun("Health depleted");
}
function performAction(x, y) {
  if (state.mode !== "playing" || state.actionCooldown > 0 || state.energy < 8) return;
  state.actionCooldown = 22;
  state.energy -= 8;
  let acted = false;
  for (const objective of state.objectives) {
    if (!objective.done && Math.hypot(objective.x - x, objective.y - y) < 44) {
      objective.done = true;
      state.cargo += 1;
      state.score += 10;
      acted = true;
      state.effects.push({ x: objective.x, y: objective.y, life: 30, text: "+cargo" });
      setStatus("Objective secured");
    }
  }
  if (!acted) {
    state.effects.push({ x, y, life: 18, text: "scan" });
    setStatus("No target in range");
  }
}
function completeLevel() {
  if (state.level >= state.maxLevel) {
    state.mode = "victory";
    setStatus("Victory: all operations complete");
  } else {
    state.level += 1;
    state.score += 100;
    state.health = Math.min(100, state.health + 18);
    state.player.x = config.base.x + 45;
    state.player.y = config.base.y + 35;
    buildLevel();
    setStatus("Level " + state.level + " deployed");
  }
}
function failRun(reason) {
  if (state.mode === "playing") {
    state.mode = "gameover";
    setStatus("Game Over: " + reason);
  }
}
function damage(amount, reason) {
  state.health -= amount;
  state.shake = Math.min(14, state.shake + amount * 3);
  if (state.messageTimer <= 0) setStatus(reason);
}
function setStatus(text) {
  statusText.textContent = "Status: " + text;
  state.messageTimer = 80;
}
function updateHud() {
  ui.level.textContent = "Level: " + state.level + "/" + state.maxLevel;
  ui.health.textContent = "Health: " + Math.max(0, Math.round(state.health));
  ui.energy.textContent = "Energy: " + Math.round(state.energy);
  ui.cargo.textContent = "Cargo: " + state.cargo + "/" + state.objectives.length;
  ui.timer.textContent = "Time: " + Math.max(0, Math.ceil(state.timeLeft));
  ui.score.textContent = "Score: " + state.score;
  ui.phase.textContent = "Phase: " + state.mode;
  const remaining = state.objectives.filter((item) => !item.done).length;
  ui.mission.textContent = "Mission: ${escapeJs(game.objective)} Remaining targets: " + remaining + ". Return to base after securing all targets.";
}
function draw() {
  updateHud();
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
  const shakeY = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
  state.shake *= 0.86;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "${palette.canvas}";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "${palette.grid}";
  ctx.lineWidth = 1;
  for (let x = 0; x < canvas.width; x += 48) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke(); }
  for (let y = 0; y < canvas.height; y += 48) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); }
  drawBase();
  for (const objective of state.objectives) drawObjective(objective);
  for (const hazard of state.hazards) drawHazard(hazard);
  for (const enemy of state.enemies) drawEnemy(enemy);
  drawPlayer();
  drawEffects();
  if (state.mode === "paused") drawOverlay("Paused", "Press P to resume");
  if (state.mode === "victory") drawOverlay("Victory", "All three levels complete. Press R to replay.");
  if (state.mode === "gameover") drawOverlay("Game Over", "Press R to restart.");
  ctx.restore();
}
function drawBase() {
  ctx.strokeStyle = "${palette.accent}";
  ctx.fillStyle = "${palette.panel}";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(config.base.x, config.base.y, config.base.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "${palette.text}";
  ctx.fillText("BASE", config.base.x - 18, config.base.y + 4);
}
function drawObjective(objective) {
  const pulse = Math.sin(state.t / 12 + objective.pulse) * 4;
  ctx.fillStyle = objective.done ? "#4b5f62" : "${palette.good}";
  ctx.beginPath();
  ctx.arc(objective.x, objective.y, objective.done ? 6 : objective.r + pulse, 0, Math.PI * 2);
  ctx.fill();
  if (!objective.done) {
    ctx.strokeStyle = "${palette.text}";
    ctx.stroke();
  }
}
function drawHazard(hazard) {
  ctx.fillStyle = "${palette.bad}";
  ctx.beginPath();
  ctx.rect(hazard.x - hazard.r, hazard.y - hazard.r, hazard.r * 2, hazard.r * 2);
  ctx.fill();
}
function drawEnemy(enemy) {
  ctx.fillStyle = enemy.alert ? "#ff477e" : "#8d6bff";
  ctx.beginPath();
  ctx.moveTo(enemy.x, enemy.y - enemy.r);
  ctx.lineTo(enemy.x + enemy.r, enemy.y + enemy.r);
  ctx.lineTo(enemy.x - enemy.r, enemy.y + enemy.r);
  ctx.closePath();
  ctx.fill();
}
function drawPlayer() {
  ctx.fillStyle = "${palette.player}";
  ctx.beginPath();
  ctx.arc(state.player.x, state.player.y, state.player.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "${palette.text}";
  ctx.stroke();
}
function drawEffects() {
  for (const effect of state.effects) {
    effect.life -= 1;
    ctx.globalAlpha = Math.max(0, effect.life / 30);
    ctx.fillStyle = "${palette.text}";
    ctx.fillText(effect.text, effect.x, effect.y - (30 - effect.life));
    ctx.globalAlpha = 1;
  }
  state.effects = state.effects.filter((effect) => effect.life > 0);
}
function drawOverlay(title, subtitle) {
  ctx.fillStyle = "rgba(0,0,0,0.68)";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "${palette.text}";
  ctx.font = "42px system-ui";
  ctx.fillText(title, 360, 245);
  ctx.font = "18px system-ui";
  ctx.fillText(subtitle, 330, 285);
}
function circleHit(a, b) {
  return distance(a, b) < a.r + b.r;
}
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
function loop() {
  update();
  draw();
  requestAnimationFrame(loop);
}
setStatus("Secure objectives, return cargo to base, clear three levels");
loop();
</script>
</body>
</html>`;
}

function renderOldPrototypeHtml(game, { includeExplicitObjective }) {
  const palette = paletteFor(game.id);
  const entityCount = 7 + (game.id.length % 5);
  const controlsText = includeExplicitObjective ? `<p class="help">Goal: ${game.objective} Controls: ${game.controls}</p>` : "";
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(game.title)}</title>
<style>
body { margin: 0; font-family: system-ui, sans-serif; background: ${palette.background}; color: ${palette.text}; }
main { max-width: 920px; margin: 0 auto; padding: 18px; }
canvas { width: 100%; max-width: 840px; height: auto; border: 2px solid ${palette.accent}; background: ${palette.canvas}; display: block; }
.hud { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 10px 0; }
.hud span, .help { border: 1px solid ${palette.accent}; padding: 8px; background: ${palette.panel}; }
</style>
</head>
<body>
<main>
<h1>${escapeHtml(game.title)}</h1>
<div class="hud">
<span>Genre: ${escapeHtml(game.genre)}</span>
<span>Mechanic: ${escapeHtml(game.mechanic)}</span>
<span id="score">Score: 0</span>
<span id="status">Status: ready</span>
</div>
${controlsText}
<canvas id="game" width="840" height="480"></canvas>
</main>
<script>
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const score = document.getElementById("score");
const statusText = document.getElementById("status");
let t = 0;
let player = { x: 420, y: 240, vx: 0, vy: 0 };
let scoreValue = 0;
const keys = new Set();
const entities = Array.from({ length: ${entityCount} }, (_, i) => ({
  x: 80 + i * 83 % 720,
  y: 70 + i * 47 % 340,
  r: 12 + i % 4,
  phase: i * 0.7,
  good: i % 3 !== 0
}));
addEventListener("keydown", (event) => {
  keys.add(event.key.toLowerCase());
  if (event.key.toLowerCase() === "r") restart();
});
addEventListener("keyup", (event) => keys.delete(event.key.toLowerCase()));
canvas.addEventListener("click", () => {
  scoreValue += 3;
  statusText.textContent = "Status: action confirmed";
});
function restart() {
  player.x = 420; player.y = 240; player.vx = 0; player.vy = 0; scoreValue = 0; t = 0;
}
function update() {
  const left = keys.has("arrowleft") || keys.has("a") || keys.has("1");
  const right = keys.has("arrowright") || keys.has("d") || keys.has("3");
  const up = keys.has("arrowup") || keys.has("w") || keys.has("2");
  const down = keys.has("arrowdown") || keys.has("s");
  player.vx = (right ? 3 : 0) - (left ? 3 : 0);
  player.vy = (down ? 3 : 0) - (up ? 3 : 0);
  if (keys.has(" ") || keys.has("e")) scoreValue += 1;
  player.x = Math.max(18, Math.min(canvas.width - 18, player.x + player.vx));
  player.y = Math.max(18, Math.min(canvas.height - 18, player.y + player.vy));
  for (const entity of entities) {
    const dx = player.x - entity.x;
    const dy = player.y - entity.y;
    if (Math.hypot(dx, dy) < entity.r + 18) {
      scoreValue += entity.good ? 2 : -1;
      entity.x = 40 + Math.random() * 760;
      entity.y = 50 + Math.random() * 380;
    }
  }
  score.textContent = "Score: " + scoreValue;
  statusText.textContent = t % 180 < 90 ? "Status: ${escapeJs(game.objective)}" : "Status: ${escapeJs(game.mechanic)}";
}
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "${palette.canvas}";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "${palette.grid}";
  for (let x = 0; x < canvas.width; x += 42) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvas.height); ctx.stroke(); }
  for (let y = 0; y < canvas.height; y += 42) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvas.width, y); ctx.stroke(); }
  for (const entity of entities) {
    const wobble = Math.sin(t / 22 + entity.phase) * 8;
    ctx.fillStyle = entity.good ? "${palette.good}" : "${palette.bad}";
    ctx.beginPath();
    ctx.arc(entity.x + wobble, entity.y, entity.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "${palette.player}";
  ctx.beginPath();
  ctx.arc(player.x, player.y, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "${palette.text}";
  ctx.fillText("${escapeJs(game.title)}", 18, 28);
}
function loop() {
  t += 1;
  update();
  draw();
  requestAnimationFrame(loop);
}
loop();
</script>
</body>
</html>`;
}

function paletteFor(id) {
  const palettes = [
    { background: "#101417", panel: "#1b2830", canvas: "#071013", grid: "#1f3b45", text: "#f3f7f0", accent: "#6cc6c8", good: "#a7f070", bad: "#ff6b6b", player: "#ffd166" },
    { background: "#17151f", panel: "#272136", canvas: "#0c0913", grid: "#382f52", text: "#f8f4ff", accent: "#c792ea", good: "#80ffdb", bad: "#ff8fab", player: "#f9dc5c" },
    { background: "#162016", panel: "#223522", canvas: "#0b130b", grid: "#315431", text: "#f0fff1", accent: "#95d5b2", good: "#b7e4c7", bad: "#e76f51", player: "#ffdd57" },
    { background: "#1e1b16", panel: "#31281d", canvas: "#120f0b", grid: "#4d3d28", text: "#fff8e8", accent: "#f4a261", good: "#2a9d8f", bad: "#e63946", player: "#e9c46a" }
  ];
  return palettes[id.length % palettes.length];
}

function renderSuiteReport(summary, records) {
  const rows = records
    .map((record) => `| ${record.title} | ${record.genre} | ${record.status} | ${record.artifacts} | ${record.validations}/${record.passedValidations} | ${record.evidence} | ${record.feedback} | \`${record.artifactPath}\` | \`${record.tracePath}\` |`)
    .join("\n");

  return `# AgentWright v0.0.2 Medium Games Experiment

## Summary

- Total games: ${summary.total}
- Passed: ${summary.passed}
- Failed: ${summary.failed}
- Total events: ${summary.totalEvents}
- Total artifacts: ${summary.totalArtifacts}
- Total validations: ${summary.totalValidations}
- Total evidence bundles: ${summary.totalEvidence}
- Total feedback records: ${summary.totalFeedback}

## Results

| Game | Genre | Status | Artifacts | Validations/Passed | Evidence | Feedback | Artifact | Trace |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- | --- |
${rows}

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
`;
}

function renderGallery(summary, records) {
  const cards = records
    .map((record) => {
      const href = `artifacts/${record.id}.fixed.html`;
      return `    <article>
      <div class="card-header"><h2>${escapeHtml(record.title)}</h2><a href="${href}" target="_blank">Open</a></div>
      <iframe title="${escapeHtml(record.title)}" src="${href}"></iframe>
    </article>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>AgentWright v0.0.2 Medium Games Gallery</title>
  <style>
    :root {
      color-scheme: dark;
      --bg: #101417;
      --panel: #182127;
      --line: #2e424c;
      --text: #edf5f4;
      --muted: #a9bdc2;
      --accent: #69d0c4;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      background: var(--bg);
      color: var(--text);
    }
    header {
      position: sticky;
      top: 0;
      z-index: 2;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 14px 18px;
      border-bottom: 1px solid var(--line);
      background: rgba(16, 20, 23, 0.94);
      backdrop-filter: blur(12px);
    }
    h1 {
      margin: 0;
      font-size: 18px;
      font-weight: 650;
      letter-spacing: 0;
    }
    .summary {
      color: var(--muted);
      font-size: 13px;
      white-space: nowrap;
    }
    main {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));
      gap: 18px;
      padding: 18px;
    }
    article {
      border: 1px solid var(--line);
      border-radius: 8px;
      background: var(--panel);
      overflow: hidden;
    }
    .card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      min-height: 52px;
      padding: 10px 12px;
      border-bottom: 1px solid var(--line);
    }
    h2 {
      margin: 0;
      font-size: 15px;
      font-weight: 620;
      letter-spacing: 0;
    }
    a {
      color: var(--accent);
      font-size: 13px;
      text-decoration: none;
    }
    a:hover { text-decoration: underline; }
    iframe {
      display: block;
      width: 100%;
      height: 520px;
      border: 0;
      background: #070b0d;
    }
    @media (max-width: 520px) {
      header {
        align-items: flex-start;
        flex-direction: column;
      }
      .summary { white-space: normal; }
      main {
        grid-template-columns: 1fr;
        padding: 12px;
      }
      iframe { height: 460px; }
    }
  </style>
</head>
<body>
  <header>
    <h1>AgentWright v0.0.2 Medium Games Gallery</h1>
    <div class="summary">${summary.total} games | ${summary.totalArtifacts} artifacts | ${summary.totalValidations} validations | ${summary.totalEvidence} evidence bundles | ${summary.totalFeedback} feedback records</div>
  </header>
  <main>
${cards}
  </main>
</body>
</html>
`;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapeHtml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function escapeJs(value) {
  return value.replaceAll("\\", "\\\\").replaceAll("\"", "\\\"").replaceAll("\n", " ");
}

function toPosixPath(value) {
  return value.replaceAll("\\", "/");
}
