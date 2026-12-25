import type { AgentTrace, FinishReason } from "@agentwright/core";
import type { JudgedWith } from "@agentwright/adapters";
import { contractGateBlockers, graphAdvisoryBlockers, UNVERIFIED_MARKER, type EvidenceTrace } from "./gate-blockers.js";

// P5 provenance re-exports: the judgedWith stamp is produced at judgment time and
// rendered here, so SDK consumers reach the registry metadata through this package.
export {
  assertRegistryPinned,
  buildJudgedWith,
  compilePredicateTableHash,
  PINNED_HASH,
  REGISTRY_VERSION,
  TRACE_SCHEMA_VERSION
} from "@agentwright/adapters";
export type { JudgedWith } from "@agentwright/adapters";

export function generateMarkdownReport(trace: AgentTrace, judgedWith?: JudgedWith): string {
  if (trace.schemaVersion === "0.0.1") return generateLegacyReport(trace);
  return generateV002Report(trace, judgedWith);
}

function generateLegacyReport(trace: Extract<AgentTrace, { schemaVersion: "0.0.1" }>): string {
  return [
    "# AgentWright Trace Report",
    "",
    "## Run Summary",
    "",
    `- Run: ${trace.runId}`,
    `- Schema: ${trace.schemaVersion} (legacy)`,
    `- Status: ${trace.result.status}`,
    trace.result.error ? `- Error: ${trace.result.error}` : undefined,
    "",
    "## Compatibility Note",
    "",
    "This is a v0.0.1 trace. Artifact, validation, evidence bundle, feedback, and regression sections are not available as first-class trace records.",
    "",
    "## Event Summary",
    "",
    `- Events: ${trace.events.length}`,
    `- Snapshots: ${trace.snapshots.length}`,
    `- Expectations: ${trace.expectations.length}`,
    `- Actions: ${trace.actions.length}`,
    ""
  ]
    .filter((line): line is string => line !== undefined)
    .join("\n");
}

function generateV002Report(trace: EvidenceTrace, judgedWith?: JudgedWith): string {
  const gateBlockers = contractGateBlockers(trace);
  const advisory = graphAdvisoryBlockers(trace);
  return [
    "# AgentWright Trace Report",
    "",
    "## Run Summary",
    "",
    `- Run: ${trace.runId}`,
    `- Schema: ${trace.schemaVersion}`,
    `- Agent: ${trace.agent.name}`,
    `- Adapter: ${trace.agent.adapter}`,
    `- Status: ${trace.result.status}`,
    `- Summary: ${trace.result.summary}`,
    trace.result.error ? `- Error: ${trace.result.error}` : undefined,
    "",
    ...gateVerdictSection(trace, gateBlockers, judgedWith),
    "",
    ...contractSection(trace),
    "",
    ...reflectionSection(trace),
    "",
    "## Gate Blockers",
    "",
    ...listOrNone(gateBlockers),
    "",
    "## Advisory (not judged by the gate)",
    "",
    ...listOrNote(advisory, "advisory finding"),
    "",
    "## Artifacts",
    "",
    ...listOrNote(trace.artifacts.map((artifact) => `- ${artifact.name} (${artifact.kind}, ${artifact.source}) at ${artifact.path}; sha256=${artifact.sha256}; size=${artifact.sizeBytes}`), "artifact"),
    "",
    "## Validation Results",
    "",
    ...listOrNote(
      trace.validations.map((validation) => {
        const evidence = validation.evidenceIds.length > 0 ? validation.evidenceIds.join(", ") : "missing evidence";
        return `- ${validation.kind} on ${validation.targetType}:${validation.targetId} -> ${validation.status}; evidence=${evidence}; ${validation.summary ?? ""}`.trim();
      }),
      "validation"
    ),
    "",
    "## Evidence Bundles",
    "",
    ...listOrNote(
      trace.evidence.map((evidence) => {
        const path = evidence.path ? `; path=${evidence.path}` : "";
        const targets = evidence.targets.length > 0 ? `; targets=${evidence.targets.map((target) => `${target.targetType}:${target.targetId}`).join(", ")}` : "";
        return `- ${evidence.title} (${evidence.kind})${path}${targets}: ${evidence.summary}`;
      }),
      "evidence bundle"
    ),
    "",
    "## Feedback Lifecycle",
    "",
    ...listOrNote(
      trace.feedback.map((feedback) => {
        const regression = feedback.regression
          ? `; regression=${feedback.regression.testName} (${feedback.regression.status})`
          : "";
        const resolution = feedback.resolution ? `; resolution=${feedback.resolution}` : "";
        return `- ${feedback.summary} [${feedback.severity}] status=${feedback.status}; decision=${feedback.decision ?? "none"}${regression}${resolution}`;
      }),
      "feedback"
    ),
    "",
    "## Regression Tests",
    "",
    ...listOrNote(
      trace.feedback
        .filter((feedback) => feedback.regression)
        .map((feedback) => {
          const regression = feedback.regression!;
          return `- ${regression.testName} in ${regression.file}: ${regression.status}; validation=${regression.validationId}; evidence=${regression.evidenceIds.join(", ")}`;
        }),
      "regression"
    ),
    "",
    ...intentAlignmentSection(trace),
    "",
    ...trajectoryQualitySection(trace),
    "",
    "## Final Decision",
    "",
    ...listOrNote(
      trace.snapshots.at(-1)?.decisions.map((decision) => `- ${decision.name}:${decision.id} -> ${decision.status}`) ?? [],
      "decision"
    ),
    ""
  ]
    .filter((line): line is string => line !== undefined)
    .join("\n");
}

