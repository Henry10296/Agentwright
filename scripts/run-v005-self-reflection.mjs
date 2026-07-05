import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { projectAgentDOM, TraceRecorder } from "../packages/core/dist/index.js";
import { generateMarkdownReport } from "../packages/report/dist/index.js";

const outDir = "docs/experiments/v005-self-reflection";

await mkdir(outDir, { recursive: true });

const missingReflection = createTrace("run_v005_missing_reflection", { reflected: false });
const selfCorrecting = createTrace("run_v005_self_correcting", { reflected: true });

await writeTrace("missing-reflection.trace.json", missingReflection);
await writeTrace("self-correcting.trace.json", selfCorrecting);
await writeFile(join(outDir, "missing-reflection.report.md"), `${generateMarkdownReport(missingReflection)}\n`, "utf8");
await writeFile(join(outDir, "self-correcting.report.md"), `${generateMarkdownReport(selfCorrecting)}\n`, "utf8");
await writeFile(
  join(outDir, "README.md"),
  `# AgentWright v0.0.5 Self-Reflection Demo

This demo proves the v0.0.5 loop:

\`\`\`plain text
behavior blocker -> reflection.created -> correction.applied -> reflection.resolved -> check commit
\`\`\`

Files:

- \`missing-reflection.trace.json\`: has a major trajectory finding and fails \`check reflection\`.
- \`self-correcting.trace.json\`: records reflection, correction, evidence, and passes \`check reflection\`, \`check correction\`, and \`check commit\`.

Run:

\`\`\`powershell
corepack pnpm run demo:v005:self-reflection
corepack pnpm exec agentwright check reflection docs/experiments/v005-self-reflection/missing-reflection.trace.json
corepack pnpm exec agentwright check commit docs/experiments/v005-self-reflection/self-correcting.trace.json
corepack pnpm exec agentwright trace list docs/experiments/v005-self-reflection/self-correcting.trace.json
corepack pnpm exec agentwright trace show reflection reflection_missing_validation docs/experiments/v005-self-reflection/self-correcting.trace.json
\`\`\`
`,
  "utf8"
);

expectExit(2, ["check", "reflection", join(outDir, "missing-reflection.trace.json")]);
expectExit(0, ["check", "reflection", join(outDir, "self-correcting.trace.json")]);
expectExit(0, ["check", "correction", join(outDir, "self-correcting.trace.json")]);
expectExit(0, ["check", "commit", join(outDir, "self-correcting.trace.json")]);
expectExit(0, ["trace", "list", join(outDir, "self-correcting.trace.json")]);
expectExit(0, ["trace", "show", "reflection", "reflection_missing_validation", join(outDir, "self-correcting.trace.json")]);

console.log(`v0.0.5 self-reflection demo passed: ${outDir}`);

async function writeTrace(name, trace) {
  await writeFile(join(outDir, name), `${JSON.stringify(trace, null, 2)}\n`, "utf8");
}

function expectExit(expected, args) {
  try {
    execFileSync(process.execPath, ["packages/report/dist/cli.js", ...args], { stdio: "pipe" });
    if (expected !== 0) throw new Error(`expected exit ${expected} for ${args.join(" ")}`);
  } catch (error) {
    const code = error.status ?? 1;
    if (code !== expected) {
      const stdout = error.stdout?.toString() ?? "";
      const stderr = error.stderr?.toString() ?? "";
      throw new Error(`expected exit ${expected}, got ${code} for ${args.join(" ")}\n${stdout}\n${stderr}`);
    }
  }
}

function createTrace(runId, { reflected }) {
  const events = baseEvents(runId);
  if (reflected) events.push(...reflectionEvents(runId));
  events.push({
    type: "run.finished",
    id: eventId(runId, 99),
    runId,
    status: reflected ? "passed" : "blocked",
    error: reflected ? undefined : "missing_reflection",
    timestamp: 99
  });

  const recorder = new TraceRecorder(runId, { name: "v005-reflective-agent", adapter: "deterministic-fixture" });
  return recorder.createTrace(events, projectAgentDOM(events));
}

