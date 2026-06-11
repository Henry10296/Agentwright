import type {
  AgentDOM,
  AgentRole,
  ClaimNode,
  DecisionNode,
  EvidenceNode,
  MessageNode,
  ObligationNode,
  ObservationNode,
  ToolCallNode,
  ViolationNode
} from "@agentwright/core";

export type BehaviorNode =
  | MessageNode
  | ToolCallNode
  | ObservationNode
  | ClaimNode
  | EvidenceNode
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
  if (query.name && !matchesText(nodeName(node), query.name)) return false;
  if (query.text && !matchesText(searchableText(node), query.text)) return false;
  if (query.violation && node.role === "violation" && !matchesText(node.rule, query.violation)) return false;
  if (query.violation && node.role !== "violation") return false;

  return true;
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
      return node.source;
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
  return nodeName(node);
}

function matchesText(value: string, matcher: string | RegExp): boolean {
  if (typeof matcher === "string") return value === matcher;
  return matcher.test(value);
}

