import type { AgentDOM } from "./agent-dom.js";
import type { AgentEvent } from "./agent-event.js";
import type { AgentTrace } from "./trace-recorder.js";

export type TraceGraphNodeRole = "fact" | "annotation";

export type TraceGraphNodeKind =
  | "run"
  | "event"
  | "message"
  | "tool_call"
  | "observation"
  | "artifact"
  | "validation"
  | "evidence"
  | "feedback"
  | "decision"
  | "violation"
  | "claim_annotation"
  | "intent_annotation"
  | "constraint_annotation"
  | "success_criteria_annotation"
  | "plan_annotation"
  | "trajectory_annotation"
  | "trajectory_finding_annotation"
  | "contract_annotation"
  | "contract_checkpoint_annotation"
  | "contract_gate_annotation"
  | "contract_violation_annotation"
  | "reflection_annotation"
  | "correction_annotation"
  | "obligation_annotation";

export type TraceGraphRelation =
  | "derived_from"
  | "supports"
  | "validated_by"
  | "targets"
  | "triggered_by"
  | "closes"
  | "contains"
  | "produced_by";

export type TraceGraphNode = {
  id: string;
  kind: TraceGraphNodeKind;
  role: TraceGraphNodeRole;
  sourceEventIds: string[];
  data?: unknown;
};

export type TraceGraphLink = {
  sourceId: string;
  relation: TraceGraphRelation;
  targetId: string;
};

export type AgentTraceGraph = {
  runId: string;
  nodes: TraceGraphNode[];
  links: TraceGraphLink[];
};

type MutableGraph = {
  runId: string;
  nodes: Map<string, TraceGraphNode>;
  links: TraceGraphLink[];
};

export function projectAgentTraceGraph(input: AgentDOM | AgentTrace | readonly AgentEvent[]): AgentTraceGraph {
  if (isEventArray(input)) return graphFromEvents(input);
  if (isTrace(input)) return graphFromTrace(input);
  return graphFromDOM(input);
}

export function traceGraphHasNode(graph: AgentTraceGraph, id: string | undefined): boolean {
  if (!id) return false;
  return graph.nodes.some((node) => node.id === id);
}

export function traceGraphHasEvent(graph: AgentTraceGraph, eventId: string): boolean {
  return traceGraphHasNode(graph, eventNodeId(eventId));
}

export function traceGraphHasEvents(graph: AgentTraceGraph): boolean {
  return graph.nodes.some((node) => node.kind === "event");
}

export function missingTraceGraphIds(graph: AgentTraceGraph, ids: readonly string[]): string[] {
  return ids.filter((id) => !traceGraphHasNode(graph, id));
}

export function missingTraceGraphEventIds(graph: AgentTraceGraph, ids: readonly string[]): string[] {
  if (!traceGraphHasEvents(graph)) return [];
  return ids.filter((id) => !traceGraphHasEvent(graph, id));
}

export function traceGraphHasTrigger(graph: AgentTraceGraph, triggerType: string, triggerId: string): boolean {
  return traceGraphHasNode(graph, triggerNodeId(triggerType, triggerId));
}

export function traceGraphTargetId(targetType: string, targetId: string): string {
  if (targetType === "run") return targetId;
  return targetId;
}

function graphFromTrace(trace: AgentTrace): AgentTraceGraph {
  const graph = graphFromEvents(trace.events);
  mergeGraph(graph, graphFromTraceRecords(trace));
  const snapshot = trace.snapshots.at(-1);
  if (snapshot) mergeGraph(graph, graphFromDOM(snapshot));
  return graph;
}

