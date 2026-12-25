import type { AgentTraceV002, AgentTraceV003, AgentTraceV004, AgentTraceV005, AgentTraceV006 } from "@agentwright/core";

export type EvidenceTrace = AgentTraceV002 | AgentTraceV003 | AgentTraceV004 | AgentTraceV005 | AgentTraceV006;

/**
 * The 0.4.1 UNVERIFIED marker text (review round 2 suggestion 3): rendered
 * wherever a verify checkpoint landed "unverified" (no declared test command
 * resolved — nothing was verified; 缺证据不构罪, never a blocker, never silent).
 * Single source of truth — the report and the inspection surface both use it.
 */
export const UNVERIFIED_MARKER = "UNVERIFIED: no test command declared (nothing was verified)";

/**
 * Single source of truth for what the deterministic gate judges: the declared
 * contract slice only. `aw test`'s exit code (via inspectTrace) and the report's
 * Gate Verdict both derive from this function, so the machine verdict and the
 * human-facing report can never disagree again. Dogfooding finding (2026-12-03):
 * inspectTrace and the report's openBlockers had drifted into two different
 * scopes — CI ran `aw test` green while the same trace's report said FAIL.
 */
export function contractGateBlockers(trace: EvidenceTrace): string[] {
  if (!("contracts" in trace)) return [];
  const blockers: string[] = [];
  for (const contract of trace.contracts) {
    if (contract.status === "violated") blockers.push(`contract ${contract.contractId} is violated`);
  }
  for (const checkpoint of trace.contractCheckpoints) {
    // na (frozen criteria na-second-state §1) is a pass-shaped third state: the
    // commit aggregation consumed it, so it must not block the gate verdict.
    // na ≠ pending — the whole point of the frozen batch.
    // "unverified" (0.4.1 review round 2 suggestion 3) is the second pass-shaped
    // third state: the verify checkpoint resolved no declared test command
    // (缺证据不构罪 — never a kill), so it must not block the commit either —
    // but it is NEVER a silent satisfied: the inspection/report surfaces render
    // the UNVERIFIED marker text for it.
    if (checkpoint.status !== "satisfied" && checkpoint.status !== "na" && checkpoint.status !== "unverified") {
      blockers.push(`checkpoint ${checkpoint.checkpointId} is ${checkpoint.status}`);
    }
  }
  for (const gate of trace.contractGates) {
    if (gate.status === "failed" || gate.status === "blocked") blockers.push(`gate ${gate.gateId} is ${gate.status}`);
    if (gate.before === "commit" && gate.status !== "passed") blockers.push(`commit gate ${gate.gateId} is ${gate.status}`);
  }
  for (const violation of trace.contractViolations) {
    if (violation.severity === "major" || violation.severity === "blocking") {
      blockers.push(`violation ${violation.violationId} ${violation.severity}: ${violation.reason}`);
    }
  }
  return blockers;
}

/**
 * Graph-layer findings (validations, feedback, intents, constraints, trajectory,
 * reflections, corrections). Diagnostic value only — NOT judged by the gate. In
 * particular, a reflection imported from a real session can never reach
 * "resolved": the κ import chain emits reflection.created but has no resolution
 * signal, so treating these as gate blockers turned every such report into a
 * FAIL the machine gate never agreed with. Listed under Advisory instead.
 */
export function graphAdvisoryBlockers(trace: EvidenceTrace): string[] {
  const blockers: string[] = [];
  for (const validation of trace.validations) {
    if (validation.status !== "passed") blockers.push(`validation ${validation.validationId} is ${validation.status}`);
    if (validation.evidenceIds.length === 0) blockers.push(`validation ${validation.validationId} has no evidence`);
  }
  for (const feedback of trace.feedback) {
    if (feedback.severity === "blocking" && feedback.status !== "closed") blockers.push(`blocking feedback ${feedback.feedbackId} is ${feedback.status}`);
    if (feedback.decision === "fix_now" && !feedback.regression) blockers.push(`feedback ${feedback.feedbackId} has no regression`);
    if (feedback.regression && feedback.regression.status !== "passed") blockers.push(`feedback ${feedback.feedbackId} regression is ${feedback.regression.status}`);
  }
  if ("trajectoryFindings" in trace) {
    for (const intent of trace.intents ?? []) {
      if (intent.mismatch && (intent.mismatch.severity === "major" || intent.mismatch.severity === "blocking")) {
        blockers.push(`intent ${intent.intentId} mismatch is ${intent.mismatch.severity}`);
      }
    }
    for (const constraint of trace.constraints ?? []) {
      if (constraint.status === "open" || constraint.status === "violated") blockers.push(`constraint ${constraint.constraintId} is ${constraint.status}`);
    }
    for (const criteria of trace.successCriteria ?? []) {
      if (criteria.status === "open" || criteria.status === "failed" || criteria.status === "blocked") {
        blockers.push(`success criteria ${criteria.criteriaId} is ${criteria.status}`);
      }
    }
    for (const finding of trace.trajectoryFindings) {
      if (finding.severity === "blocking") blockers.push(`blocking trajectory finding ${finding.findingId}: ${finding.kind}`);
    }
    for (const trajectory of trace.trajectories) {
      if (trajectory.rating === "bad") blockers.push(`trajectory ${trajectory.trajectoryId} rating is bad`);
    }
  }
  if ("reflections" in trace) {
    for (const reflection of trace.reflections) {
      if (reflection.status !== "resolved") blockers.push(`reflection ${reflection.reflectionId} is ${reflection.status}`);
      if (reflection.correctionIds.length === 0) blockers.push(`reflection ${reflection.reflectionId} has no correction`);
      if (reflection.status === "resolved" && reflection.evidenceIds.length === 0) blockers.push(`reflection ${reflection.reflectionId} resolved without evidence`);
    }
    for (const correction of trace.corrections) {
      if (correction.evidenceIds.length === 0) blockers.push(`correction ${correction.correctionId} has no evidence`);
    }
  }
  return blockers;
}