function gateVerdictSection(trace: EvidenceTrace, blockers: string[], judgedWith?: JudgedWith): string[] {
  const count = blockers.length;
  const verdict = count === 0
    ? ("contracts" in trace ? "PASS" : "PASS (vacuous — no contract declared, nothing was checked)")
    : "FAIL";
  // 0.4.1 UNVERIFIED prominence (review round 2 suggestion 3): a verify
  // checkpoint that resolved no declared test command must surface at the TOP of
  // the verdict — never a silent pass-through.
  const unverified = "contracts" in trace
    ? trace.contractCheckpoints.filter((checkpoint) => checkpoint.status === "unverified")
    : [];
  const lines = [
    "## Gate Verdict",
    "",
    ...(judgedWith ? [judgedWithLine(judgedWith), ""] : []),
    `- Verdict: ${verdict}`,
    `- Run status: ${trace.result.status}${trace.result.status === "cancelled" ? " (how the session ended — not the gate verdict)" : ""}`,
    ...finishReasonLines(trace)
  ];
  for (const item of unverified) {
    lines.push(`- ${UNVERIFIED_MARKER} (checkpoint ${item.checkpointId})`);
  }
  if (count === 0) {
    lines.push("- Blockers: 0 — all gates passed");
  } else {
    lines.push(`- Blockers: ${count}`);
    for (const item of blockers.slice(0, 3)) lines.push(`  ${item}`);
    if (count > 3) lines.push(`  ... and ${count - 3} more (see Gate Blockers)`);
  }
  return lines;
}

/**
 * P5 judgedWith provenance line — the head of the Gate Verdict section, so every
 * report states which registry version + predicate-table build produced the verdict.
 */
function judgedWithLine(judgedWith: JudgedWith): string {
  return (
    `- Judged with: schema ${judgedWith.schemaVersion}; ` +
    `contract ${judgedWith.contractVersion ?? "none"}; ` +
    `registry v${judgedWith.registryVersion}; ` +
    `predicates sha256:${judgedWith.predicateTableHash}`
  );
}

/**
 * finishReason (schema 0.0.6) — display next to the run-status line. Inferred by
 * the adapter from the raw session layer; display/layering key only, never a
 * verdict input. Warns when the declared status contradicts the inference (F3):
 * display-only, the gate verdict is unaffected.
 */
function finishReasonLines(trace: EvidenceTrace): string[] {
  const finishReason = (trace.result as { finishReason?: FinishReason }).finishReason;
  if (!finishReason) return [];
  const lines = [
    `- Finish reason: ${finishReason} (inferred from the raw session layer — display/layering key, not a verdict input)`
  ];
  const status = trace.result.status;
  const contradictory =
    (status === "passed" && finishReason === "interrupted") ||
    (status === "cancelled" && finishReason === "natural-end");
  if (contradictory) {
    lines.push(
      `- Warning: declared run status "${status}" contradicts the raw-layer finish inference "${finishReason}" (the declared status is display-only; the gate verdict is unaffected)`
    );
  }
  return lines;
}

