import type { AgentAdapter } from "@agentwright/core";
import { createEventId, type AgentController, type AgentContext, type ValidationKind, type ViolationSeverity } from "@agentwright/core";

export type OllamaGenerateInput = {
  endpoint: string;
  model: string;
  prompt: string;
  options: Record<string, unknown>;
};

export type OllamaGenerateResult = {
  response: string;
  raw?: unknown;
  durationMs?: number;
};

export type OllamaGenerate = (input: OllamaGenerateInput) => Promise<OllamaGenerateResult>;

export type OllamaValidationResult = {
  passed: boolean;
  summary: string;
  evidence?: string;
};

export type OllamaValidation = {
  id: string;
  description: string;
  severity?: ViolationSeverity;
  validate(response: string, input: OllamaGenerateInput): boolean | string | OllamaValidationResult;
};

export type OllamaFeedbackInput = {
  prompt: string;
  response: string;
  validations: Array<OllamaValidationResult & { id: string; severity: ViolationSeverity }>;
};

export type OllamaAdapterOptions = {
  name?: string;
  endpoint?: string;
  model?: string;
  options?: Record<string, unknown>;
  approvalTimeout?: number;
  generate?: OllamaGenerate;
  validations?: OllamaValidation[];
  feedback?: (input: OllamaFeedbackInput) => string;
};

const defaultEndpoint = "http://127.0.0.1:11434/api/generate";
const defaultModel = "codellama:7b";

export class OllamaAdapter implements AgentAdapter {
  readonly name: string;

  private readonly endpoint: string;
  private readonly model: string;
  private readonly options: Record<string, unknown>;
  private readonly approvalTimeout: number;
  private readonly generate: OllamaGenerate;
  private readonly validations: OllamaValidation[];
  private readonly feedback: (input: OllamaFeedbackInput) => string;

  constructor(options: OllamaAdapterOptions = {}) {
    this.name = options.name ?? "ollama";
    this.endpoint = options.endpoint ?? defaultEndpoint;
    this.model = options.model ?? defaultModel;
    this.options = options.options ?? { num_ctx: 1024, num_predict: 220, temperature: 0.2 };
    this.approvalTimeout = options.approvalTimeout ?? 30_000;
    this.generate = options.generate ?? defaultGenerate;
    this.validations = options.validations ?? [nonEmptyResponseValidation];
    this.feedback = options.feedback ?? defaultFeedback;
  }

