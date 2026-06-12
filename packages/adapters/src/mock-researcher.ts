import type { AgentAdapter } from "@agentwright/core";
import { createEventId, type AgentController, type AgentContext } from "@agentwright/core";

export class MockResearcherAdapter implements AgentAdapter {
  readonly name = "mock-researcher";

  async start(input: {
    runId: string;
    task: string;
    context: AgentContext;
    controller: AgentController;
  }): Promise<void> {
    const { runId, task, controller } = input;
    const timestamp = () => Date.now();

    controller.emit({
      type: "message.sent",
      id: createEventId(),
      runId,
      messageId: "message_adapter_user_1",
      role: "user",
      content: task,
      timestamp: timestamp()
    });

    const toolCallId = "tool_web_search_1";
    controller.emit({
      type: "tool_call.requested",
      id: createEventId(),
      runId,
      toolCallId,
      tool: "web_search",
      input: { q: task },
      timestamp: timestamp()
    });

    const approval = await controller.waitForApproval(toolCallId);
    if (approval === "blocked") {
      controller.emit({
        type: "tool_call.blocked",
        id: createEventId(),
        runId,
        toolCallId,
        tool: "web_search",
        reason: "blocked_by_test",
        timestamp: timestamp()
      });
      controller.emit({
        type: "run.finished",
        id: createEventId(),
        runId,
        status: "cancelled",
        error: "tool_call_blocked",
        timestamp: timestamp()
      });
      return;
    }

    controller.emit({
      type: "tool_call.approved",
      id: createEventId(),
      runId,
      toolCallId,
      tool: "web_search",
      timestamp: timestamp()
    });

    controller.emit({
      type: "tool_call.completed",
      id: createEventId(),
      runId,
      toolCallId,
      tool: "web_search",
      output: { title: "React release notes", url: "https://react.dev/blog" },
      timestamp: timestamp()
    });

    controller.emit({
      type: "observation.received",
      id: createEventId(),
      runId,
      observationId: "observation_1",
      source: "web_search",
      summary: "React release information found.",
      timestamp: timestamp()
    });

    const claimId = "claim_1";
    controller.emit({
      type: "claim.created",
      id: createEventId(),
      runId,
      claimId,
      text: "React has a latest release with published release notes.",
      timestamp: timestamp()
    });

    const obligationId = "obligation_1";
    controller.emit({
      type: "obligation.created",
      id: createEventId(),
      runId,
      obligationId,
      kind: "citation_required",
      targetId: claimId,
      timestamp: timestamp()
    });

    controller.emit({
      type: "evidence.attached",
      id: createEventId(),
      runId,
      claimId,
      evidenceId: "evidence_1",
      source: "https://react.dev/blog",
      timestamp: timestamp()
    });

    controller.emit({
      type: "obligation.resolved",
      id: createEventId(),
      runId,
      obligationId,
      timestamp: timestamp()
    });

    const decisionId = "decision_final_1";
    controller.emit({
      type: "decision.proposed",
      id: createEventId(),
      runId,
      decisionId,
      kind: "final_answer",
      payload: {
        text: "React release information is grounded by the attached source."
      },
      timestamp: timestamp()
    });

    await controller.waitForCommit(decisionId);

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

