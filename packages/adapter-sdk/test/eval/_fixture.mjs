// Shared fixture builders for the eval kernel tests (EVALUATOR-DESIGN.md §9 P2).
// Plain-object AgentEvents with fixed ids and timestamps so every test is
// deterministic (§3.2 rule 3: same graph, same verdict). Events bypass
// createEventId on purpose — the kernel reads shape, not provenance helpers.
import { buildTraceGraph } from "../../dist/eval/index.js";

const RUN = "run-eval-test";

export const msg = (id, role, content, timestamp) => ({
  type: "message.sent",
  id,
  runId: RUN,
  messageId: `mid-${id}`,
  role,
  content,
  timestamp
});

export const requested = (id, toolCallId, tool, input, timestamp) => ({
  type: "tool_call.requested",
  id,
  runId: RUN,
  toolCallId,
  tool,
  input,
  timestamp
});

export const completed = (id, toolCallId, tool, output, timestamp) => ({
  type: "tool_call.completed",
  id,
  runId: RUN,
  toolCallId,
  tool,
  output,
  timestamp
});

export const artifact = (id, path, timestamp) => ({
  type: "artifact.created",
  id,
  runId: RUN,
  artifactId: `art-${id}`,
  kind: "js",
  path,
  name: `name-${id}`,
  source: "model",
  sha256: `sha-${id}`,
  sizeBytes: 1,
  timestamp
});

export const validationStarted = (id, timestamp) => ({
  type: "validation.started",
  id,
  runId: RUN,
  validationId: `val-${id}`,
  kind: "html.syntax",
  targetId: `art-${id}`,
  targetType: "artifact",
  timestamp
});

export const validationFinished = (id, status, timestamp) => ({
  type: "validation.finished",
  id,
  runId: RUN,
  validationId: `val-${id}`,
  status,
  summary: `summary-${id}`,
  evidenceIds: [],
  timestamp
});

export const reflection = (id, targetEventIds, timestamp) => ({
  type: "reflection.created",
  id,
  runId: RUN,
  reflectionId: `refl-${id}`,
  triggerType: "validation_failure",
  triggerId: `trigger-${id}`,
  summary: `summary-${id}`,
  rootCause: `root-${id}`,
  correctionPlan: `plan-${id}`,
  targetEventIds,
  timestamp
});

/** PredCtx assembly over a plain event list (predicates.ts contract). */
export function makeCtx(events, { annotations = [], boundaries = [], satisfied = new Map() } = {}) {
  return { graph: buildTraceGraph(events, annotations), satisfied, boundaries };
}

/** Minimal valid contract config carrying just the checkpoints under test.
 * Version "0.0.6": a still-valid authoring version. The eval tests feed
 * annotation events straight through the data layer (the kernel's annotations
 * parameter) — no κ extraction exists anymore (0.4.0 κ removal), which is
 * exactly the "stored traces keep reading their annotation events" face. */
export const configFor = (checkpoints, boundaries = []) => ({
  contractId: "contract-eval-test",
  version: "0.0.6",
  intent: { summary: "eval kernel test contract", requiredUnderstanding: [], forbiddenInterpretations: [] },
  boundaries,
  checkpoints,
  gates: []
});

export const cp = (id, order, when) => ({ id, order, phase: "act", requires: [], when });
