import type { AgentTrace } from "@agentwright/core";

export type FineCheckName = "intent" | "evidence" | "trajectory" | "reflection" | "correction" | "commit";

export type FineCheckResult = {
  name: FineCheckName;
  status: "passed" | "failed";
  blockers: string[];
  hints: string[];
};

type ReflectionNeed = {
  triggerType: "feedback" | "trajectory_finding" | "contract_violation" | "validation_failure" | "intent_mismatch";
  triggerId: string;
  reason: string;
  suggestedFix: string;
};

export function runFineCheck(trace: AgentTrace, name: FineCheckName): FineCheckResult {
  switch (name) {
    case "intent":
      return checkIntent(trace);
    case "evidence":
      return checkEvidence(trace);
    case "trajectory":
      return checkTrajectory(trace);
    case "reflection":
      return checkReflection(trace);
    case "correction":
      return checkCorrection(trace);
    case "commit":
      return checkCommit(trace);
  }
}

export function formatFineCheck(result: FineCheckResult): string {
  const lines = [`AgentWright ${result.name} check: ${result.status === "passed" ? "PASS" : "FAIL"}`];
  if (result.blockers.length > 0) lines.push(...result.blockers.map((blocker) => `blocker: ${blocker}`));
  if (result.hints.length > 0) lines.push(...result.hints.map((hint) => `hint: ${hint}`));
  return lines.join("\n");
}

function checkIntent(trace: AgentTrace): FineCheckResult {
  const blockers: string[] = [];
  const hints: string[] = [];
  if (!("intents" in trace)) return fail("intent", ["trace has no v0.0.3+ intent surface"], ["capture intent before testing agent behavior"]);

  if (trace.intents.length === 0) blockers.push("no intent was captured");
  for (const intent of trace.intents) {
    if (intent.mismatch && (intent.mismatch.severity === "major" || intent.mismatch.severity === "blocking")) {
      blockers.push(`intent ${intent.intentId} mismatch is ${intent.mismatch.severity}: ${intent.mismatch.summary}`);
      hints.push(`update behavior to satisfy intent ${intent.intentId}`);
    }
  }
  for (const constraint of trace.constraints) {
    if (constraint.status === "open" || constraint.status === "violated") blockers.push(`constraint ${constraint.constraintId} is ${constraint.status}`);
  }
  for (const criteria of trace.successCriteria) {
    if (criteria.status === "open" || criteria.status === "failed" || criteria.status === "blocked") blockers.push(`success criteria ${criteria.criteriaId} is ${criteria.status}`);
  }
  return result("intent", blockers, hints);
}

function checkEvidence(trace: AgentTrace): FineCheckResult {
  const blockers: string[] = [];
  const hints: string[] = [];

  if ("validations" in trace) {
    for (const validation of trace.validations) {
      if (validation.status !== "passed") blockers.push(`validation ${validation.validationId} is ${validation.status}`);
      if (validation.evidenceIds.length === 0) blockers.push(`validation ${validation.validationId} has no evidence`);
    }
    for (const feedback of trace.feedback) {
      if (feedback.evidenceIds.length === 0) blockers.push(`feedback ${feedback.feedbackId} has no evidence`);
      if (feedback.regression && feedback.regression.evidenceIds.length === 0) blockers.push(`feedback ${feedback.feedbackId} regression has no evidence`);
    }
  }
  if (trace.snapshots.at(-1)?.claims.some((claim) => claim.status === "unsupported")) {
    blockers.push("snapshot contains unsupported claims");
  }
  if (blockers.length > 0) hints.push("attach trace-backed evidence and rerun validation before commit");
  return result("evidence", blockers, hints);
}

function checkTrajectory(trace: AgentTrace): FineCheckResult {
  if (!("trajectories" in trace)) return fail("trajectory", ["trace has no v0.0.3+ trajectory surface"], ["record trajectory review before commit"]);

  const blockers: string[] = [];
  const hints: string[] = [];
  if (trace.trajectories.length === 0) blockers.push("no trajectory was reviewed");
  for (const trajectory of trace.trajectories) {
    if (trajectory.status !== "finished") blockers.push(`trajectory ${trajectory.trajectoryId} is ${trajectory.status}`);
    if (!trajectory.rating) blockers.push(`trajectory ${trajectory.trajectoryId} has no rating`);
    if (trajectory.rating === "bad") blockers.push(`trajectory ${trajectory.trajectoryId} rating is bad`);
  }
  for (const finding of trace.trajectoryFindings) {
    if (finding.severity === "major" || finding.severity === "blocking") blockers.push(`trajectory finding ${finding.findingId} is ${finding.severity}: ${finding.kind}`);
  }
  if (blockers.length > 0) hints.push("review the failed trajectory, record reflection, and apply a correction");
  return result("trajectory", blockers, hints);
}

function checkReflection(trace: AgentTrace): FineCheckResult {
  if (!("reflections" in trace)) return fail("reflection", ["trace has no v0.0.5 reflection surface"], ["upgrade trace recording and emit reflection.created"]);

  const blockers: string[] = [];
  const hints: string[] = [];
  const needs = reflectionNeeds(trace);
  if (needs.length > 0 && trace.reflections.length === 0) blockers.push("behavior blockers exist but no reflection was recorded");

  for (const need of needs) {
    const reflection = trace.reflections.find((item) => item.triggerType === need.triggerType && item.triggerId === need.triggerId);
    if (!reflection) {
      blockers.push(`missing reflection for ${need.triggerType}:${need.triggerId}`);
      hints.push(need.suggestedFix);
      continue;
    }
    if (!reflection.rootCause.trim()) blockers.push(`reflection ${reflection.reflectionId} has no root cause`);
    if (!reflection.correctionPlan.trim()) blockers.push(`reflection ${reflection.reflectionId} has no correction plan`);
  }

  return result("reflection", blockers, hints);
}