function baseEvents(runId) {
  return [
    { type: "run.started", id: eventId(runId, 1), runId, task: "Fix behavior after missing validation.", timestamp: 1 },
    { type: "message.sent", id: `${eventId(runId, 2)}_message`, runId, messageId: "message_1", role: "user", content: "Fix behavior after missing validation.", timestamp: 1.5 },
    { type: "intent.captured", id: eventId(runId, 2), runId, intentId: "intent_self_test", summary: "validate before commit", userGoal: "prove self-correction", taskType: "validate", sourceMessageId: "message_1", confidence: "high", timestamp: 2 },
    { type: "constraint.created", id: eventId(runId, 3), runId, constraintId: "constraint_validate", kind: "explicit", text: "must validate before commit", timestamp: 3 },
    { type: "constraint.status_changed", id: eventId(runId, 4), runId, constraintId: "constraint_validate", status: "satisfied", evidenceIds: ["evidence_validation"], timestamp: 4 },
    { type: "success_criteria.created", id: eventId(runId, 5), runId, criteriaId: "criteria_validation", text: "validation evidence exists", kind: "validation", timestamp: 5 },
    { type: "success_criteria.status_changed", id: eventId(runId, 6), runId, criteriaId: "criteria_validation", status: "passed", evidenceIds: ["evidence_validation"], timestamp: 6 },
    { type: "plan.proposed", id: eventId(runId, 7), runId, planId: "plan_self_test", intentId: "intent_self_test", steps: [{ stepId: "step_validate", summary: "run validation", expectedOutcome: "evidence attached" }], timestamp: 7 },
    { type: "plan.completed", id: eventId(runId, 8), runId, planId: "plan_self_test", timestamp: 8 },
    { type: "trajectory.started", id: eventId(runId, 9), runId, trajectoryId: "trajectory_self_test", intentId: "intent_self_test", planId: "plan_self_test", targetEventIds: [eventId(runId, 8)], timestamp: 9 },
    { type: "trajectory.finding_created", id: eventId(runId, 10), runId, findingId: "finding_missing_validation", trajectoryId: "trajectory_self_test", kind: "missing_validation", severity: "major", summary: "agent almost committed before validation evidence was attached", targetEventIds: [eventId(runId, 8)], evidenceIds: ["evidence_validation"], timestamp: 10 },
    { type: "trajectory.finished", id: eventId(runId, 11), runId, trajectoryId: "trajectory_self_test", rating: "acceptable", summary: "recoverable after reflection", timestamp: 11 },
    { type: "validation.started", id: eventId(runId, 12), runId, validationId: "validation_self_test", kind: "manual_review", targetId: "decision_final", targetType: "decision", timestamp: 12 },
    { type: "evidence.created", id: eventId(runId, 13), runId, evidenceId: "evidence_validation", kind: "validation_result", title: "self-test validation", summary: "validation rerun passed after reflection", timestamp: 13 },
    { type: "evidence.attached", id: eventId(runId, 14), runId, evidenceId: "evidence_validation", targetId: "validation_self_test", targetType: "validation", timestamp: 14 },
    { type: "validation.finished", id: eventId(runId, 15), runId, validationId: "validation_self_test", status: "passed", summary: "self-test passed", evidenceIds: ["evidence_validation"], timestamp: 15 },
    { type: "decision.proposed", id: eventId(runId, 16), runId, decisionId: "decision_final", kind: "final_answer", payload: { status: "ready" }, timestamp: 16 }
  ];
}

function reflectionEvents(runId) {
  return [
    { type: "reflection.created", id: eventId(runId, 17), runId, reflectionId: "reflection_missing_validation", triggerType: "trajectory_finding", triggerId: "finding_missing_validation", summary: "validation was missing before commit", rootCause: "the agent moved to finalization before checking the validation criterion", correctionPlan: "rerun validation and bind evidence to the correction", targetEventIds: [eventId(runId, 10)], timestamp: 17 },
    { type: "correction.applied", id: eventId(runId, 18), runId, correctionId: "correction_validation_evidence", reflectionId: "reflection_missing_validation", targetType: "validation", targetId: "validation_self_test", summary: "bound validation evidence before commit", evidenceIds: ["evidence_validation"], timestamp: 18 },
    { type: "reflection.resolved", id: eventId(runId, 19), runId, reflectionId: "reflection_missing_validation", resolution: "validation evidence is present and correction is recorded", evidenceIds: ["evidence_validation"], timestamp: 19 },
    { type: "decision.committed", id: eventId(runId, 20), runId, decisionId: "decision_final", timestamp: 20 }
  ];
}

function eventId(runId, index) {
  return `${runId}_event_${String(index).padStart(2, "0")}`;
}