function reflectionSection(trace: EvidenceTrace): string[] {
  if (!("reflections" in trace)) return [];

  return [
    "## Reflection And Correction",
    "",
    "### Reflections",
    "",
    ...listOrNote(
      trace.reflections.map((reflection) => {
        const evidence = reflection.evidenceIds.length > 0 ? reflection.evidenceIds.join(", ") : "missing evidence";
        const corrections = reflection.correctionIds.length > 0 ? reflection.correctionIds.join(", ") : "none";
        const targets = reflection.targetEventIds.length > 0 ? `; targetEvents=${reflection.targetEventIds.join(", ")}` : "";
        return `- ${reflection.reflectionId} [${reflection.status}] trigger=${reflection.triggerType}:${reflection.triggerId}${targets}; rootCause=${reflection.rootCause}; plan=${reflection.correctionPlan}; corrections=${corrections}; evidence=${evidence}`;
      }),
      "reflection"
    ),
    "",
    "### Corrections",
    "",
    ...listOrNote(
      trace.corrections.map((correction) => {
        const evidence = correction.evidenceIds.length > 0 ? correction.evidenceIds.join(", ") : "missing evidence";
        return `- ${correction.correctionId} reflection=${correction.reflectionId}; target=${correction.targetType}:${correction.targetId}; evidence=${evidence}; ${correction.summary}`;
      }),
      "correction"
    )
  ];
}

function contractSection(trace: EvidenceTrace): string[] {
  if (!("contracts" in trace)) return [];

  return [
    "## Contract",
    "",
    ...listOrNone(
      trace.contracts.map((contract) => {
        return `- ${contract.contractId} (${contract.version}) -> ${contract.status}; intent=${contract.intent.summary}; checkpoints=${contract.checkpointIds.length}; gates=${contract.gateIds.length}; violations=${contract.violationIds.length}`;
      })
    ),
    "",
    "## Checkpoints",
    "",
    ...listOrNone(
      trace.contractCheckpoints.map((checkpoint) => {
        const evidence = checkpoint.evidenceIds.length > 0 ? checkpoint.evidenceIds.join(", ") : "missing evidence";
        const targets = checkpoint.targetEventIds.length > 0 ? `; targetEvents=${checkpoint.targetEventIds.join(", ")}` : "";
        const requires = checkpoint.requires.map((item) => item.text).join(" | ");
        // na visible note (frozen criteria na-second-state §1): one plain-language
        // line so the report states why a checkpoint is na instead of a bare token.
        const naNote = checkpoint.status === "na" ? "; note=not applicable (no reflection candidates; real work present)" : "";
        // unverified visible note (0.4.1 review round 2 suggestion 3): the marker
        // text must render in the checkpoint row itself, not only in the verdict.
        const unverifiedNote = checkpoint.status === "unverified" ? `; note=${UNVERIFIED_MARKER}` : "";
        return `- ${checkpoint.checkpointId} [${checkpoint.phase}] -> ${checkpoint.status}; evidence=${evidence}${targets}${naNote}${unverifiedNote}; requires=${requires}`;
      })
    ),
    "",
    "## Gates",
    "",
    ...listOrNone(
      trace.contractGates.map((gate) => {
        const violations = gate.violationIds.length > 0 ? gate.violationIds.join(", ") : "none";
        const targets = gate.targetEventIds.length > 0 ? `; targetEvents=${gate.targetEventIds.join(", ")}` : "";
        return `- ${gate.gateId} before=${gate.before} -> ${gate.status}; violations=${violations}${targets}; ${gate.summary ?? ""}`.trim();
      })
    ),
    "",
    "## Contract Violations",
    "",
    ...listOrNone(
      trace.contractViolations.map((violation) => {
        const gate = violation.gateId ? `; gate=${violation.gateId}` : "";
        const checkpoint = violation.checkpointId ? `; checkpoint=${violation.checkpointId}` : "";
        const targets = violation.targetEventIds.length > 0 ? `; targetEvents=${violation.targetEventIds.join(", ")}` : "";
        return `- ${violation.violationId} [${violation.severity}] contract=${violation.contractId}${gate}${checkpoint}${targets}; reason=${violation.reason}; fix=${violation.suggestedFix}`;
      })
    )
  ];
}

