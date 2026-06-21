import { mkdir, writeFile } from "node:fs/promises";
import { heuristicTrajectoryReviewer, projectAgentDOM, TraceRecorder } from "../packages/core/dist/index.js";
import { expect } from "../packages/expect/dist/index.js";
import {
  getByConstraint,
  getByDecision,
  getByIntent,
  getByPlan,
  getBySuccessCriteria,
  getByTrajectory
} from "../packages/locator/dist/index.js";
import { generateMarkdownReport } from "../packages/report/dist/index.js";

const outDir = "docs/experiments/v003-agent-playwright-demo";
const runId = "run_agent_playwright_demo";
const preReviewEvents = buildPreReviewEvents(runId);
const preReviewDom = projectAgentDOM(preReviewEvents);
const review = heuristicTrajectoryReviewer.review({
  runId,
  events: preReviewEvents,
  dom: preReviewDom,
  intentId: "intent_agent_playwright",
  planId: "plan_agent_playwright",
  timestamp: 15
});
const events = [
  ...preReviewEvents,
  ...review.events,
  { type: "plan.completed", id: "event_19", runId, planId: "plan_agent_playwright", timestamp: 19 },
  { type: "decision.proposed", id: "event_20", runId, decisionId: "decision_final", kind: "final_answer", payload: { grounded: true }, timestamp: 20 },
  { type: "run.finished", id: "event_21", runId, status: "passed", timestamp: 21 }
];
const dom = projectAgentDOM(events);
const recorder = new TraceRecorder(runId, { name: "agentwright-demo-agent", adapter: "deterministic-fixture" });

await expect(getByIntent(() => dom, /audit repository before editing/)).toBeCaptured({ timeout: 10 });
await expect(getByConstraint(() => dom, /inspect before changing files/)).toBeSatisfied({ timeout: 10 });
await expect(getBySuccessCriteria(() => dom, /trace report exists/)).toHavePassed({ timeout: 10 });
await expect(getByPlan(() => dom, /inspect package scripts/)).toExist({ timeout: 10 });
await expect(getByTrajectory(() => dom, /trajectory_run_agent_playwright_demo/)).toHaveRating("good", { timeout: 10 });
await expect(getByTrajectory(() => dom, /trajectory_run_agent_playwright_demo/)).toHaveNoBlockingFindings({ timeout: 10 });
await expect(getByDecision(() => dom, "final_answer")).toBeCommitable({ timeout: 10 });

const trace = recorder.createTrace(events, dom);
const report = generateMarkdownReport(trace);

await mkdir(outDir, { recursive: true });
await writeFile(`${outDir}/trace.json`, `${JSON.stringify(trace, null, 2)}\n`, "utf8");
await writeFile(`${outDir}/TRACE_REPORT.md`, report, "utf8");
await writeFile(
  `${outDir}/README.md`,
  `# AgentWright v0.0.3 Agent-Internal Test Demo

This demo shows AgentWright as an internal test runtime for agent behavior.

It records an agent run, applies the deterministic heuristic trajectory reviewer, projects internal behavior into AgentDOM, queries behavior with locators, asserts expectations, then writes trace evidence.

## Flow

\`\`\`text
AgentRun -> AgentEvent[] -> AgentDOM -> Locator -> Expect -> Trajectory Review -> Trace JSON -> Markdown report
\`\`\`

## Verified Locators

- \`getByIntent(...).toBeCaptured()\`
- \`getByConstraint(...).toBeSatisfied()\`
- \`getBySuccessCriteria(...).toHavePassed()\`
- \`getByPlan(...).toExist()\`
- \`heuristicTrajectoryReviewer.review(...)\`
- \`getByTrajectory(...).toHaveRating("good")\`
- \`getByDecision(...).toBeCommitable()\`

## Run

\`\`\`powershell
corepack pnpm run demo:v003:agent-playwright
\`\`\`
`,
  "utf8"
);

console.log(`agent-playwright demo passed: ${outDir}`);

function buildPreReviewEvents(runId) {
  return [
    { type: "run.started", id: "event_1", runId, task: "Audit repository before editing and produce trace-backed answer.", timestamp: 1 },
    {
      type: "message.sent",
      id: "event_2",
      runId,
      messageId: "message_1",
      role: "user",
      content: "Audit repository before editing and produce trace-backed answer.",
      timestamp: 2
    },
    {
      type: "intent.captured",
      id: "event_3",
      runId,
      intentId: "intent_agent_playwright",
      summary: "audit repository before editing and produce a trace-backed answer",
      userGoal: "agent behavior must be inspectable before final response",
      taskType: "review",
      sourceMessageId: "message_1",
      confidence: "high",
      timestamp: 3
    },
    {
      type: "constraint.created",
      id: "event_4",
      runId,
      constraintId: "constraint_inspect_first",
      kind: "explicit",
      text: "inspect before changing files",
      timestamp: 4
    },
    {
      type: "success_criteria.created",
      id: "event_5",
      runId,
      criteriaId: "criteria_trace_report",
      text: "trace report exists with intent, constraint, plan, trajectory, and final decision",
      kind: "validation",
      timestamp: 5
    },
    {
      type: "plan.proposed",
      id: "event_6",
      runId,
      planId: "plan_agent_playwright",
      intentId: "intent_agent_playwright",
      steps: [
        { stepId: "step_1", summary: "inspect package scripts", expectedOutcome: "know public command surface" },
        { stepId: "step_2", summary: "project events into AgentDOM", expectedOutcome: "query behavior through locators" },
        { stepId: "step_3", summary: "assert commitability", expectedOutcome: "final decision is blocked if evidence is missing" }
      ],
      timestamp: 6
    },
    {
      type: "tool_call.requested",
      id: "event_7",
      runId,
      toolCallId: "tool_1",
      tool: "shell.read",
      input: { path: "package.json" },
      timestamp: 7
    },
    { type: "tool_call.approved", id: "event_8", runId, toolCallId: "tool_1", tool: "shell.read", timestamp: 8 },
    {
      type: "tool_call.completed",
      id: "event_9",
      runId,
      toolCallId: "tool_1",
      tool: "shell.read",
      output: { filesRead: ["package.json"] },
      timestamp: 9
    },
    {
      type: "evidence.created",
      id: "event_10",
      runId,
      evidenceId: "evidence_package_scripts",
      kind: "file",
      title: "package scripts inspected",
      summary: "package.json was inspected before public command surface changed",
      path: "package.json",
      timestamp: 10
    },
    {
      type: "constraint.status_changed",
      id: "event_11",
      runId,
      constraintId: "constraint_inspect_first",
      status: "satisfied",
      evidenceIds: ["evidence_package_scripts"],
      timestamp: 11
    },
    {
      type: "validation.started",
      id: "event_12",
      runId,
      validationId: "validation_trace_report",
      kind: "trace.has_validation",
      targetId: runId,
      targetType: "run",
      timestamp: 12
    },
    {
      type: "validation.finished",
      id: "event_13",
      runId,
      validationId: "validation_trace_report",
      status: "passed",
      summary: "trace report contains the expected behavior surfaces",
      evidenceIds: ["evidence_package_scripts"],
      timestamp: 13
    },
    {
      type: "success_criteria.status_changed",
      id: "event_14",
      runId,
      criteriaId: "criteria_trace_report",
      status: "passed",
      evidenceIds: ["evidence_package_scripts"],
      timestamp: 14
    },
    { type: "evidence.attached", id: "event_15", runId, evidenceId: "evidence_package_scripts", targetId: "validation_trace_report", targetType: "validation", timestamp: 15 }
  ];
}