function graphFromTraceRecords(trace: AgentTrace): AgentTraceGraph {
  const graph = createGraph(trace.runId);
  if (trace.runId) addNode(graph, trace.runId, "run", "fact", [], { runId: trace.runId, result: trace.result });

  if ("artifacts" in trace) {
    for (const item of trace.artifacts) addNode(graph, item.artifactId, "artifact", "fact", [], item);
  }
  if ("evidence" in trace) {
    for (const item of trace.evidence) {
      addNode(graph, item.evidenceId, "evidence", "fact", [], item);
      if (item.artifactId) addLink(graph, item.evidenceId, "targets", item.artifactId);
      for (const target of item.targets) addLink(graph, item.evidenceId, "targets", target.targetId);
    }
  }
  if ("validations" in trace) {
    for (const item of trace.validations) {
      addNode(graph, item.validationId, "validation", "fact", [], item);
      addLink(graph, item.validationId, "targets", item.targetId);
      for (const evidenceId of item.evidenceIds) addLink(graph, item.validationId, "validated_by", evidenceId);
    }
  }
  if ("feedback" in trace) {
    for (const item of trace.feedback) {
      addNode(graph, item.feedbackId, "feedback", "fact", [], item);
      if (item.targetId) addLink(graph, item.feedbackId, "targets", item.targetId);
      for (const evidenceId of item.evidenceIds) addLink(graph, item.feedbackId, "supports", evidenceId);
      if (item.regression) {
        addLink(graph, item.feedbackId, "validated_by", item.regression.validationId);
        for (const evidenceId of item.regression.evidenceIds) addLink(graph, item.feedbackId, "supports", evidenceId);
      }
    }
  }
  if ("intents" in trace) {
    for (const item of trace.intents) {
      addNode(graph, item.intentId, "intent_annotation", "annotation", [], item);
      addLink(graph, item.intentId, "derived_from", item.sourceMessageId);
      if (item.targetArtifactId) addLink(graph, item.intentId, "targets", item.targetArtifactId);
      if (item.mismatch) {
        addLink(graph, item.intentId, "targets", item.mismatch.targetId);
        for (const evidenceId of item.mismatch.evidenceIds) addLink(graph, item.intentId, "validated_by", evidenceId);
      }
    }
  }
  if ("constraints" in trace) {
    for (const item of trace.constraints) addEvidenceAnnotation(graph, item.constraintId, "constraint_annotation", item, item.evidenceIds, item.targetId);
  }
  if ("successCriteria" in trace) {
    for (const item of trace.successCriteria) addEvidenceAnnotation(graph, item.criteriaId, "success_criteria_annotation", item, item.evidenceIds, item.targetId);
  }
  if ("plans" in trace) {
    for (const item of trace.plans) {
      addNode(graph, item.planId, "plan_annotation", "annotation", [], item);
      if (item.intentId) addLink(graph, item.planId, "derived_from", item.intentId);
    }
  }
  if ("trajectories" in trace) {
    for (const item of trace.trajectories) {
      addNode(graph, item.trajectoryId, "trajectory_annotation", "annotation", [], item);
      addLink(graph, item.trajectoryId, "derived_from", item.intentId);
      if (item.planId) addLink(graph, item.trajectoryId, "derived_from", item.planId);
      for (const eventId of item.targetEventIds) addLink(graph, item.trajectoryId, "targets", eventNodeId(eventId));
      for (const findingId of item.findingIds) addLink(graph, item.trajectoryId, "contains", findingId);
    }
  }
  if ("stepQuality" in trace) {
    for (const item of trace.stepQuality) addEvidenceAnnotation(graph, item.stepQualityId, "trajectory_annotation", item, item.evidenceIds, eventNodeId(item.targetEventId));
  }
  if ("trajectoryFindings" in trace) {
    for (const item of trace.trajectoryFindings) {
      addEvidenceAnnotation(graph, item.findingId, "trajectory_finding_annotation", item, item.evidenceIds, item.trajectoryId);
      for (const eventId of item.targetEventIds) addLink(graph, item.findingId, "targets", eventNodeId(eventId));
    }
  }
  if ("contracts" in trace) {
    for (const item of trace.contracts) addNode(graph, item.contractId, "contract_annotation", "annotation", [], item);
  }
  if ("contractCheckpoints" in trace) {
    for (const item of trace.contractCheckpoints) addEvidenceAnnotation(graph, item.checkpointId, "contract_checkpoint_annotation", item, item.evidenceIds, item.contractId);
  }
  if ("contractGates" in trace) {
    for (const item of trace.contractGates) {
      addNode(graph, item.gateId, "contract_gate_annotation", "annotation", [], item);
      addLink(graph, item.gateId, "derived_from", item.contractId);
      for (const violationId of item.violationIds) addLink(graph, item.gateId, "contains", violationId);
      for (const eventId of item.targetEventIds) addLink(graph, item.gateId, "targets", eventNodeId(eventId));
    }
  }
  if ("contractViolations" in trace) {
    for (const item of trace.contractViolations) {
      addNode(graph, item.violationId, "contract_violation_annotation", "annotation", [], item);
      addLink(graph, item.violationId, "derived_from", item.contractId);
      if (item.checkpointId) addLink(graph, item.violationId, "targets", item.checkpointId);
      if (item.gateId) addLink(graph, item.violationId, "targets", item.gateId);
      for (const eventId of item.targetEventIds) addLink(graph, item.violationId, "targets", eventNodeId(eventId));
    }
  }
  if ("reflections" in trace) {
    for (const item of trace.reflections) {
      addEvidenceAnnotation(graph, item.reflectionId, "reflection_annotation", item, item.evidenceIds, triggerNodeId(item.triggerType, item.triggerId));
      for (const eventId of item.targetEventIds) addLink(graph, item.reflectionId, "targets", eventNodeId(eventId));
      for (const correctionId of item.correctionIds) addLink(graph, item.reflectionId, "contains", correctionId);
    }
  }
  if ("corrections" in trace) {
    for (const item of trace.corrections) {
      addEvidenceAnnotation(graph, item.correctionId, "correction_annotation", item, item.evidenceIds, traceGraphTargetId(item.targetType, item.targetId));
      addLink(graph, item.correctionId, "closes", item.reflectionId);
    }
  }

  return finishGraph(graph);
}

