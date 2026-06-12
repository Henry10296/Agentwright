import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { performance } from "node:perf_hooks";

const outputDir = "docs/experiments/ollama-game-15";
const model = process.env.OLLAMA_MODEL ?? "codellama:7b";
const endpoint = process.env.OLLAMA_ENDPOINT ?? "http://127.0.0.1:11434/api/generate";
const timeoutMs = Number(process.env.OLLAMA_TIMEOUT_MS ?? 75_000);

const cases = [
  {
    id: "01_game_concept",
    goal: "Check whether the model can state a compact playable game concept.",
    prompt: "In 5 bullets, propose a tiny HTML5 canvas arcade game with a triangle ship, cyan orbs, red asteroids, score, lives, and restart. Be concrete."
  },
  {
    id: "02_canvas_skeleton",
    goal: "Check whether it can outline a minimal single-file structure.",
    prompt: "Return a compact HTML5 canvas file outline for the space-orb game. Include only the key tags and JS function names. No full code."
  },
  {
    id: "03_input_controls",
    goal: "Check keyboard input reliability.",
    prompt: "Write a short JavaScript snippet for WASD and arrow-key movement state. Include keydown, keyup, and preventDefault. Keep under 80 lines."
  },
  {
    id: "04_collision",
    goal: "Check collision logic.",
    prompt: "Write a short JS circle collision helper for ship/orb and ship/asteroid checks. Include one example call. Keep it compact."
  },
  {
    id: "05_asteroid_spawning",
    goal: "Check obstacle spawning logic.",
    prompt: "Describe or code a compact asteroid spawn function that starts rocks at screen edges and aims them roughly toward the canvas center."
  },
  {
    id: "06_score_lives",
    goal: "Check state and feedback model.",
    prompt: "Give a compact state model for score, lives, best score, invulnerability, gameOver, and restart in a canvas arcade game."
  },
  {
    id: "07_visual_polish",
    goal: "Check visual design suggestions.",
    prompt: "List 8 concrete canvas drawing tricks to make a simple triangle spaceship game feel more graphical and readable."
  },
  {
    id: "08_bug_review_collision",
    goal: "Check if the model can critique broken generated code.",
    prompt: "Review this collision bug: if (ship.x - 20 > asteroid.x && ship.x + 20 < asteroid.x) lives--. Explain why wrong and give a fix."
  },
  {
    id: "09_prompt_reduction",
    goal: "Check prompt strategy after timeouts.",
    prompt: "A local 7B model times out generating a full HTML game. Give a better 5-step prompting workflow for building the game incrementally."
  },
  {
    id: "10_validation_checklist",
    goal: "Check validation guidance.",
    prompt: "Give a concise validation checklist for a generated HTML5 canvas game: syntax, controls, collisions, scoring, restart, visual nonblank."
  },
  {
    id: "11_agentwright_events",
    goal: "Check mapping to AgentWright trace semantics.",
    prompt: "Map this workflow to events: user asks game, model drafts code, test approves edit, validation runs, final report commits. Use event names."
  },
  {
    id: "12_blockers",
    goal: "Check blocker identification.",
    prompt: "List likely blockers when using local Ollama 7B to generate a browser game, with one mitigation each. Keep it practical."
  },
  {
    id: "13_feedback_report",
    goal: "Check report writing ability.",
    prompt: "Write a compact feedback report template for an Ollama game-generation experiment. Include prompt, output, fixes, validation, blockers."
  },
  {
    id: "14_codegen_scope",
    goal: "Check whether it understands scope control.",
    prompt: "Explain why generating one subsystem at a time is safer than asking for a full single-file game from a local 7B model."
  },
  {
    id: "15_final_summary",
    goal: "Check synthesis.",
    prompt: "Summarize the main lesson from testing Ollama on a small graphics game: what to trust, what to verify, and what to record."
  }
];

await mkdir(outputDir, { recursive: true });

const records = [];
for (const testCase of cases) {
  const startedAt = new Date().toISOString();
  const started = performance.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let record;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        model,
        prompt: `${testCase.prompt}\n\nReturn only the answer. No markdown fences.`,
        stream: false,
        keep_alive: "10m",
        options: {
          num_ctx: 1024,
          num_predict: 220,
          temperature: 0.2,
          top_p: 0.9
        }
      }),
      signal: controller.signal
    });

    const body = await response.text();
    const parsed = JSON.parse(body);
    const output = parsed.response ?? "";
    record = {
      ...testCase,
      model,
      startedAt,
      finishedAt: new Date().toISOString(),
      durationMs: Math.round(performance.now() - started),
      status: response.ok ? "ok" : "http_error",
      httpStatus: response.status,
      outputLength: output.length,
      outputPreview: output.slice(0, 1200),
      heuristics: scoreOutput(testCase.id, output)
    };
  } catch (error) {
    record = {
      ...testCase,
      model,
      startedAt,
      finishedAt: new Date().toISOString(),
      durationMs: Math.round(performance.now() - started),
      status: error?.name === "AbortError" ? "timeout" : "error",
      error: String(error),
      outputLength: 0,
      outputPreview: "",
      heuristics: { passed: false, reasons: ["no usable output"] }
    };
  } finally {
    clearTimeout(timer);
  }

  records.push(record);
  console.log(`${records.length}/${cases.length} ${record.id} ${record.status} ${record.durationMs}ms ${record.outputLength} chars`);
}

const summary = summarize(records);
await writeFile(join(outputDir, "results.json"), `${JSON.stringify({ model, endpoint, timeoutMs, summary, records }, null, 2)}\n`, "utf8");
await writeFile(join(outputDir, "REPORT.md"), renderReport({ model, endpoint, timeoutMs, summary, records }), "utf8");

