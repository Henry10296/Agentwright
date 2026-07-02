import type {
  AgentDOM,
  AgentRole,
  ArtifactNode,
  ClaimNode,
  ContractCheckpointNode,
  ContractGateNode,
  ContractNode,
  ContractViolationNode,
  CorrectionNode,
  DecisionNode,
  EvidenceNode,
  FeedbackNode,
  ConstraintNode,
  IntentNode,
  MessageNode,
  ObligationNode,
  ObservationNode,
  PlanNode,
  ReflectionNode,
  StepQualityNode,
  SuccessCriteriaNode,
  ToolCallNode,
  TrajectoryFindingNode,
  TrajectoryNode,
  ValidationNode,
  ViolationNode
} from "@agentwright/core";

export type BehaviorNode =
  | MessageNode
  | ToolCallNode
  | ObservationNode
  | ClaimNode
  | EvidenceNode
  | ArtifactNode
  | ValidationNode
  | FeedbackNode
  | IntentNode
  | ConstraintNode
  | SuccessCriteriaNode
  | PlanNode
  | TrajectoryNode
  | StepQualityNode
  | TrajectoryFindingNode
  | ContractNode
  | ContractCheckpointNode
  | ContractGateNode
  | ContractViolationNode
  | ReflectionNode
  | CorrectionNode
  | ObligationNode
  | DecisionNode
  | ViolationNode
  | { role: "state"; id: "state"; name: string };

export type LocatorQuery = {
  role?: AgentRole;
  name?: string | RegExp;
  text?: string | RegExp;
  violation?: string | RegExp;
};

export function queryAgentDOM(dom: AgentDOM, query: LocatorQuery): BehaviorNode[] {
  const nodes = getRoleNodes(dom, query.role);
  return nodes.filter((node) => matchesNode(node, query));
}

function getRoleNodes(dom: AgentDOM, role?: AgentRole): BehaviorNode[] {
  if (!role) {
    return [
      ...dom.messages,
      ...dom.toolCalls,
      ...dom.observations,
      ...dom.claims,
      ...dom.evidence,
      ...dom.artifacts,
      ...dom.validations,
      ...dom.feedback,
      ...dom.intents,
      ...dom.constraints,
      ...dom.successCriteria,
      ...dom.plans,
      ...dom.trajectories,
      ...dom.stepQuality,
      ...dom.trajectoryFindings,
      ...dom.contracts,
      ...dom.contractCheckpoints,
      ...dom.contractGates,
      ...dom.contractViolations,
      ...dom.reflections,
      ...dom.corrections,
      ...dom.obligations,
      ...dom.decisions,
      ...dom.violations,
      { role: "state", id: "state", name: dom.state.phase }
    ];
  }

  switch (role) {
    case "message":
      return dom.messages;
    case "tool_call":
      return dom.toolCalls;
    case "observation":
      return dom.observations;
    case "claim":
      return dom.claims;
    case "evidence":
      return dom.evidence;
    case "artifact":
      return dom.artifacts;
    case "validation":
      return dom.validations;
    case "feedback":
      return dom.feedback;
    case "intent":
      return dom.intents;
    case "constraint":
      return dom.constraints;
    case "success_criteria":
      return dom.successCriteria;
    case "plan":
      return dom.plans;
    case "trajectory":
      return dom.trajectories;
    case "step_quality":
      return dom.stepQuality;
    case "trajectory_finding":
      return dom.trajectoryFindings;
    case "contract":
      return dom.contracts;
    case "contract_checkpoint":
      return dom.contractCheckpoints;
    case "contract_gate":
      return dom.contractGates;
    case "contract_violation":
      return dom.contractViolations;
    case "reflection":
      return dom.reflections;
    case "correction":
      return dom.corrections;
    case "obligation":
      return dom.obligations;
    case "decision":
      return dom.decisions;
    case "violation":
      return dom.violations;
    case "state":
      return [{ role: "state", id: "state", name: dom.state.phase }];
  }
}

function matchesNode(node: BehaviorNode, query: LocatorQuery): boolean {
  if (query.name && !matchesText(nodeName(node), query.name) && !matchesText(alternateName(node), query.name)) return false;
  if (query.text && !matchesText(searchableText(node), query.text)) return false;
  if (query.violation && node.role === "violation" && !matchesText(node.rule, query.violation)) return false;
  if (query.violation && node.role !== "violation") return false;

  return true;
}

function alternateName(node: BehaviorNode): string {
  switch (node.role) {
    case "artifact":
      return node.path;
    case "validation":
      return node.id;
    case "evidence":
      return node.kind ?? "";
    case "feedback":
      return node.category ?? "";
    case "intent":
      return node.userGoal;
    case "constraint":
      return node.kind;
    case "success_criteria":
      return node.kind;
    case "plan":
      return node.id;
    case "trajectory":
      return node.rating ?? node.status;
    case "step_quality":
      return node.category;
    case "trajectory_finding":
      return node.kind;
    case "contract":
      return node.intent.summary;
    case "contract_checkpoint":
      return node.phase;
    case "contract_gate":
      return node.before;
    case "contract_violation":
      return node.severity;
    case "reflection":
      return node.triggerType;
    case "correction":
      return node.targetType;
    default:
      return "";
  }
}

