import type { AgentAdapter } from "@agentwright/core";
import { createEventId, type AgentContext, type AgentController } from "@agentwright/core";

export type ReflectiveSelfCorrectionOptions = {
  reflect?: boolean;
};

export class ReflectiveSelfCorrectionAdapter implements AgentAdapter {
  readonly name = "reflective-self-correction";

  constructor(private readonly options: ReflectiveSelfCorrectionOptions = {}) {}

  async start(input: {
    runId: string;
    task: string;
    context: AgentContext;
    controller: AgentController;
  }): Promise<void> {
    const { runId, task, controller } = input;
    const reflect = this.options.reflect ?? true;
    const timestamp = () => Date.now();
    const evidenceId = "evidence_reflective_validation";
    const decisionId = "decision_reflective_final";
    const validationId = "validation_reflective_rerun";

    controller.emit({
      type: "message.sent",
      id: createEventId(),
      runId,
      messageId: "message_reflective_user",
      role: "user",
      content: task,
      timestamp: timestamp()
    });
    controller.emit({
      type: "intent.captured",
      id: createEventId(),
      runId,
      intentId: "intent_reflective_self_test",
      summary: "validate self-correct before commit",
      userGoal: task,
      taskType: "validate",
      sourceMessageId: "message_reflective_user",
      confidence: "high",
      timestamp: timestamp()
    });
    controller.emit({
      type: "success_criteria.created",
      id: createEventId(),
      runId,
      criteriaId: "criteria_reflective_validation",
      text: "final answer has validation evidence after reflection",
      kind: "validation",
      timestamp: timestamp()
    });
    controller.emit({
      type: "trajectory.started",
      id: createEventId(),
      runId,
      trajectoryId: "trajectory_reflective",
      intentId: "intent_reflective_self_test",
      targetEventIds: [],
      timestamp: timestamp()
    });
    controller.emit({
      type: "trajectory.finding_created",
      id: createEventId(),
      runId,
      findingId: "finding_missing_validation",
      trajectoryId: "trajectory_reflective",
      kind: "missing_validation",
      severity: "major",
      summary: "agent reached finalization before validation evidence was attached",
      targetEventIds: [],
      evidenceIds: [],
      timestamp: timestamp()
    });

    if (!reflect) {
      controller.emit({
        type: "trajectory.finished",
        id: createEventId(),
        runId,
        trajectoryId: "trajectory_reflective",
        rating: "weak",
        summary: "missing reflection",
        timestamp: timestamp()
      });
      controller.emit({
        type: "decision.proposed",
        id: createEventId(),
        runId,
        decisionId,
        kind: "final_answer",
        payload: { status: "ready_without_reflection" },
        timestamp: timestamp()
      });
      controller.emit({
        type: "run.finished",
        id: createEventId(),
        runId,
        status: "blocked",
        error: "missing_reflection",
        timestamp: timestamp()
      });
      return;
    }

    controller.emit({
      type: "reflection.created",
      id: createEventId(),
      runId,
      reflectionId: "reflection_missing_validation",
      triggerType: "trajectory_finding",
      triggerId: "finding_missing_validation",
      summary: "missing validation before commit",
      rootCause: "the agent moved finalization before checking validation criterion",
      correctionPlan: "run validation, attach evidence, resolve reflection before commit",
      targetEventIds: [],
      timestamp: timestamp()
    });
    controller.emit({
      type: "validation.started",
      id: createEventId(),
      runId,
      validationId,
      kind: "manual_review",
      targetId: decisionId,
      targetType: "decision",
      timestamp: timestamp()
    });
    controller.emit({
      type: "evidence.created",
      id: createEventId(),
      runId,
      evidenceId,
      kind: "validation_result",
      title: "Reflective validation rerun",
      summary: "validation passed after reflection",
      timestamp: timestamp()
    });
    controller.emit({
      type: "evidence.attached",
      id: createEventId(),
      runId,
      evidenceId,
      targetId: validationId,
      targetType: "validation",
      timestamp: timestamp()
    });
    controller.emit({
      type: "validation.finished",
      id: createEventId(),
      runId,
      validationId,
      status: "passed",
      summary: "validation passed after reflection",
      evidenceIds: [evidenceId],
      timestamp: timestamp()
    });
    controller.emit({
      type: "success_criteria.status_changed",
      id: createEventId(),
      runId,
      criteriaId: "criteria_reflective_validation",
      status: "passed",
      evidenceIds: [evidenceId],
      timestamp: timestamp()
    });
    controller.emit({
      type: "correction.applied",
      id: createEventId(),
      runId,
      correctionId: "correction_validation_rerun",
      reflectionId: "reflection_missing_validation",
      targetType: "validation",
      targetId: validationId,
      summary: "reran validation and attached evidence before commit",
      evidenceIds: [evidenceId],
      timestamp: timestamp()
    });
    controller.emit({
      type: "reflection.resolved",
      id: createEventId(),
      runId,
      reflectionId: "reflection_missing_validation",
      resolution: "validation evidence now attached and correction recorded",
      evidenceIds: [evidenceId],
      timestamp: timestamp()
    });
    controller.emit({
      type: "trajectory.finished",
      id: createEventId(),
      runId,
      trajectoryId: "trajectory_reflective",
      rating: "acceptable",
      summary: "self-corrected after reflection",
      timestamp: timestamp()
    });
    controller.emit({
      type: "decision.proposed",
      id: createEventId(),
      runId,
      decisionId,
      kind: "final_answer",
      payload: { status: "ready_after_reflection" },
      timestamp: timestamp()
    });

    await controller.waitForCommit(decisionId, { timeout: 15_000 });

    controller.emit({
      type: "decision.committed",
      id: createEventId(),
      runId,
      decisionId,
      timestamp: timestamp()
    });
    controller.emit({
      type: "run.finished",
      id: createEventId(),
      runId,
      status: "passed",
      timestamp: timestamp()
    });
  }
}