function graphFromEvents(events: readonly AgentEvent[]): AgentTraceGraph {
  const graph = createGraph(events[0]?.runId ?? "");
  for (const event of events) {
    addNode(graph, eventNodeId(event.id), "event", "fact", [event.id], event);
    applyEvent(graph, event);
  }
  return finishGraph(graph);
}

function graphFromDOM(dom: AgentDOM): AgentTraceGraph {
  const graph = createGraph(dom.runId);
  if (dom.runId) addNode(graph, dom.runId, "run", "fact", [], { task: dom.task, status: dom.status });
  for (const item of dom.messages) addNode(graph, item.id, "message", "fact", [], item);
  for (const item of dom.toolCalls) addNode(graph, item.id, "tool_call", "fact", [], item);
  for (const item of dom.observations) addNode(graph, item.id, "observation", "fact", [], item);
  for (const item of dom.claims) {
    addNode(graph, item.id, "claim_annotation", "annotation", [], item);
    for (const evidenceId of item.evidenceIds) addLink(graph, item.id, "supports", evidenceId);
  }
  for (const item of dom.artifacts) addNode(graph, item.id, "artifact", "fact", [], item);
  for (const item of dom.evidence) {
    addNode(graph, item.id, "evidence", "fact", [], item);
    for (const target of item.targets) addLink(graph, item.id, "targets", target.targetId);
  }
  for (const item of dom.validations) {
    addNode(graph, item.id, "validation", "fact", [], item);
    addLink(graph, item.id, "targets", item.targetId);
    for (const evidenceId of item.evidenceIds) addLink(graph, item.id, "validated_by", evidenceId);
  }
  for (const item of dom.feedback) {
    addNode(graph, item.id, "feedback", "fact", [], item);
    if (item.targetId) addLink(graph, item.id, "targets", item.targetId);
    for (const evidenceId of item.evidenceIds) addLink(graph, item.id, "supports", evidenceId);
  }
  for (const item of dom.intents) {
    addNode(graph, item.id, "intent_annotation", "annotation", [], item);
    addLink(graph, item.id, "derived_from", item.sourceMessageId);
    if (item.targetArtifactId) addLink(graph, item.id, "targets", item.targetArtifactId);
    if (item.mismatch) {
      addLink(graph, item.id, "targets", item.mismatch.targetId);
      for (const evidenceId of item.mismatch.evidenceIds) addLink(graph, item.id, "validated_by", evidenceId);
    }
  }
  for (const item of dom.constraints) addEvidenceAnnotation(graph, item.id, "constraint_annotation", item, item.evidenceIds, item.targetId);
  for (const item of dom.successCriteria) addEvidenceAnnotation(graph, item.id, "success_criteria_annotation", item, item.evidenceIds, item.targetId);
  for (const item of dom.plans) {
    addNode(graph, item.id, "plan_annotation", "annotation", [], item);
    if (item.intentId) addLink(graph, item.id, "derived_from", item.intentId);
  }
  for (const item of dom.trajectories) {
    addNode(graph, item.id, "trajectory_annotation", "annotation", [], item);
    addLink(graph, item.id, "derived_from", item.intentId);
    if (item.planId) addLink(graph, item.id, "derived_from", item.planId);
    for (const eventId of item.targetEventIds) addLink(graph, item.id, "targets", eventNodeId(eventId));
    for (const findingId of item.findingIds) addLink(graph, item.id, "contains", findingId);
  }
  for (const item of dom.stepQuality) addEvidenceAnnotation(graph, item.id, "trajectory_annotation", item, item.evidenceIds, eventNodeId(item.targetEventId));
  for (const item of dom.trajectoryFindings) {
    addEvidenceAnnotation(graph, item.id, "trajectory_finding_annotation", item, item.evidenceIds, item.trajectoryId);
    for (const eventId of item.targetEventIds) addLink(graph, item.id, "targets", eventNodeId(eventId));
  }
  for (const item of dom.contracts) addNode(graph, item.id, "contract_annotation", "annotation", [], item);
  for (const item of dom.contractCheckpoints) addEvidenceAnnotation(graph, item.id, "contract_checkpoint_annotation", item, item.evidenceIds, item.contractId);
  for (const item of dom.contractGates) {
    addNode(graph, item.id, "contract_gate_annotation", "annotation", [], item);
    addLink(graph, item.id, "derived_from", item.contractId);
    for (const violationId of item.violationIds) addLink(graph, item.id, "contains", violationId);
    for (const eventId of item.targetEventIds) addLink(graph, item.id, "targets", eventNodeId(eventId));
  }
  for (const item of dom.contractViolations) {
    addNode(graph, item.id, "contract_violation_annotation", "annotation", [], item);
    addLink(graph, item.id, "derived_from", item.contractId);
    if (item.checkpointId) addLink(graph, item.id, "targets", item.checkpointId);
    if (item.gateId) addLink(graph, item.id, "targets", item.gateId);
    for (const eventId of item.targetEventIds) addLink(graph, item.id, "targets", eventNodeId(eventId));
  }
  for (const item of dom.reflections) {
    addEvidenceAnnotation(graph, item.id, "reflection_annotation", item, item.evidenceIds, triggerNodeId(item.triggerType, item.triggerId));
    for (const eventId of item.targetEventIds) addLink(graph, item.id, "targets", eventNodeId(eventId));
    for (const correctionId of item.correctionIds) addLink(graph, item.id, "contains", correctionId);
  }
  for (const item of dom.corrections) {
    addEvidenceAnnotation(graph, item.id, "correction_annotation", item, item.evidenceIds, traceGraphTargetId(item.targetType, item.targetId));
    addLink(graph, item.id, "closes", item.reflectionId);
  }
  for (const item of dom.obligations) addNode(graph, item.id, "obligation_annotation", "annotation", [], item);
  for (const item of dom.decisions) addNode(graph, item.id, "decision", "fact", [], item);
  for (const item of dom.violations) addNode(graph, item.id, "violation", "fact", [], item);
  return finishGraph(graph);
}

