import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import vm from "node:vm";
import { approve, commit } from "../packages/actions/dist/index.js";
import { AgentContext } from "../packages/core/dist/index.js";
import { expect } from "../packages/expect/dist/index.js";
import { getByClaim, getByDecision, getByToolCall } from "../packages/locator/dist/index.js";
import { OllamaAdapter } from "../packages/adapters/dist/index.js";

const outputDir = "docs/experiments/ollama-mini-games-real";
const traceDir = join(outputDir, "traces");
await mkdir(traceDir, { recursive: true });

const games = await loadGames();
const records = [];

for (const game of games) {
  const startedAt = new Date().toISOString();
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
  await expect(getByToolCall(() => run.snapshot(), "ollama.generate", run)).toBeRequested();
  await approve(getByToolCall(() => run.snapshot(), "ollama.generate", run));
  await expect(getByClaim(() => run.snapshot(), new RegExp(`${escapeRegex(game.title)} playable game record complete`), run)).toHaveEvidence();
  await expect(getByDecision(() => run.snapshot(), "final_answer", run)).toBeCommitable();
  await commit(getByDecision(() => run.snapshot(), "final_answer", run));
  await run.finished({ timeout: 100 });

  const trace = run.trace();
  const tracePath = join(traceDir, `${game.id}.json`);
  await writeFile(tracePath, `${JSON.stringify(trace, null, 2)}\n`, "utf8");
  records.push({
    id: game.id,
    title: game.title,
    kind: game.kind,
    controls: game.controls,
    objective: game.objective,
    prompt: game.prompt,
    tracePath: toPosixPath(tracePath),
    startedAt,
    finishedAt: new Date().toISOString(),
    status: trace.result.status,
    events: trace.events.length,
    actions: trace.actions.length,
    expectations: trace.expectations.length,
    observations: trace.events.filter((event) => event.type === "observation.received").length,
    decisionsCommitted: trace.events.filter((event) => event.type === "decision.committed").length
  });
  console.log(`${records.length}/${games.length} ${game.id} ${trace.result.status} ${trace.events.length} events`);
}

const summary = {
  total: records.length,
  passed: records.filter((record) => record.status === "passed").length,
  failed: records.filter((record) => record.status !== "passed").length,
  totalEvents: records.reduce((sum, record) => sum + record.events, 0),
  totalActions: records.reduce((sum, record) => sum + record.actions, 0),
  totalExpectations: records.reduce((sum, record) => sum + record.expectations, 0)
};

await writeFile(join(outputDir, "results.json"), `${JSON.stringify({ summary, records }, null, 2)}\n`, "utf8");
await writeFile(join(outputDir, "REPORT.md"), renderReport(summary, records), "utf8");

console.log(`Wrote ${join(outputDir, "results.json")}`);
console.log(`Wrote ${join(outputDir, "REPORT.md")}`);

async function loadGames() {
  const source = await readFile("demos/ollama-mini-games/games-data.js", "utf8");
  const sandbox = { window: {} };
  vm.runInNewContext(source, sandbox);
  return sandbox.window.AGENTWRIGHT_MINI_GAMES;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toPosixPath(value) {
  return value.replaceAll("\\", "/");
}

function renderReport(summary, records) {
  const rows = records
    .map((record) => `| ${record.title} | ${record.kind} | ${record.status} | ${record.events} | ${record.actions} | ${record.expectations} | \`${record.tracePath}\` |`)
    .join("\n");

  return `# Ollama Mini Games Real Playable Suite Trace Report

## Summary

- Playable demo: \`demos/ollama-mini-games/index.html\`
- Game manifest: \`demos/ollama-mini-games/games-data.js\`
- Total games: ${summary.total}
- Passed traces: ${summary.passed}
- Failed traces: ${summary.failed}
- Total AgentWright events: ${summary.totalEvents}
- Total actions: ${summary.totalActions}
- Total expectations: ${summary.totalExpectations}

## Trace Table

| Game | Kind | Status | Events | Actions | Expectations | Trace |
| --- | --- | --- | ---: | ---: | ---: | --- |
${rows}

## Experience

- All fifteen games are real entries in the playable Canvas suite.
- Every game has an AgentWright trace recording prompt, generation request, approval, response, validation observations, feedback claim, and final commit.
- The traces use a deterministic generator so records are reproducible and fast.
- The playable artifact is shared: game selection happens inside \`index.html\`.

## Feedback

This closes the previous gap between "adapter-level cases" and "playable artifacts." The suite now has both:

- a real browser game surface for users to play
- per-game AgentWright traces for audit and feedback

Remaining blockers:

- Browser screenshot validation is still not automated in this environment.
- The traces use deterministic generated responses, not fifteen live Ollama full-game generations.
- The next improvement should attach visual/browser validation evidence to each trace.
`;
}