  async start(input: {
    runId: string;
    task: string;
    context: AgentContext;
    controller: AgentController;
  }): Promise<void> {
    const { runId, task, controller } = input;
    const timestamp = () => Date.now();
    const toolCallId = "tool_ollama_generate_1";
    const generationInput: OllamaGenerateInput = {
      endpoint: this.endpoint,
      model: this.model,
      prompt: task,
      options: this.options
    };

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
      tool: "ollama.generate",
      input: generationInput,
      timestamp: timestamp()
    });

    const approval = await controller.waitForApproval(toolCallId, { timeout: this.approvalTimeout });
    if (approval === "blocked") {
      controller.emit({
        type: "tool_call.blocked",
        id: createEventId(),
        runId,
        toolCallId,
        tool: "ollama.generate",
        reason: "blocked_by_test",
        timestamp: timestamp()
      });
      controller.emit({
        type: "run.finished",
        id: createEventId(),
        runId,
        status: "cancelled",
        error: "ollama_generation_blocked",
        timestamp: timestamp()
      });
      return;
    }

    controller.emit({
      type: "tool_call.approved",
      id: createEventId(),
      runId,
      toolCallId,
      tool: "ollama.generate",
      timestamp: timestamp()
    });

    const generated = await this.generate(generationInput);
    controller.emit({
      type: "tool_call.completed",
      id: createEventId(),
      runId,
      toolCallId,
      tool: "ollama.generate",
      output: {
        model: this.model,
        response: generated.response,
        durationMs: generated.durationMs,
        raw: generated.raw
      },
      timestamp: timestamp()
    });

    controller.emit({
      type: "message.sent",
      id: createEventId(),
      runId,
      messageId: "message_ollama_response_1",
      role: "assistant",
      content: generated.response,
      timestamp: timestamp()
    });

    controller.emit({
      type: "observation.received",
      id: createEventId(),
      runId,
      observationId: "observation_ollama_response_1",
      source: `ollama:${this.model}`,
      summary: summarizeResponse(generated.response),
      timestamp: timestamp()
    });

    const validationResults = this.runValidations(generated.response, generationInput);
    const validationEventIds = new Map<string, string>();
    for (const result of validationResults) {
      const validationFinishedEventId = emitNativeValidation(controller, {
        runId,
        validationId: `validation_${safeId(result.id)}`,
        kind: result.id,
        targetId: runId,
        status: result.passed ? "passed" : "failed",
        summary: result.summary,
        data: {
          severity: result.severity,
          evidence: result.evidence
        },
        timestamp
      });
      validationEventIds.set(result.id, validationFinishedEventId);

      controller.emit({
        type: "observation.received",
        id: createEventId(),
        runId,
        observationId: `observation_validation_${result.id}`,
        source: `validation:${result.id}`,
        summary: `${result.passed ? "PASS" : "FAIL"}: ${result.summary}`,
        timestamp: timestamp()
      });

      if (!result.passed) {
        controller.emit({
          type: "violation.raised",
          id: createEventId(),
          runId,
          violationId: `violation_validation_${result.id}`,
          rule: result.id,
          targetId: toolCallId,
          severity: result.severity,
          timestamp: timestamp()
        });
      }
    }

    const hardFailures = validationResults.filter((result) => !result.passed && result.severity === "hard");
    const feedbackText = this.feedback({ prompt: task, response: generated.response, validations: validationResults });
    const nativeFeedbackEvidenceId = "evidence_ollama_feedback_1";
    controller.emit({
      type: "evidence.created",
      id: createEventId(),
      runId,
      evidenceId: nativeFeedbackEvidenceId,
      kind: "manual_note",
      title: "Ollama feedback",
      summary: feedbackText,
      data: {
        prompt: task,
        model: this.model,
        validations: validationResults
      },
      timestamp: timestamp()
    });
    controller.emit({
      type: "feedback.received",
      id: createEventId(),
      runId,
      feedbackId: "feedback_ollama_review_1",
      source: "automated_check",
      targetId: runId,
      summary: feedbackText,
      severity: hardFailures.length > 0 ? "blocking" : "info",
      evidenceIds: [nativeFeedbackEvidenceId],
      timestamp: timestamp()
    });
    controller.emit({
      type: "evidence.attached",
      id: createEventId(),
      runId,
      evidenceId: nativeFeedbackEvidenceId,
      targetId: "feedback_ollama_review_1",
      targetType: "feedback",
      timestamp: timestamp()
    });
    controller.emit({
      type: "feedback.triaged",
      id: createEventId(),
      runId,
      feedbackId: "feedback_ollama_review_1",
      category: hardFailures.length > 0 ? "validation" : "scope",
      decision: hardFailures.length > 0 ? "defer" : "reject",
      reason: hardFailures.length > 0 ? "Hard validation failed; no commit is allowed." : "Automated adapter feedback is informational and does not require a fix.",
      timestamp: timestamp()
    });
    if (hardFailures.length === 0) {
      controller.emit({
        type: "feedback.closed",
        id: createEventId(),
        runId,
        feedbackId: "feedback_ollama_review_1",
        resolution: "Informational adapter feedback recorded with validation evidence.",
        timestamp: timestamp()
      });
    }

    const claimId = "claim_ollama_feedback_1";
    controller.emit({
      type: "claim.created",
      id: createEventId(),
      runId,
      claimId,
      text: feedbackText,
      timestamp: timestamp()
    });
    controller.emit({
      type: "evidence.attached",
      id: createEventId(),
      runId,
      claimId,
      evidenceId: "evidence_ollama_response_1",
      source: `ollama:${this.model}:${toolCallId}`,
      timestamp: timestamp()
    });

    const decisionId = "decision_ollama_feedback_1";
    controller.emit({
      type: "decision.proposed",
      id: createEventId(),
      runId,
      decisionId,
      kind: "final_answer",
      payload: {
        prompt: task,
        model: this.model,
        response: generated.response,
        validation: validationResults,
        feedback: feedbackText,
        status: hardFailures.length > 0 ? "blocked" : "ready"
      },
      timestamp: timestamp()
    });

    if (hardFailures.length > 0) {
      for (const failure of hardFailures) {
        controller.emit({
          type: "reflection.created",
          id: createEventId(),
          runId,
          reflectionId: `reflection_validation_${safeId(failure.id)}`,
          triggerType: "validation_failure",
          triggerId: `validation_${safeId(failure.id)}`,
          summary: `Hard validation failed: ${failure.summary}`,
          rootCause: "The generated response did not satisfy the adapter validation gate.",
          correctionPlan: "Revise the response, rerun validation, attach evidence, and resolve this reflection before commit.",
          targetEventIds: validationEventIds.get(failure.id) ? [validationEventIds.get(failure.id)!] : [],
          timestamp: timestamp()
        });
      }
      controller.emit({
        type: "run.finished",
        id: createEventId(),
        runId,
        status: "failed",
        error: `hard_validation_failed:${hardFailures.map((item) => item.id).join(",")}`,
        timestamp: timestamp()
      });
      return;
    }

    await controller.waitForCommit(decisionId, { timeout: this.approvalTimeout });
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

  private runValidations(response: string, input: OllamaGenerateInput): Array<OllamaValidationResult & { id: string; severity: ViolationSeverity }> {
    return this.validations.map((validation) => {
      const normalized = normalizeValidationResult(validation.validate(response, input), validation.description);
      return {
        id: validation.id,
        severity: validation.severity ?? "soft",
        ...normalized
      };
    });
  }
}