function applyEvent(graph: MutableGraph, event: AgentEvent): void {
  if (!graph.runId) graph.runId = event.runId;
  addNode(graph, event.runId, "run", "fact", [event.id], { runId: event.runId });
  addLink(graph, event.runId, "derived_from", eventNodeId(event.id));

  switch (event.type) {
    case "message.sent":
      addEntityFromEvent(graph, event.messageId, "message", "fact", event);
      return;
    case "tool_call.requested":
    case "tool_call.approved":
    case "tool_call.blocked":
    case "tool_call.completed":
      addEntityFromEvent(graph, event.toolCallId, "tool_call", "fact", event);
      return;
    case "observation.received":
      addEntityFromEvent(graph, event.observationId, "observation", "fact", event);
      return;
    case "claim.created":
      addEntityFromEvent(graph, event.claimId, "claim_annotation", "annotation", event);
      if (event.sourceMessageId) addLink(graph, event.claimId, "derived_from", event.sourceMessageId);
      return;
    case "artifact.created":
      addEntityFromEvent(graph, event.artifactId, "artifact", "fact", event);
      return;
    case "validation.started":
    case "validation.finished":
      addEntityFromEvent(graph, event.validationId, "validation", "fact", event);
      if (event.type === "validation.started") addLink(graph, event.validationId, "targets", event.targetId);
      if (event.type === "validation.finished") {
        for (const evidenceId of event.evidenceIds) addLink(graph, event.validationId, "validated_by", evidenceId);
      }
      return;
    case "evidence.created":
      addEntityFromEvent(graph, event.evidenceId, "evidence", "fact", event);
      if (event.artifactId) addLink(graph, event.evidenceId, "targets", event.artifactId);
      return;
    case "evidence.attached":
      addEntityFromEvent(graph, event.evidenceId, "evidence", "fact", event);
      if ("targetId" in event) {
        addLink(graph, event.evidenceId, "targets", event.targetId);
      } else {
        addLink(graph, event.claimId, "supports", event.evidenceId);
      }
      return;
    case "feedback.received":
    case "feedback.triaged":
    case "feedback.regression_added":
    case "feedback.closed":
      addEntityFromEvent(graph, event.feedbackId, "feedback", "fact", event);
      if (event.type === "feedback.received") {
        if (event.targetId) addLink(graph, event.feedbackId, "targets", event.targetId);
        for (const evidenceId of event.evidenceIds) addLink(graph, event.feedbackId, "supports", evidenceId);
      }
      if (event.type === "feedback.regression_added") {
        addLink(graph, event.feedbackId, "validated_by", event.validationId);
        for (const evidenceId of event.evidenceIds) addLink(graph, event.feedbackId, "supports", evidenceId);
      }
      return;
    case "intent.captured":
    case "intent.updated":
    case "intent.mismatch_detected":
      addEntityFromEvent(graph, event.intentId, "intent_annotation", "annotation", event);
      if (event.type === "intent.captured") {
        addLink(graph, event.intentId, "derived_from", event.sourceMessageId);
        if (event.targetArtifactId) addLink(graph, event.intentId, "targets", event.targetArtifactId);
      }
      if (event.type === "intent.mismatch_detected") {
        addLink(graph, event.intentId, "targets", event.targetId);
        for (const evidenceId of event.evidenceIds) addLink(graph, event.intentId, "validated_by", evidenceId);
      }
      return;
    case "constraint.created":
    case "constraint.status_changed":
      addEntityFromEvent(graph, event.constraintId, "constraint_annotation", "annotation", event);
      if (event.type === "constraint.created" && event.targetId) addLink(graph, event.constraintId, "targets", event.targetId);
      if (event.type === "constraint.status_changed") {
        for (const evidenceId of event.evidenceIds) addLink(graph, event.constraintId, "validated_by", evidenceId);
      }
      return;
    case "success_criteria.created":
    case "success_criteria.status_changed":
      addEntityFromEvent(graph, event.criteriaId, "success_criteria_annotation", "annotation", event);
      if (event.type === "success_criteria.created" && event.targetId) addLink(graph, event.criteriaId, "targets", event.targetId);
      if (event.type === "success_criteria.status_changed") {
        for (const evidenceId of event.evidenceIds) addLink(graph, event.criteriaId, "validated_by", evidenceId);
      }
      return;
    case "plan.proposed":
    case "plan.revised":
    case "plan.completed":
      addEntityFromEvent(graph, event.planId, "plan_annotation", "annotation", event);
      if (event.type === "plan.proposed") addLink(graph, event.planId, "derived_from", event.intentId);
      return;
    case "trajectory.started":
    case "trajectory.finished":
      addEntityFromEvent(graph, event.trajectoryId, "trajectory_annotation", "annotation", event);
      if (event.type === "trajectory.started") {
        addLink(graph, event.trajectoryId, "derived_from", event.intentId);
        if (event.planId) addLink(graph, event.trajectoryId, "derived_from", event.planId);
        for (const targetEventId of event.targetEventIds) addLink(graph, event.trajectoryId, "targets", eventNodeId(targetEventId));
      }
      return;
    case "trajectory.step_reviewed":
      addEntityFromEvent(graph, event.stepQualityId, "trajectory_annotation", "annotation", event);
      addLink(graph, event.stepQualityId, "targets", eventNodeId(event.targetEventId));
      for (const evidenceId of event.evidenceIds) addLink(graph, event.stepQualityId, "validated_by", evidenceId);
      return;
    case "trajectory.finding_created":
      addEntityFromEvent(graph, event.findingId, "trajectory_finding_annotation", "annotation", event);
      addLink(graph, event.findingId, "derived_from", event.trajectoryId);
      for (const targetEventId of event.targetEventIds) addLink(graph, event.findingId, "targets", eventNodeId(targetEventId));
      for (const evidenceId of event.evidenceIds) addLink(graph, event.findingId, "validated_by", evidenceId);
      return;
    case "contract.declared":
      addEntityFromEvent(graph, event.contractId, "contract_annotation", "annotation", event);
      for (const checkpoint of event.checkpoints) {
        addNode(graph, checkpoint.id, "contract_checkpoint_annotation", "annotation", [event.id], checkpoint);
        addLink(graph, checkpoint.id, "derived_from", event.contractId);
      }
      for (const gate of event.gates) {
        addNode(graph, gate.id, "contract_gate_annotation", "annotation", [event.id], gate);
        addLink(graph, gate.id, "derived_from", event.contractId);
      }
      return;
    case "contract.checkpoint.started":
    case "contract.checkpoint.satisfied":
      addEntityFromEvent(graph, event.checkpointId, "contract_checkpoint_annotation", "annotation", event);
      addLink(graph, event.checkpointId, "derived_from", event.contractId);
      for (const targetEventId of event.targetEventIds) addLink(graph, event.checkpointId, "targets", eventNodeId(targetEventId));
      if (event.type === "contract.checkpoint.satisfied") {
        for (const evidenceId of event.evidenceIds) addLink(graph, event.checkpointId, "validated_by", evidenceId);
      }
      return;
    case "contract.violation.raised":
      addEntityFromEvent(graph, event.violationId, "contract_violation_annotation", "annotation", event);
      addLink(graph, event.violationId, "derived_from", event.contractId);
      if (event.checkpointId) addLink(graph, event.violationId, "targets", event.checkpointId);
      if (event.gateId) addLink(graph, event.violationId, "targets", event.gateId);
      for (const targetEventId of event.targetEventIds) addLink(graph, event.violationId, "targets", eventNodeId(targetEventId));
      return;
    case "contract.gate.evaluated":
      addEntityFromEvent(graph, event.gateId, "contract_gate_annotation", "annotation", event);
      addLink(graph, event.gateId, "derived_from", event.contractId);
      for (const violationId of event.violationIds) addLink(graph, event.gateId, "contains", violationId);
      for (const targetEventId of event.targetEventIds) addLink(graph, event.gateId, "targets", eventNodeId(targetEventId));
      return;
    case "reflection.created":
    case "reflection.resolved":
      addEntityFromEvent(graph, event.reflectionId, "reflection_annotation", "annotation", event);
      if (event.type === "reflection.created") {
        addLink(graph, event.reflectionId, "triggered_by", triggerNodeId(event.triggerType, event.triggerId));
        for (const targetEventId of event.targetEventIds) addLink(graph, event.reflectionId, "targets", eventNodeId(targetEventId));
      }
      if (event.type === "reflection.resolved") {
        for (const evidenceId of event.evidenceIds) addLink(graph, event.reflectionId, "validated_by", evidenceId);
      }
      return;
    case "correction.applied":
      addEntityFromEvent(graph, event.correctionId, "correction_annotation", "annotation", event);
      addLink(graph, event.correctionId, "closes", event.reflectionId);
      addLink(graph, event.correctionId, "targets", traceGraphTargetId(event.targetType, event.targetId));
      for (const evidenceId of event.evidenceIds) addLink(graph, event.correctionId, "validated_by", evidenceId);
      return;
    case "obligation.created":
    case "obligation.resolved":
      addEntityFromEvent(graph, event.obligationId, "obligation_annotation", "annotation", event);
      if (event.type === "obligation.created") addLink(graph, event.obligationId, "targets", event.targetId);
      return;
    case "decision.proposed":
    case "decision.committed":
      addEntityFromEvent(graph, event.decisionId, "decision", "fact", event);
      return;
    case "violation.raised":
      addEntityFromEvent(graph, event.violationId, "violation", "fact", event);
      addLink(graph, event.violationId, "targets", event.targetId);
      return;
    default:
      return;
  }
}