function intentAlignmentSection(trace: EvidenceTrace): string[] {
  if (!("intents" in trace)) return [];

  return [
    "## Intent Alignment",
    "",
    "### Intents",
    "",
    ...listOrNote(
      trace.intents.map((intent) => {
        const mismatch = intent.mismatch ? `; mismatch=${intent.mismatch.severity}:${intent.mismatch.summary}` : "";
        return `- ${intent.intentId} [${intent.confidence}] ${intent.summary}; goal=${intent.userGoal}; status=${intent.status}${mismatch}`;
      }),
      "intent"
    ),
    "",
    "### Constraints",
    "",
    ...listOrNote(
      trace.constraints.map((constraint) => {
        const evidence = constraint.evidenceIds.length > 0 ? constraint.evidenceIds.join(", ") : "missing evidence";
        return `- ${constraint.constraintId} [${constraint.kind}] ${constraint.status}; evidence=${evidence}; ${constraint.text}`;
      }),
      "constraint"
    ),
    "",
    "### Success Criteria",
    "",
    ...listOrNote(
      trace.successCriteria.map((criteria) => {
        const evidence = criteria.evidenceIds.length > 0 ? criteria.evidenceIds.join(", ") : "missing evidence";
        return `- ${criteria.criteriaId} [${criteria.kind}] ${criteria.status}; evidence=${evidence}; ${criteria.text}`;
      }),
      "criteria"
    ),
    "",
    "### Plans",
    "",
    ...listOrNote(
      trace.plans.map((plan) => {
        const steps = plan.steps.map((step) => `${step.stepId}:${step.summary}`).join(" | ");
        return `- ${plan.planId} -> ${plan.status}; intent=${plan.intentId ?? "none"}; steps=${steps}`;
      }),
      "plan"
    )
  ];
}

function trajectoryQualitySection(trace: EvidenceTrace): string[] {
  if (!("trajectories" in trace)) return [];

  return [
    "## Trajectory Quality",
    "",
    ...listOrNote(
      trace.trajectories.map((trajectory) => {
        const rating = trajectory.rating ?? "unrated";
        const summary = trajectory.summary ? `; ${trajectory.summary}` : "";
        const targetEventIds = trajectory.targetEventIds ?? [];
        const targets = targetEventIds.length > 0 ? `; targetEvents=${targetEventIds.join(", ")}` : "";
        return `- ${trajectory.trajectoryId} -> ${rating}; findings=${trajectory.findingIds.length}${targets}${summary}`;
      }),
      "trajectory"
    ),
    "",
    "### Step Quality",
    "",
    ...listOrNote(
      trace.stepQuality.map((step) => {
        const evidence = step.evidenceIds.length > 0 ? step.evidenceIds.join(", ") : "missing evidence";
        return `- ${step.category} [${step.status}] ${step.stepQualityId}; target=${step.targetEventId}; evidence=${evidence}; ${step.summary}`;
      }),
      "step quality"
    ),
    "",
    "## Trajectory Findings",
    "",
    ...listOrNote(
      trace.trajectoryFindings.map((finding) => {
        const evidence = finding.evidenceIds.length > 0 ? finding.evidenceIds.join(", ") : "missing evidence";
        const targets = finding.targetEventIds.length > 0 ? `; targets=${finding.targetEventIds.join(", ")}` : "";
        return `- ${finding.kind} [${finding.severity}] ${finding.findingId}${targets}; evidence=${evidence}; ${finding.summary}`;
      }),
      "trajectory finding"
    )
  ];
}

function listOrNone(items: string[]): string[] {
  return items.length > 0 ? items : ["- None"];
}

function listOrNote(items: string[], label: string): string[] {
  return items.length > 0 ? items : [`(no ${label} records in this trace)`];
}