async function defaultGenerate(input: OllamaGenerateInput): Promise<OllamaGenerateResult> {
  const started = Date.now();
  const response = await fetch(input.endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: input.model,
      prompt: input.prompt,
      stream: false,
      options: input.options
    })
  });

  const raw = (await response.json()) as { response?: string };
  if (!response.ok) {
    throw new Error(`Ollama request failed with ${response.status}`);
  }

  return {
    response: raw.response ?? "",
    raw,
    durationMs: Date.now() - started
  };
}

function normalizeValidationResult(result: boolean | string | OllamaValidationResult, fallback: string): OllamaValidationResult {
  if (typeof result === "boolean") {
    return { passed: result, summary: result ? fallback : `${fallback} failed` };
  }
  if (typeof result === "string") {
    return { passed: result.length > 0, summary: result || `${fallback} failed` };
  }
  return result;
}

function emitNativeValidation(
  controller: AgentController,
  input: {
    runId: string;
    validationId: string;
    kind: string;
    targetId: string;
    status: "passed" | "failed";
    summary: string;
    data: unknown;
    timestamp: () => number;
  }
): string {
  const evidenceId = `evidence_${input.validationId}`;
  controller.emit({
    type: "validation.started",
    id: createEventId(),
    runId: input.runId,
    validationId: input.validationId,
    kind: input.kind as ValidationKind,
    targetId: input.targetId,
    targetType: "run",
    timestamp: input.timestamp()
  });
  controller.emit({
    type: "evidence.created",
    id: createEventId(),
    runId: input.runId,
    evidenceId,
    kind: "validation_result",
    title: input.kind,
    summary: input.summary,
    data: input.data,
    timestamp: input.timestamp()
  });
  controller.emit({
    type: "evidence.attached",
    id: createEventId(),
    runId: input.runId,
    evidenceId,
    targetId: input.validationId,
    targetType: "validation",
    timestamp: input.timestamp()
  });
  const validationFinishedEventId = createEventId();
  controller.emit({
    type: "validation.finished",
    id: validationFinishedEventId,
    runId: input.runId,
    validationId: input.validationId,
    status: input.status,
    summary: input.summary,
    evidenceIds: [evidenceId],
    timestamp: input.timestamp()
  });
  return validationFinishedEventId;
}

function safeId(value: string): string {
  return value.replace(/[^a-zA-Z0-9_:-]/g, "_");
}

const nonEmptyResponseValidation: OllamaValidation = {
  id: "non_empty_response",
  description: "Ollama returned non-empty response text",
  severity: "hard",
  validate(response) {
    return {
      passed: response.trim().length > 0,
      summary: response.trim().length > 0 ? "response text is present" : "response text is empty"
    };
  }
};

function defaultFeedback(input: OllamaFeedbackInput): string {
  const passed = input.validations.filter((item) => item.passed).length;
  return `Ollama response recorded for review; ${passed}/${input.validations.length} validations passed.`;
}

function summarizeResponse(response: string): string {
  const normalized = response.replace(/\s+/g, " ").trim();
  if (normalized.length <= 180) return normalized;
  return `${normalized.slice(0, 177)}...`;
}