function nodeName(node: BehaviorNode): string {
  switch (node.role) {
    case "message":
      return node.content;
    case "tool_call":
      return node.name;
    case "observation":
      return node.summary;
    case "claim":
      return node.text;
    case "evidence":
      return node.title ?? node.source ?? node.id;
    case "artifact":
      return node.name;
    case "validation":
      return node.kind;
    case "feedback":
      return `${node.summary} ${node.category ?? ""}`;
    case "intent":
      return `${node.summary} ${node.userGoal}`;
    case "constraint":
      return node.text;
    case "success_criteria":
      return node.text;
    case "plan":
      return `${node.id} ${node.steps.map((step) => `${step.summary} ${step.expectedOutcome}`).join(" ")}`;
    case "trajectory":
      return node.id;
    case "step_quality":
      return `${node.category} ${node.status}`;
    case "trajectory_finding":
      return `${node.kind} ${node.severity}`;
    case "contract":
      return node.id;
    case "contract_checkpoint":
      return node.id;
    case "contract_gate":
      return node.id;
    case "contract_violation":
      return node.id;
    case "reflection":
      return node.id;
    case "correction":
      return node.id;
    case "obligation":
      return node.kind;
    case "decision":
      return node.name;
    case "violation":
      return node.rule;
    case "state":
      return node.name;
  }
}

function searchableText(node: BehaviorNode): string {
  if (node.role === "decision") return JSON.stringify(node.payload);
  if (node.role === "evidence") return `${node.title ?? ""} ${node.summary ?? ""} ${node.source ?? ""} ${node.path ?? ""}`.trim();
  if (node.role === "validation") return `${node.kind} ${node.id} ${node.summary ?? ""}`.trim();
  if (node.role === "feedback") return `${node.summary} ${node.category ?? ""} ${node.reason ?? ""} ${node.resolution ?? ""}`.trim();
  if (node.role === "intent") return `${node.summary} ${node.userGoal} ${node.taskType} ${node.status} ${node.mismatch?.summary ?? ""}`.trim();
  if (node.role === "constraint") return `${node.kind} ${node.status} ${node.text} ${node.evidenceIds.join(" ")}`.trim();
  if (node.role === "success_criteria") return `${node.kind} ${node.status} ${node.text} ${node.evidenceIds.join(" ")}`.trim();
  if (node.role === "plan") return `${node.id} ${node.status} ${node.reason ?? ""} ${node.steps.map((step) => `${step.summary} ${step.expectedOutcome}`).join(" ")}`.trim();
  if (node.role === "trajectory") return `${node.id} ${node.rating ?? ""} ${node.summary ?? ""} ${node.findingIds.join(" ")}`.trim();
  if (node.role === "step_quality") return `${node.category} ${node.status} ${node.summary} ${node.evidenceIds.join(" ")}`.trim();
  if (node.role === "trajectory_finding") return `${node.kind} ${node.severity} ${node.summary} ${node.evidenceIds.join(" ")}`.trim();
  if (node.role === "contract") {
    return `${node.id} ${node.status} ${node.intent.summary} ${node.intent.requiredUnderstanding.join(" ")} ${node.intent.forbiddenInterpretations.join(" ")} ${node.violationIds.join(" ")}`.trim();
  }
  if (node.role === "contract_checkpoint") {
    return `${node.id} ${node.phase} ${node.status} ${node.requires.map((item) => item.text).join(" ")} ${node.evidenceIds.join(" ")} ${node.targetEventIds.join(" ")}`.trim();
  }
  if (node.role === "contract_gate") {
    return `${node.id} ${node.before} ${node.status} ${node.summary ?? ""} ${node.blockOn.join(" ")} ${node.violationIds.join(" ")} ${node.targetEventIds.join(" ")}`.trim();
  }
  if (node.role === "contract_violation") {
    return `${node.id} ${node.contractId} ${node.checkpointId ?? ""} ${node.gateId ?? ""} ${node.severity} ${node.reason} ${node.suggestedFix} ${node.targetEventIds.join(" ")}`.trim();
  }
  if (node.role === "reflection") {
    return `${node.id} ${node.triggerType} ${node.triggerId} ${node.status} ${node.summary} ${node.rootCause} ${node.correctionPlan} ${node.resolution ?? ""} ${node.targetEventIds.join(" ")} ${node.evidenceIds.join(" ")} ${node.correctionIds.join(" ")}`.trim();
  }
  if (node.role === "correction") {
    return `${node.id} ${node.reflectionId} ${node.targetType} ${node.targetId} ${node.summary} ${node.evidenceIds.join(" ")}`.trim();
  }
  return nodeName(node);
}

function matchesText(value: string, matcher: string | RegExp): boolean {
  if (typeof matcher === "string") return value === matcher;
  return matcher.test(value);
}