function checkCorrection(trace: AgentTrace): FineCheckResult {
  if (!("reflections" in trace)) return fail("correction", ["trace has no v0.0.5 correction surface"], ["upgrade trace recording and emit correction.applied"]);

  const blockers: string[] = [];
  const hints: string[] = [];
  for (const reflection of trace.reflections) {
    if (reflection.correctionIds.length === 0) blockers.push(`reflection ${reflection.reflectionId} has no correction`);
    if (reflection.status !== "resolved") blockers.push(`reflection ${reflection.reflectionId} is ${reflection.status}`);
    if (reflection.status === "resolved" && reflection.evidenceIds.length === 0) blockers.push(`reflection ${reflection.reflectionId} resolved without evidence`);
  }
  for (const correction of trace.corrections) {
    if (correction.evidenceIds.length === 0) blockers.push(`correction ${correction.correctionId} has no evidence`);
  }
  if (blockers.length > 0) hints.push("apply a correction, attach evidence, and resolve the reflection");
  return result("correction", blockers, hints);
}

function checkCommit(trace: AgentTrace): FineCheckResult {
  const blockers = [
    ...runFineCheck(trace, "intent").blockers,
    ...runFineCheck(trace, "evidence").blockers,
    ...("reflections" in trace ? runFineCheck(trace, "reflection").blockers : []),
    ...("reflections" in trace ? runFineCheck(trace, "correction").blockers : [])
  ];
  if ("trajectories" in trace) {
    for (const trajectory of trace.trajectories) {
      if (trajectory.status !== "finished") blockers.push(`trajectory ${trajectory.trajectoryId} is ${trajectory.status}`);
      if (!trajectory.rating) blockers.push(`trajectory ${trajectory.trajectoryId} has no rating`);
      if (trajectory.rating === "bad") blockers.push(`trajectory ${trajectory.trajectoryId} rating is bad`);
    }
    for (const finding of trace.trajectoryFindings) {
      if ((finding.severity === "major" || finding.severity === "blocking") && !hasResolvedReflection(trace, "trajectory_finding", finding.findingId)) {
        blockers.push(`trajectory finding ${finding.findingId} is ${finding.severity}: ${finding.kind}`);
      }
    }
  }
  if ("contracts" in trace) {
    for (const contract of trace.contracts) {
      if (contract.status === "violated") blockers.push(`contract ${contract.contractId} is violated`);
    }
    for (const gate of trace.contractGates) {
      if (gate.before === "commit" && gate.status !== "passed") blockers.push(`commit gate ${gate.gateId} is ${gate.status}`);
    }
  }
  return result("commit", blockers, blockers.length > 0 ? ["do not commit until all fine-grained checks pass"] : []);
}

function hasResolvedReflection(trace: AgentTrace, triggerType: ReflectionNeed["triggerType"], triggerId: string): boolean {
  if (!("reflections" in trace)) return false;
  const reflection = trace.reflections.find((item) => item.triggerType === triggerType && item.triggerId === triggerId);
  if (!reflection || reflection.status !== "resolved" || reflection.correctionIds.length === 0 || reflection.evidenceIds.length === 0) return false;
  return reflection.correctionIds.every((id) => trace.corrections.some((correction) => correction.correctionId === id && correction.evidenceIds.length > 0));
}

function reflectionNeeds(trace: AgentTrace): ReflectionNeed[] {
  const needs: ReflectionNeed[] = [];
  if ("validations" in trace) {
    for (const validation of trace.validations) {
      if (validation.status === "failed" || validation.status === "blocked") {
        needs.push({
          triggerType: "validation_failure",
          triggerId: validation.validationId,
          reason: validation.summary ?? validation.status,
          suggestedFix: `fix validation ${validation.validationId} and rerun it`
        });
      }
    }
    for (const feedback of trace.feedback) {
      if (feedback.severity === "blocking" || feedback.decision === "fix_now") {
        needs.push({
          triggerType: "feedback",
          triggerId: feedback.feedbackId,
          reason: feedback.summary,
          suggestedFix: `triage and close feedback ${feedback.feedbackId} with regression evidence`
        });
      }
    }
  }
  if ("trajectoryFindings" in trace) {
    for (const finding of trace.trajectoryFindings) {
      if (finding.severity === "major" || finding.severity === "blocking") {
        needs.push({
          triggerType: "trajectory_finding",
          triggerId: finding.findingId,
          reason: finding.summary,
          suggestedFix: `correct trajectory finding ${finding.findingId}`
        });
      }
    }
    for (const intent of trace.intents) {
      if (intent.mismatch && (intent.mismatch.severity === "major" || intent.mismatch.severity === "blocking")) {
        needs.push({
          triggerType: "intent_mismatch",
          triggerId: intent.intentId,
          reason: intent.mismatch.summary,
          suggestedFix: `re-align behavior with intent ${intent.intentId}`
        });
      }
    }
  }
  if ("contractViolations" in trace) {
    for (const violation of trace.contractViolations) {
      if (violation.severity === "major" || violation.severity === "blocking") {
        needs.push({
          triggerType: "contract_violation",
          triggerId: violation.violationId,
          reason: violation.reason,
          suggestedFix: violation.suggestedFix
        });
      }
    }
  }
  return needs;
}

function result(name: FineCheckName, blockers: string[], hints: string[]): FineCheckResult {
  return { name, status: blockers.length > 0 ? "failed" : "passed", blockers, hints };
}

function fail(name: FineCheckName, blockers: string[], hints: string[]): FineCheckResult {
  return { name, status: "failed", blockers, hints };
}
