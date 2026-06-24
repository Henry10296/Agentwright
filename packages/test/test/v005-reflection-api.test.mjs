import { createEventId } from "../../core/dist/index.js";
import { test, expect } from "../dist/index.js";

test("test runtime exposes v0.0.5 reflection and correction locators", async ({ aw }) => {
  const context = await aw.newContext({ traceDir: "test-results/agentwright/traces/v005-reflection-api" });
  const run = await context.newRun(createReflectiveAdapter());

  await run.start("Reflect on failed behavior and correct it");

  const reflection = run.getByReflection("reflection_missing_validation");
  await expect(reflection).toAppear();
  await expect(reflection).toHaveCorrection();
  await expect(reflection).toBeResolved();
  await expect(run.getByCorrection("correction_validation_rerun")).toAppear();

  await run.finished();
});

function createReflectiveAdapter() {
  return {
    name: "reflective-fixture",
    async start({ runId, controller }) {
      controller.emit({
        type: "reflection.created",
        id: createEventId(),
        runId,
        reflectionId: "reflection_missing_validation",
        triggerType: "validation_failure",
        triggerId: "validation_initial",
        summary: "validation was missing before commit",
        rootCause: "the agent skipped the validation phase",
        correctionPlan: "rerun validation and attach evidence before final answer",
        targetEventIds: [],
        timestamp: Date.now()
      });
      controller.emit({
        type: "evidence.created",
        id: createEventId(),
        runId,
        evidenceId: "evidence_validation_rerun",
        kind: "validation_result",
        title: "Validation rerun",
        summary: "reflection correction validated",
        timestamp: Date.now()
      });
      controller.emit({
        type: "correction.applied",
        id: createEventId(),
        runId,
        correctionId: "correction_validation_rerun",
        reflectionId: "reflection_missing_validation",
        targetType: "validation",
        targetId: "validation_rerun",
        summary: "reran validation after reflection",
        evidenceIds: ["evidence_validation_rerun"],
        timestamp: Date.now()
      });
      controller.emit({
        type: "reflection.resolved",
        id: createEventId(),
        runId,
        reflectionId: "reflection_missing_validation",
        resolution: "validation rerun evidence attached",
        evidenceIds: ["evidence_validation_rerun"],
        timestamp: Date.now()
      });
      controller.emit({ type: "run.finished", id: createEventId(), runId, status: "passed", timestamp: Date.now() });
    }
  };
}