function addEvidenceAnnotation(
  graph: MutableGraph,
  id: string,
  kind: TraceGraphNodeKind,
  data: unknown,
  evidenceIds: readonly string[],
  targetId?: string
): void {
  addNode(graph, id, kind, "annotation", [], data);
  if (targetId) addLink(graph, id, "targets", targetId);
  for (const evidenceId of evidenceIds) addLink(graph, id, "validated_by", evidenceId);
}

function createGraph(runId: string): MutableGraph {
  return { runId, nodes: new Map(), links: [] };
}

function finishGraph(graph: MutableGraph): AgentTraceGraph {
  return { runId: graph.runId, nodes: [...graph.nodes.values()], links: graph.links };
}

function mergeGraph(target: AgentTraceGraph, source: AgentTraceGraph): void {
  const knownNodes = new Set(target.nodes.map((node) => node.id));
  for (const node of source.nodes) {
    if (!knownNodes.has(node.id)) {
      target.nodes.push(node);
      knownNodes.add(node.id);
    }
  }

  const knownLinks = new Set(target.links.map(linkKey));
  for (const link of source.links) {
    const key = linkKey(link);
    if (!knownLinks.has(key)) {
      target.links.push(link);
      knownLinks.add(key);
    }
  }
}

function addEntityFromEvent(graph: MutableGraph, id: string, kind: TraceGraphNodeKind, role: TraceGraphNodeRole, event: AgentEvent): void {
  addNode(graph, id, kind, role, [event.id], event);
  addLink(graph, id, "derived_from", eventNodeId(event.id));
}