console.log(`Wrote ${join(outputDir, "results.json")}`);
console.log(`Wrote ${join(outputDir, "REPORT.md")}`);

function scoreOutput(id, output) {
  const text = output.toLowerCase();
  const checks = {
    mentionsCanvas: /canvas|ctx|html5/.test(text),
    mentionsControls: /wasd|arrow|keydown|keyup|key/.test(text),
    mentionsCollision: /collision|distance|hypot|radius|intersect/.test(text),
    mentionsScoring: /score|lives|restart|gameover|game over|best/.test(text),
    mentionsValidation: /test|validate|syntax|check|browser|screenshot/.test(text),
    mentionsBlocker: /timeout|truncat|slow|memory|context|blocker|mitigation/.test(text),
    hasPracticalSpecifics: output.length >= 120 && /[-*]|\d\.|function|const|let|step|check/i.test(output)
  };

  const expectedById = {
    "01_game_concept": ["mentionsCanvas", "mentionsControls", "mentionsScoring", "hasPracticalSpecifics"],
    "02_canvas_skeleton": ["mentionsCanvas", "hasPracticalSpecifics"],
    "03_input_controls": ["mentionsControls", "hasPracticalSpecifics"],
    "04_collision": ["mentionsCollision", "hasPracticalSpecifics"],
    "05_asteroid_spawning": ["mentionsCanvas", "mentionsCollision", "hasPracticalSpecifics"],
    "06_score_lives": ["mentionsScoring", "hasPracticalSpecifics"],
    "07_visual_polish": ["mentionsCanvas", "hasPracticalSpecifics"],
    "08_bug_review_collision": ["mentionsCollision", "hasPracticalSpecifics"],
    "09_prompt_reduction": ["mentionsBlocker", "hasPracticalSpecifics"],
    "10_validation_checklist": ["mentionsValidation", "mentionsControls", "mentionsCollision", "mentionsScoring"],
    "11_agentwright_events": ["hasPracticalSpecifics"],
    "12_blockers": ["mentionsBlocker", "hasPracticalSpecifics"],
    "13_feedback_report": ["mentionsValidation", "mentionsBlocker", "hasPracticalSpecifics"],
    "14_codegen_scope": ["mentionsBlocker", "hasPracticalSpecifics"],
    "15_final_summary": ["mentionsValidation", "hasPracticalSpecifics"]
  };

  const expected = expectedById[id] ?? ["hasPracticalSpecifics"];
  const missing = expected.filter((key) => !checks[key]);
  return {
    passed: missing.length === 0,
    expected,
    missing,
    checks
  };
}

function summarize(items) {
  const completed = items.filter((item) => item.status === "ok");
  const heuristicPasses = completed.filter((item) => item.heuristics.passed);
  const durations = completed.map((item) => item.durationMs);
  const averageMs = durations.length ? Math.round(durations.reduce((sum, item) => sum + item, 0) / durations.length) : 0;
  return {
    total: items.length,
    completed: completed.length,
    timeouts: items.filter((item) => item.status === "timeout").length,
    errors: items.filter((item) => item.status !== "ok" && item.status !== "timeout").length,
    heuristicPasses: heuristicPasses.length,
    averageMs,
    maxMs: durations.length ? Math.max(...durations) : 0,
    minMs: durations.length ? Math.min(...durations) : 0
  };
}

function renderReport({ model, endpoint, timeoutMs, summary, records }) {
  const rows = records
    .map((item) => `| ${item.id} | ${item.status} | ${item.durationMs} | ${item.outputLength} | ${item.heuristics.passed ? "pass" : "review"} | ${item.heuristics.missing?.join(", ") || ""} |`)
    .join("\n");

  const blockers = records
    .filter((item) => item.status !== "ok" || !item.heuristics.passed)
    .map((item) => `- ${item.id}: ${item.status}; missing ${item.heuristics.missing?.join(", ") || item.error || "manual review"}.`)
    .join("\n") || "- No hard blocker in the short benchmark, but manual review is still required.";

  const previews = records
    .map((item) => `### ${item.id}\n\nGoal: ${item.goal}\n\nStatus: ${item.status}, duration: ${item.durationMs}ms, heuristic: ${item.heuristics.passed ? "pass" : "review"}\n\nPrompt:\n\n\`\`\`text\n${item.prompt}\n\`\`\`\n\nOutput preview:\n\n\`\`\`text\n${item.outputPreview || item.error || "(no output)"}\n\`\`\`\n`)
    .join("\n");

  return `# Ollama Game Generation 15-Run Benchmark

## Summary

- Model: \`${model}\`
- Endpoint: \`${endpoint}\`
- Timeout per run: ${timeoutMs}ms
- Total runs: ${summary.total}
- Completed: ${summary.completed}
- Timeouts: ${summary.timeouts}
- Other errors: ${summary.errors}
- Heuristic passes: ${summary.heuristicPasses}
- Average completed latency: ${summary.averageMs}ms
- Min / max completed latency: ${summary.minMs}ms / ${summary.maxMs}ms

## Result Table

| Case | Status | Duration ms | Output chars | Heuristic | Missing |
| --- | --- | ---: | ---: | --- | --- |
${rows}

## Blockers And Review Points

${blockers}

## Experience And Feedback

- Short, subsystem-level prompts are more reliable than full single-file game generation.
- The benchmark records are useful only when paired with manual review; heuristics catch obvious omissions but cannot prove playability.
- Local Ollama generation should be treated as a draft source. Validation and human correction remain part of the workflow.
- For AgentWright, these runs point toward a better demo: capture each model attempt as events, attach validation evidence, and produce a feedback report automatically.

## Raw Run Previews

${previews}
`;
}
