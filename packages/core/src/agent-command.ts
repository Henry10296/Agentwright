export type AgentCommand =
  | { type: "tool_call.approve"; commandId: string; runId: string; toolCallId: string }
  | { type: "tool_call.block"; commandId: string; runId: string; toolCallId: string; reason: string }
  | { type: "decision.commit"; commandId: string; runId: string; decisionId: string }
  | { type: "message.send"; commandId: string; runId: string; message: string };

export type AgentCommandType = AgentCommand["type"];
export type AgentCommandOf<T extends AgentCommandType> = Extract<AgentCommand, { type: T }>;