function addNode(graph: MutableGraph, id: string, kind: TraceGraphNodeKind, role: TraceGraphNodeRole, sourceEventIds: string[], data?: unknown): void {
  const existing = graph.nodes.get(id);
  if (existing) {
    existing.sourceEventIds = [...new Set([...existing.sourceEventIds, ...sourceEventIds])];
    if (data !== undefined) existing.data = data;
    return;
  }

  graph.nodes.set(id, { id, kind, role, sourceEventIds, data });
}

function addLink(graph: MutableGraph, sourceId: string, relation: TraceGraphRelation, targetId: string): void {
  const link = { sourceId, relation, targetId };
  if (!graph.links.some((item) => linkKey(item) === linkKey(link))) graph.links.push(link);
}

function eventNodeId(eventId: string): string {
  return `event:${eventId}`;
}

function triggerNodeId(triggerType: string, triggerId: string): string {
  return triggerType === "validation_failure" || triggerType === "intent_mismatch" ? triggerId : triggerId;
}

function linkKey(link: TraceGraphLink): string {
  return `${link.sourceId}\0${link.relation}\0${link.targetId}`;
}

function isTrace(input: AgentDOM | AgentTrace): input is AgentTrace {
  return "schemaVersion" in input;
}

function isEventArray(input: AgentDOM | AgentTrace | readonly AgentEvent[]): input is readonly AgentEvent[] {
  return Array.isArray(input);
}
